import { ProductItem } from '../types/database';

const ARABIC_TO_PERSIAN_CHARS: Record<string, string> = {
  'ي': 'ی',
  'ك': 'ک',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeProductTitleKey(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[يك۰-۹٠-٩]/g, (ch) => ARABIC_TO_PERSIAN_CHARS[ch] ?? ch)
    .toLowerCase();
}

export function findDuplicateProductInStore(
  storeProducts: ProductItem[],
  sellerId: string | undefined,
  titleFa: string,
  titleEn: string,
  excludeProductId?: string
): { field: 'titleFa' | 'titleEn'; conflict: ProductItem } | null {
  if (!sellerId) return null;
  const faKey = normalizeProductTitleKey(titleFa);
  const enKey = normalizeProductTitleKey(titleEn);
  for (const prod of storeProducts) {
    if (prod.sellerId !== sellerId) continue;
    if (excludeProductId && prod.id === excludeProductId) continue;
    if (faKey && normalizeProductTitleKey(prod.titleFa) === faKey) {
      return { field: 'titleFa', conflict: prod };
    }
    if (enKey && normalizeProductTitleKey(prod.titleEn) === enKey) {
      return { field: 'titleEn', conflict: prod };
    }
  }
  return null;
}

export function buildUniqueProductTitlesFromFile(params: {
  rawFileName: string;
  usedFaKeys: Set<string>;
  usedEnKeys: Set<string>;
  preferredNumber: number;
}): { titleFa: string; titleEn: string; nextNumber: number } {
  const { rawFileName, usedFaKeys, usedEnKeys, preferredNumber } = params;
  const cleanedBase = rawFileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const hasPersianLetters = /[\u0600-\u06FF]/.test(cleanedBase);
  const latinBase = cleanedBase
    .replace(/[^a-zA-Z0-9 .&'_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const validLatinBase = latinBase && /^[a-zA-Z0-9]/.test(latinBase) ? latinBase : '';

  let counter = Math.max(1, preferredNumber);

  let titleFa = '';
  if (hasPersianLetters) {
    const baseFa = cleanedBase.slice(0, 100).trim();
    if (baseFa && !usedFaKeys.has(normalizeProductTitleKey(baseFa))) {
      titleFa = baseFa;
    } else if (baseFa) {
      let suffix = 2;
      while (usedFaKeys.has(normalizeProductTitleKey(`${baseFa} ${suffix}`))) {
        suffix++;
      }
      titleFa = `${baseFa} ${suffix}`;
    }
  }
  if (!titleFa) {
    while (usedFaKeys.has(normalizeProductTitleKey(`طرح ${counter}`))) {
      counter++;
    }
    titleFa = `طرح ${counter}`;
  }

  let titleEn = '';
  if (validLatinBase) {
    const baseEn = validLatinBase.slice(0, 100).trim();
    if (baseEn && !usedEnKeys.has(normalizeProductTitleKey(baseEn))) {
      titleEn = baseEn;
    } else if (baseEn) {
      let suffix = 2;
      while (usedEnKeys.has(normalizeProductTitleKey(`${baseEn} ${suffix}`))) {
        suffix++;
      }
      titleEn = `${baseEn} ${suffix}`;
    }
  }
  if (!titleEn) {
    let enCounter = counter;
    while (usedEnKeys.has(normalizeProductTitleKey(`Design ${enCounter}`))) {
      enCounter++;
    }
    titleEn = `Design ${enCounter}`;
    counter = Math.max(counter, enCounter);
  }

  usedFaKeys.add(normalizeProductTitleKey(titleFa));
  usedEnKeys.add(normalizeProductTitleKey(titleEn));

  return { titleFa, titleEn, nextNumber: counter + 1 };
}
