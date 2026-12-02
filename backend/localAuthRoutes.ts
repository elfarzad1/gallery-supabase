import express from 'express';
import pg from 'pg';
import {
  assertUniqueStoreName,
  authenticatePassword,
  getAllowedAdminEmail,
  hasLocalPassword,
  resolveLocalSession,
  revokeLocalSession,
} from './localAuth';
import {
  AccountLockoutTracker,
  getTrustedClientIp,
  isOriginAllowed,
  parsePositiveIntEnv,
} from './securityHelpers';
import { logger } from './logger';

function resolveDatabaseConnectionString(): string {
  const raw = (
    process.env.DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.POSTGRES_URL ||
    ''
  ).trim();
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

function normalizePostgresSslUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.has('sslmode')) {
      parsed.searchParams.delete('sslmode');
    }
    return parsed.toString();
  } catch (err) {
    logger.warn('local_auth.ssl_url_parse_failed', 'Could not parse Postgres connection URL for SSL normalization', err);
    return rawUrl;
  }
}

export const localAuthEnabled =
  process.env.LOCAL_AUTH_MODE === 'true' || Boolean(resolveDatabaseConnectionString());

let createdPool: pg.Pool | null = null;
if (localAuthEnabled) {
  const statementTimeoutMs = parsePositiveIntEnv(process.env.PG_STATEMENT_TIMEOUT_MS, 15_000);
  try {
    const connectionString = resolveDatabaseConnectionString();
    const maxConnections = process.env.VERCEL ? 3 : 10;
    if (connectionString) {
      const isLocalDb = /(?:localhost|127\.0\.0\.1|::1)/i.test(connectionString);
      const useSsl = process.env.DB_SSL === 'true' || (!isLocalDb && process.env.DB_SSL !== 'false');
      let parsedHost = 'unknown';
      try {
        parsedHost = new URL(connectionString).host;
      } catch (err) {
        logger.warn('local_auth.connection_url_host_parse_failed', 'Could not parse Postgres host from connection URL', err);
      }
      logger.info('local_auth.pool_init', 'Initializing pg.Pool', { parsedHost, useSsl, maxConnections, statementTimeoutMs, vercel: Boolean(process.env.VERCEL) });
      createdPool = new pg.Pool({
        connectionString: useSsl ? normalizePostgresSslUrl(connectionString) : connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        max: maxConnections,
        idleTimeoutMillis: 20_000,
        connectionTimeoutMillis: 10_000,
        statement_timeout: statementTimeoutMs,
      });
    } else {
      const host = process.env.KAFPOOSH_DB_HOST || '127.0.0.1';
      const isLocalHost = host === '127.0.0.1' || host === 'localhost' || host === '::1';
      const useSsl = process.env.DB_SSL === 'true' || (!isLocalHost && process.env.DB_SSL !== 'false');
      createdPool = new pg.Pool({
        host,
        port: Number(process.env.KAFPOOSH_DB_PORT || 55432),
        database: process.env.KAFPOOSH_DB_NAME,
        user: process.env.KAFPOOSH_DB_USER,
        password: process.env.KAFPOOSH_DB_PASSWORD,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        max: maxConnections,
        idleTimeoutMillis: 20_000,
        connectionTimeoutMillis: 10_000,
        statement_timeout: statementTimeoutMs,
      });
    }
  } catch (err) {
    logger.error('local_auth.pool_init_failed', 'Failed to initialize PostgreSQL Pool; routes will return 503', err);
    createdPool = null;
  }
  if (createdPool && typeof createdPool.on === 'function') {
    createdPool.on('error', (err: Error) => {
      logger.warn('local_auth.pool_background_error', 'PostgreSQL pool background error', err);
    });
  }
}
export const localPool = createdPool;

const cookieName = 'npv_session';
export function localSessionToken(req: express.Request): string {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)npv_session=([A-Za-z0-9_-]{43})(?:;|$)/);
  return match?.[1] || '';
}

function getAuthClientIp(req: express.Request): string {
  return getTrustedClientIp(req);
}

function consumeRateBucket(bucketMap: Map<string, number[]>, key: string, windowMs: number, max: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (bucketMap.get(key) || []).filter(time => time > cutoff);
  if (recent.length >= max) {
    bucketMap.set(key, recent);
    return false;
  }
  recent.push(now);
  bucketMap.set(key, recent);
  if (bucketMap.size > 5000) {
    for (const [entryKey, times] of bucketMap) {
      if (!times.length || times[times.length - 1] <= cutoff) bucketMap.delete(entryKey);
    }
  }
  return true;
}

