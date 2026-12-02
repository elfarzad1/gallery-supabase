import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { resolveEffectiveDiscount } from '../src/utils/discount';
import { resolveProductOrderingRules } from '../src/utils/productCategories';
import { calculateCouponDiscount, normalizeCouponCode } from '../src/utils/coupon';
import {
  canTransitionOrderStatus,
  extractPostalCodeFromText,
  normalizeCoordinates,
  normalizeIranMobile,
  normalizeIranPostalCode,
  normalizeReceiptNumber,
  ORDER_STATUS_LABELS_FA,
  type OrderStatusValue,
} from '../src/utils/orderValidation';
import { dispatchTransactionalEmail, normalizeEmailAddress } from './emailService';
import { dispatchOrderSms } from './smsService';
import { logger } from './logger';
import { classifyOrderSaveError } from './orderErrors';

function getPaymentMethodLabelFa(method: string): string {
  if (method === 'card_to_card') return 'کارت به کارت / واریز بانکی';
  if (method === 'cod') return 'پرداخت در محل هنگام تحویل اثر';
  return 'پرداخت آنلاین';
}

async function notifyOrderEvent(
  pool: Pool,
  options: {
    purpose: 'order_confirmation' | 'order_status_update';
    userId?: string | null;
    emailFallback?: string | null;
    customerName: string;
    customerPhone: string;
    invoiceNumber: string;
    totalAmount?: number;
    itemsCount?: number;
    paymentMethod?: string | null;
    statusLabel: string;
    note?: string;
    smsMessage: string;
  }
) {
  let targetEmail = options.emailFallback ? normalizeEmailAddress(options.emailFallback)?.email || null : null;
  let recipientName = options.customerName;

  if (!targetEmail && options.userId) {
    try {
      const userRes = await pool.query('SELECT email, display_name FROM public.users WHERE uid = $1 LIMIT 1', [
        options.userId,
      ]);
      const row = userRes.rows[0];
      if (row?.email) {
        targetEmail = normalizeEmailAddress(String(row.email))?.email || null;
      }
      if (!recipientName && row?.display_name) {
        recipientName = String(row.display_name);
      }
    } catch (err) {
      logger.warn('orders.notify_lookup_failed', 'Failed to look up buyer email for order notification', err, {
        invoiceNumber: options.invoiceNumber,
      });
    }
  }

  if (targetEmail) {
    try {
      await dispatchTransactionalEmail({
        to: targetEmail,
        purpose: options.purpose,
        userName: recipientName,
        orderDetails: {
          invoiceNumber: options.invoiceNumber,
          totalAmount: options.totalAmount,
          itemsCount: options.itemsCount,
          paymentMethodLabel: options.paymentMethod ? getPaymentMethodLabelFa(options.paymentMethod) : undefined,
          statusLabel: options.statusLabel,
          note: options.note,
        },
      });
    } catch (err) {
      logger.warn('orders.email_notify_failed', 'Failed to send order notification email', err, {
        purpose: options.purpose,
        invoiceNumber: options.invoiceNumber,
      });
    }
  }

  await dispatchOrderSms({
    phone: options.customerPhone,
    invoiceNumber: options.invoiceNumber,
    message: options.smsMessage,
    event: options.purpose,
  });
}

