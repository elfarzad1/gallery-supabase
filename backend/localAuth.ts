import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Pool, PoolClient } from 'pg';
import { logger } from './logger';

const scrypt = promisify(crypto.scrypt);
const sessionDurationMs = 8 * 60 * 60 * 1000;

function normalizeEmail(email: string): string {
  const result = email.trim().toLowerCase();
  if (result.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new Error('Invalid email');
  return result;
}

export function getAllowedAdminEmail(): string | null {
  const raw = (process.env.ADMIN_ALLOWED_EMAIL || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    return '__invalid_admin_email__';
  }
  return raw;
}

export function isAdminEmailAuthorized(email?: string | null): boolean {
  const allowed = getAllowedAdminEmail();
  if (!allowed) return true;
  if (allowed === '__invalid_admin_email__') return false;
  return String(email || '').trim().toLowerCase() === allowed;
}

async function passwordHash(password: string, salt: string): Promise<Buffer> {
  return await scrypt(password, salt, 64) as Buffer;
}

export async function assertUniqueStoreName(
  db: Pool | PoolClient,
  excludeUid: string | null,
  displayName?: string | null,
  displayNameEn?: string | null
) {
  const nameFa = String(displayName ?? '').trim();
  const nameEn = String(displayNameEn ?? '').trim();
  if (nameFa) {
    const dupFa = await db.query(
      `SELECT uid FROM public.users
       WHERE role IN ('seller', 'admin')
         AND ($1::text IS NULL OR uid <> $1)
         AND (
           LOWER(BTRIM(COALESCE(display_name, ''))) = LOWER($2)
           OR LOWER(BTRIM(COALESCE(display_name_en, ''))) = LOWER($2)
         )
       LIMIT 1`,
      [excludeUid, nameFa]
    );
    if (dupFa.rowCount) {
      const err: any = new Error('این نام فروشگاه قبلاً ثبت شده است؛ لطفاً نام یکتایی انتخاب کنید.');
      err.code = 'DUPLICATE_STORE_NAME';
      throw err;
    }
  }
  if (nameEn) {
    const dupEn = await db.query(
      `SELECT uid FROM public.users
       WHERE role IN ('seller', 'admin')
         AND ($1::text IS NULL OR uid <> $1)
         AND (
           LOWER(BTRIM(COALESCE(display_name, ''))) = LOWER($2)
           OR LOWER(BTRIM(COALESCE(display_name_en, ''))) = LOWER($2)
         )
       LIMIT 1`,
      [excludeUid, nameEn]
    );
    if (dupEn.rowCount) {
      const err: any = new Error('این نام انگلیسی فروشگاه قبلاً ثبت شده است؛ لطفاً نام یکتایی انتخاب کنید.');
      err.code = 'DUPLICATE_STORE_NAME';
      throw err;
    }
  }
}

export async function registerLocalAccount(db: PoolClient, email: string, password: string, displayName: string, role = 'visitor') {
  const normalized = normalizeEmail(email);
  const allowedAdminEmail = getAllowedAdminEmail();
  if (allowedAdminEmail && normalized === allowedAdminEmail) {
    throw new Error('Invalid email: reserved for administrator account.');
  }
  const name = displayName.trim();
  if (!name || name.length > 120) throw new Error('Invalid display name');
  if (role !== 'visitor') throw new Error('Public registration is restricted to regular user accounts');
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 1024) throw new Error('Password must contain at least 8 characters');
  await assertUniqueStoreName(db, null, name, null);
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`email:${normalized}`]);

  const salt = crypto.randomBytes(32).toString('hex');
  const hash = (await passwordHash(password, salt)).toString('hex');

  const now = Date.now();
  const existingRes = await db.query(
    'SELECT uid, role, email_verified, is_suspended FROM public.users WHERE lower(btrim(email)) = $1 LIMIT 1 FOR UPDATE',
    [normalized]
  );
  const existingRow = existingRes.rows[0];
  if (existingRow) {
    if (existingRow.is_suspended) {
      throw new Error('Account is suspended.');
    }
    if (existingRow.email_verified || existingRow.role !== 'visitor') {
      const dupErr: any = new Error('This email is already registered.');
      dupErr.code = '23505';
      throw dupErr;
    }
    // Upgrade legacy unverified visitor registration directly to active state
    await db.query(
      'UPDATE public.users SET display_name = $1, email_verified = true, email_verified_at = $2 WHERE uid = $3',
      [name, now, existingRow.uid]
    );
    await db.query(
      `INSERT INTO app_private.credentials(user_id, email, password_salt, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
       SET email = EXCLUDED.email,
           password_salt = EXCLUDED.password_salt,
           password_hash = EXCLUDED.password_hash`,
      [existingRow.uid, normalized, salt, hash]
    );
    return existingRow.uid as string;
  }

  const uid = crypto.randomUUID();
  await db.query(
    'INSERT INTO public.users(uid, email, display_name, role, email_verified, email_verified_at) VALUES ($1, $2, $3, $4, true, $5)',
    [uid, normalized, name, 'visitor', now]
  );
  await db.query('INSERT INTO app_private.credentials(user_id, email, password_salt, password_hash) VALUES ($1, $2, $3, $4)', [uid, normalized, salt, hash]);
  return uid;
}

