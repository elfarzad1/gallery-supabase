import type express from 'express';
import type pg from 'pg';
import {
  mergeSiteSettings,
  sanitizeSafeAssetUrl,
  sanitizeSiteSettings,
} from '../src/utils/siteSettings';
import { logger } from './logger';

interface AuthAdminContext {
  authUser: {
    uid: string;
    displayName?: string;
    role?: string;
  };
}

interface RegisterSiteSettingsRoutesDeps {
  localPool: pg.Pool | null;
  requireAdmin: (req: express.Request, res: express.Response) => Promise<AuthAdminContext | null>;
  appendServerLog: (
    entry: {
      level: 'info' | 'warn' | 'error';
      category: 'auth' | 'catalog' | 'admin' | 'chat' | 'storage' | 'order' | 'review' | 'system';
      action: string;
      message: string;
      actorId?: string;
      actorName?: string;
      actorRole?: string;
      targetId?: string;
      targetType?: string;
    },
    req?: express.Request
  ) => void;
}

export function registerSiteSettingsRoutes(
  app: express.Express,
  { localPool, requireAdmin, appendServerLog }: RegisterSiteSettingsRoutesDeps
): void {
  app.get('/api/site-settings', async (_req, res) => {
    try {
      if (!localPool) throw new Error('Database unavailable');
      const result = await localPool.query(
        "SELECT settings, updated_at FROM public.site_settings WHERE id = 'default' LIMIT 1"
      );
      const row = result.rows[0];
      const settings = mergeSiteSettings(
        row ? { ...(row.settings || {}), updatedAt: Number(row.updated_at || Date.now()) } : undefined
      );
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      return res.json({ settings });
    } catch (err) {
      logger.error('site_settings.get_failed', 'Failed loading site settings', err);
      return res.status(503).json({ error: 'Site settings unavailable.' });
    }
  });

  app.put('/api/site-settings', async (req, res) => {
    const adminCtx = await requireAdmin(req, res);
    if (!adminCtx) return;
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid site settings payload.' });
    }
    const rawLogo = body?.brand?.logoUrl;
    if (typeof rawLogo === 'string' && rawLogo.trim() && !sanitizeSafeAssetUrl(rawLogo)) {
      return res
        .status(400)
        .json({ error: 'آدرس لوگو نامعتبر است. فقط تصویر آپلودشده یا لینک HTTPS مجاز است.' });
    }
    const now = Date.now();
    const sanitized = { ...sanitizeSiteSettings(body), updatedAt: now };
    try {
      if (!localPool) throw new Error('Database unavailable');
      await localPool.query(
        `INSERT INTO public.site_settings (id, settings, updated_by, updated_at)
         VALUES ('default', $1::jsonb, $2, $3)
         ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
        [JSON.stringify(sanitized), adminCtx.authUser.uid, now]
      );
      appendServerLog(
        {
          level: 'info',
          category: 'admin',
          action: 'SITE_SETTINGS_UPDATED',
          message: 'بروزرسانی لوگو، برندینگ و محتوای صفحات ثابت گالری توسط مدیر کل',
          actorId: adminCtx.authUser.uid,
          actorName: adminCtx.authUser.displayName,
          actorRole: adminCtx.authUser.role,
          targetId: 'default',
          targetType: 'site_settings',
        },
        req
      );
      return res.json({ settings: sanitized });
    } catch (err) {
      logger.error('site_settings.save_failed', 'Failed saving site settings', err);
      return res.status(503).json({ error: 'Site settings could not be saved.' });
    }
  });

  app.post('/api/site-settings/reset', async (req, res) => {
    const adminCtx = await requireAdmin(req, res);
    if (!adminCtx) return;
    const now = Date.now();
    try {
      if (!localPool) throw new Error('Database unavailable');
      await localPool.query(
        `INSERT INTO public.site_settings (id, settings, updated_by, updated_at)
         VALUES ('default', '{}'::jsonb, $1, $2)
         ON CONFLICT (id) DO UPDATE SET settings = '{}'::jsonb, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
        [adminCtx.authUser.uid, now]
      );
      appendServerLog(
        {
          level: 'warn',
          category: 'admin',
          action: 'SITE_SETTINGS_RESET',
          message: 'بازگردانی لوگو و صفحات ثابت گالری به حالت پیش‌فرض',
          actorId: adminCtx.authUser.uid,
          actorName: adminCtx.authUser.displayName,
          actorRole: adminCtx.authUser.role,
          targetId: 'default',
          targetType: 'site_settings',
        },
        req
      );
      return res.json({ settings: { ...mergeSiteSettings(null), updatedAt: now } });
    } catch (err) {
      logger.error('site_settings.reset_failed', 'Failed resetting site settings', err);
      return res.status(503).json({ error: 'Site settings could not be reset.' });
    }
  });
}
