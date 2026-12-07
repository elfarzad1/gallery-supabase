import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LIMITS,
  hasDangerousCharacters,
  normalizeDigitsToAscii,
  sanitizeCodeInput,
  sanitizeEmailInput,
  sanitizeNumericString,
  sanitizePasswordInput,
  sanitizePhoneInput,
  sanitizeSearchQuery,
  sanitizeTextInput,
} from './inputSanitizer';

describe('inputSanitizer', () => {
  it('strips script tags, angle brackets, event handlers, and dangerous URI schemes while keeping typing spaces', () => {
    const payload = '<script>alert(1)</script>سلام دنیا onclick=evil() javascript:void(0) `test` ';
    const cleaned = sanitizeTextInput(payload, { maxLength: 120 });
    assert.equal(cleaned.includes('<'), false);
    assert.equal(cleaned.includes('>'), false);
    assert.equal(cleaned.includes('`'), false);
    assert.equal(/script|javascript:|onclick=/i.test(cleaned), false);
    assert.equal(cleaned.includes('سلام دنیا'), true);
    assert.equal(cleaned.endsWith(' '), true);
    assert.equal(hasDangerousCharacters(payload), true);
    assert.equal(hasDangerousCharacters(cleaned), false);
  });

  it('enforces maxLength character limits on search and long descriptions', () => {
    const longQuery = 'آ'.repeat(200);
    assert.equal(sanitizeSearchQuery(longQuery).length, INPUT_LIMITS.search);

    const longMessage = 'hello '.repeat(500);
    assert.equal(
      sanitizeTextInput(longMessage, { maxLength: INPUT_LIMITS.message, multiline: true }).length,
      INPUT_LIMITS.message
    );
  });

  it('collapses newlines when multiline is false and preserves newlines when multiline is true', () => {
    assert.equal(sanitizeTextInput('line1\nline2', { multiline: false }), 'line1 line2');
    assert.equal(sanitizeTextInput('line1\nline2', { multiline: true }), 'line1\nline2');
  });

  it('normalizes Persian/Arabic numerals and cleans phone, postal code, email, password, and promo codes', () => {
    assert.equal(normalizeDigitsToAscii('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.equal(sanitizePhoneInput('۰۹۱۲-۳۴۵-۶۷۸۹ <script>'), '0912-345-6789 ');
    assert.equal(sanitizeNumericString('۱۲۳۴۵-۶۷۸۹۰abc', INPUT_LIMITS.postalCode), '1234567890');
    assert.equal(sanitizeEmailInput(' collector@example.com<script> '), 'collector@example.com');
    assert.equal(sanitizeCodeInput('vip-۲۵!<script>'), 'VIP-25');
    assert.equal(sanitizePasswordInput('Pass@123!\u0000#'), 'Pass@123!#');
  });
});

