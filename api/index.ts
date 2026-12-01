import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

let cachedApp: ((req: IncomingMessage, res: ServerResponse) => unknown) | null = null;

function loadApp() {
  if (cachedApp) return cachedApp;
  const require = createRequire(import.meta.url);
  const candidates = ['./_server.cjs', path.join(process.cwd(), 'api', '_server.cjs')];
  let lastError: unknown = null;

  for (const target of candidates) {
    try {
      const mod = require(target);
      cachedApp = mod.default || mod;
      console.log('[Vercel Entry] Loaded server bundle from:', target, {
        vercel: Boolean(process.env.VERCEL),
        localAuthMode: process.env.LOCAL_AUTH_MODE,
        hasDatabaseUrl: Boolean((process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '').trim()),
      });
      return cachedApp;
    } catch (err) {
      lastError = err;
    }
  }

  console.error('[Vercel Entry] Failed to load bundled server:', lastError);
  throw lastError;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = loadApp();
    return app(req, res);
  } catch (err: any) {
    console.error('[Vercel Entry] Request error:', {
      url: req.url,
      method: req.method,
      code: err?.code,
      message: err?.message,
      stack: err?.stack,
    });
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: `Vercel server error: ${err?.message || 'Unknown initialization error'}`,
          code: err?.code || 'VERCEL_HANDLER_ERROR',
        })
      );
    }
  }
}