/** One-time bootstrap; invoke from a local administrative tool, never a public route. */
export async function bootstrapAdmin(db: PoolClient, email: string, password: string, displayName: string) {
  const normalized = normalizeEmail(email);
  if (!isAdminEmailAuthorized(normalized)) {
    throw new Error('Only the configured ADMIN_ALLOWED_EMAIL can be initialized as administrator');
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 1024) throw new Error('Password must contain at least 8 characters');
  const salt = crypto.randomBytes(32).toString('hex');
  const hash = (await passwordHash(password, salt)).toString('hex');
  await db.query('SELECT pg_advisory_xact_lock($1)', [1942731801]);
  const existing = await db.query("SELECT 1 FROM public.users WHERE role = 'admin' LIMIT 1");
  if (existing.rowCount) throw new Error('An administrator already exists');
  const uid = crypto.randomUUID();
  const now = Date.now();
  await db.query(
    "INSERT INTO public.users(uid, email, display_name, role, email_verified, email_verified_at) VALUES ($1, $2, $3, 'admin', true, $4)",
    [uid, normalized, displayName.trim().slice(0, 120) || 'Administrator', now]
  );
  await db.query('INSERT INTO app_private.credentials(user_id, email, password_salt, password_hash) VALUES ($1, $2, $3, $4)', [uid, normalized, salt, hash]);
  return uid;
}

export async function issueLocalSession(db: Pool | PoolClient, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + sessionDurationMs);
  await db.query('INSERT INTO app_private.sessions(token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt]);
  return { token, userId, expiresAt };
}

/** Returns an opaque bearer secret once; only its hash is retained in PostgreSQL. */
export async function authenticatePassword(db: Pool | PoolClient, email: string, password: string) {
  const normalized = normalizeEmail(email);
  if (Buffer.byteLength(password, 'utf8') > 1024) return null;
  const result = await db.query(`SELECT c.user_id, c.password_salt, c.password_hash, u.role, u.is_suspended, u.email, u.email_verified
    FROM app_private.credentials c JOIN public.users u ON u.uid = c.user_id WHERE c.email = $1`, [normalized]);
  const row = result.rows[0];
  // Perform scrypt even for a missing account to reduce account enumeration via timing.
  const candidate = await passwordHash(password, row?.password_salt || '0'.repeat(64));
  const stored = row ? Buffer.from(row.password_hash, 'hex') : Buffer.alloc(64);
  if (!row || stored.length !== candidate.length || !crypto.timingSafeEqual(stored, candidate) || row.is_suspended) return null;
  if (row.role === 'admin' && !isAdminEmailAuthorized(row.email || normalized)) return null;
  if (!row.email_verified) {
    await db.query('UPDATE public.users SET email_verified = true, email_verified_at = COALESCE(email_verified_at, $2) WHERE uid = $1', [row.user_id, Date.now()]);
  }
  const session = await issueLocalSession(db, row.user_id as string);
  return { emailNotVerified: false as const, ...session, role: row.role as string };
}

export async function hasLocalPassword(db: Pool | PoolClient, userId: string): Promise<boolean> {
  const res = await db.query('SELECT 1 FROM app_private.credentials WHERE user_id = $1 LIMIT 1', [userId]);
  return Boolean(res.rowCount);
}

