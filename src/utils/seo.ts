/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Language, FlooringMaterial, Category } from '../types';
import { CategoryDefinition } from '../types/database';

export interface SEOArticleInput {
  title: string;
  description?: string;
  image?: string;
  author?: string;
  publishedAt?: string;
  keywords?: string[];
  slug?: string;
  category?: string;
}

export interface ClientSeoOverride {
  entityKey: string;
  entityType?: string;
  entityId?: string;
  canonicalPath?: string | null;
  titleFa?: string | null;
  titleEn?: string | null;
  metaDescriptionFa?: string | null;
  metaDescriptionEn?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
}

export interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string[];
  image?: string;
  url?: string;
  type?: 'website' | 'product' | 'article';
  language?: Language;
  category?: Category | null;
  categoryDef?: CategoryDefinition | null;
  product?: FlooringMaterial | null;
  price?: number | null;
  priceInquiryOnly?: boolean;
  stockStatus?: 'in_stock' | 'out_of_stock_renewable' | 'out_of_stock_permanent';
  sellerName?: string;
  entityKey?: string;
  article?: SEOArticleInput | null;
  breadcrumbs?: Array<{ name: string; url: string }>;
  siteNameFa?: string;
  siteNameEn?: string;
  noIndex?: boolean;
  ratingStats?: {
    avgRating: number;
    reviewCount: number;
    reviews?: Array<{
      author: string;
      comment: string;
      rating: number;
      date: string;
    }>;
  };
}

const DEFAULT_SEO = {
  siteNameFa: 'گالری هنر dotVisionX | نمایشگاه آثار هنری و واقعیت افزوده',
  siteNameEn: 'dotVisionX Art Gallery | 3D & AR Exhibition Studio',
  defaultTitleFa: 'گالری هنر dotVisionX | کشف آثار هنری و تماشا در فضای واقعی',
  defaultTitleEn: 'dotVisionX Art Gallery | Curated Artworks & 3D/AR Space Preview',
  defaultDescFa:
    'کشف آثار هنری اصیل، آشنایی با هنرمندان و تماشای آنلاین آثار در فضای واقعی با شبیه‌ساز سه‌بعدی و واقعیت افزوده (AR) گالری هنر dotVisionX.',
  defaultDescEn:
    'Discover original artworks, explore artist studios, and preview pieces at true scale in 3D & Mobile AR with dotVisionX Art Gallery.',
  domainUrl: typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
};

const PERSIAN_TRANSLITERATION: Record<string, string> = {
  ا: 'a',
  آ: 'a',
  ب: 'b',
  پ: 'p',
  ت: 't',
  ث: 's',
  ج: 'j',
  چ: 'ch',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'z',
  ر: 'r',
  ز: 'z',
  ژ: 'zh',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'z',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'gh',
  ک: 'k',
  گ: 'g',
  ل: 'l',
  م: 'm',
  ن: 'n',
  و: 'v',
  ه: 'h',
  ی: 'y',
  ي: 'y',
  ك: 'k',
  ة: 'h',
};

const COMMON_TERMS: Record<string, string> = {
  فرش: 'rug',
  قالی: 'carpet',
  تابلوفرش: 'tableau-rug',
  تابلو: 'artwork',
  اثر: 'work',
  گالری: 'gallery',
  نگارخانه: 'atelier',
  مجسمه: 'sculpture',
  تندیس: 'sculpture',
  حجم: 'sculpture',
  سنگ: 'stone',
  سرامیک: 'ceramic',
  کاشی: 'tile',
  بهشتی: 'beheshti',
  برتر: 'bartar',
  پاینده: 'payandeh',
  هو: 'hoo',
  سالار: 'salar',
  کاشان: 'kashan',
  تبریز: 'tabriz',
  اصفهان: 'isfahan',
  قم: 'qom',
};

export function createSlug(text: string): string {
  if (!text) return '';
  let str = text.trim().toLowerCase();

  const latinMatches = str.match(/[a-z0-9]+/g);
  if (latinMatches && latinMatches.join('').length >= 3) {
    return latinMatches.join('-');
  }

  for (const [term, replacement] of Object.entries(COMMON_TERMS)) {
    str = str.replace(new RegExp(term, 'g'), ` ${replacement} `);
  }

  let transliterated = '';
  for (const char of str) {
    if (PERSIAN_TRANSLITERATION[char]) {
      transliterated += PERSIAN_TRANSLITERATION[char];
    } else if (/[a-z0-9]/.test(char)) {
      transliterated += char;
    } else if (/\s+/.test(char)) {
      transliterated += '-';
    }
  }

  const clean = transliterated
    .toLowerCase()
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return clean || 'item';
}

