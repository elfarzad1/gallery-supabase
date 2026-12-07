import crypto from 'node:crypto';
import type { Pool } from 'pg';

export type VisitorRole = 'guest' | 'visitor' | 'seller' | 'admin';
export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface VisitorLogRecord {
  id: string;
  sessionId: string;
  userId: string | null;
  userDisplayName: string | null;
  role: VisitorRole;
  deviceType: DeviceType;
  os: string;
  browser: string;
  viewportWidth: number | null;
  path: string;
  productId: string | null;
  durationSec: number;
  hourOfDay: number;
  referrerHost: string | null;
  createdAt: number;
}

export interface VisitorAnalyticsSummary {
  totalVisits: number;
  uniqueSessions: number;
  authenticatedVisits: number;
  guestVisits: number;
  avgDurationSec: number;
  totalDurationSec: number;
  peakHour: number | null;
}

export interface VisitorAnalyticsResponse {
  days: number;
  summary: VisitorAnalyticsSummary;
  roleBreakdown: Array<{ role: VisitorRole; visits: number; avgDurationSec: number }>;
  hourlyUsage: Array<{ hour: number; visits: number; avgDurationSec: number }>;
  deviceBreakdown: Array<{ deviceType: DeviceType; visits: number; sharePct: number }>;
  osBreakdown: Array<{ os: string; visits: number }>;
  browserBreakdown: Array<{ browser: string; visits: number }>;
  topPaths: Array<{ path: string; visits: number; avgDurationSec: number }>;
  recentLogs: VisitorLogRecord[];
}

const MAX_IN_MEMORY_LOGS = 2000;
const inMemoryVisitorLogs: VisitorLogRecord[] = [];
let schemaReady = false;

export function sanitizeVisitorRole(role: unknown): VisitorRole {
  if (role === 'admin' || role === 'seller' || role === 'visitor') {
    return role;
  }
  return 'guest';
}

export function sanitizeVisitorPath(rawPath: unknown): string {
  if (typeof rawPath !== 'string') return '/';
  const cleaned = rawPath
    .replace(/[\r\n\t\0]/g, '')
    .trim()
    .slice(0, 240);
  if (!cleaned) return '/';
  const withoutOrigin = cleaned.replace(/^https?:\/\/[^/]+/i, '');
  const normalized = withoutOrigin.startsWith('/') ? withoutOrigin : `/${withoutOrigin}`;
  return normalized.slice(0, 240);
}

export function sanitizeSessionId(rawId: unknown): string {
  if (typeof rawId === 'string') {
    const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (clean.length >= 8) return clean;
  }
  return `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function sanitizeReferrerHost(rawRef: unknown): string | null {
  if (typeof rawRef !== 'string') return null;
  const trimmed = rawRef.trim().slice(0, 240);
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.slice(0, 120) || null;
  } catch {
    return null;
  }
}

export function clampDurationSec(rawSeconds: unknown): number {
  const num = Number(rawSeconds);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(7200, Math.round(num));
}

export function clampViewportWidth(rawWidth: unknown): number | null {
  const num = Number(rawWidth);
  if (!Number.isFinite(num) || num < 200 || num > 10000) return null;
  return Math.round(num);
}

export function parseUserAgent(
  userAgent: string,
  viewportWidth?: number | null
): { deviceType: DeviceType; os: string; browser: string } {
  const ua = String(userAgent || '').slice(0, 500);
  const lower = ua.toLowerCase();

  let os = 'Other';
  if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  let deviceType: DeviceType = 'desktop';
  if (/ipad|tablet|playbook|silk/i.test(lower) || (/android/i.test(lower) && !/mobile/i.test(lower))) {
    deviceType = 'tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(lower)) {
    deviceType = 'mobile';
  } else if (viewportWidth != null && viewportWidth > 0 && viewportWidth < 640) {
    deviceType = 'mobile';
  } else if (viewportWidth != null && viewportWidth >= 640 && viewportWidth < 1024 && os === 'iOS') {
    deviceType = 'tablet';
  }

  return { deviceType, os, browser };
}

export function resolveUsageHour(timestampMs: number, timeZone = 'Asia/Tehran'): number {
  const safeTs = Number.isFinite(timestampMs) && timestampMs > 0 ? timestampMs : Date.now();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(safeTs));
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const parsed = Number.parseInt(hourStr || '', 10);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 23) {
      return parsed;
    }
  } catch {
    // fallback below
  }
  return new Date(safeTs).getUTCHours();
}

export async function ensureVisitorLogsTable(pool: Pool | null): Promise<void> {
  if (!pool || schemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.visitor_logs (
      id text PRIMARY KEY,
      session_id text NOT NULL,
      user_id text,
      user_display_name text,
      role text NOT NULL DEFAULT 'guest',
      device_type text NOT NULL DEFAULT 'desktop',
      os text NOT NULL DEFAULT 'Other',
      browser text NOT NULL DEFAULT 'Other',
      viewport_width integer,
      path text NOT NULL,
      product_id text,
      duration_sec integer NOT NULL DEFAULT 0,
      hour_of_day smallint NOT NULL DEFAULT 0,
      referrer_host text,
      created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
    );
    CREATE INDEX IF NOT EXISTS idx_visitor_logs_created_at ON public.visitor_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_visitor_logs_role_device ON public.visitor_logs(role, device_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_visitor_logs_hour ON public.visitor_logs(hour_of_day, created_at DESC);
  `);
  schemaReady = true;
}

