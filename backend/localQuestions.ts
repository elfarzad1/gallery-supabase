import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logger } from './logger';

function mapQuestionRow(row: any, includeEmail = false) {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    productTitle: String(row.product_title || ''),
    productImageUrl: row.product_image_url ? String(row.product_image_url) : null,
    sellerId: row.seller_id ? String(row.seller_id) : null,
    userId: String(row.user_id),
    userName: String(row.user_name || 'کاربر'),
    ...(includeEmail && row.user_email ? { userEmail: String(row.user_email) } : {}),
    question: String(row.question),
    answer: row.answer ? String(row.answer) : null,
    answeredById: row.answered_by_id ? String(row.answered_by_id) : null,
    answeredByName: row.answered_by_name ? String(row.answered_by_name) : null,
    answeredByRole: row.answered_by_role ? String(row.answered_by_role) : null,
    moderationStatus: (['pending', 'approved', 'rejected'].includes(row.moderation_status)
      ? row.moderation_status
      : 'pending') as 'pending' | 'approved' | 'rejected',
    createdAt: Number(row.created_at),
    answeredAt: row.answered_at == null ? null : Number(row.answered_at),
  };
}

export function localQuestionsRouter(pool: Pool) {
  const router = express.Router();

  // Strictly public approved product Q&A (unapproved questions are never shown under product posts)
  router.get('/product/:productId', async (req, res) => {
    const productId = String(req.params.productId || '').trim();
    if (!productId || productId.length > 120) return res.sendStatus(400);

    try {
      const result = await pool.query(
        `SELECT q.*, p.image_url AS product_image_url
         FROM public.product_questions q
         JOIN public.products p ON p.id = q.product_id
         WHERE q.product_id = $1
           AND p.approved = true
           AND q.moderation_status = 'approved'
         ORDER BY (q.answer IS NOT NULL) DESC, q.created_at DESC
         LIMIT 200`,
        [productId]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ questions: result.rows.map((r) => mapQuestionRow(r, false)) });
    } catch (err) {
      logger.error('questions.product_list_failed', 'Failed to load product questions', err, { productId });
      return res.status(503).json({ error: 'Questions unavailable.' });
    }
  });

  // Buyer: fetch own submitted questions and their moderation status
  router.get('/my', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);

      const result = await pool.query(
        `SELECT q.*, p.image_url AS product_image_url
         FROM public.product_questions q
         LEFT JOIN public.products p ON p.id = q.product_id
         WHERE q.user_id = $1
         ORDER BY q.created_at DESC
         LIMIT 500`,
        [actor.uid]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ questions: result.rows.map((r) => mapQuestionRow(r, false)) });
    } catch (err) {
      logger.error('questions.my_list_failed', 'Failed to load user questions', err);
      return res.status(503).json({ error: 'Questions unavailable.' });
    }
  });

  // Admin / Seller Q&A management inbox (pending first for moderation)
  router.get('/manage', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin' && actor.role !== 'seller') return res.sendStatus(403);

      const result =
        actor.role === 'admin'
          ? await pool.query(
              `SELECT q.*, p.image_url AS product_image_url, u.email AS user_email
               FROM public.product_questions q
               LEFT JOIN public.products p ON p.id = q.product_id
               LEFT JOIN public.users u ON u.uid = q.user_id
               ORDER BY (q.moderation_status = 'pending') DESC, (q.answer IS NULL) DESC, q.created_at DESC
               LIMIT 1000`
            )
          : await pool.query(
              `SELECT q.*, p.image_url AS product_image_url
               FROM public.product_questions q
               LEFT JOIN public.products p ON p.id = q.product_id
               WHERE q.seller_id = $1 OR p.seller_id = $1
               ORDER BY (q.answer IS NULL) DESC, q.created_at DESC
               LIMIT 1000`,
              [actor.uid]
            );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        questions: result.rows.map((r) => mapQuestionRow(r, actor.role === 'admin')),
      });
    } catch (err) {
      logger.error('questions.manage_list_failed', 'Failed to load Q&A management inbox', err);
      return res.status(503).json({ error: 'Questions management unavailable.' });
    }
  });

  // Authenticated buyer asks a question (always starts in 'pending' until Admin approves)
  router.post('/', async (req, res) => {
    const { productId, question } = req.body || {};
    if (
      typeof productId !== 'string' ||
      !productId.trim() ||
      productId.length > 120 ||
      typeof question !== 'string' ||
      question.trim().length < 4 ||
      question.length > 2000
    ) {
      return res.status(400).json({ error: 'متن پرسش باید حداقل ۴ کاراکتر باشد.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود شده است.' });

      const inserted = await pool.query(
        `INSERT INTO public.product_questions
          (id, product_id, product_title, seller_id, user_id, user_name, question, moderation_status, created_at)
         SELECT $1, p.id, p.title_fa, p.seller_id, $2, $3, $4, 'pending', $5
         FROM public.products p
         WHERE p.id = $6 AND p.approved = true
         RETURNING *`,
        [crypto.randomUUID(), actor.uid, actor.display_name, question.trim(), Date.now(), productId.trim()]
      );
      if (!inserted.rowCount) {
        return res.status(404).json({ error: 'محصول مورد نظر در دسترس نیست.' });
      }
      return res.status(201).json({ question: mapQuestionRow(inserted.rows[0], false) });
    } catch (err) {
      logger.error('questions.create_failed', 'Failed to create question', err, { productId });
      return res.status(503).json({ error: 'ثبت پرسش ناموفق بود.' });
    }
  });

  // Admin or product's owning Seller posts/edits official answer
  // Only Admin answering auto-publishes; Seller replies preserve existing moderation_status until Admin approves.
  router.patch('/:id/answer', async (req, res) => {
    const { answer } = req.body || {};
    if (typeof answer !== 'string' || answer.trim().length < 2 || answer.length > 3000) {
      return res.status(400).json({ error: 'متن پاسخ معتبر نیست.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin' && actor.role !== 'seller') return res.sendStatus(403);

      const updated = await pool.query(
        `UPDATE public.product_questions q
         SET answer = $1,
             answered_by_id = $2,
             answered_by_name = $3,
             answered_by_role = $4,
             answered_at = $5,
             moderation_status = CASE WHEN $4 = 'admin' THEN 'approved' ELSE q.moderation_status END
         WHERE q.id = $6
           AND (
             $4 = 'admin'
             OR q.seller_id = $2
             OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = q.product_id AND p.seller_id = $2)
           )
         RETURNING *`,
        [answer.trim(), actor.uid, actor.display_name, actor.role, Date.now(), req.params.id]
      );
      if (!updated.rowCount) return res.sendStatus(404);
      return res.json({ question: mapQuestionRow(updated.rows[0], actor.role === 'admin') });
    } catch (err) {
      logger.error('questions.answer_failed', 'Failed to answer question', err, { questionId: req.params.id });
      return res.status(503).json({ error: 'ثبت پاسخ ناموفق بود.' });
    }
  });

  // Admin: moderate question visibility ('pending' | 'approved' | 'rejected')
  router.patch('/:id/moderate', async (req, res) => {
    const nextStatus = req.body?.status;
    if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ error: 'وضعیت نامعتبر است.' });
    }
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const updated = await pool.query(
        'UPDATE public.product_questions SET moderation_status = $1 WHERE id = $2 RETURNING *',
        [nextStatus, req.params.id]
      );
      if (!updated.rowCount) return res.sendStatus(404);
      return res.json({ question: mapQuestionRow(updated.rows[0], true) });
    } catch (err) {
      logger.error('questions.moderate_failed', 'Failed to moderate question', err, { questionId: req.params.id });
      return res.status(503).json({ error: 'بروزرسانی وضعیت پرسش ناموفق بود.' });
    }
  });

  // Delete question (Admin, author, or owning Seller)
  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const deleted = await pool.query(
        `DELETE FROM public.product_questions q
         WHERE q.id = $1
           AND (
             $2 = 'admin'
             OR q.user_id = $3
             OR ($2 = 'seller' AND (q.seller_id = $3 OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = q.product_id AND p.seller_id = $3)))
           )
         RETURNING q.id`,
        [req.params.id, actor.role, actor.uid]
      );
      if (!deleted.rowCount) return res.sendStatus(404);
      return res.json({ ok: true });
    } catch (err) {
      logger.error('questions.delete_failed', 'Failed to delete question', err, { questionId: req.params.id });
      return res.status(503).json({ error: 'حذف پرسش ناموفق بود.' });
    }
  });

  return router;
}