export const CATEGORY_SEO_DATA: Record<
  string,
  { titleFa: string; titleEn: string; descFa: string; descEn: string; keywordsFa: string[]; keywordsEn: string[] }
> = {
  cart: {
    titleFa: 'سبد انتخاب و مقایسه آثار | گالری هنر dotVisionX',
    titleEn: 'Artwork Selection & Comparison Basket | dotVisionX Art Gallery',
    descFa: 'بررسی، مقایسه هم‌زمان و پیش‌نمایش سه‌بعدی و واقعیت افزوده آثار منتخب شما از هنرمندان گالری dotVisionX.',
    descEn: 'Review, compare, and preview your selected artworks in 3D and Mobile AR from dotVisionX artists.',
    keywordsFa: ['سبد انتخاب آثار', 'مقایسه آثار هنری', 'پیش‌نمایش هم‌زمان', 'خرید اثر هنری'],
    keywordsEn: ['artwork basket', 'art comparison', 'gallery cart', 'AR art preview'],
  },
  decor: {
    titleFa: 'دات‌گالری dotVisionX | هنرمندان و کلکسیون آثار هنری',
    titleEn: 'Dotgallery by dotVisionX | Artists & Curated Art Collections',
    descFa: 'گردش در گالری آنلاین هنر، کشف هنرمندان همکار و تماشای سه‌بعدی و واقعیت افزوده انواع آثار هنری دیواری و کف.',
    descEn: 'Explore partner artists, discover curated art collections, and preview artworks in interactive 3D and AR.',
    keywordsFa: ['دات‌گالری', 'گالری هنر', 'هنرمندان معاصر', 'آثار هنری', 'شبیه‌ساز گالری'],
    keywordsEn: ['dotgallery', 'art gallery', 'contemporary artists', 'curated artworks'],
  },
  sculpture: {
    titleFa: 'مجسمه و آثار حجمی | نمایش سه‌بعدی GLB و واقعیت افزوده',
    titleEn: 'Sculpture & 3D Works | Interactive GLB & Live AR',
    descFa: 'مشاهده سه‌بعدی ۳۶۰ درجه و واقعیت افزوده مجسمه‌ها و آثار حجمی معاصر در ابعاد واقعی درون فضای شما.',
    descEn: 'Explore contemporary sculptures and 3D works in interactive GLB 360° and true-scale Augmented Reality.',
    keywordsFa: ['مجسمه', 'آثار حجمی', 'تندیس معاصر', 'واقعیت افزوده مجسمه', 'مدل GLB'],
    keywordsEn: ['sculpture', '3D artwork', 'GLB sculpture', 'AR sculpture preview', 'contemporary art'],
  },
  rug: {
    titleFa: 'هنر کف و بافت‌های دست‌ساز | نمایش سه‌بعدی و واقعیت افزوده',
    titleEn: 'Floor Art & Textile Works | 3D & Augmented Reality Preview',
    descFa: 'تماشای سه‌بعدی و واقعیت افزوده آثار هنر کف و دست‌بافت‌های اصیل در ابعاد واقعی درون فضای شما.',
    descEn: 'View handcrafted floor art and textile pieces in high-fidelity 3D and Mobile Augmented Reality.',
    keywordsFa: ['هنر کف', 'اثر دست‌ساز', 'بافت هنری', 'واقعیت افزوده هنر', 'پیش‌نمایش در فضا'],
    keywordsEn: ['floor art', 'handcrafted textile', 'fiber art', 'AR art visualizer', '3D space preview'],
  },
  'table-rug': {
    titleFa: 'آثار هنری دیواری و قاب‌شده | شبیه‌ساز سه‌بعدی قاب و دیوار',
    titleEn: 'Wall Art & Framed Pieces | 3D Frame & Wall Preview',
    descFa: 'مشاهده آثار هنری دیواری، نقاشی، نگارگری و تابلوهای دست‌ساز با قاب‌های گالری روی دیوار منزل شما.',
    descEn: 'Explore wall paintings, miniatures, and framed textile artworks rendered in lifelike 3D gallery spaces.',
    keywordsFa: ['آثار هنری دیواری', 'تابلوی هنری', 'قاب گالری', 'نگارگری و نقاشی'],
    keywordsEn: ['wall art', 'framed artwork', 'gallery painting', '3D wall preview'],
  },
  'rug-expo': {
    titleFa: 'نمایشگاه مجازی و تالار سه‌بعدی آثار | dotVisionX Expo',
    titleEn: 'Virtual Exhibition Hall | dotVisionX AR Expo',
    descFa: 'تجربه بازدید از تالار نمایشگاهی سه‌بعدی آثار هنری در فضای واقعیت افزوده و نمایش آنلاین.',
    descEn: 'Virtual 3D exhibition halls and mobile AR galleries for curated art collections.',
    keywordsFa: ['نمایشگاه مجازی هنر', 'تالار گالری', 'واقعیت افزوده آثار', 'dotVisionX Expo'],
    keywordsEn: ['virtual art expo', 'AR exhibition', '3D gallery hall', 'dotVisionX expo'],
  },
  'premade-decor': {
    titleFa: 'چیدمان در اتاق دکور | dotVisionX Studio',
    titleEn: 'Room Decor Staging Studio | dotVisionX',
    descFa: 'پیش‌نمایش آثار هنری در اتاق‌های دکوراتیو آماده با زاویه دید واقعی و نورپردازی استاندارد.',
    descEn: 'Stage curated artworks inside photorealistic gallery and interior decor rooms.',
    keywordsFa: ['چیدمان آثار هنری', 'اتاق دکور', 'پیش‌نمایش در فضا'],
    keywordsEn: ['room staging', 'interior decor studio', 'art staging'],
  },
  'final-selection-test': {
    titleFa: 'آتلیه مقایسه و چیدمان چند اثر | dotVisionX Visual Studio',
    titleEn: 'Multi-Artwork Comparison & Space Studio | dotVisionX',
    descFa: 'مقایسه هم‌زمان چند اثر هنری در یک فضای گالری یا منزل و انتخاب بهترین ترکیب برای کلکسیون شما.',
    descEn: 'Compare multiple artworks simultaneously in an interactive 3D space.',
    keywordsFa: ['مقایسه آثار هنری', 'چیدمان گالری', 'انتخاب اثر', 'آتلیه نمایش'],
    keywordsEn: ['artwork comparison', 'gallery curation', 'multi art preview'],
  },
};

