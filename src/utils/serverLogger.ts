import { getAuthHeaders } from './authHeaders';

export type ServerLogLevel = 'info' | 'warn' | 'error';

export type ServerLogCategory =
  | 'auth'
  | 'catalog'
  | 'admin'
  | 'chat'
  | 'storage'
  | 'order'
  | 'review'
  | 'system';

export interface ServerLogEntry {
  id: string;
  createdAt: number;
  isoTimestamp: string;
  level: ServerLogLevel;
  category: ServerLogCategory;
  action: string;
  message: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  targetId?: string;
  targetType?: string;
  durationMs?: number;
  ip?: string;
  metadata?: Record<string, any>;
}

export interface LogServerEventInput {
  level?: ServerLogLevel;
  category: ServerLogCategory;
  action: string;
  message: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  targetId?: string;
  targetType?: string;
  durationMs?: number;
  metadata?: Record<string, any>;
}

/**
 * Non-blocking audit event dispatch to Express server (/api/logs).
 * Never throws or blocks UX even if network is offline.
 */
export function logServerEvent(input: LogServerEventInput): void {
  if (typeof window === 'undefined') return;
  try {
    getAuthHeaders({ 'Content-Type': 'application/json' })
      .then((headers) => {
        if (input.category === 'admin' && !headers.Authorization) {
          return;
        }
        return fetch('/api/logs', {
          method: 'POST',
          headers,
          keepalive: true,
          body: JSON.stringify({
            level: input.level || 'info',
            category: input.category,
            action: input.action,
            message: input.message,
            actorId: input.actorId,
            actorName: input.actorName,
            actorRole: input.actorRole,
            targetId: input.targetId,
            targetType: input.targetType,
            durationMs: input.durationMs,
            metadata: input.metadata,
          }),
        });
      })
      .catch(() => {
        // keep silent when offline
      });
  } catch {
    // ignore
  }
}

export async function fetchServerLogs(params?: {
  category?: string;
  level?: string;
  search?: string;
  limit?: number;
}): Promise<{ logs: ServerLogEntry[]; total: number }> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.level && params.level !== 'all') qs.set('level', params.level);
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));

  const headers = await getAuthHeaders();
  const res = await fetch(`/api/logs?${qs.toString()}`, { headers });
  if (!res.ok) throw new Error('خطا در دریافت لاگ‌های سرور');
  const data = await res.json();
  return {
    logs: Array.isArray(data.logs) ? data.logs : [],
    total: Number(data.total || 0),
  };
}

export async function clearServerLogs(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/logs', { method: 'DELETE', headers });
  if (!res.ok) throw new Error('خطا در پاکسازی لاگ‌های سرور');
}
