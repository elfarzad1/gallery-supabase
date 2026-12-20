import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logger } from './logger';
import { isUnsafeSvgImage } from './securityHelpers';
import {
  DEFAULT_EXHIBITION_CONFIG,
  MIN_TICKET_VALIDITY_HOURS,
  calculateExhibitionHostingFee,
  computeExhibitionPhase,
  isExhibitionTicketActive,
  normalizeExhibitionConfig,
  validateExhibitionSubmission,
  type ExhibitionConfig,
  type ExhibitionHostingPaymentStatus,
  type ExhibitionItemRecord,
  type ExhibitionItemStatus,
  type ExhibitionItemType,
  type ExhibitionRecord,
  type ExhibitionStatus,
  type ExhibitionSubmissionInput,
} from '../src/utils/exhibitionRules';

function isSafeMediaUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (isUnsafeSvgImage('', trimmed)) return false;
  if (/^\/media\/(?:[a-zA-Z0-9_-]{1,100}|preview)\/[0-9a-f-]{36}\.(?:jpg|png|webp|glb)$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function ensureExhibitionTables(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.exhibition_config (
      id INTEGER PRIMARY KEY DEFAULT 1,
      max_artworks_per_exhibition INTEGER NOT NULL DEFAULT 20,
      max_sculptures_per_exhibition INTEGER NOT NULL DEFAULT 5,
      base_hosting_fee BIGINT NOT NULL DEFAULT 500000,
      fee_per_painting BIGINT NOT NULL DEFAULT 50000,
      fee_per_sculpture BIGINT NOT NULL DEFAULT 150000,
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS public.exhibitions (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      title_fa TEXT NOT NULL,
      summary_fa TEXT NOT NULL,
      art_style TEXT NOT NULL,
      cover_url TEXT NOT NULL,
      starts_at BIGINT NOT NULL,
      ends_at BIGINT NOT NULL,
      has_paintings BOOLEAN NOT NULL DEFAULT TRUE,
      has_sculptures BOOLEAN NOT NULL DEFAULT FALSE,
      declared_total_count INTEGER NOT NULL DEFAULT 1,
      declared_painting_count INTEGER NOT NULL DEFAULT 1,
      declared_sculpture_count INTEGER NOT NULL DEFAULT 0,
      enable_watermark BOOLEAN NOT NULL DEFAULT TRUE,
      watermark_text TEXT,
      ticket_price BIGINT NOT NULL DEFAULT 0,
      ticket_validity_hours INTEGER,
      hosting_fee_amount BIGINT NOT NULL DEFAULT 0,
      hosting_payment_status TEXT NOT NULL DEFAULT 'unpaid',
      hosting_receipt_number TEXT,
      status TEXT NOT NULL DEFAULT 'pending_review',
      admin_note TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public.exhibition_items (
      id TEXT PRIMARY KEY,
      exhibition_id TEXT NOT NULL REFERENCES public.exhibitions(id) ON DELETE CASCADE,
      product_id TEXT,
      title_fa TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      artwork_type TEXT NOT NULL DEFAULT 'painting',
      image_url TEXT NOT NULL,
      glb_url TEXT,
      dimensions_text TEXT,
      price_amount BIGINT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT
    );

    CREATE TABLE IF NOT EXISTS public.exhibition_tickets (
      id TEXT PRIMARY KEY,
      exhibition_id TEXT NOT NULL REFERENCES public.exhibitions(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      ticket_code TEXT NOT NULL UNIQUE,
      amount_paid BIGINT NOT NULL DEFAULT 0,
      receipt_number TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      issued_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exhibitions_status_starts ON public.exhibitions(status, starts_at);
    CREATE INDEX IF NOT EXISTS idx_exhibition_items_ex_id ON public.exhibition_items(exhibition_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_exhibition_tickets_user ON public.exhibition_tickets(exhibition_id, user_id);
  `);
}

async function readExhibitionConfig(pool: Pool): Promise<ExhibitionConfig> {
  const res = await pool.query(
    `SELECT max_artworks_per_exhibition, max_sculptures_per_exhibition, base_hosting_fee, fee_per_painting, fee_per_sculpture
     FROM public.exhibition_config WHERE id = 1 LIMIT 1`
  );
  const row = res.rows[0];
  if (!row) return DEFAULT_EXHIBITION_CONFIG;
  return normalizeExhibitionConfig({
    maxArtworksPerExhibition: Number(row.max_artworks_per_exhibition),
    maxSculpturesPerExhibition: Number(row.max_sculptures_per_exhibition),
    baseHostingFee: Number(row.base_hosting_fee),
    feePerPainting: Number(row.fee_per_painting),
    feePerSculpture: Number(row.fee_per_sculpture),
  });
}

function mapItemRow(r: any): ExhibitionItemRecord {
  return {
    id: String(r.id),
    exhibitionId: String(r.exhibition_id),
    productId: r.product_id ? String(r.product_id) : null,
    titleFa: String(r.title_fa || ''),
    ownerName: String(r.owner_name || ''),
    artworkType: r.artwork_type === 'sculpture' ? 'sculpture' : 'painting',
    imageUrl: String(r.image_url || ''),
    glbUrl: r.glb_url ? String(r.glb_url) : null,
    dimensionsText: r.dimensions_text ? String(r.dimensions_text) : null,
    priceAmount: r.price_amount != null ? Number(r.price_amount) : null,
    sortOrder: Number(r.sort_order || 0),
    status: (r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending') as ExhibitionItemStatus,
    adminNote: r.admin_note ? String(r.admin_note) : null,
  };
}

function mapExhibitionRow(r: any, items: ExhibitionItemRecord[]): ExhibitionRecord {
  return {
    id: String(r.id),
    sellerId: String(r.seller_id),
    sellerName: String(r.seller_name || ''),
    titleFa: String(r.title_fa || ''),
    summaryFa: String(r.summary_fa || ''),
    artStyle: String(r.art_style || ''),
    coverUrl: String(r.cover_url || ''),
    startsAt: Number(r.starts_at || 0),
    endsAt: Number(r.ends_at || 0),
    hasPaintings: Boolean(r.has_paintings),
    hasSculptures: Boolean(r.has_sculptures),
    declaredTotalCount: Number(r.declared_total_count || 1),
    declaredPaintingCount: Number(r.declared_painting_count || 0),
    declaredSculptureCount: Number(r.declared_sculpture_count || 0),
    enableWatermark: Boolean(r.enable_watermark),
    watermarkText: r.watermark_text ? String(r.watermark_text) : null,
    ticketPrice: Number(r.ticket_price || 0),
    ticketValidityHours: r.ticket_validity_hours != null ? Number(r.ticket_validity_hours) : null,
    hostingFeeAmount: Number(r.hosting_fee_amount || 0),
    hostingPaymentStatus: (['unpaid', 'pending_verification', 'paid', 'waived'].includes(r.hosting_payment_status)
      ? r.hosting_payment_status
      : 'unpaid') as ExhibitionHostingPaymentStatus,
    hostingReceiptNumber: r.hosting_receipt_number ? String(r.hosting_receipt_number) : null,
    status: (['pending_review', 'approved', 'rejected', 'archived'].includes(r.status)
      ? r.status
      : 'pending_review') as ExhibitionStatus,
    adminNote: r.admin_note ? String(r.admin_note) : null,
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
    items,
  };
}

export function exhibitionsRouter(pool: Pool) {
  const router = express.Router();
  let schemaReady = false;
  const ensureReady = async () => {
    if (!schemaReady) {
      await ensureExhibitionTables(pool);
      schemaReady = true;
    }
  };

  router.get('/config', async (_req, res) => {
    try {
      await ensureReady();
      const config = await readExhibitionConfig(pool);
      return res.json({ config });
    } catch (err) {
      logger.error('exhibitions.config_get_failed', 'Failed reading exhibition config', err);
      return res.status(503).json({ error: 'دریافت تنظیمات نمایشگاه ناموفق بود.' });
    }
  });

  router.put('/config', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const next = normalizeExhibitionConfig(req.body || {});
      await pool.query(
        `INSERT INTO public.exhibition_config (id, max_artworks_per_exhibition, max_sculptures_per_exhibition, base_hosting_fee, fee_per_painting, fee_per_sculpture, updated_at)
         VALUES (1, $1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           max_artworks_per_exhibition = EXCLUDED.max_artworks_per_exhibition,
           max_sculptures_per_exhibition = EXCLUDED.max_sculptures_per_exhibition,
           base_hosting_fee = EXCLUDED.base_hosting_fee,
           fee_per_painting = EXCLUDED.fee_per_painting,
           fee_per_sculpture = EXCLUDED.fee_per_sculpture,
           updated_at = EXCLUDED.updated_at`,
        [
          next.maxArtworksPerExhibition,
          next.maxSculpturesPerExhibition,
          next.baseHostingFee,
          next.feePerPainting,
          next.feePerSculpture,
          Date.now(),
        ]
      );
      return res.json({ config: next });
    } catch (err) {
      logger.error('exhibitions.config_update_failed', 'Failed updating exhibition config', err);
      return res.status(503).json({ error: 'ذخیره تنظیمات نمایشگاه ناموفق بود.' });
    }
  });

  // Public approved announcements for Home page (live & upcoming first)
  router.get('/public', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req)).catch(() => null);
      const exRes = await pool.query(
        `SELECT * FROM public.exhibitions WHERE status = 'approved' ORDER BY starts_at ASC LIMIT 24`
      );
      if (exRes.rows.length === 0) return res.json({ exhibitions: [] });

      const ids = exRes.rows.map((r: any) => String(r.id));
      const itemsRes = await pool.query(
        `SELECT exhibition_id, owner_name, artwork_type, status FROM public.exhibition_items WHERE exhibition_id = ANY($1::text[]) AND status = 'approved'`,
        [ids]
      );
      const statsMap = new Map<string, { count: number; owners: Set<string> }>();
      for (const row of itemsRes.rows) {
        const key = String(row.exhibition_id);
        const cur = statsMap.get(key) || { count: 0, owners: new Set<string>() };
        cur.count += 1;
        if (row.owner_name) cur.owners.add(String(row.owner_name));
        statsMap.set(key, cur);
      }

      const activeTicketMap = new Map<string, number>();
      if (actor) {
        const tRes = await pool.query(
          `SELECT exhibition_id, expires_at, status FROM public.exhibition_tickets WHERE user_id = $1 AND exhibition_id = ANY($2::text[])`,
          [actor.uid, ids]
        );
        const now = Date.now();
        for (const t of tRes.rows) {
          if (isExhibitionTicketActive({ status: t.status, expiresAt: Number(t.expires_at) }, now)) {
            const exId = String(t.exhibition_id);
            const prev = activeTicketMap.get(exId) || 0;
            activeTicketMap.set(exId, Math.max(prev, Number(t.expires_at)));
          }
        }
      }

      const now = Date.now();
      const exhibitions = exRes.rows
        .map((r: any) => {
          const id = String(r.id);
          const stat = statsMap.get(id);
          const ticketPrice = Number(r.ticket_price || 0);
          const expiresAt = activeTicketMap.get(id) || null;
          const isOwnerOrAdmin = Boolean(actor && (actor.role === 'admin' || actor.uid === String(r.seller_id)));
          const phase = computeExhibitionPhase({ startsAt: Number(r.starts_at), endsAt: Number(r.ends_at) }, now);
          return {
            id,
            sellerId: String(r.seller_id),
            sellerName: String(r.seller_name || ''),
            titleFa: String(r.title_fa || ''),
            summaryFa: String(r.summary_fa || ''),
            artStyle: String(r.art_style || ''),
            coverUrl: String(r.cover_url || ''),
            startsAt: Number(r.starts_at),
            endsAt: Number(r.ends_at),
            hasPaintings: Boolean(r.has_paintings),
            hasSculptures: Boolean(r.has_sculptures),
            enableWatermark: Boolean(r.enable_watermark),
            ticketPrice,
            ticketValidityHours: r.ticket_validity_hours != null ? Number(r.ticket_validity_hours) : null,
            phase,
            approvedItemCount: stat?.count ?? Number(r.declared_total_count || 0),
            owners: Array.from(stat?.owners || []),
            viewerHasAccess: ticketPrice === 0 || isOwnerOrAdmin || Boolean(expiresAt),
            viewerTicketExpiresAt: expiresAt,
          };
        })
        .filter((ex) => ex.phase !== 'ended');

      return res.json({ exhibitions });
    } catch (err) {
      logger.error('exhibitions.public_failed', 'Failed listing public exhibitions', err);
      return res.status(503).json({ error: 'دریافت اعلانات نمایشگاه ناموفق بود.' });
    }
  });

  // View single exhibition (gates artworks behind valid ticket if paid)
  router.get('/:id/view', async (req, res) => {
    try {
      await ensureReady();
      const exId = String(req.params.id || '').trim();
      const actor = await resolveLocalSession(pool, localSessionToken(req)).catch(() => null);
      const exRes = await pool.query(`SELECT * FROM public.exhibitions WHERE id = $1 LIMIT 1`, [exId]);
      const row = exRes.rows[0];
      if (!row) return res.status(404).json({ error: 'نمایشگاه یافت نشد.' });

      const isOwnerOrAdmin = Boolean(actor && (actor.role === 'admin' || actor.uid === String(row.seller_id)));
      if (row.status !== 'approved' && !isOwnerOrAdmin) {
        return res.status(404).json({ error: 'نمایشگاه یافت نشد.' });
      }

      const ticketPrice = Number(row.ticket_price || 0);
      let viewerHasAccess = ticketPrice === 0 || isOwnerOrAdmin;
      let viewerTicketExpiresAt: number | null = null;
      let viewerTicketPending = false;
      let viewerTicketCode: string | null = null;

      if (!viewerHasAccess && actor) {
        const tRes = await pool.query(
          `SELECT ticket_code, status, expires_at FROM public.exhibition_tickets WHERE exhibition_id = $1 AND user_id = $2 ORDER BY issued_at DESC LIMIT 5`,
          [exId, actor.uid]
        );
        const now = Date.now();
        for (const t of tRes.rows) {
          if (isExhibitionTicketActive({ status: t.status, expiresAt: Number(t.expires_at) }, now)) {
            viewerHasAccess = true;
            viewerTicketExpiresAt = Number(t.expires_at);
            viewerTicketCode = String(t.ticket_code);
            break;
          }
          if (t.status === 'pending') {
            viewerTicketPending = true;
            viewerTicketCode = String(t.ticket_code);
          }
        }
      }

      const itemsRes = viewerHasAccess
        ? await pool.query(
            `SELECT * FROM public.exhibition_items WHERE exhibition_id = $1 ${isOwnerOrAdmin ? '' : "AND status = 'approved'"} ORDER BY sort_order ASC`,
            [exId]
          )
        : { rows: [] };

      const ownerNamesRes = await pool.query(
        `SELECT DISTINCT owner_name FROM public.exhibition_items WHERE exhibition_id = $1 AND status = 'approved'`,
        [exId]
      );

      return res.json({
        exhibition: {
          ...mapExhibitionRow(row, itemsRes.rows.map(mapItemRow)),
          owners: ownerNamesRes.rows.map((o: any) => String(o.owner_name)),
          viewerHasAccess,
          viewerTicketExpiresAt,
          viewerTicketPending,
          viewerTicketCode,
          locked: !viewerHasAccess,
        },
      });
    } catch (err) {
      logger.error('exhibitions.view_failed', 'Failed loading exhibition view', err);
      return res.status(503).json({ error: 'دریافت اطلاعات نمایشگاه ناموفق بود.' });
    }
  });

  // Seller/Admin: own exhibitions
  router.get('/mine', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (!['seller', 'admin'].includes(actor.role)) return res.sendStatus(403);

      const exRes = await pool.query(
        `SELECT * FROM public.exhibitions WHERE seller_id = $1 ORDER BY created_at DESC`,
        [actor.uid]
      );
      const ids = exRes.rows.map((r: any) => String(r.id));
      const itemsRes = ids.length
        ? await pool.query(
            `SELECT * FROM public.exhibition_items WHERE exhibition_id = ANY($1::text[]) ORDER BY sort_order ASC`,
            [ids]
          )
        : { rows: [] };
      const itemsByEx = new Map<string, ExhibitionItemRecord[]>();
      for (const r of itemsRes.rows) {
        const mapped = mapItemRow(r);
        const list = itemsByEx.get(mapped.exhibitionId) || [];
        list.push(mapped);
        itemsByEx.set(mapped.exhibitionId, list);
      }

      return res.json({
        exhibitions: exRes.rows.map((r: any) => mapExhibitionRow(r, itemsByEx.get(String(r.id)) || [])),
      });
    } catch (err) {
      logger.error('exhibitions.mine_failed', 'Failed loading seller exhibitions', err);
      return res.status(503).json({ error: 'دریافت نمایشگاه‌های شما ناموفق بود.' });
    }
  });

  // Seller/Admin: create exhibition request
  router.post('/', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (!['seller', 'admin'].includes(actor.role)) return res.sendStatus(403);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود شده است.' });

      const config = await readExhibitionConfig(pool);
      const body = req.body || {};
      const itemsRaw = Array.isArray(body.items) ? body.items : [];

      const safeCoverUrl = isSafeMediaUrl(body.coverUrl) ? String(body.coverUrl).trim() : '';
      if (!safeCoverUrl) {
        return res.status(400).json({ error: 'تصویر کاور نمایشگاه معتبر نیست. لطفاً مجدداً آپلود کنید.' });
      }

      const items = itemsRaw.map((item: any) => ({
        titleFa: String(item?.titleFa || '').trim().slice(0, 140),
        ownerName: String(item?.ownerName || '').trim().slice(0, 120),
        artworkType: (item?.artworkType === 'sculpture' ? 'sculpture' : 'painting') as ExhibitionItemType,
        imageUrl: isSafeMediaUrl(item?.imageUrl) ? String(item.imageUrl).trim() : '',
        glbUrl: item?.glbUrl && isSafeMediaUrl(item.glbUrl) ? String(item.glbUrl).trim() : null,
        productId: typeof item?.productId === 'string' && item.productId.trim() ? item.productId.trim().slice(0, 120) : null,
        dimensionsText: typeof item?.dimensionsText === 'string' ? item.dimensionsText.trim().slice(0, 80) : null,
        priceAmount: item?.priceAmount != null && Number.isFinite(Number(item.priceAmount)) ? Math.max(0, Math.round(Number(item.priceAmount))) : null,
      }));

      const submission: ExhibitionSubmissionInput = {
        titleFa: String(body.titleFa || '').trim().slice(0, 160),
        summaryFa: String(body.summaryFa || '').trim().slice(0, 1000),
        artStyle: String(body.artStyle || '').trim().slice(0, 100),
        coverUrl: safeCoverUrl,
        startsAt: Number(body.startsAt),
        endsAt: Number(body.endsAt),
        hasPaintings: Boolean(body.hasPaintings),
        hasSculptures: Boolean(body.hasSculptures),
        declaredTotalCount: Number(body.declaredTotalCount),
        declaredPaintingCount: Number(body.declaredPaintingCount),
        declaredSculptureCount: Number(body.declaredSculptureCount),
        enableWatermark: Boolean(body.enableWatermark),
        watermarkText: typeof body.watermarkText === 'string' ? body.watermarkText.trim().slice(0, 80) : undefined,
        ticketPrice: Math.max(0, Math.round(Number(body.ticketPrice) || 0)),
        ticketValidityHours:
          body.ticketValidityHours != null && Number.isFinite(Number(body.ticketValidityHours))
            ? Math.round(Number(body.ticketValidityHours))
            : null,
        hostingReceiptNumber:
          typeof body.hostingReceiptNumber === 'string' ? body.hostingReceiptNumber.trim().slice(0, 80) : undefined,
        items,
      };

      const check = validateExhibitionSubmission(submission, config);
      if ('errorFa' in check) {
        return res.status(400).json({ error: check.errorFa });
      }

      const hostingFeeAmount = calculateExhibitionHostingFee(
        { paintingCount: submission.declaredPaintingCount, sculptureCount: submission.declaredSculptureCount },
        config
      );
      const hostingPaymentStatus: ExhibitionHostingPaymentStatus =
        actor.role === 'admin' || hostingFeeAmount === 0
          ? 'waived'
          : submission.hostingReceiptNumber
          ? 'pending_verification'
          : 'unpaid';

      const id = `ex_${crypto.randomUUID()}`;
      const now = Date.now();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO public.exhibitions (
             id, seller_id, seller_name, title_fa, summary_fa, art_style, cover_url,
             starts_at, ends_at, has_paintings, has_sculptures,
             declared_total_count, declared_painting_count, declared_sculpture_count,
             enable_watermark, watermark_text, ticket_price, ticket_validity_hours,
             hosting_fee_amount, hosting_payment_status, hosting_receipt_number,
             status, created_at, updated_at
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
           )`,
          [
            id,
            actor.uid,
            actor.display_name || actor.email || 'هنرمند',
            submission.titleFa,
            submission.summaryFa,
            submission.artStyle,
            submission.coverUrl,
            submission.startsAt,
            submission.endsAt,
            submission.hasPaintings,
            submission.hasSculptures,
            submission.declaredTotalCount,
            submission.declaredPaintingCount,
            submission.declaredSculptureCount,
            submission.enableWatermark,
            submission.watermarkText || null,
            submission.ticketPrice,
            submission.ticketPrice > 0 ? submission.ticketValidityHours : null,
            hostingFeeAmount,
            hostingPaymentStatus,
            submission.hostingReceiptNumber || null,
            'pending_review',
            now,
            now,
          ]
        );

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          await client.query(
            `INSERT INTO public.exhibition_items (
               id, exhibition_id, product_id, title_fa, owner_name, artwork_type,
               image_url, glb_url, dimensions_text, price_amount, sort_order, status
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')`,
            [
              `exi_${crypto.randomUUID()}`,
              id,
              item.productId,
              item.titleFa,
              item.ownerName,
              item.artworkType,
              item.imageUrl,
              item.glbUrl,
              item.dimensionsText,
              item.priceAmount,
              i,
            ]
          );
        }
        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }

      return res.status(201).json({
        id,
        status: 'pending_review',
        hostingFeeAmount,
        hostingPaymentStatus,
      });
    } catch (err) {
      logger.error('exhibitions.create_failed', 'Failed creating exhibition request', err);
      return res.status(503).json({ error: 'ثبت درخواست نمایشگاه ناموفق بود.' });
    }
  });

  // Visitor ticket purchase / receipt submission for paid exhibition
  router.post('/:id/tickets', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.status(401).json({ error: 'برای خرید بلیط نمایشگاه ابتدا وارد حساب کاربری شوید.' });

      const exId = String(req.params.id || '').trim();
      const exRes = await pool.query(`SELECT * FROM public.exhibitions WHERE id = $1 LIMIT 1`, [exId]);
      const ex = exRes.rows[0];
      if (!ex || ex.status !== 'approved') {
        return res.status(404).json({ error: 'نمایشگاه معتبر یافت نشد.' });
      }
      const price = Number(ex.ticket_price || 0);
      if (price <= 0) {
        return res.status(400).json({ error: 'این نمایشگاه رایگان است و نیازی به خرید بلیط ندارد.' });
      }

      const validityHours = Math.max(MIN_TICKET_VALIDITY_HOURS, Number(ex.ticket_validity_hours || MIN_TICKET_VALIDITY_HOURS));
      const receiptNumber = String(req.body?.receiptNumber || '').trim().slice(0, 80);
      if (!receiptNumber || receiptNumber.length < 4) {
        return res.status(400).json({ error: 'وارد کردن شماره پیگیری پرداخت بلیط (حداقل ۴ کاراکتر) الزامی است.' });
      }

      const now = Date.now();
      const ticketCode = `EX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const id = `ext_${crypto.randomUUID()}`;
      const expiresAt = now + validityHours * 3600_000;

      await pool.query(
        `INSERT INTO public.exhibition_tickets (id, exhibition_id, user_id, ticket_code, amount_paid, receipt_number, status, issued_at, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
        [id, exId, actor.uid, ticketCode, price, receiptNumber, now, expiresAt]
      );

      return res.status(201).json({
        ticket: {
          id,
          exhibitionId: exId,
          ticketCode,
          amountPaid: price,
          status: 'pending',
          validityHours,
        },
      });
    } catch (err) {
      logger.error('exhibitions.ticket_create_failed', 'Failed creating exhibition ticket', err);
      return res.status(503).json({ error: 'ثبت درخواست بلیط ناموفق بود.' });
    }
  });

  // Admin: list all exhibitions & tickets
  router.get('/admin/all', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const exRes = await pool.query(`SELECT * FROM public.exhibitions ORDER BY created_at DESC`);
      const itemsRes = await pool.query(`SELECT * FROM public.exhibition_items ORDER BY sort_order ASC`);
      const ticketsRes = await pool.query(
        `SELECT t.*, u.display_name AS user_name, u.email AS user_email
         FROM public.exhibition_tickets t
         LEFT JOIN public.users u ON u.uid = t.user_id
         ORDER BY t.issued_at DESC LIMIT 200`
      );
      const config = await readExhibitionConfig(pool);

      const itemsByEx = new Map<string, ExhibitionItemRecord[]>();
      for (const r of itemsRes.rows) {
        const mapped = mapItemRow(r);
        const list = itemsByEx.get(mapped.exhibitionId) || [];
        list.push(mapped);
        itemsByEx.set(mapped.exhibitionId, list);
      }

      return res.json({
        config,
        exhibitions: exRes.rows.map((r: any) => mapExhibitionRow(r, itemsByEx.get(String(r.id)) || [])),
        tickets: ticketsRes.rows.map((t: any) => ({
          id: String(t.id),
          exhibitionId: String(t.exhibition_id),
          userId: String(t.user_id),
          userName: t.user_name ? String(t.user_name) : (t.user_email ? String(t.user_email) : 'کاربر'),
          ticketCode: String(t.ticket_code),
          amountPaid: Number(t.amount_paid || 0),
          receiptNumber: t.receipt_number ? String(t.receipt_number) : null,
          status: String(t.status),
          issuedAt: Number(t.issued_at || 0),
          expiresAt: Number(t.expires_at || 0),
        })),
      });
    } catch (err) {
      logger.error('exhibitions.admin_list_failed', 'Failed listing admin exhibitions', err);
      return res.status(503).json({ error: 'دریافت لیست نمایشگاه‌ها ناموفق بود.' });
    }
  });

  // Admin: review exhibition status & hosting fee status
  router.patch('/admin/:id/review', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const exId = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim();
      const hostingPaymentStatus = req.body?.hostingPaymentStatus ? String(req.body.hostingPaymentStatus).trim() : null;
      const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 600) : null;

      if (!['pending_review', 'approved', 'rejected', 'archived'].includes(status)) {
        return res.status(400).json({ error: 'وضعیت نمایشگاه نامعتبر است.' });
      }
      if (hostingPaymentStatus && !['unpaid', 'pending_verification', 'paid', 'waived'].includes(hostingPaymentStatus)) {
        return res.status(400).json({ error: 'وضعیت پرداخت هزینه نمایشگاه نامعتبر است.' });
      }

      const result = await pool.query(
        `UPDATE public.exhibitions
         SET status = $1,
             hosting_payment_status = COALESCE($2, hosting_payment_status),
             admin_note = COALESCE($3, admin_note),
             updated_at = $4
         WHERE id = $5
         RETURNING id`,
        [status, hostingPaymentStatus, adminNote, Date.now(), exId]
      );
      if (!result.rowCount) return res.status(404).json({ error: 'نمایشگاه یافت نشد.' });

      if (status === 'approved' && req.body?.approvePendingItems === true) {
        await pool.query(
          `UPDATE public.exhibition_items SET status = 'approved' WHERE exhibition_id = $1 AND status = 'pending'`,
          [exId]
        );
      }

      return res.json({ ok: true, id: exId, status });
    } catch (err) {
      logger.error('exhibitions.admin_review_failed', 'Failed reviewing exhibition', err);
      return res.status(503).json({ error: 'به‌روزرسانی وضعیت نمایشگاه ناموفق بود.' });
    }
  });

  // Admin: approve/reject individual artwork in exhibition
  router.patch('/admin/:id/items/:itemId', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const exId = String(req.params.id || '').trim();
      const itemId = String(req.params.itemId || '').trim();
      const status = String(req.body?.status || '').trim();
      const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 400) : null;
      if (!['pending', 'approved', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'وضعیت اثر نامعتبر است.' });
      }

      const result = await pool.query(
        `UPDATE public.exhibition_items SET status = $1, admin_note = COALESCE($2, admin_note) WHERE id = $3 AND exhibition_id = $4 RETURNING id`,
        [status, adminNote, itemId, exId]
      );
      if (!result.rowCount) return res.status(404).json({ error: 'اثر یافت نشد.' });
      return res.json({ ok: true });
    } catch (err) {
      logger.error('exhibitions.admin_item_review_failed', 'Failed reviewing exhibition item', err);
      return res.status(503).json({ error: 'تغییر وضعیت اثر ناموفق بود.' });
    }
  });

  // Admin: confirm or revoke paid ticket (recomputes expires_at from confirmation time)
  router.patch('/admin/tickets/:ticketId', async (req, res) => {
    try {
      await ensureReady();
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const ticketId = String(req.params.ticketId || '').trim();
      const status = String(req.body?.status || '').trim();
      if (!['pending', 'paid', 'revoked'].includes(status)) {
        return res.status(400).json({ error: 'وضعیت بلیط نامعتبر است.' });
      }

      const tRes = await pool.query(
        `SELECT t.id, e.ticket_validity_hours
         FROM public.exhibition_tickets t
         JOIN public.exhibitions e ON e.id = t.exhibition_id
         WHERE t.id = $1 LIMIT 1`,
        [ticketId]
      );
      const tRow = tRes.rows[0];
      if (!tRow) return res.status(404).json({ error: 'بلیط یافت نشد.' });

      const validityHours = Math.max(MIN_TICKET_VALIDITY_HOURS, Number(tRow.ticket_validity_hours || MIN_TICKET_VALIDITY_HOURS));
      const nextExpiresAt = status === 'paid' ? Date.now() + validityHours * 3600_000 : Date.now();
      await pool.query(
        `UPDATE public.exhibition_tickets SET status = $1, expires_at = $2 WHERE id = $3`,
        [status, nextExpiresAt, ticketId]
      );
      return res.json({ ok: true, status, expiresAt: nextExpiresAt });
    } catch (err) {
      logger.error('exhibitions.admin_ticket_update_failed', 'Failed updating exhibition ticket', err);
      return res.status(503).json({ error: 'به‌روزرسانی وضعیت بلیط ناموفق بود.' });
    }
  });

  return router;
}