export async function changeLocalPassword(
  db: Pool,
  userId: string,
  currentPassword: string | undefined,
  newPassword: string,
  markEmailVerified = false
) {
  if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 1024) {
    throw new Error('Password must contain at least 8 characters');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query(
      'SELECT uid, email, role, is_suspended FROM public.users WHERE uid = $1 LIMIT 1 FOR UPDATE',
      [userId]
    );
    const userRow = userRes.rows[0];
    if (!userRow || userRow.is_suspended) {
      throw new Error('Account unavailable.');
    }
    if (userRow.role === 'admin' && !isAdminEmailAuthorized(userRow.email)) {
      throw new Error('Administrator email is locked by ADMIN_ALLOWED_EMAIL policy.');
    }

    const rawEmail = String(userRow.email || '').trim().toLowerCase();
    if (!rawEmail || rawEmail.endsWith('@otp.npv.local')) {
      throw new Error('Valid email address is required to set a password.');
    }
    const normalizedEmail = normalizeEmail(rawEmail);

    const credRes = await client.query(
      'SELECT password_salt, password_hash FROM app_private.credentials WHERE user_id = $1 LIMIT 1 FOR UPDATE',
      [userId]
    );
    const credRow = credRes.rows[0];
    if (credRow) {
      if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 1024) {
        throw new Error('Current password is incorrect.');
      }
      const candidate = await passwordHash(currentPassword, credRow.password_salt);
      const stored = Buffer.from(credRow.password_hash, 'hex');
      if (stored.length !== candidate.length || !crypto.timingSafeEqual(stored, candidate)) {
        throw new Error('Current password is incorrect.');
      }
      if (currentPassword === newPassword) {
        throw new Error('New password must be different from current password.');
      }
    }

    const salt = crypto.randomBytes(32).toString('hex');
    const hash = (await passwordHash(newPassword, salt)).toString('hex');
    await client.query(
      `INSERT INTO app_private.credentials(user_id, email, password_salt, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
       SET email = EXCLUDED.email,
           password_salt = EXCLUDED.password_salt,
           password_hash = EXCLUDED.password_hash`,
      [userId, normalizedEmail, salt, hash]
    );

    if (markEmailVerified) {
      await client.query(
        `UPDATE public.users
         SET email_verified = true,
             email_verified_at = COALESCE(email_verified_at, $2)
         WHERE uid = $1`,
        [userId, Date.now()]
      );
    }

    await client.query(
      'UPDATE app_private.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [userId]
    );
    const session = await issueLocalSession(client, userId);
    await client.query('COMMIT');
    return { session, hadPassword: Boolean(credRow), email: normalizedEmail, role: String(userRow.role) };
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Change password rollback failed', rbErr));
    throw err;
  } finally {
    client.release();
  }
}

export async function resetLocalPasswordByEmail(db: Pool, email: string, newPassword: string) {
  const normalized = normalizeEmail(email);
  if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 1024) {
    throw new Error('Password must contain at least 8 characters');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`email:${normalized}`]);
    const userRes = await client.query(
      'SELECT * FROM public.users WHERE lower(btrim(email)) = $1 LIMIT 1 FOR UPDATE',
      [normalized]
    );
    const userRow = userRes.rows[0];
    if (!userRow) {
      await client.query('ROLLBACK');
      return { found: false as const };
    }
    if (userRow.is_suspended) {
      await client.query('ROLLBACK');
      return { found: true as const, blocked: true as const, banReason: userRow.ban_reason || null };
    }
    if (userRow.role === 'admin' && !isAdminEmailAuthorized(userRow.email)) {
      await client.query('ROLLBACK');
      return { found: true as const, blocked: true as const, banReason: 'دسترسی مدیریت فقط برای ایمیل مجاز فعال است.' };
    }

    const salt = crypto.randomBytes(32).toString('hex');
    const hash = (await passwordHash(newPassword, salt)).toString('hex');
    await client.query(
      `INSERT INTO app_private.credentials(user_id, email, password_salt, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
       SET email = EXCLUDED.email,
           password_salt = EXCLUDED.password_salt,
           password_hash = EXCLUDED.password_hash`,
      [userRow.uid, normalized, salt, hash]
    );

    await client.query(
      `UPDATE public.users
       SET email_verified = true,
           email_verified_at = COALESCE(email_verified_at, $2)
       WHERE uid = $1`,
      [userRow.uid, Date.now()]
    );

    await client.query(
      'UPDATE app_private.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [userRow.uid]
    );
    const session = await issueLocalSession(client, userRow.uid);
    const refreshed = await client.query('SELECT * FROM public.users WHERE uid = $1 LIMIT 1', [userRow.uid]);
    await client.query('COMMIT');
    return { found: true as const, blocked: false as const, user: refreshed.rows[0] || userRow, session };
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Reset password rollback failed', rbErr));
    throw err;
  } finally {
    client.release();
  }
}

