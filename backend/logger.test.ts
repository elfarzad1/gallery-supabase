import test from 'node:test';
import assert from 'node:assert/strict';
import { anonymizeIp, getCurrentRequestId, redactSensitiveValue, requestContextMiddleware, serializeLogError } from './logger';

test('anonymizeIp masks IPv4 host octet and IPv6 interface bits while preserving prefix', () => {
  assert.equal(anonymizeIp('203.0.113.42'), '203.0.113.0/24');
  assert.equal(anonymizeIp('::ffff:198.51.100.77'), '198.51.100.0/24');
  assert.equal(anonymizeIp('::1'), '::1/128');
  assert.equal(anonymizeIp('2001:db8:85a3:0:0:8a2e:370:7334'), '2001:db8:85a3::/48');
  assert.equal(anonymizeIp('unknown'), undefined);
});

test('redactSensitiveValue masks secrets recursively', () => {
  const cleaned = redactSensitiveValue({
    email: 'artist@example.com',
    password: 'super-secret-password',
    nested: {
      authToken: 'secret-jwt-token',
      safeCount: 3,
    },
  }) as any;

  assert.equal(cleaned.email, 'artist@example.com');
  assert.equal(cleaned.password, '[REDACTED]');
  assert.equal(cleaned.nested.authToken, '[REDACTED]');
  assert.equal(cleaned.nested.safeCount, 3);
});

test('serializeLogError extracts pg error fields cleanly', () => {
  const err = Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
    constraint: 'coupon_redemptions_coupon_id_user_id_key',
    table: 'coupon_redemptions',
  });
  const serialized = serializeLogError(err)!;
  assert.equal(serialized.code, '23505');
  assert.equal(serialized.constraint, 'coupon_redemptions_coupon_id_user_id_key');
  assert.equal(serialized.table, 'coupon_redemptions');
});

test('requestContextMiddleware assigns X-Request-Id and binds AsyncLocalStorage store', () => {
  const headers: Record<string, string> = {};
  const finishListeners: Array<() => void> = [];
  const req: any = {
    headers: { 'x-request-id': 'req-12345678' },
    method: 'POST',
    path: '/api/local-orders',
    originalUrl: '/api/local-orders',
  };
  const res: any = {
    statusCode: 200,
    setHeader(name: string, val: string) {
      headers[name] = val;
    },
    on(evt: string, cb: () => void) {
      if (evt === 'finish') finishListeners.push(cb);
    },
  };

  let insideRequestId: string | undefined;
  requestContextMiddleware(req, res, () => {
    insideRequestId = getCurrentRequestId();
  });

  assert.equal(headers['X-Request-Id'], 'req-12345678');
  assert.equal(req.requestId, 'req-12345678');
  assert.equal(insideRequestId, 'req-12345678');
});
