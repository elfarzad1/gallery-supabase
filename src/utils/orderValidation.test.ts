import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIranMobile,
  normalizeIranPostalCode,
  normalizeReceiptNumber,
  validateShippingDetails,
  canTransitionOrderStatus,
  getAllowedNextOrderStatuses,
} from './orderValidation';

describe('orderValidation', () => {
  it('normalizes Persian digits and formats Iranian mobile numbers', () => {
    assert.equal(normalizeIranMobile('۰۹۱۲-۳۴۵-۶۷۸۹'), '09123456789');
    assert.equal(normalizeIranMobile('+989351112233'), '09351112233');
    assert.equal(normalizeIranMobile('00989121234567'), '09121234567');
    assert.equal(normalizeIranMobile('9121234567'), '09121234567');
    assert.equal(normalizeIranMobile('02188997766'), null);
    assert.equal(normalizeIranMobile('091234'), null);
  });

  it('requires valid 10-digit Iranian postal codes without leading zero or all identical digits', () => {
    assert.equal(normalizeIranPostalCode('۱۴۳۹۸-۵۴۳۲۱'), '1439854321');
    assert.equal(normalizeIranPostalCode('1111111111'), null);
    assert.equal(normalizeIranPostalCode('0123456789'), null);
    assert.equal(normalizeIranPostalCode('12345'), null);
  });

  it('validates complete shipping details including address length and coordinates', () => {
    const missingPostal = validateShippingDetails({
      recipientName: 'سارا رضایی',
      recipientPhone: '۰۹۱۲۰۰۰۰۱۱۱',
      province: 'تهران',
      city: 'تهران',
      address: 'خیابان ولیعصر، پلاک ۴۲، واحد ۳',
      postalCode: '',
    });
    assert.equal(missingPostal.valid, false);

    const shortAddress = validateShippingDetails({
      recipientName: 'سارا رضایی',
      recipientPhone: '09120000111',
      province: 'تهران',
      city: 'تهران',
      address: 'تهران',
      postalCode: '1439854321',
    });
    assert.equal(shortAddress.valid, false);

    const validResult = validateShippingDetails({
      recipientName: 'سارا رضایی',
      recipientPhone: '۰۹۱۲۰۰۰۰۱۱۱',
      province: 'تهران',
      city: 'تهران',
      address: 'خیابان ولیعصر، کوچه سوم، پلاک ۱۲، واحد ۴',
      postalCode: '۱۴۳۹۸-۵۴۳۲۱',
      latitude: 35.72191234,
      longitude: 51.33478912,
    });
    assert.equal(validResult.valid, true);
    if (validResult.valid) {
      assert.equal(validResult.normalized.recipientPhone, '09120000111');
      assert.equal(validResult.normalized.postalCode, '1439854321');
      assert.equal(validResult.normalized.latitude, 35.721912);
      assert.equal(validResult.normalized.longitude, 51.334789);
    }
  });

  it('validates card_to_card receipt numbers strictly', () => {
    assert.equal(normalizeReceiptNumber('۱۲۳۴۵۶۷۸'), '12345678');
    assert.equal(normalizeReceiptNumber('ref-998877'), 'REF-998877');
    assert.equal(normalizeReceiptNumber('123'), null);
    assert.equal(normalizeReceiptNumber(''), null);
  });

  it('enforces allowed order status transitions strictly', () => {
    assert.deepEqual(getAllowedNextOrderStatuses('submitted'), ['processing', 'completed', 'cancelled']);
    assert.deepEqual(getAllowedNextOrderStatuses('processing'), ['completed', 'cancelled']);
    assert.deepEqual(getAllowedNextOrderStatuses('completed'), []);
    assert.deepEqual(getAllowedNextOrderStatuses('cancelled'), []);

    assert.equal(canTransitionOrderStatus('submitted', 'processing').allowed, true);
    assert.equal(canTransitionOrderStatus('processing', 'completed').allowed, true);
    assert.equal(canTransitionOrderStatus('completed', 'completed').isNoop, true);
    assert.equal(canTransitionOrderStatus('completed', 'cancelled').allowed, false);
    assert.equal(canTransitionOrderStatus('cancelled', 'submitted').allowed, false);
  });
});
