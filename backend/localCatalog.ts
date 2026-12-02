import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { resolveAppDataDir } from './securityHelpers';
import { logger } from './logger';
import {
  extractSupabaseObjectPathFromPublicUrl,
  getSupabaseStorageConfig,
  verifySupabaseGlbObjectSize,
} from './supabaseStorage';

const productFields = ['title_fa', 'title_en', 'description_fa', 'description_en', 'image_url', 'glb_file_url', 'glb_file_size_bytes', 'category', 'category_slug', 'collection_id', 'tags', 'color', 'material', 'price', 'width', 'height', 'stock_status', 'out_of_stock_at', 'renewal_deadline_at', 'has_nudity', 'discount_percent', 'discount_starts_at', 'discount_ends_at', 'discount_updated_at', 'unit_label_fa', 'unit_label_en', 'max_order_qty', 'size_variants'];
const collectionFields = ['name_fa', 'name_en', 'slug', 'description', 'sort_order', 'discount_percent', 'discount_starts_at', 'discount_ends_at', 'discount_updated_at'];
const SAFE_MEDIA_GLB_RE = /^\/media\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.glb)$/i;
const SAFE_PUBLIC_GLB_RE = /^\/models\/([a-zA-Z0-9._-]+\.glb)$/i;

async function resolveAuthoritativeGlbSizeBytes(glbUrl: string | null | undefined, clientSize?: number | null): Promise<number | null> {
  if (!glbUrl || typeof glbUrl !== 'string') return null;
  const trimmed = glbUrl.trim();
  const dataDir = resolveAppDataDir(true);
  const mediaMatch = trimmed.match(SAFE_MEDIA_GLB_RE);
  if (mediaMatch) {
    const uploadsRoot = path.resolve(dataDir, 'uploads');
    const resolved = path.resolve(uploadsRoot, mediaMatch[1], mediaMatch[2]);
    if (resolved.startsWith(uploadsRoot + path.sep)) {
      const stat = await fs.stat(resolved).catch(() => null);
      if (stat && stat.isFile()) return stat.size;
    }
    return null;
  }
  const publicMatch = trimmed.match(SAFE_PUBLIC_GLB_RE);
  if (publicMatch) {
    const modelsRoot = path.resolve(process.cwd(), 'public', 'models');
    const resolved = path.resolve(modelsRoot, publicMatch[1]);
    if (resolved.startsWith(modelsRoot + path.sep)) {
      const stat = await fs.stat(resolved).catch(() => null);
      if (stat && stat.isFile()) return stat.size;
    }
    return null;
  }
  if (/^https:\/\//i.test(trimmed)) {
    const supaCfg = getSupabaseStorageConfig();
    if (supaCfg.enabled && extractSupabaseObjectPathFromPublicUrl(trimmed, supaCfg.url, supaCfg.bucket)) {
      return await verifySupabaseGlbObjectSize(trimmed);
    }
    if (typeof clientSize === 'number' && Number.isSafeInteger(clientSize) && clientSize > 0 && clientSize <= 50 * 1024 * 1024) {
      return clientSize;
    }
  }
  return null;
}

const ARABIC_TO_PERSIAN_TITLE_CHARS: Record<string, string> = {
  'ي': 'ی',
  'ك': 'ک',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

function normalizeProductTitleKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[يك۰-۹٠-٩]/g, (ch) => ARABIC_TO_PERSIAN_TITLE_CHARS[ch] ?? ch)
    .toLowerCase();
}

function validDiscountFields(data: any): boolean {
  if ('discount_percent' in data && data.discount_percent !== null && (!Number.isSafeInteger(data.discount_percent) || data.discount_percent < 0 || data.discount_percent > 99)) return false;
  for (const key of ['discount_starts_at', 'discount_ends_at', 'discount_updated_at']) {
    if (key in data && data[key] !== null && (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)) return false;
  }
  if (data.discount_starts_at != null && data.discount_ends_at != null && Number(data.discount_ends_at) < Number(data.discount_starts_at)) return false;
  return true;
}

