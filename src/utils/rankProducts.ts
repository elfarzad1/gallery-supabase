import { ProductItem } from '../types/database';

function randomKey(id: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return hash >>> 0;
}

export function rankProducts(
  products: ProductItem[],
  rating: (id: string) => { avgRating: number; reviewCount: number },
  seed: number,
): ProductItem[] {
  const score = (r: { avgRating: number; reviewCount: number }) =>
    (r.avgRating * r.reviewCount + 3.5 * 5) / (r.reviewCount + 5);

  return products.map(product => ({ product, rating: rating(product.id), key: randomKey(product.id, seed) }))
    .sort((a, b) => {
      if (!!a.rating.reviewCount !== !!b.rating.reviewCount) return b.rating.reviewCount ? 1 : -1;
      if (a.rating.reviewCount) {
        const difference = score(b.rating) - score(a.rating) || b.rating.reviewCount - a.rating.reviewCount;
        if (difference) return difference;
      }
      return a.key - b.key || a.product.id.localeCompare(b.product.id);
    })
    .map(item => item.product);
}
