import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCountdown,
  getFriendlyErrorMessage,
  isValidEmailFormat,
  toAsciiDigits,
  validateLoginFields,
  validateRecoveryVerifyFields,
  validateSignupFields,
} from './authFormHelpers.ts';

test('toAsciiDigits converts Persian and Arabic digits to ASCII', () => {
  assert.equal(toAsciiDigits('۱۲۳۴۵۶'), '123456');
  assert.equal(toAsciiDigits('٠٩١٢٣٤٥٦٧٨٩'), '09123456789');
  assert.equal(toAsciiDigits('code-42'), 'code-42');
});

test('formatCountdown formats seconds into mm:ss', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(-5), '00:00');
});

test('isValidEmailFormat validates standard emails and rejects malformed values', () => {
  assert.equal(isValidEmailFormat('collector@gallery.com'), true);
  assert.equal(isValidEmailFormat('  User.Name@Example.IR '), true);
  assert.equal(isValidEmailFormat('not-an-email'), false);
  assert.equal(isValidEmailFormat('a@b'), false);
  assert.equal(isValidEmailFormat(''), false);
});

test('validateLoginFields validates email and non-empty password', () => {
  const badEmail = validateLoginFields({ email: 'bad', password: 'secret', isFa: false });
  assert.equal(badEmail.ok, false);

  const emptyPw = validateLoginFields({ email: 'user@example.com', password: '', isFa: true });
  assert.equal(emptyPw.ok, false);

  const valid = validateLoginFields({ email: '  USER@Example.com ', password: 'mypassword', isFa: false });
  assert.deepEqual(valid, { ok: true, email: 'user@example.com' });
});

test('validateSignupFields enforces name, email, 8+ char password, and terms without email verification', () => {
  const noName = validateSignupFields({
    displayName: '   ',
    email: 'a@b.com',
    password: 'password123',
    acceptedTerms: true,
    isFa: false,
  });
  assert.equal(noName.ok, false);

  const shortPw = validateSignupFields({
    displayName: 'Sara',
    email: 'sara@example.com',
    password: '1234567',
    acceptedTerms: true,
    isFa: false,
  });
  assert.equal(shortPw.ok, false);

  const noTerms = validateSignupFields({
    displayName: 'Sara',
    email: 'sara@example.com',
    password: 'password123',
    acceptedTerms: false,
    isFa: true,
  });
  assert.equal(noTerms.ok, false);

  const ok = validateSignupFields({
    displayName: '  Sara Bahrami ',
    email: ' Sara@Example.com ',
    password: 'password123',
    acceptedTerms: true,
    isFa: true,
  });
  assert.deepEqual(ok, { ok: true, email: 'sara@example.com', displayName: 'Sara Bahrami' });
});

test('validateRecoveryVerifyFields converts Persian digits and checks password confirmation', () => {
  const mismatch = validateRecoveryVerifyFields({
    code: '۱۲۳۴۵۶',
    newPassword: 'password123',
    confirmPassword: 'different123',
    isFa: false,
  });
  assert.equal(mismatch.ok, false);

  const ok = validateRecoveryVerifyFields({
    code: '۱۲۳۴۵۶',
    newPassword: 'password123',
    confirmPassword: 'password123',
    isFa: false,
  });
  assert.deepEqual(ok, { ok: true, digits: '123456' });
});

test('getFriendlyErrorMessage maps English API errors to Persian messages', () => {
  const dup = getFriendlyErrorMessage('This email is already registered.');
  assert.ok(dup.farsi.includes('قبلاً ثبت نام شده'));

  const creds = getFriendlyErrorMessage('Invalid credentials');
  assert.ok(creds.farsi.includes('اشتباه است'));
});
