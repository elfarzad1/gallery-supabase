import type { CategoryDefinition, ProductItem } from '../types/database';
import { getEffectiveProductCategorySlug } from './productCategories';
import {
  CanonicalColor,
  deltaE76,
  normalizeHexToCanonicalColor,
  normalizeTagKey,
  resolveCanonicalColorFromTag,
} from './colorPalette';

export interface SimilarArtworkScoreBreakdown {
  product: ProductItem;
  score: number;
  sharedColorCount: number;
  sharedRegularTagCount: number;
  sameCategory: boolean;
  sameArtist: boolean;
}

const COLOR_TAG_WEIGHT = 18;
const REGULAR_TAG_WEIGHT = 3;
const REGULAR_TAG_MAX_CONTRIBUTION = 15; // Ensures abundant regular tags never outweigh color hashtags
const SAME_CATEGORY_WEIGHT = 4;
const SAME_ARTIST_WEIGHT = 2;

function extractNormalizedTagSets(product: Partial<ProductItem>): {
  colorIds: Set<string>;
  regularTags: Set<string>;
} {
  const colorIds = new Set<string>();
  const regularTags = new Set<string>();

  for (const raw of Array.isArray(product.tags) ? product.tags : []) {
    const clean = String(raw || '').trim();
    if (!clean || clean.startsWith('collection:')) continue;
    const matchedColor: CanonicalColor | null = resolveCanonicalColorFromTag(clean);
    if (matchedColor) {
      colorIds.add(matchedColor.id);
    } else {
      const key = normalizeTagKey(clean);
      if (key) regularTags.add(key);
    }
  }

  // Also include normalized primary product.color when available
  const primaryFromHex = normalizeHexToCanonicalColor(product.color);
  if (primaryFromHex && colorIds.size === 0) {
    colorIds.add(primaryFromHex.id);
  }

  return { colorIds, regularTags };
}

/**
 * Ranks public artworks by similarity to `targetProduct`, weighting shared hashtags
 * and giving strict priority to canonical palette color hashtags whenever shared tags are plentiful.
 */
export function rankSimilarArtworks(
  targetProduct: ProductItem,
  candidates: ProductItem[],
  categories: CategoryDefinition[],
  limit = 8,
  isPublicVisible: (p: ProductItem) => boolean = () => true
): ProductItem[] {
  const scored = scoreSimilarArtworks(targetProduct, candidates, categories, isPublicVisible);
  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.product);
}

export function scoreSimilarArtworks(
  targetProduct: ProductItem,
  candidates: ProductItem[],
  categories: CategoryDefinition[],
  isPublicVisible: (p: ProductItem) => boolean = () => true
): SimilarArtworkScoreBreakdown[] {
  const targetSlug = getEffectiveProductCategorySlug(targetProduct, categories);
  const targetSets = extractNormalizedTagSets(targetProduct);
  const targetPrimaryHexColor = normalizeHexToCanonicalColor(targetProduct.color);

  const results: SimilarArtworkScoreBreakdown[] = [];

  for (const candidate of candidates) {
    if (!candidate || candidate.id === targetProduct.id || !isPublicVisible(candidate)) {
      continue;
    }

    const candSlug = getEffectiveProductCategorySlug(candidate, categories);
    const sameCategory = candSlug === targetSlug;
    const sameArtist = Boolean(targetProduct.sellerId && candidate.sellerId === targetProduct.sellerId);
    const candSets = extractNormalizedTagSets(candidate);

    let sharedColorCount = 0;
    for (const cid of targetSets.colorIds) {
      if (candSets.colorIds.has(cid)) {
        sharedColorCount += 1;
      }
    }

    let sharedRegularTagCount = 0;
    for (const tag of targetSets.regularTags) {
      if (candSets.regularTags.has(tag)) {
        sharedRegularTagCount += 1;
      }
    }

    let colorScore = sharedColorCount * COLOR_TAG_WEIGHT;

    // If color tags aren't explicit yet on legacy items, use perceptual CIE L*a*b* distance on primary color hex
    if (sharedColorCount === 0 && targetPrimaryHexColor) {
      const candHexColor = normalizeHexToCanonicalColor(candidate.color);
      if (candHexColor) {
        if (candHexColor.id === targetPrimaryHexColor.id) {
          colorScore += 10;
        } else {
          const dist = deltaE76(targetPrimaryHexColor.lab, candHexColor.lab);
          if (dist < 28) {
            colorScore += Math.round((28 - dist) / 4);
          }
        }
      }
    }

    const regularTagScore = Math.min(
      REGULAR_TAG_MAX_CONTRIBUTION,
      sharedRegularTagCount * REGULAR_TAG_WEIGHT
    );

    const score =
      colorScore +
      regularTagScore +
      (sameCategory ? SAME_CATEGORY_WEIGHT : 0) +
      (sameArtist ? SAME_ARTIST_WEIGHT : 0);

    if (score <= 0 && !sameCategory && !sameArtist) {
      continue;
    }

    results.push({
      product: candidate,
      score,
      sharedColorCount,
      sharedRegularTagCount,
      sameCategory,
      sameArtist,
    });
  }

  results.sort((a, b) => {
    if (b.sharedColorCount !== a.sharedColorCount && (a.sharedColorCount > 0 || b.sharedColorCount > 0)) {
      // Priority rule: color hashtags dominate when choosing similar works
      const scoreDiff = b.score - a.score;
      if (scoreDiff !== 0) return scoreDiff;
      return b.sharedColorCount - a.sharedColorCount;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (b.sharedRegularTagCount !== a.sharedRegularTagCount) {
      return b.sharedRegularTagCount - a.sharedRegularTagCount;
    }
    return Number(b.product.createdAt || 0) - Number(a.product.createdAt || 0);
  });

  return results;
}