function normalizeIncomingDiscountFields(data: Record<string, any>) {
  const hasDiscountTouch = ['discount_percent', 'discount_starts_at', 'discount_ends_at'].some((k) => k in data);
  if (!hasDiscountTouch) return;
  if ('discount_percent' in data && (!data.discount_percent || Number(data.discount_percent) <= 0)) {
    data.discount_percent = null;
    data.discount_starts_at = null;
    data.discount_ends_at = null;
    data.discount_updated_at = null;
  } else if (data.discount_updated_at === undefined) {
    data.discount_updated_at = Date.now();
  }
}

function validProduct(data: any): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  for (const key of ['title_fa', 'title_en', 'description_fa', 'description_en', 'image_url', 'glb_file_url', 'category', 'category_slug', 'color', 'material']) {
    if (key in data && data[key] !== null && (typeof data[key] !== 'string' || data[key].length > 4000)) return false;
  }
  for (const key of ['title_fa', 'title_en', 'category', 'color', 'material']) if (key in data && (typeof data[key] !== 'string' || !data[key].trim())) return false;
  if ('image_url' in data && (!data.image_url || /^(data|blob):/i.test(data.image_url))) return false;
  if ('glb_file_url' in data && data.glb_file_url !== null) {
    if (typeof data.glb_file_url !== 'string' || /^(data|blob):/i.test(data.glb_file_url)) return false;
    const g = data.glb_file_url.trim();
    if (g && !SAFE_MEDIA_GLB_RE.test(g) && !SAFE_PUBLIC_GLB_RE.test(g) && !/^https:\/\//i.test(g)) return false;
  }
  if ('glb_file_size_bytes' in data && data.glb_file_size_bytes !== null && (!Number.isSafeInteger(data.glb_file_size_bytes) || data.glb_file_size_bytes < 0 || data.glb_file_size_bytes > 100 * 1024 * 1024)) return false;
  if ('price' in data && data.price !== null && (!Number.isSafeInteger(data.price) || data.price < 0)) return false;
  if ('tags' in data && (!Array.isArray(data.tags) || data.tags.length > 100 || data.tags.some((tag: unknown) => typeof tag !== 'string' || tag.length > 100))) return false;
  if ('stock_status' in data && !['in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent'].includes(data.stock_status)) return false;
  if ('collection_id' in data && data.collection_id !== null && (typeof data.collection_id !== 'string' || data.collection_id.length > 120)) return false;
  for (const key of ['width', 'height', 'out_of_stock_at', 'renewal_deadline_at']) if (key in data && data[key] !== null && (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)) return false;
  if ('has_nudity' in data && typeof data.has_nudity !== 'boolean') return false;
  if ('unit_label_fa' in data && data.unit_label_fa !== null && (typeof data.unit_label_fa !== 'string' || data.unit_label_fa.length > 60)) return false;
  if ('unit_label_en' in data && data.unit_label_en !== null && (typeof data.unit_label_en !== 'string' || data.unit_label_en.length > 60)) return false;
  if ('max_order_qty' in data && data.max_order_qty !== null && (!Number.isSafeInteger(data.max_order_qty) || data.max_order_qty < 1 || data.max_order_qty > 999)) return false;
  if ('size_variants' in data) {
    if (!Array.isArray(data.size_variants) || data.size_variants.length > 50) return false;
    for (const v of data.size_variants) {
      if (
        !v ||
        typeof v !== 'object' ||
        typeof v.id !== 'string' || !v.id.trim() || v.id.length > 100 ||
        typeof v.label !== 'string' || !v.label.trim() || v.label.length > 120 ||
        typeof v.widthCm !== 'number' || !Number.isFinite(v.widthCm) || v.widthCm <= 0 || v.widthCm > 10000 ||
        typeof v.heightCm !== 'number' || !Number.isFinite(v.heightCm) || v.heightCm <= 0 || v.heightCm > 10000 ||
        typeof v.price !== 'number' || !Number.isSafeInteger(v.price) || v.price < 0
      ) {
        return false;
      }
    }
  }
  if (!validDiscountFields(data)) return false;
  return Object.keys(data).every(key => productFields.includes(key));
}

