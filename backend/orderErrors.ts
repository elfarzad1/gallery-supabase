export interface ClassifiedOrderError {
  status: number;
  code: string;
  error: string;
}

/**
 * Classifies PostgreSQL order insertion errors accurately by constraint name / detail
 * instead of collapsing all unique violations into a misleading coupon message.
 */
export function classifyOrderSaveError(err: unknown): ClassifiedOrderError {
  const pgErr = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown;
    constraint?: unknown;
    table?: unknown;
    detail?: unknown;
  };
  const code = String(pgErr.code || '');
  const constraint = String(pgErr.constraint || '').toLowerCase();
  const table = String(pgErr.table || '').toLowerCase();
  const detail = String(pgErr.detail || '').toLowerCase();

  if (code === '23505') {
    if (
      table === 'coupon_redemptions' ||
      constraint.includes('coupon_redemptions') ||
      (constraint.includes('coupon') && constraint.includes('user')) ||
      detail.includes('coupon_id')
    ) {
      return {
        status: 409,
        code: 'COUPON_ALREADY_REDEEMED',
        error: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.',
      };
    }

    if (constraint.includes('request_key_hash') || detail.includes('request_key_hash')) {
      return {
        status: 409,
        code: 'DUPLICATE_ORDER_REQUEST',
        error: 'این سفارش هم‌اکنون در حال ثبت است یا قبلاً ثبت شده است. لطفاً وضعیت سفارش‌های خود را بررسی کنید.',
      };
    }

    if (constraint.includes('invoice_number') || detail.includes('invoice_number')) {
      return {
        status: 409,
        code: 'INVOICE_CONFLICT',
        error: 'تداخل موقت در صدور شماره فاکتور رخ داد. لطفاً مجدداً تلاش کنید.',
      };
    }

    if (constraint.includes('receipt_number') || detail.includes('receipt_number')) {
      return {
        status: 409,
        code: 'DUPLICATE_RECEIPT_NUMBER',
        error: 'این شماره پیگیری کارت‌به‌کارت قبلاً برای سفارش دیگری ثبت شده است.',
      };
    }

    return {
      status: 409,
      code: 'ORDER_CONFLICT',
      error: 'تداخل در ثبت اطلاعات سفارش رخ داد. لطفاً صفحه را تازه کرده و مجدداً بررسی کنید.',
    };
  }

  return {
    status: 503,
    code: 'ORDER_SAVE_FAILED',
    error: 'ثبت سفارش با خطای موقت سرور مواجه شد. لطفاً لحظاتی دیگر تلاش کنید.',
  };
}
