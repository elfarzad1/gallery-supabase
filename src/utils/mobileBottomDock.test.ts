import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isCtaScrolledOutAbove,
  resolveStickyCtaDescriptor,
} from './mobileBottomDock';

test('isCtaScrolledOutAbove detects when primary button scrolls above viewport top', () => {
  assert.equal(isCtaScrolledOutAbove(220), false);
  assert.equal(isCtaScrolledOutAbove(70), false);
  assert.equal(isCtaScrolledOutAbove(67), true);
  assert.equal(isCtaScrolledOutAbove(-140), true);
  assert.equal(isCtaScrolledOutAbove(Number.NaN), false);
});

test('resolveStickyCtaDescriptor switches cleanly between Add to Cart and Price Inquiry', () => {
  const buy = resolveStickyCtaDescriptor({
    isFa: true,
    isPriceInquiry: false,
    hasPrice: true,
    isOutOfStock: false,
    isInCart: false,
    inquirySent: false,
    inquiryLoading: false,
  });
  assert.deepEqual(buy, {
    mode: 'cart',
    label: 'افزودن به سبد خرید',
    shouldGlow: true,
    disabled: false,
  });

  const inquiry = resolveStickyCtaDescriptor({
    isFa: true,
    isPriceInquiry: true,
    hasPrice: true,
    isOutOfStock: false,
    isInCart: false,
    inquirySent: false,
    inquiryLoading: false,
  });
  assert.deepEqual(inquiry, {
    mode: 'inquiry',
    label: 'استعلام قیمت',
    shouldGlow: true,
    disabled: false,
  });

  const noPriceInquiry = resolveStickyCtaDescriptor({
    isFa: true,
    isPriceInquiry: false,
    hasPrice: false,
    isOutOfStock: false,
    isInCart: false,
    inquirySent: false,
    inquiryLoading: false,
  });
  assert.equal(noPriceInquiry?.label, 'استعلام قیمت');

  const outOfStock = resolveStickyCtaDescriptor({
    isFa: true,
    isPriceInquiry: false,
    hasPrice: true,
    isOutOfStock: true,
    isInCart: false,
    inquirySent: false,
    inquiryLoading: false,
  });
  assert.equal(outOfStock, null);
});