export async function recordVisitorLog(
  pool: Pool | null,
  input: {
    visitId?: unknown;
    sessionId: unknown;
    userId?: string | null;
    userDisplayName?: string | null;
    role?: unknown;
    userAgent: string;
    viewportWidth?: unknown;
    path: unknown;
    productId?: unknown;
    durationSec?: unknown;
    referrer?: unknown;
    timestampMs?: number;
  }
): Promise<VisitorLogRecord> {
  const createdAt = Number.isFinite(input.timestampMs) && (input.timestampMs as number) > 0
    ? Number(input.timestampMs)
    : Date.now();
  const rawVisitId =
    typeof input.visitId === 'string'
      ? input.visitId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  const visitId = rawVisitId.length >= 8 ? rawVisitId : `vlog_${crypto.randomUUID()}`;
  const viewportWidth = clampViewportWidth(input.viewportWidth);
  const { deviceType, os, browser } = parseUserAgent(input.userAgent, viewportWidth);
  const entry: VisitorLogRecord = {
    id: visitId,
    sessionId: sanitizeSessionId(input.sessionId),
    userId: typeof input.userId === 'string' && input.userId.trim() ? input.userId.trim().slice(0, 128) : null,
    userDisplayName:
      typeof input.userDisplayName === 'string' && input.userDisplayName.trim()
        ? input.userDisplayName.trim().slice(0, 120)
        : null,
    role: sanitizeVisitorRole(input.role),
    deviceType,
    os,
    browser,
    viewportWidth,
    path: sanitizeVisitorPath(input.path),
    productId:
      typeof input.productId === 'string' && input.productId.trim()
        ? input.productId.trim().slice(0, 128)
        : null,
    durationSec: clampDurationSec(input.durationSec),
    hourOfDay: resolveUsageHour(createdAt),
    referrerHost: sanitizeReferrerHost(input.referrer),
    createdAt,
  };

  if (pool) {
    await ensureVisitorLogsTable(pool);
    await pool.query(
      `INSERT INTO public.visitor_logs (
        id, session_id, user_id, user_display_name, role, device_type, os, browser,
        viewport_width, path, product_id, duration_sec, hour_of_day, referrer_host, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      ON CONFLICT (id) DO UPDATE SET
        duration_sec = GREATEST(public.visitor_logs.duration_sec, EXCLUDED.duration_sec),
        user_id = COALESCE(EXCLUDED.user_id, public.visitor_logs.user_id),
        user_display_name = COALESCE(EXCLUDED.user_display_name, public.visitor_logs.user_display_name),
        role = CASE WHEN EXCLUDED.role <> 'guest' THEN EXCLUDED.role ELSE public.visitor_logs.role END`,
      [
        entry.id,
        entry.sessionId,
        entry.userId,
        entry.userDisplayName,
        entry.role,
        entry.deviceType,
        entry.os,
        entry.browser,
        entry.viewportWidth,
        entry.path,
        entry.productId,
        entry.durationSec,
        entry.hourOfDay,
        entry.referrerHost,
        entry.createdAt,
      ]
    );
  } else {
    const existingIdx = inMemoryVisitorLogs.findIndex((item) => item.id === entry.id);
    if (existingIdx >= 0) {
      const prev = inMemoryVisitorLogs[existingIdx];
      inMemoryVisitorLogs[existingIdx] = {
        ...prev,
        durationSec: Math.max(prev.durationSec, entry.durationSec),
        userId: entry.userId || prev.userId,
        userDisplayName: entry.userDisplayName || prev.userDisplayName,
        role: entry.role !== 'guest' ? entry.role : prev.role,
      };
    } else {
      inMemoryVisitorLogs.unshift(entry);
      if (inMemoryVisitorLogs.length > MAX_IN_MEMORY_LOGS) {
        inMemoryVisitorLogs.length = MAX_IN_MEMORY_LOGS;
      }
    }
  }

  return entry;
}

