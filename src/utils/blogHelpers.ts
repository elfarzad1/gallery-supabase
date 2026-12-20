import type { ProductItem } from '../types/database';

export interface ArticleTocItem {
  id: string;
  label: string;
}

export function estimateReadingTimeMinutes(text: string, wordsPerMinute = 180): number {
  const clean = String(text || '').trim();
  if (!clean) return 1;
  const words = clean.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / Math.max(80, wordsPerMinute)));
}

export function formatReadingTime(content: string, isFa: boolean, override?: string): string {
  if (override && override.trim()) return override.trim();
  const mins = estimateReadingTimeMinutes(content);
  return isFa ? `${mins.toLocaleString('fa-IR')} دقیقه مطالعه` : `${mins} min read`;
}

export function extractArticleHeadings(content: string): ArticleTocItem[] {
  const blocks = String(content || '').split(/\n{2,}/);
  const headings: ArticleTocItem[] = [];
  blocks.forEach((block) => {
    const firstLine = block.trim().split('\n')[0]?.trim() || '';
    if (firstLine.startsWith('### ')) {
      const label = firstLine.replace(/^###\s+/, '').trim();
      if (label) {
        headings.push({
          id: `article-sec-${headings.length + 1}`,
          label,
        });
      }
    }
  });
  return headings;
}

export function selectRelatedArtworksForArticle(
  keywords: string[] | undefined,
  articleTitle: string,
  products: ProductItem[],
  limit = 4
): ProductItem[] {
  if (!products.length) return [];
  const terms = new Set(
    [...(keywords || []), ...String(articleTitle || '').split(/\s+/)]
      .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
      .filter((t) => t.length >= 3)
  );

  const scored = products
    .filter((p) => Boolean(p.imageUrl))
    .map((product) => {
      const haystack = [
        product.titleFa,
        product.titleEn,
        product.material,
        product.category,
        ...(product.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      let score = 0;
      for (const term of terms) {
        if (haystack.includes(term)) score += 1;
      }
      return { product, score };
    });

  const matched = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.product);

  if (matched.length >= limit) {
    return matched.slice(0, limit);
  }
  const matchedIds = new Set(matched.map((p) => p.id));
  const fallback = products.filter((p) => Boolean(p.imageUrl) && !matchedIds.has(p.id));
  return [...matched, ...fallback].slice(0, limit);
}
