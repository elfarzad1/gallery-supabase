import type { CategoryDefinition, ProductItem, SiteSettings, UserProfile } from '../src/types/database';
import {
  RESERVED_GALLERY_SLUGS,
  normalizeGalleryPath,
  productIdFromPath,
  productPath,
  resolveProductPath,
  resolveStorePath,
  storePath,
} from '../src/utils/productPath';
import { CATEGORY_SEO_DATA, createSlug } from '../src/utils/seo';
import { isProductPubliclyVisible } from '../src/utils/productVisibility';
import { CORE_BASE_TYPES } from '../src/utils/productCategories';

export interface SeoOverrideRecord {
  entityKey: string;
  entityType: 'homepage' | 'category' | 'store' | 'product' | 'article' | 'custom';
  entityId: string;
  canonicalPath?: string | null;
  titleFa?: string | null;
  titleEn?: string | null;
  metaDescriptionFa?: string | null;
  metaDescriptionEn?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  focusKeywords?: string[];
  improvementNotesFa?: string[];
  model?: string | null;
  updatedBy?: string | null;
  updatedAt?: number;
}

export interface SitemapArticleInput {
  id: string;
  slug?: string;
  titleFa?: string;
  coverImage?: string;
  publishedAt?: string | number;
  updatedAt?: number;
}

export interface ReviewStatsSummary {
  avgRating: number;
  reviewCount: number;
  reviews?: Array<{
    author: string;
    comment: string;
    rating: number;
    date: string;
  }>;
}

export interface ResolveSsrRouteInput {
  requestUrl: string;
  baseUrl: string;
  siteNameFa?: string;
  siteNameEn?: string;
  categories?: CategoryDefinition[];
  sellers?: UserProfile[];
  products?: ProductItem[];
  articles?: any[];
  seoOverrides?: SeoOverrideRecord[];
  reviewStatsByProduct?: Map<string, ReviewStatsSummary>;
  siteSettings?: SiteSettings;
}

export interface SsrResolvedMeta {
  statusCode: 200 | 404;
  routeKind:
    | 'home'
    | 'gallery'
    | 'artists'
    | 'studio'
    | 'category'
    | 'store'
    | 'product'
    | 'article'
    | 'blog'
    | 'static'
    | 'cart'
    | 'dashboard'
    | 'not_found';
  entityKey: string;
  lang: 'fa' | 'en';
  dir: 'rtl' | 'ltr';
  noIndex: boolean;
  canonicalPath: string;
  canonicalUrl: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogType: 'website' | 'product' | 'article';
  ogImage: string;
  schemas: any[];
}

export function buildEntityKey(
  entityType: SeoOverrideRecord['entityType'] | string,
  entityId?: string | null,
  canonicalPath?: string | null
): string {
  const cleanType = String(entityType || 'homepage').trim().toLowerCase();
  const cleanId = String(entityId || '').trim();
  if (cleanType === 'homepage') return 'homepage';
  if (cleanId && ['category', 'store', 'product', 'article'].includes(cleanType)) {
    return `${cleanType}:${cleanId}`;
  }
  const normalizedPath = normalizeSsrPath(String(canonicalPath || '/'));
  return `path:${normalizedPath}`;
}

export function normalizeSsrPath(rawPath: string): string {
  const withoutQuery = String(rawPath || '/').split('?')[0].split('#')[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }
  if (!decoded.startsWith('/')) decoded = `/${decoded}`;
  const normalized = normalizeGalleryPath(decoded);
  if (normalized === '/index.html' || normalized === '') return '/';
  if (normalized.length > 1 && normalized.endsWith('/')) {
    return normalized.slice(0, -1);
  }
  return normalized || '/';
}