function validCollection(data: any): boolean {
  return data && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).every(key => collectionFields.includes(key)) &&
    ['name_fa', 'name_en', 'slug', 'description'].every(key => !(key in data) || (typeof data[key] === 'string' && data[key].length <= 1000)) &&
    (!('sort_order' in data) || Number.isSafeInteger(data.sort_order)) &&
    validDiscountFields(data);
}

async function checkCollection(client: PoolClient, collectionId: unknown, sellerId: string) {
  if (!collectionId) return true;
  return Boolean((await client.query('SELECT 1 FROM public.store_collections WHERE id = $1 AND seller_id = $2', [collectionId, sellerId])).rowCount);
}

async function checkCategory(client: PoolClient, slug: string, base: string) {
  const result = await client.query('SELECT base_type, is_active FROM public.categories WHERE slug = $1', [slug]);
  if (result.rowCount) return result.rows[0].is_active && result.rows[0].base_type === base;
  return ['rug', 'table-rug', 'sculpture'].includes(slug) && slug === base;
}

function categoryAllowed(profile: any, slug: string) {
  const configured = profile.custom_menu_config?.productCategoryAccess;
  if (Array.isArray(configured)) return configured.includes(slug);
  return !profile.allowed_categories?.length || profile.allowed_categories.includes(slug);
}

