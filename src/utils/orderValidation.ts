export type OrderStatusValue = 'submitted' | 'processing' | 'completed' | 'cancelled';

export interface ShippingDetailsInput {
  recipientName: unknown;
  recipientPhone: unknown;
  province?: unknown;
  city?: unknown;
  address: unknown;
  postalCode: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

export interface NormalizedShippingDetails {
  recipientName: string;
  recipientPhone: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
}

export type ShippingValidationResult =
  | { valid: true; normalized: NormalizedShippingDetails; error?: string }
  | { valid: false; error: string };

const DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function normalizeDigitsToAscii(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch);
}

export function normalizeIranMobile(raw: unknown): string | null {
  const ascii = normalizeDigitsToAscii(raw).replace(/[\s\-().]/g, '').trim();
  if (!ascii) return null;
  let normalized = ascii;
  if (normalized.startsWith('+98')) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith('0098')) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith('98') && normalized.length === 12) {
    normalized = `0${normalized.slice(2)}`;
  } else if (/^9\d{9}$/.test(normalized)) {
    normalized = `0${normalized}`;
  }
  return /^09\d{9}$/.test(normalized) ? normalized : null;
}

export function normalizeIranPostalCode(raw: unknown): string | null {
  const ascii = normalizeDigitsToAscii(raw).replace(/[\s\-_]/g, '').trim();
  if (!/^[1-9]\d{9}$/.test(ascii)) return null;
  if (/^(\d)\1{9}$/.test(ascii)) return null;
  return ascii;
}

export function extractPostalCodeFromText(text: unknown): string | null {
  const ascii = normalizeDigitsToAscii(text);
  const match = ascii.match(/\b([1-9]\d{9})\b/);
  return match ? normalizeIranPostalCode(match[1]) : null;
}

export function normalizeCoordinates(
  rawLat: unknown,
  rawLng: unknown
): { valid: true; latitude: number | null; longitude: number | null; error?: string } | { valid: false; error: string } {
  const hasLat = rawLat !== undefined && rawLat !== null && rawLat !== '';
  const hasLng = rawLng !== undefined && rawLng !== null && rawLng !== '';
  if (!hasLat && !hasLng) {
    return { valid: true, latitude: null, longitude: null };
  }
  if (!hasLat || !hasLng) {
    return { valid: false, error: 'مختصات عرض و طول جغرافیایی باید با هم ارسال شوند.' };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { valid: false, error: 'مختصات جغرافیایی انتخاب‌شده روی نقشه معتبر نیست.' };
  }
  return {
    valid: true,
    latitude: Math.round(lat * 1_000_000) / 1_000_000,
    longitude: Math.round(lng * 1_000_000) / 1_000_000,
  };
}

export function validateShippingDetails(input: ShippingDetailsInput): ShippingValidationResult {
  const recipientName = typeof input.recipientName === 'string' ? input.recipientName.trim() : '';
  if (recipientName.length < 2 || recipientName.length > 120) {
    return { valid: false, error: 'نام تحویل‌گیرنده باید بین ۲ تا ۱۲۰ کاراکتر باشد.' };
  }

  const normalizedPhone = normalizeIranMobile(input.recipientPhone);
  if (!normalizedPhone) {
    return { valid: false, error: 'شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).' };
  }

  const province = typeof input.province === 'string' && input.province.trim() ? input.province.trim() : 'تهران';
  if (province.length > 80) {
    return { valid: false, error: 'نام استان معتبر نیست.' };
  }

  const city = typeof input.city === 'string' && input.city.trim() ? input.city.trim() : 'تهران';
  if (city.length < 2 || city.length > 80) {
    return { valid: false, error: 'نام شهر باید حداقل ۲ کاراکتر باشد.' };
  }

  const address = typeof input.address === 'string' ? input.address.trim() : '';
  if (address.length < 10 || address.length > 1000) {
    return { valid: false, error: 'نشانی دقیق پستی باید حداقل ۱۰ کاراکتر و شامل پلاک یا واحد باشد.' };
  }

  const postalCode = normalizeIranPostalCode(input.postalCode);
  if (!postalCode) {
    return { valid: false, error: 'کد پستی ۱۰ رقمی الزامی و باید بدون خط تیره و ۱۰ رقم معتبر باشد.' };
  }

  const coords = normalizeCoordinates(input.latitude, input.longitude);
  if (!coords.valid) {
    return { valid: false, error: coords.error };
  }

  return {
    valid: true,
    normalized: {
      recipientName,
      recipientPhone: normalizedPhone,
      province,
      city,
      address,
      postalCode,
      latitude: coords.latitude,
      longitude: coords.longitude,
    },
  };
}

export function normalizeReceiptNumber(raw: unknown): string | null {
  const ascii = normalizeDigitsToAscii(raw).replace(/\s+/g, '').trim().toUpperCase();
  if (!ascii) return null;
  if (!/^[A-Z0-9_-]{6,64}$/.test(ascii)) return null;
  return ascii;
}

export const ORDER_STATUS_LABELS_FA: Record<OrderStatusValue, string> = {
  submitted: 'ثبت‌شده',
  processing: 'در حال بررسی',
  completed: 'تکمیل‌شده',
  cancelled: 'لغوشده',
};

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatusValue, ReadonlyArray<OrderStatusValue>> = {
  submitted: ['processing', 'completed', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function isValidOrderStatus(status: unknown): status is OrderStatusValue {
  return status === 'submitted' || status === 'processing' || status === 'completed' || status === 'cancelled';
}

export function getAllowedNextOrderStatuses(currentStatus: unknown): OrderStatusValue[] {
  if (!isValidOrderStatus(currentStatus)) return [];
  return [...ORDER_STATUS_TRANSITIONS[currentStatus]];
}

export function canTransitionOrderStatus(
  fromStatus: unknown,
  toStatus: unknown
): { allowed: boolean; isNoop: boolean; error?: string } {
  if (!isValidOrderStatus(fromStatus) || !isValidOrderStatus(toStatus)) {
    return { allowed: false, isNoop: false, error: 'وضعیت سفارش نامعتبر است.' };
  }
  if (fromStatus === toStatus) {
    return { allowed: true, isNoop: true };
  }
  if (!ORDER_STATUS_TRANSITIONS[fromStatus].includes(toStatus)) {
    return {
      allowed: false,
      isNoop: false,
      error: `تغییر وضعیت سفارش از «${ORDER_STATUS_LABELS_FA[fromStatus]}» به «${ORDER_STATUS_LABELS_FA[toStatus]}» مجاز نیست.`,
    };
  }
  return { allowed: true, isNoop: false };
}