export function buildCanonicalUrl(baseUrl: string, rawPathOrUrl: string): string {
  const cleanBase = String(baseUrl || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  let pathname = rawPathOrUrl;
  try {
    if (/^https?:\/\//i.test(rawPathOrUrl)) {
      pathname = new URL(rawPathOrUrl).pathname;
    }
  } catch {
    // Keep as relative path
  }
  const cleanPath = normalizeSsrPath(pathname);
  const encodedPath =
    cleanPath === '/'
      ? '/'
      : cleanPath
          .split('/')
          .map((seg, i) => (i === 0 ? '' : encodeURIComponent(seg)))
          .join('/');
  return `${cleanBase}${encodedPath}`;
}

export function escapeHtmlText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlAttr(value: unknown): string {
  return escapeHtmlText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function serializeJsonLdSafely(data: unknown): string {
  return JSON.stringify(data, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function resolvePublicImageUrl(baseUrl: string, rawImage?: string | null): string {
  const cleanBase = String(baseUrl || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  const trimmed = String(rawImage || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.endsWith('.svg')) {
    return `${cleanBase}/og-image.png`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = String(baseUrl || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /dashboard',
    '',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /dashboard',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /dashboard',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /dashboard',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /cart',
    'Disallow: /dashboard',
    '',
    `Sitemap: ${cleanBase}/sitemap.xml`,
    '',
  ].join('\n');
}

function escapeXmlValue(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDateOrFallback(raw: unknown, fallbackIso: string): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return new Date(raw).toISOString();
  }
  if (typeof raw === 'string' && raw.trim()) {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 1000000000) {
      return new Date(num).toISOString();
    }
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return fallbackIso;
}

function buildSitemapImageTag(baseUrl: string, imageUrl?: string | null, title?: string | null): string {
  const trimmed = String(imageUrl || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.endsWith('.svg')) {
    return '';
  }
  const abs = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${baseUrl.replace(/\/+$/, '')}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
  const titleTag = title ? `<image:title>${escapeXmlValue(title)}</image:title>` : '';
  return `<image:image><image:loc>${escapeXmlValue(abs)}</image:loc>${titleTag}</image:image>`;
}

export interface BuildSitemapInput {
  baseUrl: string;
  categories: Array<{ slug: string; coverImage?: string | null; nameFa?: string | null; updatedAt?: number | null }>;
  stores: Array<UserProfile & { updatedAt?: number | null; productCount?: number }>;
  products: Array<ProductItem & { updatedAt?: number | null }>;
  articles: SitemapArticleInput[];
  nowIso?: string;
}

export function buildSitemapXml(input: BuildSitemapInput): string {
  const cleanBase = String(input.baseUrl || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  const fallbackIso = input.nowIso || new Date().toISOString();

  // Only include sellers who have at least 1 approved publicly visible artwork
  const activeSellerIdsWithProducts = new Set<string>();
  for (const prod of input.products) {
    if (prod.sellerId) activeSellerIdsWithProducts.add(prod.sellerId);
  }
  const eligibleStores = input.stores.filter((s) => {
    if (s.role !== 'seller' || s.isSuspended) return false;
    if (typeof s.productCount === 'number') return s.productCount > 0;
    return activeSellerIdsWithProducts.has(s.uid);
  });

  const staticEntries = [
    { loc: `${cleanBase}/`, lastmod: fallbackIso, changefreq: 'daily', priority: '1.0', imageTag: buildSitemapImageTag(cleanBase, '/og-image.png', 'dotVisionX Art Gallery') },
    { loc: `${cleanBase}/dotgallery/artists`, lastmod: fallbackIso, changefreq: 'daily', priority: '0.9', imageTag: '' },
    { loc: `${cleanBase}/about`, lastmod: fallbackIso, changefreq: 'monthly', priority: '0.7', imageTag: '' },
    { loc: `${cleanBase}/contact`, lastmod: fallbackIso, changefreq: 'monthly', priority: '0.7', imageTag: '' },
    { loc: `${cleanBase}/terms`, lastmod: fallbackIso, changefreq: 'monthly', priority: '0.6', imageTag: '' },
    { loc: `${cleanBase}/privacy`, lastmod: fallbackIso, changefreq: 'monthly', priority: '0.6', imageTag: '' },
    { loc: `${cleanBase}/return-policy`, lastmod: fallbackIso, changefreq: 'monthly', priority: '0.6', imageTag: '' },
    { loc: `${cleanBase}/blog`, lastmod: fallbackIso, changefreq: 'daily', priority: '0.85', imageTag: '' },
  ];

  const categoryEntries = input.categories
    .map((c) => String(c.slug || '').trim())
    .filter(Boolean)
    .map((slug) => {
      const cat = input.categories.find((c) => c.slug === slug);
      return {
        loc: `${cleanBase}/dotgallery/dotvisionx/${encodeURIComponent(slug)}`,
        lastmod: toIsoDateOrFallback(cat?.updatedAt, fallbackIso),
        changefreq: 'daily',
        priority: '0.9',
        imageTag: buildSitemapImageTag(cleanBase, cat?.coverImage, cat?.nameFa || slug),
      };
    });

  const storeEntries = eligibleStores.map((seller) => ({
    loc: `${cleanBase}${storePath(seller, eligibleStores)}`,
    lastmod: toIsoDateOrFallback(seller.updatedAt ?? seller.createdAt, fallbackIso),
    changefreq: 'weekly',
    priority: '0.85',
    imageTag: buildSitemapImageTag(cleanBase, seller.companyLogo, seller.displayName),
  }));

  const productEntries = input.products.map((prod) => ({
    loc: `${cleanBase}${productPath(prod, input.stores, input.products)}`,
    lastmod: toIsoDateOrFallback(prod.updatedAt ?? prod.createdAt, fallbackIso),
    changefreq: 'weekly',
    priority: '0.8',
    imageTag: buildSitemapImageTag(cleanBase, prod.imageUrl, prod.titleFa || prod.titleEn),
  }));

  const articleEntries = input.articles.map((art) => ({
    loc: `${cleanBase}/blog/${encodeURIComponent(String(art.slug || art.id))}`,
    lastmod: toIsoDateOrFallback(art.updatedAt ?? art.publishedAt, fallbackIso),
    changefreq: 'weekly',
    priority: '0.8',
    imageTag: buildSitemapImageTag(cleanBase, art.coverImage, art.titleFa),
  }));

  const allEntries = [
    ...staticEntries,
    ...categoryEntries,
    ...storeEntries,
    ...productEntries,
    ...articleEntries,
  ];

  const xmlUrls = allEntries.map(
    (item) =>
      `<url><loc>${escapeXmlValue(item.loc)}</loc><lastmod>${escapeXmlValue(item.lastmod)}</lastmod><changefreq>${item.changefreq}</changefreq><priority>${item.priority}</priority>${item.imageTag}</url>`
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  ${xmlUrls.join('\n  ')}
</urlset>`;
}

export function buildContentSecurityPolicy(opts: {
  isDev: boolean;
  isAiStudioPreviewHost: boolean;
  supabaseUrl?: string;
}): string {
  const supabaseOrigin = (() => {
    const raw = String(opts.supabaseUrl || '').trim();
    if (!raw) return '';
    try {
      return new URL(raw).origin;
    } catch {
      return '';
    }
  })();

  const scriptSrc = opts.isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'"
    : "script-src 'self' 'wasm-unsafe-eval'";

  const connectSources = [
    "'self'",
    'blob:',
    'data:',
    'https://*.tile.openstreetmap.org',
    'https://nominatim.openstreetmap.org',
    'https://translate.googleapis.com',
    'https://*.supabase.co',
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    'https:',
  ];

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "media-src 'self' blob: data: https:",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    `connect-src ${Array.from(new Set(connectSources)).join(' ')}`,
    opts.isAiStudioPreviewHost
      ? 'frame-ancestors https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app'
      : "frame-ancestors 'self'",
  ];

  return directives.join('; ');
}

export function resolveSsrRoute(input: ResolveSsrRouteInput): SsrResolvedMeta {
  const cleanBase = String(input.baseUrl || 'https://dotvisionx.com').trim().replace(/\/+$/, '');
  const urlObj = new URL(input.requestUrl || '/', cleanBase);
  const rawPathname = urlObj.pathname || '/';
  const normalizedPath = normalizeSsrPath(rawPathname);
  const lang: 'fa' | 'en' = urlObj.searchParams.get('lang') === 'en' ? 'en' : 'fa';
  const dir: 'rtl' | 'ltr' = lang === 'en' ? 'ltr' : 'rtl';
  const isFa = lang !== 'en';

  const dynamicBrand = input.siteSettings?.brand;
  const brandNameFa = dynamicBrand?.nameFa?.trim() || 'گالری هنر dotVisionX';
  const brandNameEn = dynamicBrand?.nameEn?.trim() || 'dotVisionX Art Gallery';
  const dynamicLogo = dynamicBrand?.logoUrl?.trim();
  const siteNameFa = input.siteNameFa || `${brandNameFa} | نمایشگاه آثار هنری و مشاهده زنده در محیط`;
  const siteNameEn = input.siteNameEn || `${brandNameEn} | 3D & Live Space Exhibition Studio`;
  const defaultTitleFa = `${brandNameFa} | کشف آثار هنری و تماشا در فضای واقعی`;
  const defaultTitleEn = `${brandNameEn} | Curated Artworks & 3D/Live Space Preview`;
  const defaultDescFa =
    `کشف آثار هنری اصیل، آشنایی با هنرمندان و تماشای آنلاین آثار در فضای واقعی با شبیه‌ساز سه‌بعدی و مشاهده زنده در محیط ${brandNameFa}.`;
  const defaultDescEn =
    `Discover original artworks, explore artist studios, and preview pieces at true scale in 3D & Live Mobile Preview with ${brandNameEn}.`;

  const categories = (input.categories || []).filter((c) => c.isActive !== false);
  const allSellers = (input.sellers || []).filter((u) => u.role === 'seller' && !u.isSuspended);
  const suspendedIds = new Set(
    (input.sellers || []).filter((u) => u.role === 'seller' && u.isSuspended).map((u) => u.uid)
  );
  const publicProducts = (input.products || []).filter((p) => isProductPubliclyVisible(p, suspendedIds));
  const articles = input.articles || [];
  const overrides = input.seoOverrides || [];

  const overrideByKey = new Map<string, SeoOverrideRecord>();
  for (const ov of overrides) {
    if (ov.entityKey) overrideByKey.set(ov.entityKey, ov);
    if (ov.canonicalPath) overrideByKey.set(`path:${normalizeSsrPath(ov.canonicalPath)}`, ov);
  }

  const isCatalogSlug = (slug: string) =>
    !['rug-expo', 'premade-decor', 'final-selection-test'].includes(slug) &&
    (CORE_BASE_TYPES.includes(slug as any) ||
      categories.some((c) => c.slug.toLowerCase() === slug.toLowerCase()));

  const findCategory = (slug: string) =>
    categories.find((c) => c.slug.toLowerCase() === slug.toLowerCase()) || null;

  const baseOrgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: dynamicBrand?.wordmarkPrimary?.trim() || 'dotVisionX',
    alternateName: brandNameFa,
    url: cleanBase,
    logo: dynamicLogo ? resolvePublicImageUrl(cleanBase, dynamicLogo) : `${cleanBase}/logo.png`,
    description: defaultDescFa,
  };

  const buildResult = (partial: {
    statusCode?: 200 | 404;
    routeKind: SsrResolvedMeta['routeKind'];
    entityKey: string;
    noIndex?: boolean;
    canonicalPath?: string;
    title: string;
    description: string;
    ogTitle?: string;
    ogDescription?: string;
    ogType?: 'website' | 'product' | 'article';
    ogImage?: string | null;
    extraSchemas?: any[];
    breadcrumbs?: Array<{ name: string; path: string }>;
  }): SsrResolvedMeta => {
    const statusCode = partial.statusCode ?? 200;
    const noIndex = partial.noIndex ?? statusCode === 404;
    const cPath = normalizeSsrPath(partial.canonicalPath || normalizedPath);
    const canonicalUrl = buildCanonicalUrl(cleanBase, cPath);

    let title = partial.title;
    let description = partial.description;
    let ogTitle = partial.ogTitle || title;
    let ogDescription = partial.ogDescription || description;

    if (!noIndex && statusCode === 200) {
      const ov = overrideByKey.get(partial.entityKey) || overrideByKey.get(`path:${cPath}`);
      if (ov) {
        const ovTitle = isFa ? ov.titleFa : ov.titleEn || ov.titleFa;
        const ovDesc = isFa ? ov.metaDescriptionFa : ov.metaDescriptionEn || ov.metaDescriptionFa;
        if (ovTitle && ovTitle.trim()) title = ovTitle.trim();
        if (ovDesc && ovDesc.trim()) description = ovDesc.trim();
        ogTitle = (ov.ogTitle && ov.ogTitle.trim()) || title;
        ogDescription = (ov.ogDescription && ov.ogDescription.trim()) || description;
      }
    }

    const ogImage = resolvePublicImageUrl(cleanBase, partial.ogImage);
    const breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: (
        partial.breadcrumbs || [
          { name: isFa ? 'صفحه نخست' : 'Home', path: '/' },
          ...(cPath !== '/' ? [{ name: title, path: cPath }] : []),
        ]
      ).map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        item: buildCanonicalUrl(cleanBase, b.path),
      })),
    };

    const websiteSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: isFa ? siteNameFa : siteNameEn,
      url: canonicalUrl,
      inLanguage: isFa ? 'fa-IR' : 'en-US',
    };

    return {
      statusCode,
      routeKind: partial.routeKind,
      entityKey: partial.entityKey,
      lang,
      dir,
      noIndex,
      canonicalPath: cPath,
      canonicalUrl,
      title,
      description,
      ogTitle,
      ogDescription,
      ogType: partial.ogType || 'website',
      ogImage,
      schemas: [baseOrgSchema, websiteSchema, ...(partial.extraSchemas || []), breadcrumbSchema],
    };
  };

  // Query-based legacy article redirect/view on /
  const queryArticle = urlObj.searchParams.get('article');
  if (normalizedPath === '/' && queryArticle) {
    const art = articles.find((a) => a.slug === queryArticle || a.id === queryArticle);
    if (!art) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — مقاله مورد نظر یافت نشد | dotVisionX' : '404 — Article Not Found | dotVisionX',
        description: isFa ? 'این مقاله در مجله هنری dotVisionX یافت نشد.' : 'The requested editorial article could not be found.',
      });
    }
    const artSlug = String(art.slug || art.id);
    const artTitle = String((isFa ? art.titleFa : art.titleEn || art.titleFa) || art.titleFa);
    const artSummary = String((isFa ? art.summaryFa : art.summaryEn || art.summaryFa) || artTitle);
    return buildResult({
      routeKind: 'article',
      entityKey: `article:${art.id || artSlug}`,
      canonicalPath: `/blog/${artSlug}`,
      title: `${artTitle} | ${isFa ? 'مجله هنر و کیوریشن dotVisionX' : 'dotVisionX Journal'}`,
      description: artSummary,
      ogType: 'article',
      ogImage: art.coverImage,
    });
  }

  // Query-based legacy product lookup on /
  const queryProductId = urlObj.searchParams.get('productId') || urlObj.searchParams.get('p');
  if (normalizedPath === '/' && queryProductId && !urlObj.searchParams.get('view')) {
    const prod = publicProducts.find((p) => p.id === queryProductId);
    if (!prod) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — اثر هنری مورد نظر یافت نشد | dotVisionX' : '404 — Artwork Not Found | dotVisionX',
        description: isFa ? 'این اثر ممکن است حذف یا هنوز تایید نشده باشد.' : 'The requested artwork could not be found.',
      });
    }
    const canonicalProductPath = productPath(prod, allSellers, publicProducts);
    return buildResult({
      routeKind: 'product',
      entityKey: `product:${prod.id}`,
      canonicalPath: canonicalProductPath,
      title: `${isFa ? prod.titleFa : prod.titleEn || prod.titleFa} | ${isFa ? siteNameFa : siteNameEn}`,
      description:
        (isFa ? prod.descriptionFa : prod.descriptionEn) ||
        `${isFa ? 'مشاهده سه‌بعدی و واقعیت افزوده' : '3D & AR preview of'} ${isFa ? prod.titleFa : prod.titleEn}`,
      ogType: 'product',
      ogImage: prod.imageUrl,
    });
  }

  // 1. Static primary routes
  if (normalizedPath === '/') {
    return buildResult({
      routeKind: 'home',
      entityKey: 'homepage',
      canonicalPath: '/',
      title: isFa ? defaultTitleFa : defaultTitleEn,
      description: isFa ? defaultDescFa : defaultDescEn,
    });
  }

  if (normalizedPath === '/dotgallery' || normalizedPath === '/art-gallery') {
    return buildResult({
      routeKind: 'home',
      entityKey: 'homepage',
      canonicalPath: '/',
      title: isFa ? defaultTitleFa : defaultTitleEn,
      description: isFa ? defaultDescFa : defaultDescEn,
    });
  }

  if (normalizedPath === '/dotgallery/artists' || normalizedPath === '/artists') {
    return buildResult({
      routeKind: 'artists',
      entityKey: 'path:/dotgallery/artists',
      canonicalPath: '/dotgallery/artists',
      title: isFa ? 'هنرمندان و نگارخانه‌ها | گالری هنر dotVisionX' : 'Gallery Artists & Studios | dotVisionX',
      description: isFa
        ? 'معرفی هنرمندان معاصر، نگارخانه‌ها و کلکسیون‌های آثار هنری تاییدشده در dotVisionX.'
        : 'Meet partner artists and curated art studios featured on dotVisionX.',
    });
  }

  if (normalizedPath === '/dotgallery/studio') {
    const preset = CATEGORY_SEO_DATA['rug-expo'];
    return buildResult({
      routeKind: 'studio',
      entityKey: 'path:/dotgallery/studio/exhibition',
      canonicalPath: '/dotgallery/studio/exhibition',
      title: isFa ? preset?.titleFa || 'نمایشگاه ۳بعدی dotVisionX' : preset?.titleEn || '3D Exhibition | dotVisionX',
      description: isFa ? preset?.descFa || defaultDescFa : preset?.descEn || defaultDescEn,
    });
  }

  const studioSub = normalizedPath.match(/^\/dotgallery\/studio\/([^/]+)$/);
  if (studioSub) {
    const seg = studioSub[1].toLowerCase();
    const mapKey: Record<string, string> = {
      exhibition: 'rug-expo',
      room: 'premade-decor',
      compare: 'final-selection-test',
    };
    if (!mapKey[seg]) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — مسیر استودیو یافت نشد | dotVisionX' : '404 — Studio Route Not Found | dotVisionX',
        description: isFa ? 'این بخش از استودیو وجود ندارد.' : 'Studio route not found.',
      });
    }
    const preset = CATEGORY_SEO_DATA[mapKey[seg]];
    return buildResult({
      routeKind: 'studio',
      entityKey: `path:/dotgallery/studio/${seg}`,
      canonicalPath: `/dotgallery/studio/${seg}`,
      title: isFa ? preset?.titleFa || 'استودیو dotVisionX' : preset?.titleEn || 'dotVisionX Studio',
      description: isFa ? preset?.descFa || defaultDescFa : preset?.descEn || defaultDescEn,
    });
  }

  if (normalizedPath === '/cart') {
    const info = CATEGORY_SEO_DATA.cart;
    return buildResult({
      routeKind: 'cart',
      entityKey: 'path:/cart',
      noIndex: true,
      canonicalPath: '/cart',
      title: isFa ? info.titleFa : info.titleEn,
      description: isFa ? info.descFa : info.descEn,
    });
  }

  if (normalizedPath === '/dashboard') {
    return buildResult({
      routeKind: 'dashboard',
      entityKey: 'path:/dashboard',
      noIndex: true,
      canonicalPath: '/dashboard',
      title: isFa ? 'پنل کاربری و مدیریت | dotVisionX' : 'Account Dashboard | dotVisionX',
      description: isFa ? 'مدیریت حساب کاربری، سفارش‌ها و آثار در dotVisionX.' : 'Manage your dotVisionX account and orders.',
    });
  }

  const aboutCfg = input.siteSettings?.about;
  const contactCfg = input.siteSettings?.contact;
  const legalCfg = input.siteSettings?.legal;

  const staticMetaMap: Record<string, { titleFa: string; titleEn: string; descFa: string; descEn: string }> = {
    '/about': {
      titleFa: aboutCfg?.headlineFa
        ? `${aboutCfg.headlineFa} | ${brandNameFa}`
        : `درباره ${brandNameFa} | استودیو سه‌بعدی و مشاهده زنده در محیط`,
      titleEn: aboutCfg?.headlineEn
        ? `${aboutCfg.headlineEn} | ${brandNameEn}`
        : `About ${brandNameEn} | 3D & Live Space Studio`,
      descFa:
        aboutCfg?.storyFa?.slice(0, 160) ||
        `آشنایی با ${brandNameFa}؛ نمایشگاه آثار هنری با پیش‌نمایش سه‌بعدی و مشاهده زنده در محیط.`,
      descEn:
        aboutCfg?.storyEn?.slice(0, 160) ||
        `Discover ${brandNameEn} — interactive 3D and Mobile live space exhibition studio.`,
    },
    '/contact': {
      titleFa: contactCfg?.headlineFa
        ? `${contactCfg.headlineFa} | ${brandNameFa}`
        : `تماس با ${brandNameFa} | مشاوره کیوریشن و پشتیبانی`,
      titleEn: contactCfg?.headlineEn
        ? `${contactCfg.headlineEn} | ${brandNameEn}`
        : `Contact & Gallery Desk | ${brandNameEn}`,
      descFa:
        contactCfg?.subtitleFa?.slice(0, 160) ||
        `اطلاعات تماس رسمی، مشاوره مجموعه‌داران و فرم ارتباط با تیم کیوریشن ${brandNameFa}.`,
      descEn:
        contactCfg?.subtitleEn?.slice(0, 160) ||
        `Official ${brandNameEn} contact details and curatorial inquiry desk.`,
    },
    '/terms': {
      titleFa: legalCfg?.terms?.titleFa
        ? `${legalCfg.terms.titleFa} | ${brandNameFa}`
        : `قوانین و مقررات استفاده | ${brandNameFa}`,
      titleEn: legalCfg?.terms?.titleEn
        ? `${legalCfg.terms.titleEn} | ${brandNameEn}`
        : `Terms & Conditions | ${brandNameEn}`,
      descFa:
        legalCfg?.terms?.summaryFa?.slice(0, 160) ||
        `شرایط و ضوابط استفاده از خدمات، اصالت آثار هنری و ثبت سفارش در ${brandNameFa}.`,
      descEn:
        legalCfg?.terms?.summaryEn?.slice(0, 160) ||
        `Terms of service, artwork authenticity, and order guidelines for ${brandNameEn}.`,
    },
    '/privacy': {
      titleFa: legalCfg?.privacy?.titleFa
        ? `${legalCfg.privacy.titleFa} | ${brandNameFa}`
        : `حریم خصوصی و امنیت داده‌ها | ${brandNameFa}`,
      titleEn: legalCfg?.privacy?.titleEn
        ? `${legalCfg.privacy.titleEn} | ${brandNameEn}`
        : `Privacy Policy | ${brandNameEn}`,
      descFa:
        legalCfg?.privacy?.summaryFa?.slice(0, 160) ||
        `سیاست حفاظت از اطلاعات کاربران، تصاویر محیطی و حریم خصوصی در ${brandNameFa}.`,
      descEn:
        legalCfg?.privacy?.summaryEn?.slice(0, 160) ||
        `Data protection and live space camera privacy policy for ${brandNameEn}.`,
    },
    '/return-policy': {
      titleFa: legalCfg?.['return-policy']?.titleFa
        ? `${legalCfg['return-policy'].titleFa} | ${brandNameFa}`
        : `شرایط مرجوعی و ضمانت اصالت آثار | ${brandNameFa}`,
      titleEn: legalCfg?.['return-policy']?.titleEn
        ? `${legalCfg['return-policy'].titleEn} | ${brandNameEn}`
        : `Return Policy & Authenticity Guarantee | ${brandNameEn}`,
      descFa:
        legalCfg?.['return-policy']?.summaryFa?.slice(0, 160) ||
        `ضوابط بررسی کیفیت، بازگشت اثر و ضمانت اصالت آثار هنری سفارش‌داده‌شده در ${brandNameFa}.`,
      descEn:
        legalCfg?.['return-policy']?.summaryEn?.slice(0, 160) ||
        `Quality inspection, return rules, and authenticity guarantee for ${brandNameEn} orders.`,
    },
    '/blog': {
      titleFa: `مجله هنر و کیوریشن | ${brandNameFa}`,
      titleEn: `${brandNameEn} Curatorial Journal & Visual Guides`,
      descFa: 'یادداشت‌ها و مقالات تخصصی کیوریشن، انتخاب آثار هنری، نورپردازی فضا و مشاهده زنده در محیط.',
      descEn: 'Curated essays on selecting artworks, gallery lighting, and 3D/live space previewing.',
    },
  };

  if (staticMetaMap[normalizedPath]) {
    const m = staticMetaMap[normalizedPath];
    return buildResult({
      routeKind: normalizedPath === '/blog' ? 'blog' : 'static',
      entityKey: `path:${normalizedPath}`,
      canonicalPath: normalizedPath,
      title: isFa ? m.titleFa : m.titleEn,
      description: isFa ? m.descFa : m.descEn,
    });
  }

  // 2. Blog article (/blog/:slug)
  const blogMatch = normalizedPath.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const slug = blogMatch[1];
    const art = articles.find((a) => a.slug === slug || a.id === slug);
    if (!art) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — مقاله مورد نظر یافت نشد | dotVisionX' : '404 — Article Not Found | dotVisionX',
        description: isFa ? 'این مقاله در مجله هنری dotVisionX یافت نشد.' : 'The requested editorial article could not be found.',
      });
    }
    const artSlug = String(art.slug || art.id);
    const artTitle = String((isFa ? art.titleFa : art.titleEn || art.titleFa) || art.titleFa);
    const artDesc = String((isFa ? art.summaryFa : art.summaryEn || art.summaryFa) || artTitle);
    const artImg = resolvePublicImageUrl(cleanBase, art.coverImage);
    const articleSchema = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: artTitle,
      description: artDesc,
      image: [artImg],
      author: {
        '@type': 'Organization',
        name: art.author || 'تیم تحریریه dotVisionX',
      },
      publisher: {
        '@type': 'Organization',
        name: 'dotVisionX',
        logo: {
          '@type': 'ImageObject',
          url: `${cleanBase}/logo.png`,
        },
      },
      datePublished: art.publishedAt || new Date().toISOString().split('T')[0],
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': buildCanonicalUrl(cleanBase, `/blog/${artSlug}`),
      },
      articleSection: art.categoryFa || (isFa ? 'مجله هنر' : 'Art Journal'),
      keywords: Array.isArray(art.targetKeywords) ? art.targetKeywords.join(', ') : '',
      inLanguage: isFa ? 'fa-IR' : 'en-US',
    };
    return buildResult({
      routeKind: 'article',
      entityKey: `article:${art.id || artSlug}`,
      canonicalPath: `/blog/${artSlug}`,
      title: `${artTitle} | ${isFa ? 'مجله هنر و کیوریشن dotVisionX' : 'dotVisionX Editorial Journal'}`,
      description: artDesc,
      ogType: 'article',
      ogImage: artImg,
      extraSchemas: [articleSchema],
      breadcrumbs: [
        { name: isFa ? 'صفحه نخست' : 'Home', path: '/' },
        { name: isFa ? 'مجله هنر و کیوریشن' : 'Editorial', path: '/blog' },
        { name: artTitle, path: `/blog/${artSlug}` },
      ],
    });
  }

  // 4. Product detail routes (/dotgallery/:store/:cat/:prod or /product/:id)
  const matchedProduct = resolveProductPath(normalizedPath, publicProducts, allSellers);
  const canonicalProdId = productIdFromPath(normalizedPath);
  const prodRouteMatch = normalizedPath.match(/^\/product\/([^/]+)$/);
  const isGalleryProdShape = /^\/dotgallery\/[^/]+\/[^/]+\/[^/]+$/.test(normalizedPath);

  if (matchedProduct || canonicalProdId || prodRouteMatch || isGalleryProdShape) {
    const lookupId = canonicalProdId || (prodRouteMatch ? prodRouteMatch[1] : '');
    const product =
      matchedProduct ||
      (lookupId ? publicProducts.find((p) => p.id === lookupId) : undefined);

    if (!product) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — اثر هنری مورد نظر یافت نشد | dotVisionX' : '404 — Artwork Not Found | dotVisionX',
        description: isFa
          ? 'این اثر ممکن است برداشته شده، هنوز تایید نهایی نشده یا صفحه هنرمند آن غیرفعال باشد.'
          : 'This artwork was removed or is currently unavailable.',
      });
    }

    const catSlug = product.categorySlug || product.category || 'rug';
    const catDef = findCategory(catSlug);
    const canonicalProductPath = productPath(product, allSellers, publicProducts);
    const prodTitle = isFa ? product.titleFa : product.titleEn || product.titleFa;
    const prodDesc =
      (isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa) ||
      (isFa
        ? `مشاهده سه‌بعدی و واقعیت افزوده اثر «${product.titleFa}» از گالری ${product.sellerName || 'dotVisionX'} در ابعاد واقعی.`
        : `Preview "${product.titleEn || product.titleFa}" by ${product.sellerName || 'dotVisionX'} at true scale in 3D & AR.`);
    const prodImg = resolvePublicImageUrl(cleanBase, product.imageUrl);
    const prodUrl = buildCanonicalUrl(cleanBase, canonicalProductPath);
    const isInquiryOnly = Boolean(catDef?.priceInquiryOnly);
    const hasRealPrice = !isInquiryOnly && typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0;
    const availability =
      product.stockStatus === 'out_of_stock_renewable' || product.stockStatus === 'out_of_stock_permanent'
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock';

    const offer: Record<string, any> = {
      '@type': 'Offer',
      url: prodUrl,
      availability,
      itemCondition: 'https://schema.org/NewCondition',
    };
    if (hasRealPrice) {
      offer.priceCurrency = 'IRR';
      offer.price = String(Math.round(Number(product.price) * 10));
    }

    const productSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prodTitle,
      image: [prodImg],
      description: prodDesc,
      sku: product.id,
      brand: {
        '@type': 'Brand',
        name: product.sellerName || 'dotVisionX',
      },
      offers: offer,
    };

    const reviewStats = input.reviewStatsByProduct?.get(product.id);
    if (reviewStats && reviewStats.reviewCount > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: reviewStats.avgRating.toString(),
        reviewCount: reviewStats.reviewCount.toString(),
        bestRating: '5',
        worstRating: '1',
      };
      if (reviewStats.reviews && reviewStats.reviews.length > 0) {
        productSchema.review = reviewStats.reviews.map((r) => ({
          '@type': 'Review',
          author: { '@type': 'Person', name: r.author },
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

    return buildResult({
      routeKind: 'product',
      entityKey: `product:${product.id}`,
      canonicalPath: canonicalProductPath,
      title: `${prodTitle} | ${product.sellerName ? `${product.sellerName} · ` : ''}${isFa ? 'گالری dotVisionX' : 'dotVisionX Gallery'}`,
      description: prodDesc,
      ogType: 'product',
      ogImage: prodImg,
      extraSchemas: [productSchema],
      breadcrumbs: [
        { name: isFa ? 'صفحه نخست' : 'Home', path: '/' },
        { name: isFa ? catDef?.nameFa || catSlug : catDef?.nameEn || catSlug, path: `/dotgallery/dotvisionx/${catSlug}` },
        { name: prodTitle, path: canonicalProductPath },
      ],
    });
  }

  // 5. Category catalog (/dotgallery/dotvisionx/:slug)
  const motherCatMatch = normalizedPath.match(/^\/dotgallery\/dotvisionx\/([^/]+)$/);
  if (motherCatMatch) {
    const catSlug = motherCatMatch[1];
    if (!isCatalogSlug(catSlug)) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — دسته‌بندی یافت نشد | dotVisionX' : '404 — Category Not Found | dotVisionX',
        description: isFa ? 'دسته‌بندی مورد نظر یافت نشد یا غیرفعال است.' : 'Category not found or inactive.',
      });
    }
    const catDef = findCategory(catSlug);
    const preset = CATEGORY_SEO_DATA[catSlug];
    const catName = catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : (isFa ? preset?.titleFa : preset?.titleEn) || catSlug;
    const catDesc =
      (isFa ? catDef?.descriptionFa : catDef?.descriptionEn) ||
      (isFa ? preset?.descFa : preset?.descEn) ||
      defaultDescFa;
    const catTitle = catDef
      ? `${catName} | ${isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery'}`
      : isFa
      ? preset?.titleFa || catName
      : preset?.titleEn || catName;
    const catUrl = buildCanonicalUrl(cleanBase, `/dotgallery/dotvisionx/${catSlug}`);
    const collectionSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: catTitle,
      description: catDesc,
      url: catUrl,
    };

    return buildResult({
      routeKind: 'category',
      entityKey: `category:${catSlug}`,
      canonicalPath: `/dotgallery/dotvisionx/${catSlug}`,
      title: catTitle,
      description: catDesc,
      ogImage: catDef?.coverImage,
      extraSchemas: [collectionSchema],
      breadcrumbs: [
        { name: isFa ? 'صفحه نخست' : 'Home', path: '/' },
        { name: catName, path: `/dotgallery/dotvisionx/${catSlug}` },
      ],
    });
  }

  // 6. Storefront routes (/dotgallery/:storeSlug, /dotgallery/:store--uid, /store/:uidOrSlug)
  const resolvedStore = resolveStorePath(normalizedPath, allSellers);
  const uidStoreMatch = normalizedPath.match(/^\/dotgallery\/[^/]+--([^/]+)(?:\/([^/]+))?$/);
  const legacyStoreMatch = normalizedPath.match(/^\/store\/([^/]+)$/);
  const galleryStoreMatch = normalizedPath.match(/^\/dotgallery\/([^/]+)(?:\/([^/]+))?$/);

  if (resolvedStore || uidStoreMatch || legacyStoreMatch || galleryStoreMatch) {
    let matchedSeller: UserProfile | undefined = resolvedStore;
    if (!matchedSeller && uidStoreMatch) {
      matchedSeller = allSellers.find((s) => s.uid === uidStoreMatch[1]);
    }
    if (!matchedSeller && legacyStoreMatch) {
      const raw = legacyStoreMatch[1];
      matchedSeller = allSellers.find(
        (s) =>
          s.uid === raw ||
          createSlug(s.displayNameEn || '') === createSlug(raw) ||
          createSlug(s.displayName || '') === createSlug(raw)
      );
    }
    if (!matchedSeller && galleryStoreMatch) {
      const seg = galleryStoreMatch[1];
      if (!RESERVED_GALLERY_SLUGS.has(seg.toLowerCase())) {
        matchedSeller = allSellers.find(
          (s) =>
            s.uid === seg ||
            createSlug(s.displayNameEn || '') === createSlug(seg) ||
            createSlug(s.displayName || '') === createSlug(seg)
        );
      }
    }

    if (!matchedSeller) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — هنرمند یا نگارخانه یافت نشد | dotVisionX' : '404 — Artist Gallery Not Found | dotVisionX',
        description: isFa
          ? 'صفحه هنرمند یا نگارخانه مورد نظر نامعتبر است یا فعالیت آن معلق شده است.'
          : 'This artist gallery could not be found.',
      });
    }

    const storeCatSeg = uidStoreMatch?.[2] || galleryStoreMatch?.[2] || '';
    if (storeCatSeg && !isCatalogSlug(storeCatSeg)) {
      return buildResult({
        statusCode: 404,
        routeKind: 'not_found',
        entityKey: 'not-found',
        title: isFa ? '۴۰۴ — دسته‌بندی نگارخانه یافت نشد | dotVisionX' : '404 — Store Category Not Found | dotVisionX',
        description: isFa ? 'بخش انتخابی در این نگارخانه وجود ندارد.' : 'Category not found in this studio.',
      });
    }

    const canonicalStore = storePath(matchedSeller, allSellers) + (storeCatSeg ? `/${storeCatSeg}` : '');
    const storeName = isFa
      ? matchedSeller.displayName
      : matchedSeller.displayNameEn || matchedSeller.displayName;
    const storeDesc =
      matchedSeller.companyDescription ||
      matchedSeller.companySlogan ||
      (isFa
        ? `مشاهده آثار و کالکشن‌های رسمی گالری ${matchedSeller.displayName} با پیش‌نمایش سه‌بعدی و واقعیت افزوده در dotVisionX.`
        : `Explore curated artworks by ${storeName} in interactive 3D & AR on dotVisionX.`);

    const storeSchema = {
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: matchedSeller.displayName,
      alternateName: matchedSeller.displayNameEn || undefined,
      description: storeDesc,
      image: resolvePublicImageUrl(cleanBase, matchedSeller.companyLogo),
      url: buildCanonicalUrl(cleanBase, canonicalStore),
    };

    return buildResult({
      routeKind: 'store',
      entityKey: `store:${matchedSeller.uid}`,
      canonicalPath: canonicalStore,
      title: isFa
        ? `${matchedSeller.displayName} | گالری هنر dotVisionX`
        : `${storeName} | dotVisionX Art Gallery`,
      description: storeDesc,
      ogImage: matchedSeller.companyLogo,
      extraSchemas: [storeSchema],
      breadcrumbs: [
        { name: isFa ? 'صفحه نخست' : 'Home', path: '/' },
        { name: isFa ? 'هنرمندان' : 'Artists', path: '/dotgallery/artists' },
        { name: storeName, path: canonicalStore },
      ],
    });
  }

  // 7. Direct top-level category/tool or single-segment legacy seller route
  const segments = normalizedPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (segments.length === 1) {
    const seg = segments[0];
    if (isCatalogSlug(seg) || ['rug-expo', 'premade-decor', 'final-selection-test'].includes(seg)) {
      const catDef = findCategory(seg);
      const preset = CATEGORY_SEO_DATA[seg];
      const canonicalCat =
        seg === 'rug-expo'
          ? '/dotgallery/studio/exhibition'
          : seg === 'premade-decor'
          ? '/dotgallery/studio/room'
          : seg === 'final-selection-test'
          ? '/dotgallery/studio/compare'
          : `/dotgallery/dotvisionx/${seg}`;
      return buildResult({
        routeKind: 'category',
        entityKey: `category:${seg}`,
        canonicalPath: canonicalCat,
        title: catDef
          ? `${isFa ? catDef.nameFa : catDef.nameEn} | ${isFa ? 'گالری هنر dotVisionX' : 'dotVisionX'}`
          : isFa
          ? preset?.titleFa || defaultTitleFa
          : preset?.titleEn || defaultTitleEn,
        description:
          (isFa ? catDef?.descriptionFa : catDef?.descriptionEn) ||
          (isFa ? preset?.descFa : preset?.descEn) ||
          defaultDescFa,
      });
    }

    const legacySeller = allSellers.find(
      (s) =>
        s.uid === seg ||
        createSlug(s.displayNameEn || '') === createSlug(seg) ||
        createSlug(s.displayName || '') === createSlug(seg)
    );
    if (legacySeller) {
      const canonicalStore = storePath(legacySeller, allSellers);
      return buildResult({
        routeKind: 'store',
        entityKey: `store:${legacySeller.uid}`,
        canonicalPath: canonicalStore,
        title: `${legacySeller.displayName} | گالری هنر dotVisionX`,
        description: legacySeller.companyDescription || legacySeller.companySlogan || defaultDescFa,
        ogImage: legacySeller.companyLogo,
      });
    }
  }

  // 8. Anything else -> genuine HTTP 404 (prevents Soft 404 indexing)
  return buildResult({
    statusCode: 404,
    routeKind: 'not_found',
    entityKey: 'not-found',
    noIndex: true,
    canonicalPath: normalizedPath,
    title: isFa ? '۴۰۴ — صفحه مورد نظر یافت نشد | گالری هنر dotVisionX' : '404 — Page Not Found | dotVisionX',
    description: isFa
      ? 'نشانی واردشده در گالری هنر dotVisionX وجود ندارد یا جابجا شده است.'
      : 'The requested page does not exist on dotVisionX Art Gallery.',
  });
}

function upsertMetaTag(html: string, attr: 'name' | 'property', key: string, content: string): string {
  const escapedContent = escapeHtmlAttr(content);
  const re = new RegExp(`<meta\\b[^>]*\\b${attr}=["']${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escapedContent}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace(/<\/head>/i, `  ${tag}\n  </head>`);
}

function upsertLinkTag(html: string, relSelectorRegex: RegExp, fullTag: string): string {
  if (relSelectorRegex.test(html)) {
    return html.replace(relSelectorRegex, fullTag);
  }
  return html.replace(/<\/head>/i, `  ${fullTag}\n  </head>`);
}

export function injectSsrIntoHtml(
  templateHtml: string,
  meta: SsrResolvedMeta,
  seoOverridesForClient?: Record<string, SeoOverrideRecord>
): string {
  let html = templateHtml;

  // Update <html lang="..." dir="...">
  html = html.replace(/<html\b[^>]*>/i, `<html lang="${meta.lang}" dir="${meta.dir}">`);

  // Strip obsolete <meta name="keywords" ...>
  html = html.replace(/\s*<meta\b[^>]*\bname=["']keywords["'][^>]*>\s*/gi, '\n    ');

  // Replace <title>
  const safeTitle = escapeHtmlText(meta.title);
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  } else {
    html = html.replace(/<\/head>/i, `  <title>${safeTitle}</title>\n  </head>`);
  }

  const robotsValue = meta.noIndex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  html = upsertMetaTag(html, 'name', 'description', meta.description);
  html = upsertMetaTag(html, 'name', 'robots', robotsValue);
  html = upsertMetaTag(html, 'property', 'og:title', meta.ogTitle);
  html = upsertMetaTag(html, 'property', 'og:description', meta.ogDescription);
  html = upsertMetaTag(html, 'property', 'og:type', meta.ogType);
  html = upsertMetaTag(html, 'property', 'og:url', meta.canonicalUrl);
  html = upsertMetaTag(html, 'property', 'og:image', meta.ogImage);
  html = upsertMetaTag(html, 'property', 'og:locale', meta.lang === 'en' ? 'en_US' : 'fa_IR');

  html = upsertMetaTag(html, 'name', 'twitter:card', 'summary_large_image');
  html = upsertMetaTag(html, 'name', 'twitter:title', meta.ogTitle);
  html = upsertMetaTag(html, 'name', 'twitter:description', meta.ogDescription);
  html = upsertMetaTag(html, 'name', 'twitter:image', meta.ogImage);

  // Canonical & hreflang links (strip query parameters cleanly)
  const cleanUrl = meta.canonicalUrl.split('?')[0].split('#')[0];
  html = upsertLinkTag(
    html,
    /<link\b[^>]*\brel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(cleanUrl)}" />`
  );
  html = upsertLinkTag(
    html,
    /<link\b[^>]*\bhreflang=["']fa["'][^>]*>/i,
    `<link rel="alternate" hreflang="fa" href="${escapeHtmlAttr(`${cleanUrl}?lang=fa`)}" />`
  );
  html = upsertLinkTag(
    html,
    /<link\b[^>]*\bhreflang=["']en["'][^>]*>/i,
    `<link rel="alternate" hreflang="en" href="${escapeHtmlAttr(`${cleanUrl}?lang=en`)}" />`
  );
  html = upsertLinkTag(
    html,
    /<link\b[^>]*\bhreflang=["']x-default["'][^>]*>/i,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(cleanUrl)}" />`
  );

  // Safe JSON-LD replacement
  const jsonLdScript = `<script id="seo-jsonld" type="application/ld+json">\n${serializeJsonLdSafely(meta.schemas)}\n    </script>`;
  if (/<script\b[^>]*\bid=["']seo-jsonld["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script\b[^>]*\bid=["']seo-jsonld["'][^>]*>[\s\S]*?<\/script>/i, jsonLdScript);
  } else {
    html = html.replace(/<\/head>/i, `  ${jsonLdScript}\n  </head>`);
  }

  // Embed public SEO overrides as non-executable application/json (CSP-clean, zero unsafe-inline JS)
  if (seoOverridesForClient && Object.keys(seoOverridesForClient).length > 0) {
    const overridesScript = `<script id="seo-overrides-data" type="application/json">${serializeJsonLdSafely(seoOverridesForClient)}</script>`;
    if (/<script\b[^>]*\bid=["']seo-overrides-data["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
      html = html.replace(/<script\b[^>]*\bid=["']seo-overrides-data["'][^>]*>[\s\S]*?<\/script>/i, overridesScript);
    } else {
      html = html.replace(/<\/head>/i, `  ${overridesScript}\n  </head>`);
    }
  }

  return html;
}