export const localAuthRouter = express.Router();
const credentialAttempts = new Map<string, number[]>();
const adminActionAttempts = new Map<string, number[]>();
const loginAccountLockout = new AccountLockoutTracker({
  windowMs: 15 * 60_000,
  maxFailures: 5,
  lockoutMs: 15 * 60_000,
});

export function clearAccountLoginLockout(email: string): void {
  loginAccountLockout.reset(email);
}

function credentialRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = `${req.path}:${getAuthClientIp(req)}`;
  if (!consumeRateBucket(credentialAttempts, key, 15 * 60_000, 30)) {
    return res.status(429).json({ error: 'تعداد تلاش‌های ورود یا ثبت‌نام بیش از حد مجاز است. لطفاً ۱۵ دقیقه بعد تلاش کنید.' });
  }
  return next();
}

localAuthRouter.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!localPool) return res.status(503).json({ error: 'Local authentication is not enabled.' });
  if (req.method !== 'GET') {
    const origin = req.get('origin');
    if (origin && !isOriginAllowed(req, origin, localAuthEnabled)) {
      logger.warn('local_auth.origin_blocked', 'Blocked disallowed origin on local-auth mutation', undefined, {
        origin,
        host: req.get('host'),
        xForwardedHost: req.get('x-forwarded-host'),
        xForwardedProto: req.get('x-forwarded-proto'),
      });
      return res.status(403).json({ error: `Invalid origin (${origin}).`, code: 'INVALID_ORIGIN' });
    }
    if (!req.is('application/json')) return res.status(415).json({ error: 'JSON is required.' });
  }
  next();
});

export function setLocalSessionCookie(req: express.Request, res: express.Response, token: string, expiresAt: Date) {
  const isHttps = req.secure || (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase() === 'https';
  res.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    partitioned: isHttps ? true : undefined,
    path: '/',
    expires: expiresAt,
  } as any);
}
const setSessionCookie = setLocalSessionCookie;

// NOTE: POST /api/local-auth/register is handled in server.ts and issues an active session immediately.

localAuthRouter.post('/login', credentialRateLimit, async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Invalid credentials.' });
  const normalizedEmail = email.trim().toLowerCase();
  const lockStatus = loginAccountLockout.isLocked(normalizedEmail);
  if (lockStatus.locked) {
    res.setHeader('Retry-After', String(lockStatus.retryAfterSec));
    return res.status(429).json({
      error: `به دلیل تلاش‌های ناموفق متوالی، ورود به این حساب موقتاً قفل شده است. لطفاً ${Math.ceil(lockStatus.retryAfterSec / 60)} دقیقه دیگر تلاش کنید.`,
      retryAfterSec: lockStatus.retryAfterSec,
    });
  }
  try {
    const session = await authenticatePassword(localPool, email, password).catch(err => {
      if (err?.message === 'Invalid email') return null;
      throw err;
    });
    if (!session) {
      const failure = loginAccountLockout.recordFailure(normalizedEmail);
      if (failure.locked) {
        res.setHeader('Retry-After', String(failure.retryAfterSec));
        return res.status(429).json({
          error: `به دلیل ۵ بار ورود ناموفق، دسترسی این حساب به مدت ۱۵ دقیقه قفل شد.`,
          retryAfterSec: failure.retryAfterSec,
        });
      }
      return res.status(401).json({ error: 'Invalid credentials or account unavailable.' });
    }
    loginAccountLockout.reset(normalizedEmail);
    setSessionCookie(req, res, session.token, session.expiresAt);
    return res.json({ user: await resolveLocalSession(localPool, session.token) });
  } catch (err: any) {
    logger.error('local_auth.login_failed', 'Login route failed unexpectedly', err);
    return res.status(503).json({
      error: `Authentication service unavailable (${err?.code || err?.message || 'unknown'}).`,
      code: err?.code || 'AUTH_DB_ERROR',
      detail: err?.message,
    });
  }
});

localAuthRouter.get('/session', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  try {
    const token = localSessionToken(req);
    const user = token ? await resolveLocalSession(localPool, token) : null;
    const hasPassword = user ? await hasLocalPassword(localPool, user.uid) : false;
    return res.json({
      user,
      hasPassword,
      adminEmailLocked: Boolean(getAllowedAdminEmail()),
    });
  } catch (err: any) {
    logger.error('local_auth.session_failed', 'Session lookup failed unexpectedly', err);
    return res.status(503).json({
      error: `Authentication service unavailable (${err?.code || err?.message || 'unknown'}).`,
      code: err?.code || 'SESSION_DB_ERROR',
      detail: err?.message,
    });
  }
});

localAuthRouter.post('/change-password', credentialRateLimit, async (_req, res) => {
  return res.status(403).json({
    error: 'تغییر رمز عبور نیازمند دریافت و تایید کد ۶ رقمی از طریق ایمیل حساب کاربری است.',
    code: 'EMAIL_VERIFICATION_REQUIRED',
  });
});