export async function verifyLocalUserPassword(
  db: Pool | PoolClient,
  userId: string,
  currentPassword: string | undefined
): Promise<{ hasPassword: boolean; email: string; role: string }> {
  const userRes = await db.query(
    'SELECT uid, email, role, is_suspended FROM public.users WHERE uid = $1 LIMIT 1',
    [userId]
  );
  const userRow = userRes.rows[0];
  if (!userRow || userRow.is_suspended) {
    throw new Error('Account unavailable.');
  }
  const credRes = await db.query(
    'SELECT password_salt, password_hash FROM app_private.credentials WHERE user_id = $1 LIMIT 1',
    [userId]
  );
  const credRow = credRes.rows[0];
  if (!credRow) {
    return {
      hasPassword: false,
      email: String(userRow.email || '').trim().toLowerCase(),
      role: String(userRow.role || 'visitor'),
    };
  }
  if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 1024) {
    throw new Error('Current password is incorrect.');
  }
  const candidate = await passwordHash(currentPassword, credRow.password_salt);
  const stored = Buffer.from(credRow.password_hash, 'hex');
  if (stored.length !== candidate.length || !crypto.timingSafeEqual(stored, candidate)) {
    throw new Error('Current password is incorrect.');
  }
  return {
    hasPassword: true,
    email: String(userRow.email || '').trim().toLowerCase(),
    role: String(userRow.role || 'visitor'),
  };
}

export async function markLocalEmailVerified(db: Pool, userId: string, verifiedEmail: string) {
  const normalized = normalizeEmail(verifiedEmail);
  const now = Date.now();
  const res = await db.query(
    `UPDATE public.users
     SET email_verified = true,
         email_verified_at = COALESCE(email_verified_at, $2)
     WHERE uid = $1 AND lower(btrim(email)) = $3
     RETURNING *`,
    [userId, now, normalized]
  );
  return res.rows[0] || null;
}

export async function activateLocalEmailAccount(db: Pool, email: string) {
  const normalized = normalizeEmail(email);
  const now = Date.now();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`email:${normalized}`]);
    const userRes = await client.query(
      'SELECT * FROM public.users WHERE lower(btrim(email)) = $1 LIMIT 1 FOR UPDATE',
      [normalized]
    );
    const userRow = userRes.rows[0];
    if (!userRow) {
      await client.query('ROLLBACK');
      return { found: false as const };
    }
    if (userRow.is_suspended) {
      await client.query('ROLLBACK');
      return { found: true as const, blocked: true as const, banReason: userRow.ban_reason || null };
    }
    if (userRow.role === 'admin' && !isAdminEmailAuthorized(userRow.email)) {
      await client.query('ROLLBACK');
      return { found: true as const, blocked: true as const, banReason: 'دسترسی مدیریت فقط برای ایمیل مجاز فعال است.' };
    }

    const updatedRes = await client.query(
      `UPDATE public.users
       SET email_verified = true,
           email_verified_at = COALESCE(email_verified_at, $2)
       WHERE uid = $1
       RETURNING *`,
      [userRow.uid, now]
    );
    const session = await issueLocalSession(client, userRow.uid);
    await client.query('COMMIT');
    return { found: true as const, blocked: false as const, user: updatedRes.rows[0] || userRow, session };
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Activate email account rollback failed', rbErr));
    throw err;
  } finally {
    client.release();
  }
}

