import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logger } from './logger';
import {
  calculateCouponDiscount,
  isValidCouponCodeFormat,
  normalizeCouponCode,
  type CouponDiscountType,
} from '../src/utils/coupon';

function mapCouponRow(row: any) {
  return {
    id: String(row.id),
    code: String(row.code),
    title: row.title ? String(row.title) : null,
    discountType: (row.discount_type === 'fixed' ? 'fixed' : 'percent') as CouponDiscountType,
    discountValue: Number(row.discount_value),
    maxDiscountAmount: row.max_discount_amount == null ? null : Number(row.max_discount_amount),
    minOrderAmount: row.min_order_amount == null ? 0 : Number(row.min_order_amount),
    isActive: Boolean(row.is_active),
    startsAt: row.starts_at == null ? null : Number(row.starts_at),
    expiresAt: row.expires_at == null ? null : Number(row.expires_at),
    usedCount: row.used_count == null ? 0 : Number(row.used_count),
    totalDiscounted: row.total_discounted == null ? 0 : Number(row.total_discounted),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function localCouponsRouter(pool: Pool) {
  const router = express.Router();

  // Admin: list all coupons with redemption analytics
  router.get('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const result = await pool.query(
        `SELECT c.*,
                COUNT(r.id)::int AS used_count,
                COALESCE(SUM(r.discount_amount), 0) AS total_discounted
         FROM public.coupons c
         LEFT JOIN public.coupon_redemptions r ON r.coupon_id = c.id
         GROUP BY c.id
         ORDER BY c.created_at DESC`
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ coupons: result.rows.map(mapCouponRow) });
    } catch (err) {
      logger.error('coupons.list_failed', 'Failed to list coupons', err);
      return res.status(503).json({ error: 'Coupons unavailable.' });
    }
  });

  // Admin: create coupon
  router.post('/', async (req, res) => {
    const {
      code,
      title = '',
      discountType,
      discountValue,
      maxDiscountAmount = null,
      minOrderAmount = 0,
      isActive = true,
      startsAt = null,
      expiresAt = null,
    } = req.body || {};

    const normalizedCode = normalizeCouponCode(typeof code === 'string' ? code : '');
    if (!isValidCouponCodeFormat(normalizedCode)) {
      return res.status(400).json({ error: 'کد تخفیف باید ۳ تا ۴۰ کاراکتر انگلیسی، عدد، خط تیره یا زیرخط باشد.' });
    }
    if (discountType !== 'percent' && discountType !== 'fixed') {
      return res.status(400).json({ error: 'نوع تخفیف نامعتبر است.' });
    }
    const parsedValue = Number(discountValue);
    if (!Number.isFinite(parsedValue) || !Number.isInteger(parsedValue) || parsedValue <= 0) {
      return res.status(400).json({ error: 'مقدار تخفیف باید عدد صحیح مثبت باشد.' });
    }
    if (discountType === 'percent' && (parsedValue < 1 || parsedValue > 100)) {
      return res.status(400).json({ error: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.' });
    }

    let parsedMaxCap: number | null = null;
    if (discountType === 'percent' && maxDiscountAmount != null && maxDiscountAmount !== '') {
      const capNum = Number(maxDiscountAmount);
      if (!Number.isFinite(capNum) || !Number.isInteger(capNum) || capNum <= 0) {
        return res.status(400).json({ error: 'سقف مبلغ تخفیف باید عدد صحیح مثبت (به تومان) باشد.' });
      }
      parsedMaxCap = capNum;
    }

    const parsedMinOrder = minOrderAmount != null && minOrderAmount !== '' ? Number(minOrderAmount) : 0;
    if (!Number.isFinite(parsedMinOrder) || !Number.isInteger(parsedMinOrder) || parsedMinOrder < 0) {
      return res.status(400).json({ error: 'حداقل مبلغ سفارش نامعتبر است.' });
    }

    const parsedStartsAt = startsAt != null && startsAt !== '' ? Number(startsAt) : null;
    const parsedExpiresAt = expiresAt != null && expiresAt !== '' ? Number(expiresAt) : null;
    if (
      (parsedStartsAt != null && (!Number.isFinite(parsedStartsAt) || parsedStartsAt <= 0)) ||
      (parsedExpiresAt != null && (!Number.isFinite(parsedExpiresAt) || parsedExpiresAt <= 0))
    ) {
      return res.status(400).json({ error: 'تاریخ شروع یا انقضا نامعتبر است.' });
    }
    if (parsedStartsAt != null && parsedExpiresAt != null && parsedExpiresAt <= parsedStartsAt) {
      return res.status(400).json({ error: 'تاریخ پایان اعتبار باید بعد از تاریخ شروع باشد.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const now = Date.now();
      const inserted = await pool.query(
        `INSERT INTO public.coupons
          (id, code, title, discount_type, discount_value, max_discount_amount, min_order_amount, is_active, starts_at, expires_at, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)
         RETURNING *, 0::int AS used_count, 0::numeric AS total_discounted`,
        [
          crypto.randomUUID(),
          normalizedCode,
          typeof title === 'string' && title.trim() ? title.trim().slice(0, 140) : null,
          discountType,
          parsedValue,
          parsedMaxCap,
          parsedMinOrder,
          Boolean(isActive),
          parsedStartsAt,
          parsedExpiresAt,
          actor.uid,
          now,
        ]
      );
      return res.status(201).json({ coupon: mapCouponRow(inserted.rows[0]) });
    } catch (err: any) {
      if (err?.code === '23505') {
        return res.status(409).json({ error: 'این کد تخفیف قبلاً ثبت شده است.' });
      }
      logger.error('coupons.create_failed', 'Failed to create coupon', err);
      return res.status(503).json({ error: 'ایجاد کد تخفیف ناموفق بود.' });
    }
  });

  // Admin: toggle active or update coupon configuration & validity window
  router.patch('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const currentRes = await pool.query('SELECT * FROM public.coupons WHERE id = $1', [req.params.id]);
      if (!currentRes.rowCount) return res.sendStatus(404);
      const current = currentRes.rows[0];

      const body = req.body || {};
      const nextTitle =
        body.title !== undefined
          ? typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 140)
            : null
          : current.title;
      const nextType: CouponDiscountType =
        body.discountType !== undefined
          ? body.discountType === 'fixed'
            ? 'fixed'
            : body.discountType === 'percent'
            ? 'percent'
            : (() => {
                throw new Error('INVALID_TYPE');
              })()
          : current.discount_type;
      const nextValue =
        body.discountValue !== undefined ? Number(body.discountValue) : Number(current.discount_value);
      if (!Number.isFinite(nextValue) || !Number.isInteger(nextValue) || nextValue <= 0) {
        return res.status(400).json({ error: 'مقدار تخفیف نامعتبر است.' });
      }
      if (nextType === 'percent' && (nextValue < 1 || nextValue > 100)) {
        return res.status(400).json({ error: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.' });
      }

      let nextMaxCap: number | null =
        current.max_discount_amount == null ? null : Number(current.max_discount_amount);
      if (nextType === 'fixed') {
        nextMaxCap = null;
      } else if (body.maxDiscountAmount !== undefined) {
        if (body.maxDiscountAmount === null || body.maxDiscountAmount === '') {
          nextMaxCap = null;
        } else {
          const capNum = Number(body.maxDiscountAmount);
          if (!Number.isFinite(capNum) || !Number.isInteger(capNum) || capNum <= 0) {
            return res.status(400).json({ error: 'سقف مبلغ تخفیف نامعتبر است.' });
          }
          nextMaxCap = capNum;
        }
      }

      const nextMinOrder =
        body.minOrderAmount !== undefined ? Number(body.minOrderAmount || 0) : Number(current.min_order_amount || 0);
      if (!Number.isFinite(nextMinOrder) || !Number.isInteger(nextMinOrder) || nextMinOrder < 0) {
        return res.status(400).json({ error: 'حداقل مبلغ سفارش نامعتبر است.' });
      }

      const nextIsActive = body.isActive !== undefined ? Boolean(body.isActive) : Boolean(current.is_active);
      const nextStartsAt =
        body.startsAt !== undefined
          ? body.startsAt === null || body.startsAt === ''
            ? null
            : Number(body.startsAt)
          : current.starts_at == null
          ? null
          : Number(current.starts_at);
      const nextExpiresAt =
        body.expiresAt !== undefined
          ? body.expiresAt === null || body.expiresAt === ''
            ? null
            : Number(body.expiresAt)
          : current.expires_at == null
          ? null
          : Number(current.expires_at);

      if (
        (nextStartsAt != null && (!Number.isFinite(nextStartsAt) || nextStartsAt <= 0)) ||
        (nextExpiresAt != null && (!Number.isFinite(nextExpiresAt) || nextExpiresAt <= 0))
      ) {
        return res.status(400).json({ error: 'تاریخ اعتبار نامعتبر است.' });
      }
      if (nextStartsAt != null && nextExpiresAt != null && nextExpiresAt <= nextStartsAt) {
        return res.status(400).json({ error: 'تاریخ انقضا باید بعد از تاریخ شروع باشد.' });
      }

      const updated = await pool.query(
        `UPDATE public.coupons
         SET title = $1, discount_type = $2, discount_value = $3, max_discount_amount = $4,
             min_order_amount = $5, is_active = $6, starts_at = $7, expires_at = $8, updated_at = $9
         WHERE id = $10
         RETURNING *,
           (SELECT COUNT(*)::int FROM public.coupon_redemptions WHERE coupon_id = $10) AS used_count,
           (SELECT COALESCE(SUM(discount_amount), 0) FROM public.coupon_redemptions WHERE coupon_id = $10) AS total_discounted`,
        [
          nextTitle,
          nextType,
          nextValue,
          nextMaxCap,
          nextMinOrder,
          nextIsActive,
          nextStartsAt,
          nextExpiresAt,
          Date.now(),
          req.params.id,
        ]
      );
      return res.json({ coupon: mapCouponRow(updated.rows[0]) });
    } catch (err: any) {
      if (err?.message === 'INVALID_TYPE') {
        return res.status(400).json({ error: 'نوع تخفیف نامعتبر است.' });
      }
      logger.error('coupons.update_failed', 'Failed to update coupon', err, { couponId: req.params.id });
      return res.status(503).json({ error: 'بروزرسانی کد تخفیف ناموفق بود.' });
    }
  });

  // Admin: delete coupon
  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.coupons WHERE id = $1 RETURNING id', [req.params.id]);
      if (!deleted.rowCount) return res.sendStatus(404);
      return res.json({ ok: true });
    } catch (err) {
      logger.error('coupons.delete_failed', 'Failed to delete coupon', err, { couponId: req.params.id });
      return res.status(503).json({ error: 'حذف کد تخفیف ناموفق بود.' });
    }
  });

  // Authenticated Buyer: validate coupon for cart subtotal (enforces 1-time per profile & expiry & cap)
  router.post('/validate', async (req, res) => {
    const rawCode = req.body?.code;
    const subtotal = Number(req.body?.subtotal);
    const normalizedCode = normalizeCouponCode(typeof rawCode === 'string' ? rawCode : '');
    if (!normalizedCode || normalizedCode.length > 40) {
      return res.status(400).json({ error: 'لطفاً کد تخفیف معتبر وارد کنید.' });
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      return res.status(400).json({ error: 'مبلغ سبد خرید برای اعمال تخفیف باید بیشتر از صفر باشد.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) {
        return res.status(401).json({ error: 'برای اعمال کد تخفیف، ابتدا وارد حساب کاربری خود شوید.' });
      }
      if (actor.is_suspended) {
        return res.status(403).json({ error: 'حساب کاربری شما مسدود است.' });
      }

      const couponRes = await pool.query('SELECT * FROM public.coupons WHERE upper(code) = $1 LIMIT 1', [
        normalizedCode,
      ]);
      if (!couponRes.rowCount) {
        return res.status(404).json({ error: 'کد تخفیف واردشده یافت نشد.' });
      }
      const coupon = couponRes.rows[0];
      const nowMs = Date.now();

      if (!coupon.is_active) {
        return res.status(400).json({ error: 'این کد تخفیف در حال حاضر غیرفعال است.' });
      }
      if (coupon.starts_at != null && nowMs < Number(coupon.starts_at)) {
        return res.status(400).json({ error: 'زمان اعتبار این کد تخفیف هنوز آغاز نشده است.' });
      }
      if (coupon.expires_at != null && nowMs > Number(coupon.expires_at)) {
        return res.status(400).json({ error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' });
      }

      const usedRes = await pool.query(
        'SELECT 1 FROM public.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2 LIMIT 1',
        [coupon.id, actor.uid]
      );
      if (usedRes.rowCount) {
        return res.status(409).json({
          error: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).',
        });
      }

      const calc = calculateCouponDiscount(
        {
          discountType: coupon.discount_type === 'fixed' ? 'fixed' : 'percent',
          discountValue: Number(coupon.discount_value),
          maxDiscountAmount: coupon.max_discount_amount == null ? null : Number(coupon.max_discount_amount),
          minOrderAmount: Number(coupon.min_order_amount || 0),
        },
        subtotal
      );

      if (!calc.valid) {
        if (calc.reason === 'min_order_not_met') {
          return res.status(400).json({
            error: `حداقل مبلغ سبد برای این کد تخفیف ${Number(coupon.min_order_amount).toLocaleString('fa-IR')} تومان است.`,
          });
        }
        return res.status(400).json({ error: 'امکان اعمال این کد تخفیف روی سبد فعلی وجود ندارد.' });
      }

      return res.json({
        coupon: mapCouponRow({ ...coupon, used_count: 0, total_discounted: 0 }),
        discountAmount: calc.discountAmount,
        finalTotal: calc.finalTotal,
        cappedByMax: calc.cappedByMax,
      });
    } catch (err) {
      logger.error('coupons.validate_failed', 'Failed to validate coupon', err);
      return res.status(503).json({ error: 'بررسی کد تخفیف ناموفق بود.' });
    }
  });

  return router;
}