localAuthRouter.post('/logout', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  try {
    const token = localSessionToken(req);
    if (token) await revokeLocalSession(localPool, token);
    const isHttps = req.secure || (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase() === 'https';
    res.clearCookie(cookieName, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      partitioned: isHttps ? true : undefined,
      path: '/',
    } as any);
    return res.json({ ok: true });
  } catch (err) {
    logger.error('local_auth.logout_failed', 'Logout failed unexpectedly', err);
    return res.status(503).json({ error: 'Authentication service unavailable.' });
  }
});

localAuthRouter.get('/users', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  try {
    const admin = await resolveLocalSession(localPool, localSessionToken(req));
    if (!admin) return res.sendStatus(401);
    if (admin.role !== 'admin') return res.sendStatus(403);
    const { rows } = await localPool.query('SELECT * FROM public.users ORDER BY created_at DESC LIMIT 1000');
    return res.json({ users: rows });
  } catch (err) {
    logger.error('local_auth.users_list_failed', 'Failed to load users list', err);
    return res.status(503).json({ error: 'User service unavailable.' });
  }
});

const adminProfileFields = ['display_name', 'display_name_en', 'allowed_categories', 'max_image_size_mb', 'upload_limit', 'max_collections', 'membership_expires_at', 'is_suspended', 'ban_reason', 'allow_direct_chat', 'location', 'company_logo', 'company_slogan', 'company_description', 'custom_menu_config', 'default_language', 'store_sort_order', 'sculpture_ar_enabled', 'sculpture_ar_limit'];
const ownProfileFields = ['company_logo', 'company_slogan', 'company_description', 'favorites'];
localAuthRouter.post('/users/:uid/profile', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  try {
    const actor = await resolveLocalSession(localPool, localSessionToken(req));
    if (!actor) return res.sendStatus(401);
    if (!consumeRateBucket(adminActionAttempts, `profile:${actor.uid}`, 15 * 60_000, 600)) {
      return res.status(429).json({ error: 'تعداد تغییرات پروفایل در چند دقیقه گذشته بسیار بالا بوده است؛ لطفاً چند لحظه صبر کنید.' });
    }
    const data = req.body;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Invalid profile.' });
    const keys = Object.keys(data);
    const allowed = actor.role === 'admin' ? [...adminProfileFields, ...(actor.uid === req.params.uid ? ownProfileFields : [])] : actor.uid === req.params.uid ? ownProfileFields : [];
    if (!keys.length || keys.some(key => !allowed.includes(key))) return res.status(403).json({ error: 'Profile fields not permitted.' });
    if (actor.role === 'admin' && actor.uid === req.params.uid && keys.includes('is_suspended')) return res.status(403).json({ error: 'Cannot suspend your own administrator account.' });
    for (const key of keys) {
      const value = data[key];
      if (['allowed_categories', 'favorites'].includes(key) && (!Array.isArray(value) || value.length > 500 || value.some(item => typeof item !== 'string' || item.length > 150))) return res.status(400).json({ error: 'Invalid profile value.' });
      if (['is_suspended', 'allow_direct_chat', 'sculpture_ar_enabled'].includes(key) && typeof value !== 'boolean') return res.status(400).json({ error: 'Invalid profile value.' });
      if (['upload_limit', 'max_collections', 'store_sort_order', 'sculpture_ar_limit'].includes(key) && (!Number.isSafeInteger(value) || value < 0 || value > 100000)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'max_image_size_mb' && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 100)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'membership_expires_at' && value !== null && (!Number.isSafeInteger(value) || value < 0)) return res.status(400).json({ error: 'Invalid profile value.' });
      if (['display_name', 'display_name_en', 'ban_reason', 'location', 'company_logo', 'company_slogan', 'company_description', 'default_language'].includes(key) && value !== null && (typeof value !== 'string' || value.length > 4000 || (key === 'company_logo' && /^(data|blob):/i.test(value)))) return res.status(400).json({ error: 'Invalid profile value.' });
      if (key === 'custom_menu_config' && (!value || typeof value !== 'object' || Array.isArray(value) || JSON.stringify(value).length > 20000)) return res.status(400).json({ error: 'Invalid profile value.' });
    }
    const values = keys.map(key => {
      if (key === 'custom_menu_config') return JSON.stringify(data[key]);
      if ((key === 'display_name' || key === 'display_name_en') && typeof data[key] === 'string') return data[key].trim();
      return data[key];
    });
    const client = await localPool.connect();
    try {
      await client.query('BEGIN');
      const existingTarget = await client.query(
        "SELECT uid, role, display_name, display_name_en FROM public.users WHERE uid = $1 AND (role <> 'admin' OR uid = $2) FOR UPDATE",
        [req.params.uid, actor.uid]
      );
      if (!existingTarget.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      const targetRow = existingTarget.rows[0];
      if (keys.includes('display_name') || keys.includes('display_name_en')) {
        const nextFa = keys.includes('display_name') ? String(data.display_name ?? '').trim() : String(targetRow.display_name ?? '').trim();
        const nextEn = keys.includes('display_name_en') ? String(data.display_name_en ?? '').trim() : String(targetRow.display_name_en ?? '').trim();
        if (keys.includes('display_name') && !nextFa && (targetRow.role === 'seller' || targetRow.role === 'admin')) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'نام فارسی فروشگاه نمی‌تواند خالی باشد.' });
        }
        if (targetRow.role === 'seller' || targetRow.role === 'admin') {
          await assertUniqueStoreName(client, req.params.uid, nextFa, nextEn);
        }
      }
      const updated = await client.query(`UPDATE public.users SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE uid = $${keys.length + 1} AND (role <> 'admin' OR uid = $${keys.length + 2}) RETURNING *`, [...values, req.params.uid, actor.uid]);
      if (!updated.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      if (keys.includes('allowed_categories')) {
        const synced = await client.query("UPDATE public.users SET custom_menu_config = jsonb_set(COALESCE(custom_menu_config, '{}'::jsonb), '{productCategoryAccess}', to_jsonb($1::text[]), true) WHERE uid = $2 RETURNING *", [data.allowed_categories, req.params.uid]);
        updated.rows[0] = synced.rows[0];
      }
      if (keys.includes('display_name') || keys.includes('display_name_en')) {
        await client.query('UPDATE public.products SET seller_name = $1, seller_name_en = $2 WHERE seller_id = $3', [updated.rows[0].display_name, updated.rows[0].display_name_en, req.params.uid]);
        await client.query('UPDATE public.product_reviews SET seller_name = $1 WHERE seller_id = $2', [updated.rows[0].display_name, req.params.uid]);
      }
      await client.query('COMMIT');
      return res.json({ user: updated.rows[0] });
    } catch (error: any) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Profile update rollback failed', rbErr));
      if (error?.code === 'DUPLICATE_STORE_NAME') {
        return res.status(409).json({ error: error.message });
      }
      throw error;
    }
    finally { client.release(); }
  } catch (err: any) {
    if (err?.code === 'DUPLICATE_STORE_NAME') {
      return res.status(409).json({ error: err.message });
    }
    logger.error('local_auth.profile_update_failed', 'Failed to update user profile', err, { targetUid: req.params.uid });
    return res.status(503).json({ error: 'Profile could not be updated.' });
  }
});