export function normalizeClientPath(rawPath: string): string {
  const withoutQuery = String(rawPath || '/').split('?')[0].split('#')[0];
  let path = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  if (path === '/decor') path = '/dotgallery';
  else if (path.startsWith('/decor/')) path = `/dotgallery/${path.slice('/decor/'.length)}`;
  if (path === '/index.html' || path === '') return '/';
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return path || '/';
}

export function buildCleanCanonicalUrl(rawUrl: string, fallbackOrigin = 'https://dotvisionx.com'): string {
  const cleanOrigin = String(fallbackOrigin || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  const trimmed = String(rawUrl || '/').trim();
  let origin = cleanOrigin;
  let pathname = trimmed;
  try {
    const parsed = new URL(trimmed, cleanOrigin);
    if (/^https?:\/\//i.test(trimmed)) {
      origin = parsed.origin;
    }
    pathname = parsed.pathname;
  } catch {
    pathname = trimmed.split('?')[0].split('#')[0];
  }
  const normalizedPath = normalizeClientPath(pathname);
  return `${origin}${normalizedPath}`;
}

export function resolveSeoShareImage(rawImage: string | null | undefined, origin: string): string {
  const cleanOrigin = String(origin || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  const trimmed = String(rawImage || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.toLowerCase().endsWith('.svg')) {
    return `${cleanOrigin}/og-image.png`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${cleanOrigin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

let cachedOverrides: Record<string, ClientSeoOverride> = {};
let domOverridesHydrated = false;

export function setClientSeoOverrides(
  overrides: Record<string, ClientSeoOverride> | ClientSeoOverride[]
): void {
  const map: Record<string, ClientSeoOverride> = {};
  if (Array.isArray(overrides)) {
    for (const ov of overrides) {
      if (ov?.entityKey) map[ov.entityKey] = ov;
      if (ov?.canonicalPath) map[`path:${normalizeClientPath(ov.canonicalPath)}`] = ov;
    }
  } else if (overrides && typeof overrides === 'object') {
    for (const [key, ov] of Object.entries(overrides)) {
      if (ov) {
        map[key] = ov;
        if (ov.entityKey) map[ov.entityKey] = ov;
        if (ov.canonicalPath) map[`path:${normalizeClientPath(ov.canonicalPath)}`] = ov;
      }
    }
  }
  cachedOverrides = map;
  domOverridesHydrated = true;
}

export function hydrateSeoOverridesFromDom(): Record<string, ClientSeoOverride> {
  if (domOverridesHydrated) return cachedOverrides;
  domOverridesHydrated = true;
  if (typeof document === 'undefined') return cachedOverrides;
  const scriptEl = document.getElementById('seo-overrides-data');
  if (scriptEl?.textContent) {
    try {
      const parsed = JSON.parse(scriptEl.textContent);
      setClientSeoOverrides(parsed);
    } catch {
      // Ignore malformed embedded override JSON
    }
  }
  return cachedOverrides;
}

export function getClientSeoOverrides(): Record<string, ClientSeoOverride> {
  return hydrateSeoOverridesFromDom();
}

export function findSeoOverrideForContext(
  entityKeys: string[],
  pathname?: string
): ClientSeoOverride | null {
  const map = getClientSeoOverrides();
  for (const key of entityKeys) {
    if (key && map[key]) return map[key];
  }
  if (pathname) {
    const pKey = `path:${normalizeClientPath(pathname)}`;
    if (map[pKey]) return map[pKey];
  }
  return null;
}

export function buildSchemaJsonLd(
  props: SEOProps,
  isFa: boolean,
  canonicalUrl: string,
  originUrl: string,
  imageUrl: string,
  title: string,
  description: string
): any[] {
  const schemas: any[] = [];
  const cleanOrigin = originUrl.replace(/\/+$/, '');

  // 1. Organization Schema
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'dotVisionX',
    alternateName: 'گالری هنر dotVisionX',
    url: cleanOrigin,
    logo: `${cleanOrigin}/logo.png`,
    description: DEFAULT_SEO.defaultDescFa,
    sameAs: ['https://instagram.com/dotvisionx'],
  });

  // 2. WebSite Schema
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: isFa ? props.siteNameFa || DEFAULT_SEO.siteNameFa : props.siteNameEn || DEFAULT_SEO.siteNameEn,
    url: canonicalUrl,
    inLanguage: isFa ? 'fa-IR' : 'en-US',
  });

  // 3. Product Schema (only authentic DB values — never fabricated reviews or '0' price)
  if (props.product) {
    const prodName = isFa ? props.product.nameFa : props.product.nameEn;
    const prodDesc = isFa ? props.product.descriptionFa : props.product.descriptionEn;
    const rawPrice = props.price ?? (props.product as any).price;
    const isInquiryOnly = Boolean(props.priceInquiryOnly ?? props.categoryDef?.priceInquiryOnly);
    const hasRealPrice =
      !isInquiryOnly && typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0;
    const stockStatus = props.stockStatus ?? (props.product as any).stockStatus ?? 'in_stock';
    const availability =
      stockStatus === 'out_of_stock_renewable' || stockStatus === 'out_of_stock_permanent'
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock';

    const offer: Record<string, any> = {
      '@type': 'Offer',
      url: canonicalUrl,
      availability,
      itemCondition: 'https://schema.org/NewCondition',
    };
    if (hasRealPrice) {
      offer.priceCurrency = 'IRR';
      offer.price = String(Math.round(Number(rawPrice) * 10));
    }

    const productSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prodName,
      image: [imageUrl],
      description: prodDesc || description,
      sku: props.product.id,
      brand: {
        '@type': 'Brand',
        name: props.sellerName || 'dotVisionX',
      },
      offers: offer,
    };

    if (props.ratingStats && props.ratingStats.reviewCount > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: props.ratingStats.avgRating.toString(),
        reviewCount: props.ratingStats.reviewCount.toString(),
        bestRating: '5',
        worstRating: '1',
      };

      if (props.ratingStats.reviews && props.ratingStats.reviews.length > 0) {
        productSchema.review = props.ratingStats.reviews.map((r) => ({
          '@type': 'Review',
          author: {
            '@type': 'Person',
            name: r.author,
          },
          datePublished: r.date,
          reviewBody: r.comment,
          reviewRating: {
            '@type': 'Rating',
            ratingValue: r.rating.toString(),
            bestRating: '5',
            worstRating: '1',
          },
        }));
      }
    }

    schemas.push(productSchema);
  }

  // 3B. Article Schema (if an article is active)
  if (props.article) {
    const art = props.article;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: art.title || title,
      description: art.description || description,
      image: [resolveSeoShareImage(art.image, cleanOrigin) || imageUrl],
      author: {
        '@type': 'Organization',
        name: art.author || 'تیم تحریریه dotVisionX',
      },
      publisher: {
        '@type': 'Organization',
        name: 'dotVisionX',
        logo: {
          '@type': 'ImageObject',
          url: `${cleanOrigin}/logo.png`,
        },
      },
      datePublished: art.publishedAt || new Date().toISOString().split('T')[0],
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      articleSection: art.category || (isFa ? 'مجله هنر و کیوریشن' : 'Art & Curation Journal'),
      inLanguage: isFa ? 'fa-IR' : 'en-US',
    });
  }

  // 4. BreadcrumbList Schema
  const breadcrumbItems =
    props.breadcrumbs && props.breadcrumbs.length > 0
      ? props.breadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.name,
          item: buildCleanCanonicalUrl(b.url, cleanOrigin),
        }))
      : (() => {
          const items = [
            {
              '@type': 'ListItem',
              position: 1,
              name: isFa ? 'صفحه اصلی' : 'Home',
              item: `${cleanOrigin}/`,
            },
          ];

          if (props.category || props.categoryDef) {
            const slug = props.categoryDef?.slug || props.category || 'rug';
            const catTitle = props.categoryDef
              ? isFa
                ? props.categoryDef.nameFa
                : props.categoryDef.nameEn
              : isFa
              ? CATEGORY_SEO_DATA[slug]?.titleFa || slug
              : CATEGORY_SEO_DATA[slug]?.titleEn || slug;
            items.push({
              '@type': 'ListItem',
              position: 2,
              name: catTitle,
              item: `${cleanOrigin}/dotgallery/dotvisionx/${encodeURIComponent(slug)}`,
            });
          }

          if (props.product) {
            const prodName = isFa ? props.product.nameFa : props.product.nameEn;
            items.push({
              '@type': 'ListItem',
              position: items.length + 1,
              name: prodName,
              item: canonicalUrl,
            });
          }

          return items;
        })();

  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  });

  return schemas;
}

