import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logger } from './logger';

export function localReviewsRouter(pool: Pool) {
  const router = express.Router();
  const BASE_COLUMNS =
    "r.id, r.product_id, r.product_title, r.seller_id, r.seller_name, r.user_id, r.user_name, r.rating, r.comment, r.is_flagged_by_ai, r.ai_moderation_reason, COALESCE(r.moderation_status, 'approved') AS moderation_status, r.created_at";

  router.get('/', async (req, res) => {
    if (req.query.productId !== undefined && (typeof req.query.productId !== 'string' || req.query.productId.length > 120)) {
      return res.sendStatus(400);
    }
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';

    try {
      const token = localSessionToken(req);
      const actor = token ? await resolveLocalSession(pool, token) : null;
      if (token && !actor) return res.sendStatus(401);

      res.setHeader('Cache-Control', 'no-store');

      if (scope === 'mine') {
        if (!actor) return res.sendStatus(401);
        const result = await pool.query(
          `SELECT ${BASE_COLUMNS}, p.image_url AS product_image_url
           FROM public.product_reviews r
           LEFT JOIN public.products p ON p.id = r.product_id
           WHERE r.user_id = $1
           ORDER BY r.created_at DESC LIMIT 2000`,
          [actor.uid]
        );
        return res.json({ reviews: result.rows });
      }

      if (scope === 'manage') {
        if (!actor) return res.sendStatus(401);
        if (actor.role !== 'admin' && actor.role !== 'seller') return res.sendStatus(403);
        const result =
          actor.role === 'admin'
            ? await pool.query(
                `SELECT ${BASE_COLUMNS}, r.user_email, p.image_url AS product_image_url
                 FROM public.product_reviews r
                 LEFT JOIN public.products p ON p.id = r.product_id
                 WHERE ($1::text IS NULL OR r.product_id = $1)
                 ORDER BY r.created_at DESC LIMIT 10000`,
                [req.query.productId || null]
              )
            : await pool.query(
                `SELECT ${BASE_COLUMNS}, p.image_url AS product_image_url
                 FROM public.product_reviews r
                 LEFT JOIN public.products p ON p.id = r.product_id
                 WHERE (r.seller_id = $1 OR p.seller_id = $1)
                   AND ($2::text IS NULL OR r.product_id = $2)
                 ORDER BY r.created_at DESC LIMIT 10000`,
                [actor.uid, req.query.productId || null]
              );
        return res.json({ reviews: result.rows });
      }

      const result = await pool.query(
        `SELECT ${BASE_COLUMNS}
         FROM public.product_reviews r
         JOIN public.products p ON p.id = r.product_id
         WHERE p.approved = true
           AND COALESCE(r.moderation_status, 'approved') = 'approved'
           AND ($1::text IS NULL OR r.product_id = $1)
         ORDER BY r.created_at DESC LIMIT 10000`,
        [req.query.productId || null]
      );
      return res.json({ reviews: result.rows });
    } catch (err) {
      logger.error('reviews.list_failed', 'Failed to list product reviews', err, { scope });
      return res.status(503).json({ error: 'Reviews unavailable.' });
    }
  });

  router.post('/', async (req, res) => {
    const { productId, rating, comment } = req.body || {};
    if (
      typeof productId !== 'string' ||
      !productId ||
      productId.length > 120 ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      typeof comment !== 'string' ||
      !comment.trim() ||
      comment.length > 4000
    ) {
      return res.sendStatus(400);
    }
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود شده است.' });
      const result = await pool.query(
        `INSERT INTO public.product_reviews
          (id, product_id, product_title, seller_id, seller_name, user_id, user_name, user_email, rating, comment, moderation_status)
         SELECT $1, p.id, p.title_fa, p.seller_id, p.seller_name, $2, $3, $4, $5, $6, 'pending'
         FROM public.products p
         WHERE p.id = $7 AND p.approved = true
         RETURNING id, product_id, product_title, seller_id, seller_name, user_id, user_name, rating, comment, is_flagged_by_ai, ai_moderation_reason, moderation_status, created_at`,
        [crypto.randomUUID(), actor.uid, actor.display_name, actor.email, rating, comment.trim(), productId]
      );
      if (!result.rowCount) return res.status(404).json({ error: 'Product unavailable.' });
      return res.status(201).json({ review: result.rows[0] });
    } catch (err) {
      logger.error('reviews.create_failed', 'Failed to save product review', err, { productId });
      return res.status(503).json({ error: 'Review could not be saved.' });
    }
  });

  router.patch('/:id/status', async (req, res) => {
    const nextStatus = req.body?.status;
    if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid review moderation status.' });
    }
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const updated = await pool.query(
        `UPDATE public.product_reviews
         SET moderation_status = $1
         WHERE id = $2
         RETURNING id, product_id, product_title, seller_id, seller_name, user_id, user_name, user_email, rating, comment, is_flagged_by_ai, ai_moderation_reason, moderation_status, created_at`,
        [nextStatus, req.params.id]
      );
      if (!updated.rowCount) return res.sendStatus(404);
      return res.json({ review: updated.rows[0] });
    } catch (err) {
      logger.error('reviews.status_update_failed', 'Failed to update review moderation status', err, { reviewId: req.params.id });
      return res.status(503).json({ error: 'Review status could not be updated.' });
    }
  });

  router.post('/purge', async (req, res) => {
    const months = req.body?.months;
    if (!Number.isInteger(months) || months < 1 || months > 1200) return res.sendStatus(400);
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.product_reviews WHERE created_at < $1', [
        Date.now() - months * 30 * 86400000,
      ]);
      return res.json({ deletedCount: deleted.rowCount });
    } catch (err) {
      logger.error('reviews.purge_failed', 'Failed to purge old reviews', err, { months });
      return res.status(503).json({ error: 'Reviews could not be removed.' });
    }
  });

  router.post('/delete-flagged', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.product_reviews WHERE is_flagged_by_ai = true');
      return res.json({ deletedCount: deleted.rowCount });
    } catch (err) {
      logger.error('reviews.delete_flagged_failed', 'Failed to delete flagged reviews', err);
      return res.status(503).json({ error: 'Flagged reviews could not be removed.' });
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const deleted = await pool.query(
        `DELETE FROM public.product_reviews r
         WHERE r.id = $1
           AND (
             $2 = 'admin'
             OR r.user_id = $3
             OR ($2 = 'seller' AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = r.product_id AND p.seller_id = $3))
           )
         RETURNING r.id`,
        [req.params.id, actor.role, actor.uid]
      );
      if (!deleted.rowCount) return res.sendStatus(404);
      return res.json({ ok: true });
    } catch (err) {
      logger.error('reviews.delete_failed', 'Failed to delete review', err, { reviewId: req.params.id });
      return res.status(503).json({ error: 'Review could not be removed.' });
    }
  });

  return router;
}