localAuthRouter.post('/users/:uid/role', async (req, res) => {
  if (!localPool) return res.sendStatus(503);
  const role = req.body?.role;
  if (role !== 'visitor' && role !== 'seller') return res.status(400).json({ error: 'Invalid account role.' });
  try {
    const admin = await resolveLocalSession(localPool, localSessionToken(req));
    if (!admin) return res.sendStatus(401);
    if (admin.role !== 'admin') return res.sendStatus(403);
    if (!consumeRateBucket(adminActionAttempts, `role:${admin.uid}`, 15 * 60_000, 600)) {
      return res.status(429).json({ error: 'تعداد تغییرات نقش در چند دقیقه گذشته بسیار بالا بوده است؛ لطفاً چند لحظه صبر کنید.' });
    }
    const client = await localPool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        "SELECT uid, role, display_name, display_name_en FROM public.users WHERE uid = $1 AND role <> 'admin' FOR UPDATE",
        [req.params.uid]
      );
      if (!existing.rowCount) { await client.query('ROLLBACK'); return res.sendStatus(404); }
      if (role === 'seller') {
        await assertUniqueStoreName(client, req.params.uid, existing.rows[0].display_name, existing.rows[0].display_name_en);
      }
      await client.query("UPDATE public.users SET role = $1 WHERE uid = $2 AND role <> 'admin'", [role, req.params.uid]);
      await client.query('COMMIT');
      return res.json({ ok: true });
    } catch (error: any) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Role update rollback failed', rbErr));
      if (error?.code === 'DUPLICATE_STORE_NAME') {
        return res.status(409).json({ error: error.message });
      }
      throw error;
    } finally {
      client.release();
    }
  } catch (err: any) {
    if (err?.code === 'DUPLICATE_STORE_NAME') {
      return res.status(409).json({ error: err.message });
    }
    logger.error('local_auth.role_update_failed', 'Failed to update user role', err, { targetUid: req.params.uid });
    return res.status(503).json({ error: 'User service unavailable.' });
  }
});