export async function changeLocalEmail(db: Pool, userId: string, newEmail: string) {
  const normalized = normalizeEmail(newEmail);
  const now = Date.now();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`email:${normalized}`]);
    const actorRes = await client.query(
      'SELECT * FROM public.users WHERE uid = $1 LIMIT 1 FOR UPDATE',
      [userId]
    );
    const actorRow = actorRes.rows[0];
    if (!actorRow || actorRow.is_suspended) {
      await client.query('ROLLBACK');
      throw new Error('Account unavailable.');
    }
    if (actorRow.role === 'admin' && getAllowedAdminEmail() && normalized !== getAllowedAdminEmail()) {
      await client.query('ROLLBACK');
      throw new Error('Administrator email is locked by ADMIN_ALLOWED_EMAIL policy.');
    }
    const allowedAdminEmail = getAllowedAdminEmail();
    if (allowedAdminEmail && normalized === allowedAdminEmail && actorRow.role !== 'admin') {
      await client.query('ROLLBACK');
      throw new Error('این ایمیل برای حساب مدیریت رزرو شده است.');
    }

    const dupUsers = await client.query(
      'SELECT uid FROM public.users WHERE lower(btrim(email)) = $1 AND uid <> $2 LIMIT 1',
      [normalized, userId]
    );
    if (dupUsers.rowCount) {
      await client.query('ROLLBACK');
      throw new Error('این ایمیل قبلاً در حساب کاربری دیگری ثبت شده است.');
    }
    const dupCreds = await client.query(
      'SELECT user_id FROM app_private.credentials WHERE lower(btrim(email)) = $1 AND user_id <> $2 LIMIT 1',
      [normalized, userId]
    );
    if (dupCreds.rowCount) {
      await client.query('ROLLBACK');
      throw new Error('این ایمیل قبلاً در حساب کاربری دیگری ثبت شده است.');
    }

    const updatedUserRes = await client.query(
      `UPDATE public.users
       SET email = $1, email_verified = true, email_verified_at = $2
       WHERE uid = $3
       RETURNING *`,
      [normalized, now, userId]
    );

    await client.query(
      'UPDATE app_private.credentials SET email = $1 WHERE user_id = $2',
      [normalized, userId]
    );

    await client.query(
      'UPDATE app_private.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [userId]
    );
    const session = await issueLocalSession(client, userId);
    await client.query('COMMIT');
    return { user: updatedUserRes.rows[0], session };
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Change email rollback failed', rbErr));
    throw err;
  } finally {
    client.release();
  }
}

export async function findOrCreatePhoneOtpUser(
  db: Pool,
  phoneE164: string,
  phoneLocal: string,
  requestedDisplayName?: string
) {
  const bareIntl = phoneE164.replace(/^\+/, '');
  const now = Date.now();
  const safeDisplayName = (requestedDisplayName || '').trim().slice(0, 80);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`phone:${phoneE164}`]);
    const existingRes = await client.query(
      'SELECT * FROM public.users WHERE phone_number = ANY($1::text[]) LIMIT 1 FOR UPDATE',
      [[phoneE164, phoneLocal, bareIntl]]
    );
    let userRow = existingRes.rows[0];
    const isNewUser = !userRow;
    if (userRow) {
      if (userRow.role === 'admin' && getAllowedAdminEmail()) {
        await client.query('ROLLBACK');
        return { blocked: true as const, banReason: 'ورود مدیر کل فقط با ایمیل مجاز و رمز عبور یا بازیابی ایمیل امکان‌پذیر است.' };
      }
      if (userRow.is_suspended && (userRow.role === 'visitor' || Boolean(String(userRow.ban_reason || '').trim()))) {
        await client.query('ROLLBACK');
        return { blocked: true as const, banReason: userRow.ban_reason || null };
      }
      const nextName = String(userRow.display_name || '').trim() || safeDisplayName || `کاربر ${phoneLocal.slice(-4)}`;
      const updated = await client.query(
        `UPDATE public.users
         SET phone_number = $1, phone_verified = true, phone_verified_at = $2, display_name = $3
         WHERE uid = $4
         RETURNING *`,
        [phoneE164, now, nextName, userRow.uid]
      );
      userRow = updated.rows[0];
    } else {
      const uid = crypto.randomUUID();
      const nextName = safeDisplayName || `کاربر ${phoneLocal.slice(-4)}`;
      const inserted = await client.query(
        `INSERT INTO public.users (uid, email, display_name, role, phone_number, phone_verified, phone_verified_at, created_at)
         VALUES ($1, '', $2, 'visitor', $3, true, $4, $4)
         RETURNING *`,
        [uid, nextName, phoneE164, now]
      );
      userRow = inserted.rows[0];
    }
    const session = await issueLocalSession(client, userRow.uid);
    await client.query('COMMIT');
    return { blocked: false as const, user: userRow, session, isNewUser };
  } catch (err) {
    await client.query('ROLLBACK').catch((rbErr) => logger.warn('local_auth.rollback_failed', 'Phone OTP user upsert rollback failed', rbErr));
    throw err;
  } finally {
    client.release();
  }
}

export async function resolveLocalSession(db: Pool | PoolClient, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const result = await db.query(`SELECT u.*
    FROM app_private.sessions s
    JOIN public.users u ON u.uid = s.user_id
    WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND NOT u.is_suspended`, [hash]);
  const userRow = result.rows[0] || null;
  if (!userRow) return null;
  if (userRow.role === 'admin' && !isAdminEmailAuthorized(userRow.email)) return null;
  return userRow;
}

export async function revokeLocalSession(db: Pool | PoolClient, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await db.query('UPDATE app_private.sessions SET revoked_at = now() WHERE token_hash = $1', [hash]);
}