export function localCatalogRouter(pool: Pool) {
  const router = express.Router();
  router.get('/sellers', async (_req, res) => {
    try {
      const result = await pool.query("SELECT uid, display_name, display_name_en, role, allow_direct_chat, company_logo, company_slogan, company_description, location, COALESCE(store_sort_order, 1000) AS store_sort_order, created_at FROM public.users WHERE role = 'seller' AND NOT is_suspended ORDER BY COALESCE(store_sort_order, 1000) ASC, created_at ASC");
      return res.json({ sellers: result.rows });
    } catch (err) {
      logger.error('catalog.sellers_failed', 'Failed to load sellers list', err);
      return res.status(503).json({ error: 'Seller service unavailable.' });
    }
  });
  router.get('/collections', async (_req, res) => {
    try {
      return res.json({ collections: (await pool.query('SELECT * FROM public.store_collections ORDER BY sort_order, id')).rows });
    } catch (err) {
      logger.error('catalog.collections_failed', 'Failed to load collections list', err);
      return res.status(503).json({ error: 'Collection service unavailable.' });
    }
  });
  router.use(async (req, res, next) => {
    try {
      const user = await resolveLocalSession(pool, localSessionToken(req));
      if (!user) return res.status(401).json({ error: 'Authentication required.' });
      if (user.role !== 'admin' && user.role !== 'seller') return res.status(403).json({ error: 'Seller or administrator required.' });
      res.locals.actor = user;
      next();
    } catch (err) {
      logger.error('catalog.auth_failed', 'Failed to verify catalog actor session', err);
      return res.status(503).json({ error: 'Authentication service unavailable.' });
    }
  });
  router.post('/collections', async (req, res) => {
    const actor = res.locals.actor;
    const { sellerId, ...data } = req.body || {};
    if (!validCollection(data) || !data.name_fa?.trim() || !data.slug?.trim()) return res.status(400).json({ error: 'Invalid collection.' });
    normalizeIncomingDiscountFields(data);
    const owner = actor.role === 'admin' && typeof sellerId === 'string' && sellerId !== 'system-preset' ? sellerId : actor.uid;
    const client = await pool.connect().catch((err) => {
      logger.error('catalog.db_connect_failed', 'Failed to acquire PostgreSQL connection for collection create', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const user = await client.query("SELECT uid, role, max_collections FROM public.users WHERE uid = $1 FOR UPDATE", [owner]);
      if (!user.rowCount || !['seller', 'admin'].includes(user.rows[0].role)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid collection owner.' }); }
      const count = await client.query('SELECT count(*)::int AS count FROM public.store_collections WHERE seller_id = $1', [owner]);
      if (actor.role !== 'admin' && count.rows[0].count >= user.rows[0].max_collections) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Collection limit reached.' }); }
      const result = await client.query(
        'INSERT INTO public.store_collections (id, seller_id, name_fa, name_en, slug, description, sort_order, discount_percent, discount_starts_at, discount_ends_at, discount_updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
        [crypto.randomUUID(), owner, data.name_fa, data.name_en || '', data.slug, data.description || '', data.sort_order ?? 0, data.discount_percent ?? null, data.discount_starts_at ?? null, data.discount_ends_at ?? null, data.discount_updated_at ?? null]
      );
      await client.query('COMMIT');
      return res.status(201).json({ collection: result.rows[0] });
    } catch (error: any) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('catalog.rollback_failed', 'Collection rollback failed', rbErr));
      if (error?.code === '23505') {
        logger.warn('catalog.collection_conflict', 'Collection slug conflict', error);
        return res.status(409).json({ error: 'Collection could not be saved.' });
      }
      logger.error('catalog.collection_create_failed', 'Failed to create collection', error);
      return res.status(503).json({ error: 'Collection could not be saved.' });
    }
    finally { client.release(); }
  });
  router.put('/collections/:id', async (req, res) => {
    const data = req.body ? { ...req.body } : {};
    if (!validCollection(data) || !Object.keys(data).length || ('name_fa' in data && !data.name_fa.trim())) return res.status(400).json({ error: 'Invalid collection.' });
    normalizeIncomingDiscountFields(data);
    const keys = Object.keys(data);
    try {
      const result = await pool.query(`UPDATE public.store_collections SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE id = $${keys.length + 1} AND ($${keys.length + 2} = 'admin' OR seller_id = $${keys.length + 3}) RETURNING *`, [...keys.map(key => data[key]), req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) return res.status(404).json({ error: 'Collection unavailable.' });
      return res.json({ collection: result.rows[0] });
    } catch (error: any) {
      if (error?.code === '23505') {
        logger.warn('catalog.collection_conflict', 'Collection update conflict', error, { collectionId: req.params.id });
        return res.status(409).json({ error: 'Collection could not be updated.' });
      }
      logger.error('catalog.collection_update_failed', 'Failed to update collection', error, { collectionId: req.params.id });
      return res.status(503).json({ error: 'Collection could not be updated.' });
    }
  });
  router.delete('/collections/:id', async (req, res) => {
    const client = await pool.connect().catch((err) => {
      logger.error('catalog.db_connect_failed', 'Failed to acquire PostgreSQL connection for collection delete', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const result = await client.query("DELETE FROM public.store_collections WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) RETURNING id", [req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Collection unavailable.' }); }
      await client.query('UPDATE public.products SET collection_id = NULL WHERE collection_id = $1', [req.params.id]);
      await client.query('COMMIT');
      return res.json({ ok: true });
    } catch (err) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('catalog.rollback_failed', 'Collection delete rollback failed', rbErr));
      logger.error('catalog.collection_delete_failed', 'Failed to delete collection', err, { collectionId: req.params.id });
      return res.status(503).json({ error: 'Collection could not be deleted.' });
    }
    finally { client.release(); }
  });
  router.post('/products', async (req, res) => {
    const actor = res.locals.actor;
    const { sellerId, ...data } = req.body || {};
    if (!validProduct(data) || !data.title_fa?.trim() || !data.title_en?.trim() || !data.image_url || !data.category || !data.color || !data.material) return res.status(400).json({ error: 'Invalid product.' });
    data.title_fa = data.title_fa.trim();
    data.title_en = data.title_en.trim();
    normalizeIncomingDiscountFields(data);
    const owner = actor.role === 'admin' && typeof sellerId === 'string' && sellerId !== 'system-preset' ? sellerId : actor.uid;
    const client = await pool.connect().catch((err) => {
      logger.error('catalog.db_connect_failed', 'Failed to acquire PostgreSQL connection for product create', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const user = await client.query('SELECT * FROM public.users WHERE uid = $1 FOR UPDATE', [owner]);
      if (!user.rowCount || !['seller', 'admin'].includes(user.rows[0].role)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid product owner.' }); }
      const profile = user.rows[0];
      const isSculpture = data.category === 'sculpture';
      if (isSculpture) {
        if (!data.glb_file_url || !String(data.glb_file_url).trim()) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'برای ثبت مجسمه واقعیت افزوده، فایل استاندارد GLB الزامی است.' });
        }
        const computedBytes = await resolveAuthoritativeGlbSizeBytes(data.glb_file_url, data.glb_file_size_bytes);
        if (computedBytes == null) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'فایل GLB انتخابی یافت نشد یا معتبر نیست.' });
        }
        data.glb_file_size_bytes = computedBytes;
      } else {
        data.glb_file_url = null;
        data.glb_file_size_bytes = null;
      }
      if (actor.role === 'seller') {
        if (profile.membership_expires_at && Number(profile.membership_expires_at) < Date.now()) {
          await client.query('ROLLBACK');
          return res.status(403).json({ error: 'اعتبار عضویت گالری شما به پایان رسیده است.' });
        }
        if (data.image_url.startsWith('/media/') && !data.image_url.startsWith(`/media/${actor.uid}/`)) {
          await client.query('ROLLBACK');
          return res.status(403).json({ error: 'مسیر فایل تصویر با حساب شما مطابقت ندارد.' });
        }
        if (data.glb_file_url && String(data.glb_file_url).startsWith('/media/') && !String(data.glb_file_url).startsWith(`/media/${actor.uid}/`)) {
          await client.query('ROLLBACK');
          return res.status(403).json({ error: 'مسیر فایل GLB با حساب شما مطابقت ندارد.' });
        }
        if (isSculpture) {
          const limit = Number(profile.sculpture_ar_limit || 0);
          if (!profile.sculpture_ar_enabled || limit <= 0) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: 'قابلیت آپلود مجسمه واقعیت افزوده (GLB) برای حساب شما فعال نشده است.' });
          }
          const sculptureCountRes = await client.query("SELECT count(*)::int AS count FROM public.products WHERE seller_id = $1 AND category = 'sculpture'", [owner]);
          if (sculptureCountRes.rows[0].count >= limit) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `سقف مجاز ثبت مجسمه سه‌بعدی شما (${limit} اثر) تکمیل شده است.` });
          }
        } else {
          if (!categoryAllowed(profile, data.category_slug || data.category)) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: 'دسترسی ثبت اثر در این دسته‌بندی برای گالری شما فعال نیست.' });
          }
          const regularCountRes = await client.query("SELECT count(*)::int AS count FROM public.products WHERE seller_id = $1 AND category <> 'sculpture'", [owner]);
          if (regularCountRes.rows[0].count >= profile.upload_limit) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `سقف مجاز ثبت آثار گالری شما (${profile.upload_limit} اثر) تکمیل شده است.` });
          }
        }
      }
      const nextFaKey = normalizeProductTitleKey(data.title_fa);
      const nextEnKey = normalizeProductTitleKey(data.title_en);
      const storeTitles = await client.query('SELECT * FROM public.products WHERE seller_id = $1', [owner]);
      const idempotentRetry = storeTitles.rows.find(
        (row) =>
          row.image_url === data.image_url &&
          normalizeProductTitleKey(row.title_fa) === nextFaKey &&
          normalizeProductTitleKey(row.title_en) === nextEnKey
      );
      if (idempotentRetry) {
        await client.query('COMMIT');
        return res.status(200).json({ product: idempotentRetry });
      }
      const duplicateRow = storeTitles.rows.find(
        (row) => normalizeProductTitleKey(row.title_fa) === nextFaKey || normalizeProductTitleKey(row.title_en) === nextEnKey
      );
      if (duplicateRow) {
        await client.query('ROLLBACK');
        const dupField = normalizeProductTitleKey(duplicateRow.title_fa) === nextFaKey ? 'فارسی' : 'انگلیسی';
        return res.status(409).json({
          error: `محصولی با این نام ${dupField} در این فروشگاه قبلاً ثبت شده است. لطفاً نام دیگری انتخاب کنید.`,
        });
      }
      if (!await checkCategory(client, data.category_slug || data.category, data.category)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid category.' }); }
      if (!await checkCollection(client, data.collection_id, owner)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid collection owner.' }); }
      const keys = Object.keys(data);
      const serializedValues = keys.map(key => (key === 'size_variants' ? JSON.stringify(data[key] ?? []) : data[key]));
      const result = await client.query(`INSERT INTO public.products (id, seller_id, seller_name, seller_name_en, approved, ${keys.join(', ')}) VALUES ($1,$2,$3,$4,$5,${keys.map((_, index) => `$${index + 6}`).join(', ')}) RETURNING *`, [crypto.randomUUID(), owner, profile.display_name, profile.display_name_en, actor.role === 'admin', ...serializedValues]);
      await client.query('COMMIT');
      return res.status(201).json({ product: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('catalog.rollback_failed', 'Product create rollback failed', rbErr));
      logger.error('catalog.product_create_failed', 'Failed to create product', err);
      return res.status(503).json({ error: 'Product could not be saved.' });
    }
    finally { client.release(); }
  });
  router.put('/products/:id', async (req, res) => {
    const actor = res.locals.actor;
    const { approved, ...data } = req.body || {};
    if (!validProduct(data) || (!Object.keys(data).length && approved === undefined) || (approved !== undefined && (actor.role !== 'admin' || typeof approved !== 'boolean'))) return res.status(400).json({ error: 'Invalid product update.' });
    if ('title_fa' in data && typeof data.title_fa === 'string') data.title_fa = data.title_fa.trim();
    if ('title_en' in data && typeof data.title_en === 'string') data.title_en = data.title_en.trim();
    normalizeIncomingDiscountFields(data);
    const client = await pool.connect().catch((err) => {
      logger.error('catalog.db_connect_failed', 'Failed to acquire PostgreSQL connection for product update', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const result = await client.query("SELECT * FROM public.products WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) FOR UPDATE", [req.params.id, actor.role, actor.uid]);
      if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Product unavailable.' }); }
      const product = result.rows[0];
      if ('title_fa' in data || 'title_en' in data) {
        await client.query('SELECT 1 FROM public.users WHERE uid = $1 FOR UPDATE', [product.seller_id]);
        const nextFaKey = normalizeProductTitleKey('title_fa' in data ? data.title_fa : product.title_fa);
        const nextEnKey = normalizeProductTitleKey('title_en' in data ? data.title_en : product.title_en);
        const storeTitles = await client.query('SELECT id, title_fa, title_en FROM public.products WHERE seller_id = $1 AND id <> $2', [product.seller_id, req.params.id]);
        const duplicateRow = storeTitles.rows.find(
          (row) => (nextFaKey && normalizeProductTitleKey(row.title_fa) === nextFaKey) || (nextEnKey && normalizeProductTitleKey(row.title_en) === nextEnKey)
        );
        if (duplicateRow) {
          await client.query('ROLLBACK');
          const dupField = nextFaKey && normalizeProductTitleKey(duplicateRow.title_fa) === nextFaKey ? 'فارسی' : 'انگلیسی';
          return res.status(409).json({
            error: `محصول دیگری با این نام ${dupField} در این فروشگاه وجود دارد. لطفاً نام دیگری انتخاب کنید.`,
          });
        }
      }
      const category = data.category ?? product.category;
      const categorySlug = data.category_slug ?? product.category_slug ?? category;
      if (('category' in data || 'category_slug' in data) && !await checkCategory(client, categorySlug, category)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid category.' }); }
      const nextIsSculpture = category === 'sculpture';
      if (nextIsSculpture) {
        const nextGlbUrl = 'glb_file_url' in data ? data.glb_file_url : product.glb_file_url;
        if (!nextGlbUrl || !String(nextGlbUrl).trim()) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'برای اثر مجسمه، وجود فایل سه‌بعدی GLB الزامی است.' });
        }
        if ('glb_file_url' in data) {
          const computedBytes = await resolveAuthoritativeGlbSizeBytes(nextGlbUrl, data.glb_file_size_bytes);
          if (computedBytes == null) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'فایل GLB انتخابی یافت نشد یا معتبر نیست.' });
          }
          data.glb_file_size_bytes = computedBytes;
        }
      } else if ('category' in data) {
        data.glb_file_url = null;
        data.glb_file_size_bytes = null;
      }
      if (data.stock_status === 'in_stock' && product.stock_status !== 'in_stock' && (!('price' in data) || data.price === null)) {
        const catRes = await client.query('SELECT price_inquiry_only FROM public.categories WHERE slug = $1', [categorySlug]);
        const isPriceInquiryCategory = Boolean(catRes.rows[0]?.price_inquiry_only);
        if (!isPriceInquiryCategory) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'A confirmed price is required.' });
        }
      }
      if (actor.role === 'seller') {
        const owner = await client.query('SELECT allowed_categories, custom_menu_config, membership_expires_at, upload_limit, sculpture_ar_enabled, sculpture_ar_limit FROM public.users WHERE uid = $1', [actor.uid]);
        const ownerRow = owner.rows[0];
        if ((ownerRow.membership_expires_at && Number(ownerRow.membership_expires_at) < Date.now()) || (!nextIsSculpture && ('category' in data || 'category_slug' in data) && !categoryAllowed(ownerRow, categorySlug)) || (product.approved && data.image_url && data.image_url !== product.image_url) || (product.approved && data.glb_file_url && data.glb_file_url !== product.glb_file_url) || (data.image_url?.startsWith('/media/') && !data.image_url.startsWith(`/media/${actor.uid}/`)) || (data.glb_file_url && String(data.glb_file_url).startsWith('/media/') && !String(data.glb_file_url).startsWith(`/media/${actor.uid}/`))) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Product update is not permitted.' }); }
        if (nextIsSculpture && product.category !== 'sculpture') {
          const limit = Number(ownerRow.sculpture_ar_limit || 0);
          if (!ownerRow.sculpture_ar_enabled || limit <= 0) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: 'قابلیت آپلود مجسمه واقعیت افزوده (GLB) برای حساب شما فعال نیست.' });
          }
          const sculptureCountRes = await client.query("SELECT count(*)::int AS count FROM public.products WHERE seller_id = $1 AND category = 'sculpture' AND id <> $2", [actor.uid, req.params.id]);
          if (sculptureCountRes.rows[0].count >= limit) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `سقف مجاز ثبت مجسمه سه‌بعدی شما (${limit} اثر) تکمیل شده است.` });
          }
        } else if (!nextIsSculpture && product.category === 'sculpture') {
          const regularLimit = Number(ownerRow.upload_limit ?? 10);
          const regularCountRes = await client.query("SELECT count(*)::int AS count FROM public.products WHERE seller_id = $1 AND category <> 'sculpture' AND id <> $2", [actor.uid, req.params.id]);
          if (regularCountRes.rows[0].count >= regularLimit) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `سقف مجاز ثبت آثار عادی شما (${regularLimit} اثر) تکمیل شده است.` });
          }
        }
      }
      if ('collection_id' in data && !await checkCollection(client, data.collection_id, product.seller_id)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid collection owner.' }); }
      if (approved !== undefined) data.approved = approved;
      const keys = Object.keys(data);
      const serializedValues = keys.map(key => (key === 'size_variants' ? JSON.stringify(data[key] ?? []) : data[key]));
      const updated = await client.query(`UPDATE public.products SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE id = $${keys.length + 1} RETURNING *`, [...serializedValues, req.params.id]);
      await client.query('COMMIT');
      return res.json({ product: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch((rbErr) => logger.warn('catalog.rollback_failed', 'Product update rollback failed', rbErr));
      logger.error('catalog.product_update_failed', 'Failed to update product', err, { productId: req.params.id });
      return res.status(503).json({ error: 'Product could not be updated.' });
    }
    finally { client.release(); }
  });
  router.delete('/products/:id', async (req, res) => {
    try {
      const result = await pool.query("DELETE FROM public.products WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) RETURNING id", [req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) return res.status(404).json({ error: 'Product unavailable.' });
      return res.json({ ok: true });
    } catch (err) {
      logger.error('catalog.product_delete_failed', 'Failed to delete product', err, { productId: req.params.id });
      return res.status(503).json({ error: 'Product could not be deleted.' });
    }
  });
  return router;
}