export function aggregateVisitorLogs(
  rows: VisitorLogRecord[],
  days: number,
  limit: number
): VisitorAnalyticsResponse {
  const totalVisits = rows.length;
  const uniqueSessions = new Set(rows.map((r) => r.sessionId)).size;
  const authenticatedVisits = rows.filter((r) => r.role !== 'guest').length;
  const guestVisits = totalVisits - authenticatedVisits;
  const totalDurationSec = rows.reduce((sum, r) => sum + (Number(r.durationSec) || 0), 0);
  const avgDurationSec = totalVisits > 0 ? Math.round(totalDurationSec / totalVisits) : 0;

  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    visits: 0,
    totalDuration: 0,
  }));

  const roleMap = new Map<VisitorRole, { visits: number; totalDuration: number }>();
  const deviceMap = new Map<DeviceType, number>([
    ['mobile', 0],
    ['tablet', 0],
    ['desktop', 0],
  ]);
  const osMap = new Map<string, number>();
  const browserMap = new Map<string, number>();
  const pathMap = new Map<string, { visits: number; totalDuration: number }>();

  for (const row of rows) {
    const dur = Number(row.durationSec) || 0;
    const hourIdx = Math.max(0, Math.min(23, Number(row.hourOfDay) || 0));
    hourBuckets[hourIdx].visits += 1;
    hourBuckets[hourIdx].totalDuration += dur;

    const rBucket = roleMap.get(row.role) || { visits: 0, totalDuration: 0 };
    rBucket.visits += 1;
    rBucket.totalDuration += dur;
    roleMap.set(row.role, rBucket);

    deviceMap.set(row.deviceType, (deviceMap.get(row.deviceType) || 0) + 1);
    osMap.set(row.os, (osMap.get(row.os) || 0) + 1);
    browserMap.set(row.browser, (browserMap.get(row.browser) || 0) + 1);

    const pBucket = pathMap.get(row.path) || { visits: 0, totalDuration: 0 };
    pBucket.visits += 1;
    pBucket.totalDuration += dur;
    pathMap.set(row.path, pBucket);
  }

  let peakHour: number | null = null;
  let peakVisits = 0;
  const hourlyUsage = hourBuckets.map((b) => {
    if (b.visits > peakVisits) {
      peakVisits = b.visits;
      peakHour = b.hour;
    }
    return {
      hour: b.hour,
      visits: b.visits,
      avgDurationSec: b.visits > 0 ? Math.round(b.totalDuration / b.visits) : 0,
    };
  });

  const roleOrder: VisitorRole[] = ['guest', 'visitor', 'seller', 'admin'];
  const roleBreakdown = roleOrder.map((role) => {
    const item = roleMap.get(role) || { visits: 0, totalDuration: 0 };
    return {
      role,
      visits: item.visits,
      avgDurationSec: item.visits > 0 ? Math.round(item.totalDuration / item.visits) : 0,
    };
  });

  const deviceBreakdown = (['mobile', 'tablet', 'desktop'] as DeviceType[]).map((deviceType) => {
    const visits = deviceMap.get(deviceType) || 0;
    return {
      deviceType,
      visits,
      sharePct: totalVisits > 0 ? Math.round((visits / totalVisits) * 100) : 0,
    };
  });

  const osBreakdown = Array.from(osMap.entries())
    .map(([os, visits]) => ({ os, visits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 8);

  const browserBreakdown = Array.from(browserMap.entries())
    .map(([browser, visits]) => ({ browser, visits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 8);

  const topPaths = Array.from(pathMap.entries())
    .map(([path, stats]) => ({
      path,
      visits: stats.visits,
      avgDurationSec: stats.visits > 0 ? Math.round(stats.totalDuration / stats.visits) : 0,
    }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 12);

  return {
    days,
    summary: {
      totalVisits,
      uniqueSessions,
      authenticatedVisits,
      guestVisits,
      avgDurationSec,
      totalDurationSec,
      peakHour,
    },
    roleBreakdown,
    hourlyUsage,
    deviceBreakdown,
    osBreakdown,
    browserBreakdown,
    topPaths,
    recentLogs: rows.slice(0, limit),
  };
}

export async function queryVisitorAnalytics(
  pool: Pool | null,
  filters?: {
    days?: unknown;
    role?: unknown;
    deviceType?: unknown;
    limit?: unknown;
  }
): Promise<VisitorAnalyticsResponse> {
  const daysRaw = Number(filters?.days);
  const days = Number.isFinite(daysRaw) && [1, 7, 30, 90].includes(daysRaw) ? daysRaw : 7;
  const limitRaw = Number(filters?.limit);
  const limit = Number.isFinite(limitRaw) ? Math.max(10, Math.min(200, Math.round(limitRaw))) : 80;
  const roleFilter =
    filters?.role === 'guest' || filters?.role === 'visitor' || filters?.role === 'seller' || filters?.role === 'admin'
      ? filters.role
      : 'all';
  const deviceFilter =
    filters?.deviceType === 'mobile' || filters?.deviceType === 'tablet' || filters?.deviceType === 'desktop'
      ? filters.deviceType
      : 'all';

  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;

  if (!pool) {
    const filtered = inMemoryVisitorLogs.filter((row) => {
      if (row.createdAt < cutoffMs) return false;
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (deviceFilter !== 'all' && row.deviceType !== deviceFilter) return false;
      return true;
    });
    return aggregateVisitorLogs(filtered, days, limit);
  }

  await ensureVisitorLogsTable(pool);

  const conditions: string[] = ['created_at >= $1'];
  const params: Array<string | number> = [cutoffMs];

  if (roleFilter !== 'all') {
    params.push(roleFilter);
    conditions.push(`role = $${params.length}`);
  }
  if (deviceFilter !== 'all') {
    params.push(deviceFilter);
    conditions.push(`device_type = $${params.length}`);
  }

  const sql = `
    SELECT id, session_id, user_id, user_display_name, role, device_type, os, browser,
           viewport_width, path, product_id, duration_sec, hour_of_day, referrer_host, created_at
    FROM public.visitor_logs
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC
    LIMIT 5000
  `;

  const result = await pool.query(sql, params);
  const rows: VisitorLogRecord[] = result.rows.map((r: any) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    userId: r.user_id ? String(r.user_id) : null,
    userDisplayName: r.user_display_name ? String(r.user_display_name) : null,
    role: sanitizeVisitorRole(r.role),
    deviceType:
      r.device_type === 'mobile' || r.device_type === 'tablet' ? r.device_type : 'desktop',
    os: String(r.os || 'Other'),
    browser: String(r.browser || 'Other'),
    viewportWidth: r.viewport_width != null ? Number(r.viewport_width) : null,
    path: String(r.path || '/'),
    productId: r.product_id ? String(r.product_id) : null,
    durationSec: Number(r.duration_sec || 0),
    hourOfDay: Number(r.hour_of_day || 0),
    referrerHost: r.referrer_host ? String(r.referrer_host) : null,
    createdAt: Number(r.created_at || 0),
  }));

  return aggregateVisitorLogs(rows, days, limit);
}

export function clearInMemoryVisitorLogsForTests(): void {
  inMemoryVisitorLogs.length = 0;
}
