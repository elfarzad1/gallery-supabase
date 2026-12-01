export interface DiscountableCollection {
  id: string;
  discountPercent?: number | null;
  discountStartsAt?: number | null;
  discountEndsAt?: number | null;
  discountUpdatedAt?: number | null;
}

export interface DiscountableProduct {
  price?: number | null;
  collectionId?: string | null;
  discountPercent?: number | null;
  discountStartsAt?: number | null;
  discountEndsAt?: number | null;
  discountUpdatedAt?: number | null;
}

export interface EffectiveDiscountResult<C extends DiscountableCollection = DiscountableCollection> {
  hasDiscount: boolean;
  discountPercent: number;
  source: 'product' | 'collection' | null;
  originalPrice: number | null;
  finalPrice: number | null;
  savingsAmount: number;
  startsAt: number | null;
  endsAt: number | null;
  collection: C | null;
}

export type DiscountScheduleState = 'none' | 'scheduled' | 'active' | 'expired';

export function normalizeDiscountPercent(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num);
  if (rounded <= 0) return 0;
  if (rounded > 99) return 99;
  return rounded;
}

export function isDiscountWindowActive(
  discountPercent: unknown,
  startsAt?: number | null,
  endsAt?: number | null,
  now = Date.now()
): boolean {
  const pct = normalizeDiscountPercent(discountPercent);
  if (pct <= 0) return false;
  if (startsAt !== null && startsAt !== undefined) {
    const s = Number(startsAt);
    if (!Number.isFinite(s) || now < s) return false;
  }
  if (endsAt !== null && endsAt !== undefined) {
    const e = Number(endsAt);
    if (!Number.isFinite(e) || now > e) return false;
  }
  return true;
}

export function getDiscountScheduleState(
  discountPercent: unknown,
  startsAt?: number | null,
  endsAt?: number | null,
  now = Date.now()
): DiscountScheduleState {
  const pct = normalizeDiscountPercent(discountPercent);
  if (pct <= 0) return 'none';
  if (startsAt !== null && startsAt !== undefined && Number.isFinite(Number(startsAt)) && now < Number(startsAt)) {
    return 'scheduled';
  }
  if (endsAt !== null && endsAt !== undefined && Number.isFinite(Number(endsAt)) && now > Number(endsAt)) {
    return 'expired';
  }
  return 'active';
}

/**
 * Resolves the effective timed discount for a product.
 * Rule: Only one discount applies (never stacked). When both product-level and collection-level
 * discounts are active, whichever was applied/updated more recently (`discountUpdatedAt`) wins.
 */
export function resolveEffectiveDiscount<C extends DiscountableCollection = DiscountableCollection>(
  product: DiscountableProduct,
  collectionOrList?: C | C[] | null,
  now = Date.now()
): EffectiveDiscountResult<C> {
  const collection: C | null = Array.isArray(collectionOrList)
    ? (product.collectionId ? collectionOrList.find((c) => c.id === product.collectionId) || null : null)
    : collectionOrList || null;

  const prodPct = normalizeDiscountPercent(product.discountPercent);
  const colPct = normalizeDiscountPercent(collection?.discountPercent);

  const prodActive = isDiscountWindowActive(prodPct, product.discountStartsAt, product.discountEndsAt, now);
  const colActive = collection
    ? isDiscountWindowActive(colPct, collection.discountStartsAt, collection.discountEndsAt, now)
    : false;

  let chosenSource: 'product' | 'collection' | null = null;
  let chosenPct = 0;
  let chosenStartsAt: number | null = null;
  let chosenEndsAt: number | null = null;

  if (prodActive && colActive) {
    const prodTs = Number(product.discountUpdatedAt || 0);
    const colTs = Number(collection?.discountUpdatedAt || 0);
    if (colTs > prodTs) {
      chosenSource = 'collection';
      chosenPct = colPct;
      chosenStartsAt = collection?.discountStartsAt ?? null;
      chosenEndsAt = collection?.discountEndsAt ?? null;
    } else {
      chosenSource = 'product';
      chosenPct = prodPct;
      chosenStartsAt = product.discountStartsAt ?? null;
      chosenEndsAt = product.discountEndsAt ?? null;
    }
  } else if (prodActive) {
    chosenSource = 'product';
    chosenPct = prodPct;
    chosenStartsAt = product.discountStartsAt ?? null;
    chosenEndsAt = product.discountEndsAt ?? null;
  } else if (colActive && collection) {
    chosenSource = 'collection';
    chosenPct = colPct;
    chosenStartsAt = collection.discountStartsAt ?? null;
    chosenEndsAt = collection.discountEndsAt ?? null;
  }

  const rawPrice = product.price;
  const originalPrice =
    rawPrice !== null && rawPrice !== undefined && Number.isFinite(Number(rawPrice)) && Number(rawPrice) >= 0
      ? Number(rawPrice)
      : null;

  const finalPrice =
    originalPrice !== null
      ? chosenPct > 0
        ? Math.max(0, Math.round((originalPrice * (100 - chosenPct)) / 100))
        : originalPrice
      : null;

  const savingsAmount =
    originalPrice !== null && finalPrice !== null && originalPrice > finalPrice
      ? originalPrice - finalPrice
      : 0;

  return {
    hasDiscount: chosenPct > 0,
    discountPercent: chosenPct,
    source: chosenSource,
    originalPrice,
    finalPrice,
    savingsAmount,
    startsAt: chosenStartsAt,
    endsAt: chosenEndsAt,
    collection,
  };
}

export function toDateTimeLocalInput(ms?: number | null): string {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '';
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocalInput(value: string): number | null {
  const trimmed = String(value || '').trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}
