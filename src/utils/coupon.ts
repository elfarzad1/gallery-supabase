export type CouponDiscountType = 'percent' | 'fixed';

export interface CouponCalculationRule {
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number | null;
}

export interface CouponDiscountCalculation {
  valid: boolean;
  reason?: 'empty_subtotal' | 'min_order_not_met' | 'invalid_coupon';
  discountAmount: number;
  finalTotal: number;
  cappedByMax: boolean;
}

export function normalizeCouponCode(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

export function isValidCouponCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{3,40}$/.test(normalizeCouponCode(code));
}

export function calculateCouponDiscount(
  rule: CouponCalculationRule,
  subtotalRaw: number
): CouponDiscountCalculation {
  const subtotal = Math.floor(Number(subtotalRaw) || 0);
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return {
      valid: false,
      reason: 'empty_subtotal',
      discountAmount: 0,
      finalTotal: 0,
      cappedByMax: false,
    };
  }

  const value = Number(rule.discountValue);
  if (!Number.isFinite(value) || value <= 0) {
    return {
      valid: false,
      reason: 'invalid_coupon',
      discountAmount: 0,
      finalTotal: subtotal,
      cappedByMax: false,
    };
  }

  const minOrder = rule.minOrderAmount != null ? Math.max(0, Math.floor(Number(rule.minOrderAmount) || 0)) : 0;
  if (minOrder > 0 && subtotal < minOrder) {
    return {
      valid: false,
      reason: 'min_order_not_met',
      discountAmount: 0,
      finalTotal: subtotal,
      cappedByMax: false,
    };
  }

  let discountAmount = 0;
  let cappedByMax = false;

  if (rule.discountType === 'percent') {
    const pct = Math.max(0, Math.min(100, Math.floor(value)));
    if (pct <= 0) {
      return {
        valid: false,
        reason: 'invalid_coupon',
        discountAmount: 0,
        finalTotal: subtotal,
        cappedByMax: false,
      };
    }
    const rawPercentAmount = Math.floor((subtotal * pct) / 100);
    const cap =
      rule.maxDiscountAmount != null && Number.isFinite(Number(rule.maxDiscountAmount)) && Number(rule.maxDiscountAmount) > 0
        ? Math.floor(Number(rule.maxDiscountAmount))
        : null;
    if (cap != null && rawPercentAmount > cap) {
      discountAmount = cap;
      cappedByMax = true;
    } else {
      discountAmount = rawPercentAmount;
    }
  } else if (rule.discountType === 'fixed') {
    discountAmount = Math.floor(value);
  } else {
    return {
      valid: false,
      reason: 'invalid_coupon',
      discountAmount: 0,
      finalTotal: subtotal,
      cappedByMax: false,
    };
  }

  discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
  const finalTotal = Math.max(0, subtotal - discountAmount);

  return {
    valid: true,
    discountAmount,
    finalTotal,
    cappedByMax,
  };
}
