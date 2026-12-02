import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ClientErrorDeduplicator,
  buildClientErrorPayload,
  sanitizeReportUrl,
} from './clientErrorReporter.ts';

describe('clientErrorReporter', () => {
  it('redacts sensitive query parameters and truncates long payloads', () => {
    const cleanedUrl = sanitizeReportUrl('https://dotvisionx.com/reset?token=secret123&tab=profile');
    assert.equal(cleanedUrl, '/reset?token=REDACTED&tab=profile');

    const payload = buildClientErrorPayload({
      source: 'error-boundary',
      name: 'TypeError',
      message: 'x'.repeat(700),
      stack: 's'.repeat(2500),
      componentStack: 'c'.repeat(2000),
      url: 'https://dotvisionx.com/checkout?otp=999111',
    });

    assert.ok(payload);
    assert.equal(payload.source, 'error-boundary');
    assert.equal(payload.name, 'TypeError');
    assert.equal(payload.message.length, 500);
    assert.equal(payload.stack?.length, 2000);
    assert.equal(payload.componentStack?.length, 1500);
    assert.equal(payload.url, '/checkout?otp=REDACTED');
  });

  it('deduplicates repeated errors and enforces per-session cap', () => {
    const dedup = new ClientErrorDeduplicator(60_000, 3);
    assert.equal(dedup.shouldSend({ source: 'error-boundary', name: 'Error', message: 'Boom' }, 1000), true);
    assert.equal(dedup.shouldSend({ source: 'error-boundary', name: 'Error', message: 'Boom' }, 2000), false);
    assert.equal(dedup.shouldSend({ source: 'error-boundary', name: 'Error', message: 'Boom' }, 70_000), true);
    assert.equal(dedup.shouldSend({ source: 'window-error', name: 'Error', message: 'Other' }, 70_500), true);
    assert.equal(dedup.shouldSend({ source: 'window-error', name: 'Error', message: 'Third' }, 71_000), false);
  });
});