export function localOrdersRouter(pool: Pool) {
  const router = express.Router();

  // Admin & Seller: list orders (sellers only see orders containing their items)
  router.get('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (!['admin', 'seller'].includes(actor.role)) return res.sendStatus(403);
      const result = await pool.query(
        `SELECT o.id, o.invoice_number, o.user_id, o.customer_name, o.customer_phone,
                o.shipping_address, o.payment_method, o.receipt_number,
                o.shipping_latitude, o.shipping_longitude, o.notes, o.status, o.created_at,
                COALESCE(o.subtotal_amount, SUM(i.unit_price * i.quantity)) AS subtotal_amount,
                o.coupon_code,
                COALESCE(o.coupon_discount_amount, 0) AS coupon_discount_amount,
                o.total_amount AS order_total_amount,
                CASE WHEN $1 = 'admin' THEN o.total_amount ELSE SUM(i.unit_price * i.quantity) END AS total_amount,
                o.return_request_status, o.return_request_type, o.return_reason,
                o.return_admin_note, o.return_requested_at, o.return_resolved_at,
                json_agg(
                  json_build_object(
                    'id', i.id,
                    'product_id', i.product_id,
                    'product_title', i.product_title,
                    'product_image_url', p.image_url,
                    'variant_id', i.variant_id,
                    'variant_label', i.variant_label,
                    'seller_id', i.seller_id,
                    'quantity', i.quantity,
                    'unit_price', i.unit_price
                  ) ORDER BY i.id
                ) AS items
         FROM public.orders o
         JOIN public.order_items i ON i.order_id = o.id
         LEFT JOIN public.products p ON p.id = i.product_id
         WHERE ($1 = 'admin' OR i.seller_id = $2)
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT 500`,
        [actor.role, actor.uid]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ orders: result.rows });
    } catch (err) {
      logger.error('orders.list_failed', 'Failed to list orders', err);
      return res.status(503).json({ error: 'Orders unavailable.' });
    }
  });

  // Buyer: list signed-in customer's own orders
  router.get('/my', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const result = await pool.query(
        `SELECT o.id, o.invoice_number, o.user_id, o.customer_name, o.customer_phone,
                o.shipping_address, o.payment_method, o.receipt_number,
                o.shipping_latitude, o.shipping_longitude, o.notes, o.status, o.created_at,
                COALESCE(o.subtotal_amount, o.total_amount) AS subtotal_amount,
                o.coupon_code,
                COALESCE(o.coupon_discount_amount, 0) AS coupon_discount_amount,
                o.total_amount,
                o.return_request_status, o.return_request_type, o.return_reason,
                o.return_admin_note, o.return_requested_at, o.return_resolved_at,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'id', i.id,
                      'product_id', i.product_id,
                      'product_title', i.product_title,
                      'product_image_url', p.image_url,
                      'variant_id', i.variant_id,
                      'variant_label', i.variant_label,
                      'seller_id', i.seller_id,
                      'quantity', i.quantity,
                      'unit_price', i.unit_price
                    ) ORDER BY i.id
                  ) FILTER (WHERE i.id IS NOT NULL),
                  '[]'::json
                ) AS items
         FROM public.orders o
         LEFT JOIN public.order_items i ON i.order_id = o.id
         LEFT JOIN public.products p ON p.id = i.product_id
         WHERE o.user_id = $1
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT 200`,
        [actor.uid]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ orders: result.rows });
    } catch (err) {
      logger.error('orders.my_list_failed', 'Failed to list user orders', err);
      return res.status(503).json({ error: 'Orders unavailable.' });
    }
  });

  router.get('/customer-stats', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const result = await pool.query('SELECT user_id, count(*)::int AS count, sum(total_amount) AS total_amount FROM public.orders WHERE user_id IS NOT NULL GROUP BY user_id');
      return res.json({ stats: result.rows });
    } catch (err) {
      logger.error('orders.customer_stats_failed', 'Failed to fetch customer order stats', err);
      return res.status(503).json({ error: 'Order statistics unavailable.' });
    }
  });

  router.patch('/:id/status', async (req, res) => {
    const nextStatus = req.body?.status;
    if (!['submitted', 'processing', 'completed', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ error: 'وضعیت انتخاب‌شده معتبر نیست.' });
    }

    const client = await pool.connect().catch((err) => {
      logger.error('orders.db_connect_failed', 'Failed to acquire connection for status update', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });

    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      await client.query('BEGIN');
      const found = await client.query(
        'SELECT id, status, user_id, invoice_number, customer_name, customer_phone, total_amount, payment_method FROM public.orders WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }

      const order = found.rows[0];
      const check = canTransitionOrderStatus(order.status, nextStatus);
      if (!check.allowed) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          code: 'INVALID_ORDER_TRANSITION',
          error: check.error || 'تغییر به این وضعیت مجاز نیست.',
        });
      }

      if (check.isNoop) {
        await client.query('COMMIT');
        return res.json({ status: order.status });
      }

      const result = await client.query(
        'UPDATE public.orders SET status = $1 WHERE id = $2 RETURNING status',
        [nextStatus, req.params.id]
      );

      // Release redeemed coupon when order is cancelled so user can reuse eligible coupon if applicable
      if (nextStatus === 'cancelled') {
        await client.query('DELETE FROM public.coupon_redemptions WHERE order_id = $1', [req.params.id]);
      }

      await client.query('COMMIT');

      const statusLabel = ORDER_STATUS_LABELS_FA[nextStatus as OrderStatusValue] || nextStatus;
      void notifyOrderEvent(pool, {
        purpose: 'order_status_update',
        userId: order.user_id,
        customerName: order.customer_name || 'کاربر گرامی',
        customerPhone: order.customer_phone || '',
        invoiceNumber: order.invoice_number,
        totalAmount: Number(order.total_amount || 0),
        paymentMethod: order.payment_method,
        statusLabel,
        smsMessage: `وضعیت سفارش ${order.invoice_number} در گالری dotVisionX به «${statusLabel}» تغییر یافت.`,
      });

      return res.json({ status: result.rows[0].status });
    } catch (err) {
      await client.query('ROLLBACK').catch((rbErr) => {
        logger.warn('orders.rollback_failed', 'Failed to rollback order status update', rbErr);
      });
      logger.error('orders.status_update_failed', 'Failed to update order status', err, { orderId: req.params.id });
      return res.status(503).json({ error: 'Order status could not be updated.' });
    } finally {
      client.release();
    }
  });

  // Buyer: submit cancel or return request on own order
  router.post('/:id/return-request', async (req, res) => {
    const { type, reason } = req.body || {};
    if (
      (type !== 'cancel' && type !== 'return') ||
      typeof reason !== 'string' ||
      reason.trim().length < 4 ||
      reason.length > 1500
    ) {
      return res.status(400).json({ error: 'نوع درخواست یا دلیل آن معتبر نیست (حداقل ۴ کاراکتر).' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود است.' });

      const found = await pool.query(
        'SELECT id, status, return_request_status FROM public.orders WHERE id = $1 AND user_id = $2',
        [req.params.id, actor.uid]
      );
      if (!found.rowCount) return res.sendStatus(404);
      const order = found.rows[0];

      if (order.status === 'cancelled') {
        return res.status(400).json({ error: 'این سفارش قبلاً لغو شده است.' });
      }
      if (order.return_request_status === 'pending' || order.return_request_status === 'approved') {
        return res.status(409).json({ error: 'برای این سفارش قبلاً درخواست فعال ثبت شده است.' });
      }
      if (type === 'cancel' && !['submitted', 'processing'].includes(order.status)) {
        return res.status(400).json({ error: 'فقط سفارش‌های در انتظار یا در حال بررسی قابل درخواست لغو هستند.' });
      }
      if (type === 'return' && order.status !== 'completed') {
        return res.status(400).json({ error: 'درخواست مرجوعی فقط برای سفارش‌های تکمیل‌شده و تحویل‌داده امکان‌پذیر است.' });
      }

      const now = Date.now();
      const updated = await pool.query(
        `UPDATE public.orders
         SET return_request_status = 'pending',
             return_request_type = $1,
             return_reason = $2,
             return_requested_at = $3,
             return_resolved_at = NULL,
             return_admin_note = NULL
         WHERE id = $4 AND user_id = $5
         RETURNING id, return_request_status, return_request_type, return_reason, return_admin_note, return_requested_at, return_resolved_at`,
        [type, reason.trim(), now, req.params.id, actor.uid]
      );
      return res.json({ order: updated.rows[0] });
    } catch (err) {
      logger.error('orders.return_request_failed', 'Failed to submit return request', err, { orderId: req.params.id });
      return res.status(503).json({ error: 'ثبت درخواست ناموفق بود.' });
    }
  });

  // Admin: approve or reject buyer's return/cancellation request
  router.patch('/:id/return-request', async (req, res) => {
    const { decision, adminNote = '' } = req.body || {};
    if (
      (decision !== 'approved' && decision !== 'rejected') ||
      (adminNote != null && (typeof adminNote !== 'string' || adminNote.length > 1500))
    ) {
      return res.status(400).json({ error: 'نتیجه بررسی یا یادداشت معتبر نیست.' });
    }

    const client = await pool.connect().catch((err) => {
      logger.error('orders.db_connect_failed', 'Failed to acquire PostgreSQL connection', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id, status, user_id, invoice_number, customer_name, customer_phone, total_amount, payment_method,
                return_request_status, return_request_type
         FROM public.orders WHERE id = $1 FOR UPDATE`,
        [req.params.id]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      const order = found.rows[0];
      if (order.return_request_status !== 'pending') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'این سفارش درخواست در انتظار بررسی ندارد.' });
      }

      const nextOrderStatus =
        decision === 'approved' && order.return_request_type === 'cancel' ? 'cancelled' : order.status;
      const now = Date.now();
      const trimmedNote = typeof adminNote === 'string' && adminNote.trim() ? adminNote.trim() : null;
      const updated = await client.query(
        `UPDATE public.orders
         SET return_request_status = $1,
             return_admin_note = $2,
             return_resolved_at = $3,
             status = $4
         WHERE id = $5
         RETURNING id, status, return_request_status, return_request_type, return_reason, return_admin_note, return_requested_at, return_resolved_at`,
        [decision, trimmedNote, now, nextOrderStatus, req.params.id]
      );

      // Release redeemed coupon when either cancel or return is approved
      if (decision === 'approved') {
        await client.query('DELETE FROM public.coupon_redemptions WHERE order_id = $1', [req.params.id]);
      }

      await client.query('COMMIT');

      const requestTypeFa = order.return_request_type === 'return' ? 'مرجوعی' : 'لغو سفارش';
      const decisionLabel =
        decision === 'approved' ? `تایید درخواست ${requestTypeFa}` : `رد درخواست ${requestTypeFa}`;
      void notifyOrderEvent(pool, {
        purpose: 'order_status_update',
        userId: order.user_id,
        customerName: order.customer_name || 'کاربر گرامی',
        customerPhone: order.customer_phone || '',
        invoiceNumber: order.invoice_number,
        totalAmount: Number(order.total_amount || 0),
        paymentMethod: order.payment_method,
        statusLabel: decisionLabel,
        note: trimmedNote || undefined,
        smsMessage: `نتیجه درخواست ${requestTypeFa} برای سفارش ${order.invoice_number} در گالری dotVisionX: ${decisionLabel}`,
      });

      return res.json({ order: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch((rbErr) => {
        logger.warn('orders.rollback_failed', 'Failed to rollback return request update', rbErr);
      });
      logger.error('orders.return_decision_failed', 'Failed to resolve return request', err, { orderId: req.params.id });
      return res.status(503).json({ error: 'بروزرسانی وضعیت درخواست ناموفق بود.' });
    } finally {
      client.release();
    }
  });

  router.post('/', async (req, res) => {
    const token = localSessionToken(req);
    if (!token) {
      return res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'برای ثبت نهایی سفارش، ابتدا وارد حساب کاربری خود شوید.',
      });
    }

    const client = await pool.connect().catch((err) => {
      logger.error('orders.db_connect_failed', 'Failed to acquire PostgreSQL connection for order creation', err);
      return null;
    });
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      const user = await resolveLocalSession(client, token);
      if (!user) {
        return res.status(401).json({
          code: 'AUTH_REQUIRED',
          error: 'برای ثبت نهایی سفارش، ابتدا وارد حساب کاربری خود شوید.',
        });
      }
      if (user.is_suspended) {
        return res.status(403).json({ error: 'حساب کاربری شما مسدود است.' });
      }

      const {
        customerName,
        customerPhone,
        shippingAddress,
        postalCode,
        latitude,
        longitude,
        paymentMethod,
        receiptNumber,
        items,
        requestKey,
        couponCode,
      } = req.body || {};
      const makeLineKey = (productId: string, variantId?: unknown) =>
        `${productId}::${typeof variantId === 'string' ? variantId.trim() : ''}`;
      const normalizedCouponCode =
        typeof couponCode === 'string' && couponCode.trim() ? normalizeCouponCode(couponCode) : null;

      const normalizedName = typeof customerName === 'string' ? customerName.trim() : '';
      const normalizedPhone = normalizeIranMobile(customerPhone);
      const normalizedShippingAddress = typeof shippingAddress === 'string' ? shippingAddress.trim() : '';
      const resolvedPostalCode = normalizeIranPostalCode(postalCode ?? extractPostalCodeFromText(normalizedShippingAddress));
      const coords = normalizeCoordinates(latitude, longitude);

      if (normalizedName.length < 2 || normalizedName.length > 120) {
        return res.status(400).json({ error: 'نام تحویل‌گیرنده باید بین ۲ تا ۱۲۰ کاراکتر باشد.' });
      }
      if (!normalizedPhone) {
        return res.status(400).json({ error: 'شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).' });
      }
      if (normalizedShippingAddress.length < 10 || normalizedShippingAddress.length > 1000) {
        return res.status(400).json({ error: 'نشانی دقیق ارسال باید حداقل ۱۰ کاراکتر باشد.' });
      }
      if (!resolvedPostalCode) {
        return res.status(400).json({ error: 'کد پستی ۱۰ رقمی الزامی و باید معتبر باشد.' });
      }
      if (!coords.valid) {
        return res.status(400).json({ error: coords.error });
      }

      if (!['cod', 'card_to_card'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'شیوه پرداخت انتخاب‌شده معتبر نیست.' });
      }

      let normalizedReceipt: string | null = null;
      if (paymentMethod === 'card_to_card') {
        normalizedReceipt = normalizeReceiptNumber(receiptNumber);
        if (!normalizedReceipt) {
          return res.status(400).json({
            code: 'RECEIPT_REQUIRED',
            error: 'برای پرداخت کارت‌به‌کارت، درج شماره پیگیری معتبر (حداقل ۶ کاراکتر و بدون کاراکترهای غیرمجاز) الزامی است.',
          });
        }
      }

      if (
        (normalizedCouponCode != null && normalizedCouponCode.length > 40) ||
        !Array.isArray(items) ||
        items.length < 1 ||
        items.length > 100 ||
        items.some(
          (item) =>
            !item ||
            typeof item.product_id !== 'string' ||
            item.product_id.length > 120 ||
            (item.variant_id != null && (typeof item.variant_id !== 'string' || item.variant_id.length > 120)) ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 100 ||
            !Number.isSafeInteger(item.expected_price) ||
            item.expected_price < 0
        ) ||
        new Set(items.map((item) => makeLineKey(item.product_id, item.variant_id))).size !== items.length ||
        typeof requestKey !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestKey)
      ) {
        return res.status(400).json({ error: 'ساختار اقلام سفارش معتبر نیست.' });
      }

      await client.query('BEGIN');
      const keyHash = crypto.createHash('sha256').update(requestKey).digest('hex');
      const fingerprint = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            customerName: normalizedName,
            customerPhone: normalizedPhone,
            shippingAddress: normalizedShippingAddress,
            postalCode: resolvedPostalCode,
            paymentMethod,
            receiptNumber: normalizedReceipt ?? '',
            couponCode: normalizedCouponCode,
            items,
            userId: user.uid,
          })
        )
        .digest('hex');
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [keyHash]);
      const existing = await client.query(
        'SELECT invoice_number, total_amount, subtotal_amount, coupon_code, coupon_discount_amount, request_fingerprint FROM public.orders WHERE request_key_hash = $1',
        [keyHash]
      );
      if (existing.rowCount) {
        if (existing.rows[0].request_fingerprint !== fingerprint) {
          await client.query('ROLLBACK');
          return res.status(409).json({ code: 'ORDER_REQUEST_MISMATCH', error: 'Order request does not match the original.' });
        }
        await client.query('COMMIT');
        return res.json({
          invoice_number: existing.rows[0].invoice_number,
          total_amount: Number(existing.rows[0].total_amount),
          subtotal_amount: existing.rows[0].subtotal_amount == null ? Number(existing.rows[0].total_amount) : Number(existing.rows[0].subtotal_amount),
          coupon_code: existing.rows[0].coupon_code || null,
          coupon_discount_amount: Number(existing.rows[0].coupon_discount_amount || 0),
        });
      }

      if (normalizedReceipt) {
        const dupReceipt = await client.query(
          'SELECT 1 FROM public.orders WHERE receipt_number = $1 LIMIT 1',
          [normalizedReceipt]
        );
        if (dupReceipt.rowCount) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            code: 'DUPLICATE_RECEIPT_NUMBER',
            error: 'این شماره پیگیری کارت‌به‌کارت قبلاً برای سفارش دیگری ثبت شده است.',
          });
        }
      }

      const identifiers = Array.from(new Set(items.map((item) => item.product_id))).sort();
      const products = await client.query(
        `SELECT p.id, p.seller_id, p.title_fa, p.title_en, p.price, p.approved, p.stock_status, p.collection_id,
                p.category, p.category_slug, p.tags, p.material, p.description_fa, p.description_en,
                p.unit_label_fa, p.unit_label_en, p.max_order_qty, p.size_variants,
                p.discount_percent, p.discount_starts_at, p.discount_ends_at, p.discount_updated_at,
                c.discount_percent AS col_discount_percent, c.discount_starts_at AS col_discount_starts_at,
                c.discount_ends_at AS col_discount_ends_at, c.discount_updated_at AS col_discount_updated_at,
                cat.slug AS cat_slug, cat.name_fa AS cat_name_fa, cat.name_en AS cat_name_en,
                cat.base_type AS cat_base_type, cat.price_inquiry_only AS cat_price_inquiry_only,
                cat.show_last_price_on_inquiry AS cat_show_last_price,
                cat.unit_label_fa AS cat_unit_label_fa, cat.unit_label_en AS cat_unit_label_en,
                cat.max_order_qty AS cat_max_order_qty, cat.has_size_variants AS cat_has_size_variants
         FROM public.products p
         LEFT JOIN public.store_collections c ON c.id = p.collection_id
         LEFT JOIN public.categories cat ON cat.slug = COALESCE(p.category_slug, p.category)
         WHERE p.id = ANY($1::text[])
         ORDER BY p.id
         FOR SHARE OF p`,
        [identifiers]
      );
      const byId = new Map<string, any>(products.rows.map((product) => [product.id, product]));
      if (identifiers.some((id) => !byId.has(id))) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'یکی از آثار انتخاب‌شده دیگر در گالری موجود نیست.' });
      }
      const nowMs = Date.now();
      const unitPricesByLineKey = new Map<string, number>();
      const variantLabelByLineKey = new Map<string, string | null>();
      let subtotal = 0;
      let totalItemsCount = 0;
      for (const item of items) {
        const product = byId.get(item.product_id);
        const lineKey = makeLineKey(item.product_id, item.variant_id);
        const catSlug = product.cat_slug || product.category_slug || product.category || 'rug';
        const effectiveCats = product.cat_slug
          ? [
              {
                id: catSlug,
                slug: catSlug,
                nameFa: product.cat_name_fa || '',
                nameEn: product.cat_name_en || '',
                baseType: product.cat_base_type || product.category || 'rug',
                filtersConfig: [],
                hashtags: [],
                materialsConfig: [],
                sortOrder: 0,
                isActive: true,
                priceInquiryOnly: Boolean(product.cat_price_inquiry_only),
                showLastPriceOnInquiry: Boolean(product.cat_show_last_price),
                unitLabelFa: product.cat_unit_label_fa || undefined,
                unitLabelEn: product.cat_unit_label_en || undefined,
                maxOrderQty: product.cat_max_order_qty == null ? null : Number(product.cat_max_order_qty),
                hasSizeVariants: Boolean(product.cat_has_size_variants),
                createdAt: 0,
              },
            ]
          : undefined;
        const orderingRules = resolveProductOrderingRules(
          {
            titleFa: product.title_fa,
            titleEn: product.title_en,
            category: product.category,
            categorySlug: product.category_slug,
            tags: Array.isArray(product.tags) ? product.tags : [],
            material: product.material,
            descriptionFa: product.description_fa,
            descriptionEn: product.description_en,
            unitLabelFa: product.unit_label_fa,
            unitLabelEn: product.unit_label_en,
            maxOrderQty: product.max_order_qty == null ? null : Number(product.max_order_qty),
          },
          effectiveCats
        );
        if (orderingRules.priceInquiryOnly) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'کالاهای این دسته‌بندی فقط از طریق استعلام قیمت قابل ثبت هستند.' });
        }
        if (orderingRules.maxOrderQty != null && item.quantity > orderingRules.maxOrderQty) {
          await client.query('ROLLBACK');
          return res
            .status(400)
            .json({
              error: `حداکثر تعداد مجاز سفارش برای «${product.title_fa}» برابر با ${orderingRules.maxOrderQty} ${orderingRules.unitLabelFa} است.`,
            });
        }
        const variants = Array.isArray(product.size_variants) ? product.size_variants : [];
        const requestedVariantId = typeof item.variant_id === 'string' && item.variant_id.trim() ? item.variant_id.trim() : null;
        let matchedVariant: any = null;
        if (requestedVariantId) {
          matchedVariant = variants.find((v: any) => v && v.id === requestedVariantId) || null;
          if (!matchedVariant) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `اندازه انتخاب‌شده برای «${product.title_fa}» دیگر در دسترس نیست.` });
          }
        } else if (variants.length > 0 && product.cat_has_size_variants) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `انتخاب اندازه محصول برای «${product.title_fa}» الزامی است.` });
        }
        const rawPrice = matchedVariant ? Number(matchedVariant.price) : Number(product.price);
        if (!product.approved || product.stock_status !== 'in_stock' || (!matchedVariant && product.price === null) || !Number.isSafeInteger(rawPrice) || rawPrice < 0) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'قیمت یا موجودی یکی از آثار انتخابی تغییر کرده است. لطفاً سبد خرید را به‌روزرسانی و مجدداً بررسی کنید.' });
        }
        const effective = resolveEffectiveDiscount(
          {
            price: rawPrice,
            collectionId: product.collection_id,
            discountPercent: product.discount_percent,
            discountStartsAt: product.discount_starts_at,
            discountEndsAt: product.discount_ends_at,
            discountUpdatedAt: product.discount_updated_at,
          },
          product.collection_id
            ? {
                id: product.collection_id,
                discountPercent: product.col_discount_percent,
                discountStartsAt: product.col_discount_starts_at,
                discountEndsAt: product.col_discount_ends_at,
                discountUpdatedAt: product.col_discount_updated_at,
              }
            : null,
          nowMs
        );
        const finalUnitPrice = effective.finalPrice;
        if (finalUnitPrice === null || !Number.isSafeInteger(finalUnitPrice) || finalUnitPrice < 0 || finalUnitPrice !== item.expected_price) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'قیمت یا موجودی یکی از آثار انتخابی تغییر کرده است. لطفاً سبد خرید را به‌روزرسانی و مجدداً بررسی کنید.' });
        }
        unitPricesByLineKey.set(lineKey, finalUnitPrice);
        variantLabelByLineKey.set(
          lineKey,
          matchedVariant ? String(matchedVariant.label || `${matchedVariant.widthCm}×${matchedVariant.heightCm}`) : null
        );
        subtotal += finalUnitPrice * item.quantity;
        totalItemsCount += item.quantity;
        if (!Number.isSafeInteger(subtotal)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'جمع مبلغ سفارش نامعتبر است.' });
        }
      }

      // Coupon validation & atomic 1-time per profile redemption
      let couponDiscountAmount = 0;
      let finalTotal = subtotal;
      let redeemedCouponId: string | null = null;

      if (normalizedCouponCode) {
        const couponRes = await client.query(
          'SELECT * FROM public.coupons WHERE upper(code) = $1 FOR UPDATE',
          [normalizedCouponCode]
        );
        if (!couponRes.rowCount) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'کد تخفیف واردشده معتبر نیست.' });
        }
        const coupon = couponRes.rows[0];
        if (!coupon.is_active) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'این کد تخفیف غیرفعال شده است.' });
        }
        if (coupon.starts_at != null && nowMs < Number(coupon.starts_at)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'زمان اعتبار این کد تخفیف هنوز آغاز نشده است.' });
        }
        if (coupon.expires_at != null && nowMs > Number(coupon.expires_at)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'مهلت اعتبار این کد تخفیف به پایان رسیده است.' });
        }
        const alreadyUsed = await client.query(
          'SELECT 1 FROM public.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2 LIMIT 1',
          [coupon.id, user.uid]
        );
        if (alreadyUsed.rowCount) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'هر حساب کاربری تنها یک بار مجاز به استفاده از این کد تخفیف است.',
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
          await client.query('ROLLBACK');
          return res.status(400).json({
            error:
              calc.reason === 'min_order_not_met'
                ? `حداقل مبلغ سبد برای این کد تخفیف ${Number(coupon.min_order_amount).toLocaleString('fa-IR')} تومان است.`
                : 'امکان اعمال این کد تخفیف وجود ندارد.',
          });
        }
        couponDiscountAmount = calc.discountAmount;
        finalTotal = calc.finalTotal;
        redeemedCouponId = String(coupon.id);
      }

      const id = crypto.randomUUID();
      const invoice = (await client.query("SELECT 'DVX-' || replace(gen_random_uuid()::text, '-', '') AS number")).rows[0].number;
      const shippingDisplay = normalizedShippingAddress.includes(resolvedPostalCode)
        ? normalizedShippingAddress
        : `${normalizedShippingAddress} (کد پستی: ${resolvedPostalCode})`;
      const notes = `Payment: ${paymentMethod}${normalizedReceipt ? `; receipt: ${normalizedReceipt}` : ''}`;

      await client.query(
        `INSERT INTO public.orders
          (id, invoice_number, user_id, customer_name, customer_phone, shipping_address,
           payment_method, receipt_number, shipping_latitude, shipping_longitude,
           notes, subtotal_amount, coupon_code, coupon_discount_amount, total_amount, request_key_hash, request_fingerprint)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          id,
          invoice,
          user.uid,
          normalizedName,
          normalizedPhone,
          shippingDisplay,
          paymentMethod,
          normalizedReceipt,
          coords.latitude,
          coords.longitude,
          notes,
          subtotal,
          normalizedCouponCode,
          couponDiscountAmount,
          finalTotal,
          keyHash,
          fingerprint,
        ]
      );
      for (const item of items) {
        const product = byId.get(item.product_id);
        const lineKey = makeLineKey(item.product_id, item.variant_id);
        const unitPrice = unitPricesByLineKey.get(lineKey) ?? Number(product.price);
        const variantLabel = variantLabelByLineKey.get(lineKey) ?? null;
        const variantId = typeof item.variant_id === 'string' && item.variant_id.trim() ? item.variant_id.trim() : null;
        await client.query(
          'INSERT INTO public.order_items (id, order_id, product_id, seller_id, product_title, quantity, unit_price, variant_id, variant_label) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [crypto.randomUUID(), id, product.id, product.seller_id, product.title_fa, item.quantity, unitPrice, variantId, variantLabel]
        );
      }
      if (redeemedCouponId) {
        await client.query(
          `INSERT INTO public.coupon_redemptions (id, coupon_id, user_id, order_id, discount_amount, redeemed_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [crypto.randomUUID(), redeemedCouponId, user.uid, id, couponDiscountAmount, nowMs]
        );
      }
      await client.query('COMMIT');

      void notifyOrderEvent(pool, {
        purpose: 'order_confirmation',
        userId: user.uid,
        emailFallback: user.email,
        customerName: normalizedName,
        customerPhone: normalizedPhone,
        invoiceNumber: invoice,
        totalAmount: finalTotal,
        itemsCount: totalItemsCount,
        paymentMethod,
        statusLabel: ORDER_STATUS_LABELS_FA.submitted,
        smsMessage: `سفارش شما به شماره ${invoice} با مبلغ ${finalTotal.toLocaleString('fa-IR')} تومان در گالری dotVisionX ثبت شد.`,
      });

      return res.status(201).json({
        invoice_number: invoice,
        subtotal_amount: subtotal,
        coupon_code: normalizedCouponCode,
        coupon_discount_amount: couponDiscountAmount,
        total_amount: finalTotal,
        payment_method: paymentMethod,
        receipt_number: normalizedReceipt,
      });
    } catch (err: any) {
      await client.query('ROLLBACK').catch((rbErr) => {
        logger.warn('orders.rollback_failed', 'Failed to rollback order creation transaction', rbErr);
      });
      const classified = classifyOrderSaveError(err);
      if (classified.status === 409) {
        logger.warn('orders.save_conflict', 'Order creation conflict', err, { code: classified.code });
      } else {
        logger.error('orders.save_failed', 'Failed to save order', err);
      }
      return res.status(classified.status).json({ code: classified.code, error: classified.error });
    } finally {
      client.release();
    }
  });
  return router;
}
