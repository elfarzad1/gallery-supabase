export const INPUT_LIMITS = {
  search: 80,
  title: 120,
  name: 80,
  phone: 20,
  postalCode: 10,
  email: 120,
  password: 128,
  address: 300,
  shortText: 200,
  description: 2000,
  message: 1500,
  tag: 40,
  code: 64,
  dimension: 4,
} as const;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ANGLE_OR_BACKTICK_RE = /[<>`]/g;
const SCRIPT_TAG_RE = /<\/?\s*(script|iframe|object|embed|svg|style|link|meta)[^>]*>?/gi;
const DANGEROUS_SCHEME_RE = /\b(javascript|vbscript)\s*:|data\s*:\s*text\/html/gi;
const INLINE_HANDLER_RE = /\bon[a-z]{2,}\s*=/gi;

const PERSIAN_ARABIC_DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function normalizeDigitsToAscii(raw: string): string {
  return String(raw || '').replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_ARABIC_DIGIT_MAP[ch] ?? ch);
}

export function hasDangerousCharacters(raw: string): boolean {
  const value = String(raw || '');
  return (
    CONTROL_CHARS_RE.test(value) ||
    /[<>`]/.test(value) ||
    /\b(javascript|vbscript)\s*:|data\s*:\s*text\/html/i.test(value) ||
    /\bon[a-z]{2,}\s*=/i.test(value)
  );
}

export interface SanitizeTextOptions {
  maxLength?: number;
  multiline?: boolean;
}

export function sanitizeTextInput(raw: string, options: SanitizeTextOptions = {}): string {
  const { maxLength = INPUT_LIMITS.shortText, multiline = false } = options;
  let value = String(raw ?? '');

  value = value
    .replace(CONTROL_CHARS_RE, '')
    .replace(SCRIPT_TAG_RE, '')
    .replace(DANGEROUS_SCHEME_RE, '')
    .replace(INLINE_HANDLER_RE, '')
    .replace(ANGLE_OR_BACKTICK_RE, '');

  if (!multiline) {
    value = value.replace(/[\r\n]+/g, ' ');
  }

  if (maxLength > 0 && value.length > maxLength) {
    value = value.slice(0, maxLength);
  }
  return value;
}

export function sanitizeSearchQuery(raw: string, maxLength: number = INPUT_LIMITS.search): string {
  return sanitizeTextInput(raw, { maxLength, multiline: false });
}

export function sanitizeEmailInput(raw: string, maxLength: number = INPUT_LIMITS.email): string {
  const cleaned = sanitizeTextInput(raw, { maxLength, multiline: false })
    .replace(/[\s"'\\;]/g, '');
  return cleaned.slice(0, maxLength);
}

export function sanitizePhoneInput(raw: string, maxLength: number = INPUT_LIMITS.phone): string {
  const normalized = normalizeDigitsToAscii(sanitizeTextInput(raw, { maxLength, multiline: false }));
  return normalized.replace(/[^0-9+\-\s()]/g, '').slice(0, maxLength);
}

export function sanitizeNumericString(raw: string, maxLength: number = INPUT_LIMITS.postalCode): string {
  const normalized = normalizeDigitsToAscii(String(raw ?? ''));
  return normalized.replace(/[^0-9]/g, '').slice(0, maxLength);
}

export function sanitizeCodeInput(raw: string, maxLength: number = INPUT_LIMITS.code): string {
  const cleaned = normalizeDigitsToAscii(sanitizeTextInput(raw, { maxLength, multiline: false }));
  return cleaned.replace(/[^A-Za-z0-9\-_]/g, '').toUpperCase().slice(0, maxLength);
}

export function sanitizePasswordInput(raw: string, maxLength: number = INPUT_LIMITS.password): string {
  return String(raw ?? '')
    .replace(CONTROL_CHARS_RE, '')
    .slice(0, maxLength);
}

