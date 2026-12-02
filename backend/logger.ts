import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import net from 'node:net';
import type express from 'express';

export interface RequestLogContext {
  requestId: string;
  method?: string;
  path?: string;
}

const requestContextStore = new AsyncLocalStorage<RequestLogContext>();
const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9_.-]{8,64}$/;
const SENSITIVE_KEY_RE = /(pass|secret|token|cookie|authorization|apikey|api_key|credential|session|code_hash|codeHash)/i;

export function getCurrentRequestContext(): RequestLogContext | undefined {
  return requestContextStore.getStore();
}

export function getCurrentRequestId(): string | undefined {
  return requestContextStore.getStore()?.requestId;
}

export function anonymizeIp(rawIp?: string | null): string | undefined {
  if (!rawIp || typeof rawIp !== 'string') return undefined;
  let ip = rawIp.trim();
  if (!ip || ip === 'unknown') return undefined;
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (net.isIPv4(ip)) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  }
  if (net.isIPv6(ip)) {
    if (ip === '::1') return '::1/128';
    const hextets = ip.split(':').filter((part) => part.length > 0);
    return `${hextets.slice(0, 3).join(':')}::/48`;
  }
  return undefined;
}

export function redactSensitiveValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 4) return '[Truncated]';

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSensitiveValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function serializeLogError(err: unknown): Record<string, unknown> | undefined {
  if (!err) return undefined;
  if (err instanceof Error) {
    const pgErr = err as Error & {
      code?: unknown;
      constraint?: unknown;
      detail?: unknown;
      table?: unknown;
      statusCode?: unknown;
    };
    return {
      name: err.name || 'Error',
      message: err.message.slice(0, 400),
      ...(pgErr.code ? { code: String(pgErr.code) } : {}),
      ...(pgErr.constraint ? { constraint: String(pgErr.constraint) } : {}),
      ...(pgErr.table ? { table: String(pgErr.table) } : {}),
      ...(pgErr.statusCode ? { statusCode: Number(pgErr.statusCode) } : {}),
      ...(process.env.NODE_ENV !== 'production' && err.stack
        ? { stack: err.stack.split('\n').slice(0, 5).join(' | ') }
        : {}),
    };
  }
  if (typeof err === 'object') {
    return redactSensitiveValue(err) as Record<string, unknown>;
  }
  return { message: String(err).slice(0, 400) };
}

type LogLevel = 'info' | 'warn' | 'error';

function emitStructuredLog(
  level: LogLevel,
  event: string,
  message: string,
  errOrMeta?: unknown,
  extraMeta?: Record<string, unknown>
): void {
  let errPayload: Record<string, unknown> | undefined;
  let metaPayload: Record<string, unknown> | undefined = extraMeta;

  if (errOrMeta instanceof Error) {
    errPayload = serializeLogError(errOrMeta);
  } else if (errOrMeta && typeof errOrMeta === 'object' && !Array.isArray(errOrMeta)) {
    const obj = errOrMeta as Record<string, unknown>;
    if ('code' in obj || 'constraint' in obj || 'stack' in obj || 'message' in obj) {
      errPayload = serializeLogError(obj);
    } else if (!extraMeta) {
      metaPayload = obj;
    } else {
      metaPayload = { ...obj, ...extraMeta };
    }
  } else if (errOrMeta !== undefined) {
    errPayload = serializeLogError(errOrMeta);
  }

  const ctx = requestContextStore.getStore();
  const payload: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(ctx?.requestId ? { requestId: ctx.requestId } : {}),
    ...(ctx?.method ? { method: ctx.method } : {}),
    ...(ctx?.path ? { path: ctx.path } : {}),
    message,
    ...(errPayload ? { error: errPayload } : {}),
    ...(metaPayload ? { meta: redactSensitiveValue(metaPayload) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info(event: string, message: string, meta?: Record<string, unknown>): void {
    emitStructuredLog('info', event, message, undefined, meta);
  },
  warn(event: string, message: string, errOrMeta?: unknown, meta?: Record<string, unknown>): void {
    emitStructuredLog('warn', event, message, errOrMeta, meta);
  },
  error(event: string, message: string, errOrMeta?: unknown, meta?: Record<string, unknown>): void {
    emitStructuredLog('error', event, message, errOrMeta, meta);
  },
};

export function requestContextMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = SAFE_REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
  const startMs = Date.now();

  (req as express.Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - startMs;
    const status = res.statusCode;
    if (status >= 500) {
      logger.error('http.response', `Request failed with HTTP ${status}`, undefined, {
        status,
        durationMs,
        path: req.originalUrl || req.path,
      });
    } else if (durationMs >= 2000) {
      logger.warn('http.slow_request', `Slow request completed in ${durationMs}ms`, undefined, {
        status,
        durationMs,
        path: req.originalUrl || req.path,
      });
    }
  });

  requestContextStore.run({ requestId, method: req.method, path: req.path }, () => {
    next();
  });
}
