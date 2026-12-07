import type { ProductItem } from '../types/database';

export const RECENTLY_VIEWED_STORAGE_KEY = 'npv_recently_viewed_v1';
export const MAX_RECENTLY_VIEWED = 10;
export const RECENTLY_VIEWED_EVENT = 'npv-recently-viewed-change';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeRecentlyViewedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 120 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
    if (clean.length >= MAX_RECENTLY_VIEWED) break;
  }
  return clean;
}

export function readRecentlyViewedIds(storage: StorageLike | null = getDefaultStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeRecentlyViewedIds(parsed);
  } catch {
    return [];
  }
}

export function recordRecentlyViewedId(
  productId: string,
  storage: StorageLike | null = getDefaultStorage()
): string[] {
  const trimmed = typeof productId === 'string' ? productId.trim() : '';
  if (!trimmed || !storage) return [];
  const current = readRecentlyViewedIds(storage).filter((id) => id !== trimmed);
  const next = [trimmed, ...current].slice(0, MAX_RECENTLY_VIEWED);
  try {
    storage.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT, { detail: next }));
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
  return next;
}

export function clearRecentlyViewedIds(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT, { detail: [] }));
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveRecentlyViewedProducts<T extends Pick<ProductItem, 'id'>>(
  ids: string[],
  products: T[],
  options?: { excludeProductId?: string; limit?: number }
): T[] {
  if (!Array.isArray(ids) || !Array.isArray(products) || ids.length === 0 || products.length === 0) {
    return [];
  }
  const byId = new Map<string, T>();
  for (const prod of products) {
    if (prod?.id) byId.set(prod.id, prod);
  }
  const excludeId = options?.excludeProductId?.trim();
  const limit = Math.max(1, Math.min(MAX_RECENTLY_VIEWED, options?.limit ?? MAX_RECENTLY_VIEWED));
  const resolved: T[] = [];
  for (const id of ids) {
    if (excludeId && id === excludeId) continue;
    const item = byId.get(id);
    if (!item) continue;
    resolved.push(item);
    if (resolved.length >= limit) break;
  }
  return resolved;
}