/**
 * Updates dynamic meta tags in the document head
 */
export function updateDynamicMetaTags(props: SEOProps) {
  if (typeof document === 'undefined') return;

  const isFa = props.language !== 'en';
  const siteName = isFa ? props.siteNameFa || DEFAULT_SEO.siteNameFa : props.siteNameEn || DEFAULT_SEO.siteNameEn;
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : DEFAULT_SEO.domainUrl;
  const currentHref =
    props.url || (typeof window !== 'undefined' ? window.location.href : origin);
  const cleanCanonicalUrl = buildCleanCanonicalUrl(currentHref, origin);
  let currentPath = '/';
  try {
    currentPath = normalizeClientPath(new URL(cleanCanonicalUrl).pathname);
  } catch {
    currentPath = '/';
  }

  // 1. Determine Title
  let title = props.title;
  if (!title) {
    if (props.product) {
      const prodName = isFa ? props.product.nameFa : props.product.nameEn;
      title = `${prodName} | ${siteName}`;
    } else if (props.categoryDef) {
      const catName = isFa ? props.categoryDef.nameFa : props.categoryDef.nameEn;
      title = `${catName} | ${isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery'}`;
    } else if (props.category && CATEGORY_SEO_DATA[props.category]) {
      title = isFa ? CATEGORY_SEO_DATA[props.category].titleFa : CATEGORY_SEO_DATA[props.category].titleEn;
    } else {
      title = isFa ? DEFAULT_SEO.defaultTitleFa : DEFAULT_SEO.defaultTitleEn;
    }
  }

  // 2. Determine Description
  let description = props.description;
  if (!description) {
    if (props.product) {
      const prodDesc = isFa ? props.product.descriptionFa : props.product.descriptionEn;
      const prodName = isFa ? props.product.nameFa : props.product.nameEn;
      description =
        prodDesc ||
        `${isFa ? 'مشاهده سه‌بعدی و واقعیت افزوده' : 'Interactive 3D & AR preview for'} ${prodName}. ${
          isFa
            ? 'بررسی مقیاس و نورپردازی اثر در فضای شما با گالری هنر dotVisionX'
            : 'Preview scale and lighting in your space with dotVisionX Art Gallery.'
        }`;
    } else if (props.categoryDef) {
      description =
        (isFa ? props.categoryDef.descriptionFa : props.categoryDef.descriptionEn) ||
        (props.category && CATEGORY_SEO_DATA[props.category]
          ? isFa
            ? CATEGORY_SEO_DATA[props.category].descFa
            : CATEGORY_SEO_DATA[props.category].descEn
          : isFa
          ? DEFAULT_SEO.defaultDescFa
          : DEFAULT_SEO.defaultDescEn);
    } else if (props.category && CATEGORY_SEO_DATA[props.category]) {
      description = isFa ? CATEGORY_SEO_DATA[props.category].descFa : CATEGORY_SEO_DATA[props.category].descEn;
    } else {
      description = isFa ? DEFAULT_SEO.defaultDescFa : DEFAULT_SEO.defaultDescEn;
    }
  }

  // 2b. Apply saved admin seo_overrides when indexable
  let ogTitle = title;
  let ogDescription = description;
  if (!props.noIndex) {
    const candidateKeys: string[] = [];
    if (props.entityKey) candidateKeys.push(props.entityKey);
    if (props.product?.id) candidateKeys.push(`product:${props.product.id}`);
    if (props.article?.slug) candidateKeys.push(`article:${props.article.slug}`);
    if (props.categoryDef?.slug || props.category) {
      candidateKeys.push(`category:${props.categoryDef?.slug || props.category}`);
    }
    if (currentPath === '/') candidateKeys.push('homepage');

    const override = findSeoOverrideForContext(candidateKeys, currentPath);
    if (override) {
      const ovTitle = isFa ? override.titleFa : override.titleEn || override.titleFa;
      const ovDesc = isFa ? override.metaDescriptionFa : override.metaDescriptionEn || override.metaDescriptionFa;
      if (ovTitle && ovTitle.trim()) title = ovTitle.trim();
      if (ovDesc && ovDesc.trim()) description = ovDesc.trim();
      ogTitle = (override.ogTitle && override.ogTitle.trim()) || title;
      ogDescription = (override.ogDescription && override.ogDescription.trim()) || description;
    }
  }

  // 3. Determine Social Image (always raster PNG/JPG — never SVG/data URI)
  const image = resolveSeoShareImage(
    props.image || props.article?.image || props.product?.imageUrl || props.product?.customTextureUrl,
    origin
  );

  // --- Apply Document Updates ---
  document.title = title;
  document.documentElement.lang = isFa ? 'fa' : 'en';
  document.documentElement.dir = isFa ? 'rtl' : 'ltr';

  // Purge obsolete <meta name="keywords">
  document.querySelectorAll('meta[name="keywords"]').forEach((el) => el.remove());

  const setMeta = (nameAttr: 'name' | 'property', nameValue: string, contentValue: string) => {
    let element = document.querySelector(`meta[${nameAttr}="${nameValue}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(nameAttr, nameValue);
      document.head.appendChild(element);
    }
    element.setAttribute('content', contentValue);
  };

  setMeta('name', 'description', description);
  setMeta('name', 'author', 'dotVisionX');
  setMeta(
    'name',
    'robots',
    props.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  );

  // Open Graph (OG) Tags
  setMeta('property', 'og:site_name', siteName);
  setMeta('property', 'og:title', ogTitle);
  setMeta('property', 'og:description', ogDescription);
  setMeta('property', 'og:type', props.product ? 'product' : props.type || 'website');
  setMeta('property', 'og:url', cleanCanonicalUrl);
  setMeta('property', 'og:image', image);
  setMeta('property', 'og:locale', isFa ? 'fa_IR' : 'en_US');

  // Twitter Card Meta Tags
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', ogTitle);
  setMeta('name', 'twitter:description', ogDescription);
  setMeta('name', 'twitter:image', image);

  // Canonical Tag (query parameters & hash stripped)
  let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', cleanCanonicalUrl);

  // Hreflang Tags
  const setHreflang = (langCode: string, hrefVal: string) => {
    let linkEl = document.querySelector(`link[rel="alternate"][hreflang="${langCode}"]`) as HTMLLinkElement;
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.setAttribute('rel', 'alternate');
      linkEl.setAttribute('hreflang', langCode);
      document.head.appendChild(linkEl);
    }
    linkEl.setAttribute('href', hrefVal);
  };

  setHreflang('fa', `${cleanCanonicalUrl}?lang=fa`);
  setHreflang('en', `${cleanCanonicalUrl}?lang=en`);
  setHreflang('x-default', cleanCanonicalUrl);

  // Structured Data (JSON-LD Schema)
  const schemas = buildSchemaJsonLd(props, isFa, cleanCanonicalUrl, origin, image, title, description);
  let scriptEl = document.getElementById('seo-jsonld') as HTMLScriptElement;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'seo-jsonld';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(schemas, null, 2);
}
