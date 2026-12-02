import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyOrderSaveError } from './orderErrors';

test('classifyOrderSaveError distinguishes coupon_redemptions, request_key_hash, invoice_number, and fallback errors', () => {
  const couponDup = classifyOrderSaveError({
    code: '23505',
    constraint: 'coupon_redemptions_coupon_id_user_id_key',
    table: 'coupon_redemptions',
  });
  assert.equal(couponDup.status, 409);
  assert.equal(couponDup.code, 'COUPON_ALREADY_REDEEMED');

  const idempotencyDup = classifyOrderSaveError({
    code: '23505',
    constraint: 'orders_request_key_hash_unique',
    table: 'orders',
  });
  assert.equal(idempotencyDup.status, 409);
  assert.equal(idempotencyDup.code, 'DUPLICATE_ORDER_REQUEST');

  const invoiceDup = classifyOrderSaveError({
    code: '23505',
    constraint: 'orders_invoice_number_key',
    table: 'orders',
  });
  assert.equal(invoiceDup.status, 409);
  assert.equal(invoiceDup.code, 'INVOICE_CONFLICT');

  const receiptDup = classifyOrderSaveError({
    code: '23505',
    constraint: 'idx_orders_receipt_number_unique',
    table: 'orders',
  });
  assert.equal(receiptDup.status, 409);
  assert.equal(receiptDup.code, 'DUPLICATE_RECEIPT_NUMBER');

  const genericDup = classifyOrderSaveError({
    code: '23505',
    constraint: 'orders_some_other_key',
  });
  assert.equal(genericDup.status, 409);
  assert.equal(genericDup.code, 'ORDER_CONFLICT');

  const dbDown = classifyOrderSaveError({
    code: 'ECONNREFUSED',
  });
  assert.equal(dbDown.status, 503);
  assert.equal(dbDown.code, 'ORDER_SAVE_FAILED');
});
