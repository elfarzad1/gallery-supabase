import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { CategoryDefinition } from '../../types/database';
import { CATEGORY_SEO_DATA, ClientSeoOverride, setClientSeoOverrides } from '../../utils/seo';
import { getAuthHeaders } from '../../utils/authHeaders';
import { useAuth } from '../../contexts/AuthContext';
import { isProductPubliclyVisible } from '../../utils/productVisibility';

interface SeoOverviewResponse {
  generatedAt: string;
  baseUrl: string;
  geminiConfig?: {
    connected: boolean;
    model: string;
    siteNameFa: string;
    siteNameEn: string;
    publicSiteUrl: string;
  };
  endpoints: {
    sitemapUrl: string;
    robotsUrl: string;
    rssUrl: string;
  };
  robotsText: string;
  sitemapSummary: {
    totalUrls: number;
    staticUrls: number;
    categoryUrls: number;
    storeUrls: number;
    productUrls: number;
    articleUrls: number;
    sampleUrls: Array<{ loc: string; changefreq: string; priority: string }>;
  };
  catalogMetrics: {
    approvedProducts: number;
    inStockProducts: number;
    pendingProducts: number;
    activeStores: number;
    activeCategories: number;
    priceInquiryCategories: number;
    articlesCount: number;
    qualityGaps: {
      productsMissingDescFa: number;
      productsMissingTitleEn: number;
      productsMissingDimensions: number;
      productsMissingHashtags: number;
      categoriesMissingDescFa: number;
      storesMissingLogo: number;
    };
  };
  entities: {
    categories: Array<{
      id: string;
      slug: string;
      nameFa: string;
      nameEn: string;
      descriptionFa?: string | null;
      descriptionEn?: string | null;
      productCount: number;
      priceInquiryOnly: boolean;
      unitLabelFa: string;
    }>;
    stores: Array<{
      uid: string;
      displayName: string;
      displayNameEn: string;
      slug: string;
      hasLogo: boolean;
      productCount: number;
      allowDirectChat: boolean;
    }>;
    products: Array<{
      id: string;
      titleFa: string;
      titleEn: string;
      slug: string;
      categorySlug: string;
      price: number | null;
      sellerName: string;
      stockStatus: string;
      hasDescriptionFa: boolean;
      hasDimensions: boolean;
      tagsCount: number;
      updatedAt?: number;
    }>;
    articles: Array<{
      id: string;
      title: string;
      slug: string;
      category: string;
      excerpt?: string;
      publishedAt: number;
    }>;
  };
}

interface SeoAuditReport {
  healthScore?: number;
  summaryFa?: string;
  technicalChecklist?: Array<{ title: string; status: string; detail: string }>;
  newFeatureSuggestions?: Array<{ title: string; impact: string; description: string }>;
  keywordStrategy?: Array<{ keyword: string; intent: string; volumeEstimate: string; targetPage: string }>;
  next24hActionPlan?: string[];
  error?: string;
}

interface AdminSeoPanelProps {
  isFa: boolean;
  categories: CategoryDefinition[];
  onNavigateToTab: (
    tab:
      | 'oversight'
      | 'analytics'
      | 'moderation'
      | 'catalog'
      | 'stock'
      | 'categories'
      | 'banners'
      | 'upload'
      | 'maintenance'
      | 'logs'
      | 'seo'
  ) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onGenerateArticle?: (topic: string, category?: string) => Promise<any>;
}

export default function AdminSeoPanel({
  isFa,
  categories,
  onNavigateToTab,
  onNotify,
  onGenerateArticle,
}: AdminSeoPanelProps) {
  const { allProducts, allUserProfiles, activeCategories, magazineArticles } = useAuth();
  const [overview, setOverview] = useState<SeoOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [entityType, setEntityType] = useState<'homepage' | 'category' | 'store' | 'product' | 'article'>('homepage');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('');

  const [auditLoading, setAuditLoading] = useState(false);
  const [auditReport, setAuditReport] = useState<SeoAuditReport | null>(null);
  const [optimizingMeta, setOptimizingMeta] = useState(false);
  const [optimizedMeta, setOptimizedMeta] = useState<{
    model?: string;
    optimizedTitleFa?: string;
    optimizedTitleEn?: string;
    metaDescriptionFa?: string;
    metaDescriptionEn?: string;
    ogTitle?: string;
    ogDescription?: string;
    focusKeywords?: string[];
    improvementNotesFa?: string[];
  } | null>(null);

  const [articleTopic, setArticleTopic] = useState('');
  const [articleCategory, setArticleCategory] = useState<string>(categories[0]?.slug || 'rug');
  const [articleGenerating, setArticleGenerating] = useState(false);

  const [overridesByKey, setOverridesByKey] = useState<Record<string, ClientSeoOverride>>({});
  const [savingOverride, setSavingOverride] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    checkedAt: string;
    targetOrigin: string;
    hostname: string;
    port: number;
    isCustomBaseUrl: boolean;
    model: string;
    geminiKeyConfigured: boolean;
    dnsResolved: boolean;
    resolvedIp?: string;
    tcpReachable: boolean;
    tcpLatencyMs?: number;
    httpStatus?: number | null;
    error?: string | null;
  } | null>(null);

  const buildLocalPreviewOverview = (geminiStatus?: SeoOverviewResponse['geminiConfig']): SeoOverviewResponse => {
    const baseUrl =
      geminiStatus?.publicSiteUrl ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com');
    const suspendedIds = new Set<string>(
      allUserProfiles.filter((u: any) => u.role === 'seller' && u.isSuspended).map((u: any) => String(u.uid))
    );
    const approved = allProducts.filter((p) => p.approved !== false);
    const visible = allProducts.filter((p) => isProductPubliclyVisible(p, suspendedIds));
    const pending = allProducts.filter((p) => p.approved === false);
    const activeStoresList = allUserProfiles.filter((u) => u.role === 'seller' && !u.isSuspended);
    const cats = activeCategories.length > 0 ? activeCategories : categories.filter((c) => c.isActive !== false);

    return {
      generatedAt: new Date().toISOString(),
      baseUrl,
      geminiConfig: geminiStatus || {
        connected: false,
        model: 'gemini-4-hydrogen',
        siteNameFa: 'dotVisionX',
        siteNameEn: 'dotVisionX',
        publicSiteUrl: baseUrl,
      },
      endpoints: {
        sitemapUrl: `${baseUrl}/sitemap.xml`,
        robotsUrl: `${baseUrl}/robots.txt`,
        rssUrl: `${baseUrl}/rss.xml`,
      },
      robotsText: [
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
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n'),
      sitemapSummary: {
        totalUrls: 8 + cats.length + activeStoresList.length + visible.length + magazineArticles.length,
        staticUrls: 8,
        categoryUrls: cats.length,
        storeUrls: activeStoresList.length,
        productUrls: visible.length,
        articleUrls: magazineArticles.length,
        sampleUrls: [
          { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
          { loc: `${baseUrl}/dotgallery/artists`, changefreq: 'daily', priority: '0.9' },
          ...cats.slice(0, 6).map((c) => ({
            loc: `${baseUrl}/dotgallery/dotvisionx/${encodeURIComponent(c.slug)}`,
            changefreq: 'daily',
            priority: '0.9',
          })),
        ],
      },
      catalogMetrics: {
        approvedProducts: approved.length,
        inStockProducts: visible.length,
        pendingProducts: pending.length,
        activeStores: activeStoresList.length,
        activeCategories: cats.length,
        priceInquiryCategories: cats.filter((c) => Boolean(c.priceInquiryOnly)).length,
        articlesCount: magazineArticles.length,
        qualityGaps: {
          productsMissingDescFa: approved.filter((p) => !String(p.descriptionFa || '').trim()).length,
          productsMissingTitleEn: approved.filter((p) => !String(p.titleEn || '').trim()).length,
          productsMissingDimensions: approved.filter((p) => !(Number(p.width) > 0 && Number(p.height) > 0)).length,
          productsMissingHashtags: approved.filter((p) => !Array.isArray(p.tags) || p.tags.length === 0).length,
          categoriesMissingDescFa: cats.filter((c) => !String(c.descriptionFa || '').trim()).length,
          storesMissingLogo: activeStoresList.filter((s) => !String(s.companyLogo || '').trim()).length,
        },
      },
      entities: {
        categories: cats.map((c) => ({
          id: c.slug,
          slug: c.slug,
          nameFa: c.nameFa,
          nameEn: c.nameEn,
          descriptionFa: c.descriptionFa || null,
          descriptionEn: c.descriptionEn || null,
          productCount: visible.filter((p) => (p.categorySlug || p.category) === c.slug).length,
          priceInquiryOnly: Boolean(c.priceInquiryOnly),
          unitLabelFa: c.unitLabelFa || 'متر مربع',
        })),
        stores: activeStoresList.slice(0, 25).map((s) => ({
          uid: s.uid,
          displayName: s.displayName,
          displayNameEn: s.displayNameEn || '',
          slug: s.uid,
          hasLogo: Boolean(String(s.companyLogo || '').trim()),
          productCount: visible.filter((p) => p.sellerId === s.uid).length,
          allowDirectChat: Boolean(s.allowDirectChat),
        })),
        products: visible.slice(0, 25).map((p) => ({
          id: p.id,
          titleFa: p.titleFa,
          titleEn: p.titleEn,
          slug: p.id,
          categorySlug: String(p.categorySlug || p.category || 'rug'),
          price: p.price ?? null,
          sellerName: p.sellerName || '',
          stockStatus: p.stockStatus || 'in_stock',
          hasDescriptionFa: Boolean(String(p.descriptionFa || '').trim()),
          hasDimensions: Number(p.width) > 0 && Number(p.height) > 0,
          tagsCount: Array.isArray(p.tags) ? p.tags.length : 0,
        })),
        articles: magazineArticles.slice(0, 20).map((a) => ({
          id: a.id,
          title: a.titleFa,
          slug: a.slug || a.id,
          category: a.categoryFa,
          excerpt: a.summaryFa,
          publishedAt: Date.now(),
        })),
      },
    };
  };

  const loadSeoOverview = async () => {
    setLoading(true);
    setLoadError(null);
    let publicGeminiStatus: SeoOverviewResponse['geminiConfig'] | undefined;
    try {
      const statusRes = await fetch('/api/seo/status');
      if (statusRes.ok) {
        const statusData = await statusRes.json().catch(() => null);
        if (statusData) {
          publicGeminiStatus = {
            connected: Boolean(statusData.geminiConfigured),
            model: String(statusData.model || 'gemini-4-hydrogen'),
            siteNameFa: String(statusData.siteNameFa || 'dotVisionX'),
            siteNameEn: String(statusData.siteNameEn || 'dotVisionX'),
            publicSiteUrl: String(statusData.publicSiteUrl || ''),
          };
        }
      }
    } catch {
      // Ignore optional status check failure
    }

    try {
      const ovRes = await fetch('/api/seo-overrides');
      if (ovRes.ok) {
        const ovData = await ovRes.json().catch(() => null);
        if (ovData?.overrides) {
          const map: Record<string, ClientSeoOverride> = {};
          for (const item of ovData.overrides) {
            if (item?.entityKey) map[item.entityKey] = item;
          }
          setOverridesByKey(map);
          setClientSeoOverrides(ovData.overrides);
        }
      }
    } catch {
      // Ignore optional override preload error
    }

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/seo-overview', { credentials: 'same-origin', headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data?.entities?.products?.length === 0 && allProducts.length > 0) {
        const localFallback = buildLocalPreviewOverview(data.geminiConfig || publicGeminiStatus);
        setOverview({
          ...data,
          catalogMetrics: localFallback.catalogMetrics,
          entities: localFallback.entities,
        });
      } else {
        setOverview(data);
      }
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'خطا در دریافت داده‌های زنده سئو' : 'Failed to load live SEO telemetry');
      setLoadError(msg);
      setOverview(buildLocalPreviewOverview(publicGeminiStatus));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSeoOverview();
  }, []);

  useEffect(() => {
    setOptimizedMeta(null);
  }, [entityType, selectedEntityId]);

  useEffect(() => {
    if (!overview) return;
    if (entityType === 'category' && !overview.entities.categories.some((c) => c.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.categories[0]?.id || '');
    } else if (entityType === 'store' && !overview.entities.stores.some((s) => s.uid === selectedEntityId)) {
      setSelectedEntityId(overview.entities.stores[0]?.uid || '');
    } else if (entityType === 'product' && !overview.entities.products.some((p) => p.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.products[0]?.id || '');
    } else if (entityType === 'article' && !overview.entities.articles.some((a) => a.id === selectedEntityId)) {
      setSelectedEntityId(overview.entities.articles[0]?.id || '');
    }
  }, [entityType, overview, selectedEntityId]);

  const entityPreview = useMemo(() => {
    const baseUrl = overview?.baseUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com');
    const cleanBase = baseUrl.replace(/\/+$/, '');

    if (!overview || entityType === 'homepage') {
      const title = isFa
        ? 'دات گالری | کشف آثار هنری و هنرمندان'
        : 'DotGallery | Discover Art and Artists';
      const description = isFa
        ? `گالری آثار هنری با ${overview?.catalogMetrics.approvedProducts ?? 0} اثر فعال از ${overview?.catalogMetrics.activeStores ?? 0} هنرمند در ${overview?.catalogMetrics.activeCategories ?? 0} دسته‌بندی.`
        : `Art gallery with ${overview?.catalogMetrics.approvedProducts ?? 0} artworks from ${overview?.catalogMetrics.activeStores ?? 0} artists.`;
      const url = `${cleanBase}/`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: title,
        url,
        description,
        inLanguage: isFa ? 'fa-IR' : 'en-US',
      };
      return { title, description, url, schema, entityNameFa: 'dotVisionX', entityNameEn: 'dotVisionX', sellerName: '', categoryName: '' };
    }

    if (entityType === 'category') {
      const cat =
        overview.entities.categories.find((c) => c.id === selectedEntityId) || overview.entities.categories[0];
      if (!cat) {
        return {
          title: isFa ? 'دسته‌بندی یافت نشد' : 'Category not found',
          description: '',
          url: `${cleanBase}/dotgallery/dotvisionx`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const preset = CATEGORY_SEO_DATA[cat.slug];
      const title = isFa
        ? `${cat.nameFa} | ${preset?.titleFa || 'گالری هنر dotVisionX'}`
        : `${cat.nameEn} | dotVisionX Art Gallery`;
      const description =
        (isFa ? cat.descriptionFa : cat.descriptionEn) ||
        (isFa ? preset?.descFa : preset?.descEn) ||
        (isFa
          ? `مشاهده ${cat.productCount} اثر تاییدشده در دسته‌بندی ${cat.nameFa} با شبیه‌سازی سه‌بعدی و AR.`
          : `Browse ${cat.productCount} approved items in ${cat.nameEn}.`);
      const url = `${cleanBase}/dotgallery/dotvisionx/${cat.slug}`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url,
        numberOfItems: cat.productCount,
      };
      return { title, description, url, schema, entityNameFa: cat.nameFa, entityNameEn: cat.nameEn, sellerName: '', categoryName: cat.nameFa };
    }

    if (entityType === 'store') {
      const st = overview.entities.stores.find((s) => s.uid === selectedEntityId) || overview.entities.stores[0];
      if (!st) {
        return {
          title: isFa ? 'گالری یافت نشد' : 'Gallery not found',
          description: '',
          url: `${cleanBase}/dotgallery/artists`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const title = isFa ? `گالری ${st.displayName} | گالری هنر dotVisionX` : `${st.displayNameEn || st.displayName} | dotVisionX`;
      const description = isFa
        ? `مشاهده ${st.productCount} اثر رسمی و شبیه‌سازی سه‌بعدی طرح‌های گالری ${st.displayName}.`
        : `Explore ${st.productCount} artworks from ${st.displayNameEn || st.displayName}.`;
      const url = `${cleanBase}/dotgallery/${st.slug}`;
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: st.displayName,
        alternateName: st.displayNameEn || undefined,
        url,
      };
      return { title, description, url, schema, entityNameFa: st.displayName, entityNameEn: st.displayNameEn, sellerName: st.displayName, categoryName: '' };
    }

    if (entityType === 'product') {
      const p = overview.entities.products.find((item) => item.id === selectedEntityId) || overview.entities.products[0];
      if (!p) {
        return {
          title: isFa ? 'اثری ثبت نشده است' : 'No artworks',
          description: '',
          url: `${cleanBase}/dotgallery/dotvisionx`,
          schema: {},
          entityNameFa: '',
          entityNameEn: '',
          sellerName: '',
          categoryName: '',
        };
      }
      const title = isFa ? `${p.titleFa} | ${p.sellerName || 'dotVisionX'}` : `${p.titleEn || p.titleFa} | dotVisionX`;
      const description = isFa
        ? `مشاهده سه‌بعدی و AR ${p.titleFa} از گالری ${p.sellerName || 'dotVisionX Prime'}${p.price != null ? ` · قیمت ${p.price.toLocaleString('fa-IR')} تومان` : ' · استعلام قیمت'}`
        : `3D & AR preview of ${p.titleEn || p.titleFa} by ${p.sellerName || 'dotVisionX Prime'}.`;
      const url = `${cleanBase}/dotgallery/dotvisionx/${encodeURIComponent(p.categorySlug || 'rug')}/${encodeURIComponent(p.slug || p.id)}`;
      const hasRealPrice = typeof p.price === 'number' && Number.isFinite(p.price) && p.price > 0;
      const offer: Record<string, any> = {
        '@type': 'Offer',
        url,
        availability: p.stockStatus === 'in_stock' ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      };
      if (hasRealPrice) {
        offer.priceCurrency = 'IRR';
        offer.price = String(Math.round(p.price! * 10));
      }
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.titleFa,
        alternateName: p.titleEn || undefined,
        brand: { '@type': 'Brand', name: p.sellerName || 'dotVisionX Prime' },
        offers: offer,
      };
      return { title, description, url, schema, entityNameFa: p.titleFa, entityNameEn: p.titleEn, sellerName: p.sellerName, categoryName: p.categorySlug };
    }

    const art = overview.entities.articles.find((a) => a.id === selectedEntityId) || overview.entities.articles[0];
    if (!art) {
      return {
        title: isFa ? 'هنوز مقاله‌ای منتشر نشده است' : 'No published articles yet',
        description: '',
        url: `${cleanBase}/blog`,
        schema: {},
        entityNameFa: '',
        entityNameEn: '',
        sellerName: '',
        categoryName: '',
      };
    }
    const url = `${cleanBase}/blog/${art.slug}`;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: art.title,
      articleSection: art.category,
      datePublished: !Number.isNaN(Date.parse(String(art.publishedAt))) ? new Date(art.publishedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      url,
    };
    return {
      title: `${art.title} | مجله dotVisionX`,
      description: art.excerpt || art.title,
      url,
      schema,
      entityNameFa: art.title,
      entityNameEn: '',
      sellerName: '',
      categoryName: art.category,
    };
  }, [overview, entityType, selectedEntityId, isFa]);

  const handleRunAudit = async () => {
    setAuditLoading(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/seo-audit', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          siteName: 'dotVisionX Art Gallery',
          currentUrl: overview?.baseUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
          pageTitle: entityPreview.title,
          metaDescription: entityPreview.description,
          language: isFa ? 'fa' : 'en',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setAuditReport(data);
      onNotify(isFa ? 'تحلیل هوشمند سئو با Gemini انجام شد.' : 'Gemini SEO audit completed.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'اجرای تحلیل سئو ناموفق بود.' : 'SEO audit failed.'), true);
    } finally {
      setAuditLoading(false);
    }
  };

  const currentEntityKey = useMemo(() => {
    if (entityType === 'homepage') return 'homepage';
    return selectedEntityId ? `${entityType}:${selectedEntityId}` : 'homepage';
  }, [entityType, selectedEntityId]);

  const savedOverrideForEntity = overridesByKey[currentEntityKey] || null;

  const currentCanonicalPath = useMemo(() => {
    try {
      return new URL(entityPreview.url).pathname || '/';
    } catch {
      return '/';
    }
  }, [entityPreview.url]);

  const handleRunDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-diagnostics', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDiagResult(data);
      onNotify(
        data.tcpReachable
          ? isFa
            ? `اتصال به ${data.hostname}:${data.port} برقرار است (${data.tcpLatencyMs}ms).`
            : `Connected to ${data.hostname}:${data.port} (${data.tcpLatencyMs}ms).`
          : isFa
          ? `پورت ${data.port} در ${data.hostname} در دسترس نیست.`
          : `Port ${data.port} on ${data.hostname} is unreachable.`,
        !data.tcpReachable
      );
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'تست شبکه Gemini ناموفق بود.' : 'Network test failed.'), true);
    } finally {
      setDiagLoading(false);
    }
  };

  const handleOptimizeMeta = async () => {
    setOptimizingMeta(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-optimize-meta', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          entityType,
          entityId: selectedEntityId,
          canonicalPath: currentCanonicalPath,
          currentTitle: entityPreview.title,
          currentDescription: entityPreview.description,
          url: entityPreview.url,
          entityNameFa: entityPreview.entityNameFa,
          entityNameEn: entityPreview.entityNameEn,
          sellerName: entityPreview.sellerName,
          categoryName: entityPreview.categoryName,
          save: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setOptimizedMeta(data);
      if (data?.override) {
        const nextMap = { ...overridesByKey, [data.override.entityKey]: data.override };
        setOverridesByKey(nextMap);
        setClientSeoOverrides(nextMap);
      }
      onNotify(
        isFa
          ? 'متاتگ بهینه با Gemini تولید و برای خروجی SSR و دیتابیس ذخیره شد.'
          : 'Optimized meta tags generated via Gemini & saved to SSR store.'
      );
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'تولید متاتگ بهینه ناموفق بود.' : 'Meta optimization failed.'), true);
    } finally {
      setOptimizingMeta(false);
    }
  };

  const handleSaveOverride = async () => {
    if (!optimizedMeta) return;
    setSavingOverride(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-overrides', {
        method: 'PUT',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          entityType,
          entityId: selectedEntityId,
          canonicalPath: currentCanonicalPath,
          titleFa: optimizedMeta.optimizedTitleFa || entityPreview.title,
          titleEn: optimizedMeta.optimizedTitleEn || '',
          metaDescriptionFa: optimizedMeta.metaDescriptionFa || entityPreview.description,
          metaDescriptionEn: optimizedMeta.metaDescriptionEn || '',
          ogTitle: optimizedMeta.ogTitle || optimizedMeta.optimizedTitleFa || '',
          ogDescription: optimizedMeta.ogDescription || optimizedMeta.metaDescriptionFa || '',
          focusKeywords: optimizedMeta.focusKeywords || [],
          improvementNotesFa: optimizedMeta.improvementNotesFa || [],
          model: optimizedMeta.model || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      if (data?.override) {
        const nextMap = { ...overridesByKey, [data.override.entityKey]: data.override };
        setOverridesByKey(nextMap);
        setClientSeoOverrides(nextMap);
      }
      onNotify(isFa ? 'متادیتا در دیتابیس و SSR برای این صفحه ذخیره و فعال شد.' : 'SEO override saved to DB & SSR.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'ذخیره متادیتا ناموفق بود.' : 'Failed to save override.'), true);
    } finally {
      setSavingOverride(false);
    }
  };

  const handleDeleteOverride = async () => {
    setSavingOverride(true);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/admin/seo-overrides?entityKey=${encodeURIComponent(currentEntityKey)}`, {
        method: 'DELETE',
        headers,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const nextMap = { ...overridesByKey };
      delete nextMap[currentEntityKey];
      setOverridesByKey(nextMap);
      setClientSeoOverrides(nextMap);
      onNotify(isFa ? 'متای سفارشی حذف شد و صفحه به مقدار پیش‌فرض بازگشت.' : 'SEO override removed.');
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'حذف متای سفارشی ناموفق بود.' : 'Failed to delete override.'), true);
    } finally {
      setSavingOverride(false);
    }
  };

  const handleCreateSeoArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articleTopic.trim()) return;
    setArticleGenerating(true);
    try {
      if (onGenerateArticle) {
        await onGenerateArticle(articleTopic.trim(), articleCategory);
      } else {
        const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
        const res = await fetch('/api/generate-seo-article', {
          method: 'POST',
          headers,
          credentials: 'same-origin',
          body: JSON.stringify({ topic: articleTopic.trim(), category: articleCategory }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setArticleTopic('');
      onNotify(isFa ? 'مقاله تخصصی سئو با Gemini تولید و به Sitemap/RSS اضافه شد.' : 'Article generated and indexed.');
      await loadSeoOverview();
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'تولید مقاله ناموفق بود.' : 'Article generation failed.'), true);
    } finally {
      setArticleGenerating(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#6E675F]">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#9C7A54] mb-2" />
        <span>{isFa ? 'در حال واکشی اطلاعات زنده سئو از سرور و PostgreSQL...' : 'Fetching live SEO telemetry from PostgreSQL...'}</span>
      </div>
    );
  }

  if (loadError && !overview) {
    return (
      <div className="rounded-2xl border border-[#9E3333]/30 bg-[#FAEAEA] p-6 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-[#9E3333] mx-auto" />
        <p className="text-xs font-bold text-[#9E3333]">{loadError}</p>
        <button
          type="button"
          onClick={loadSeoOverview}
          className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] text-white text-xs font-bold cursor-pointer"
        >
          {isFa ? 'تلاش مجدد' : 'Retry'}
        </button>
      </div>
    );
  }

  const metrics = overview?.catalogMetrics;
  const gaps = metrics?.qualityGaps;
  const totalGaps = gaps
    ? gaps.productsMissingDescFa +
      gaps.productsMissingTitleEn +
      gaps.productsMissingDimensions +
      gaps.productsMissingHashtags +
      gaps.categoriesMissingDescFa +
      gaps.storesMissingLogo
    : 0;

  return (
    <div className="space-y-5">
      {loadError && (
        <div className="rounded-2xl border border-[#A66E24]/30 bg-[#FAF1E2]/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#A66E24]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#A66E24] shrink-0" />
            <span>
              {isFa
                ? `وضعیت اتصال سرور سئو: ${loadError} (نمایش آمار کاتالوگ محلی فعال است)`
                : `Server SEO session note: ${loadError} (showing catalog preview)`}
            </span>
          </div>
          <button
            type="button"
            onClick={loadSeoOverview}
            className="rounded-lg border border-[#A66E24]/35 bg-white px-2.5 py-1 text-[11px] font-bold text-[#A66E24] hover:bg-[#FAF1E2] cursor-pointer"
          >
            {isFa ? 'تلاش مجدد' : 'Retry'}
          </button>
        </div>
      )}

      {/* Header & Live Endpoints Bar */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
          <div>
            <h3 className="text-sm font-black text-[#1C1B18] flex flex-wrap items-center gap-2">
              <Globe className="w-4 h-4 text-[#9C7A54]" />
              <span>{isFa ? 'مرکز تخصصی سئو، ساختار Schema و پایش محتوا (متصل به Gemini)' : 'Dedicated Gemini SEO, Schema & Content Workspace'}</span>
              {overview?.geminiConfig && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                    overview.geminiConfig.connected
                      ? 'border-[#2F684E]/35 bg-[#E8F2EC] text-[#2F684E]'
                      : 'border-[#A66E24]/35 bg-[#FAF1E2] text-[#A66E24]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      overview.geminiConfig.connected ? 'bg-[#2F684E]' : 'bg-[#A66E24]'
                    }`}
                  />
                  <span>
                    {overview.geminiConfig.connected
                      ? `Gemini متصل (${overview.geminiConfig.model})`
                      : 'نیازمند تنظیم GEMINI_API_KEY در .env'}
                  </span>
                </span>
              )}
            </h3>
            <p className="text-xs text-[#6E675F] mt-0.5 tabular-nums">
              {isFa
                ? `اتصال امن سمت سرور از طریق .env (GEMINI_API_KEY و GEMINI_SEO_MODEL) · آخرین بروزرسانی: ${overview ? new Date(overview.generatedAt).toLocaleTimeString('fa-IR') : '—'}`
                : `Secure server-side .env Gemini integration · Updated: ${overview ? new Date(overview.generatedAt).toLocaleTimeString('en-US') : '—'}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSeoOverview}
              disabled={loading}
              className="min-h-10 px-3.5 py-2 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] hover:border-[#9C7A54] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بروزرسانی آمار زنده' : 'Refresh Live Data'}</span>
            </button>

            <button
              type="button"
              onClick={handleRunDiagnostics}
              disabled={diagLoading}
              className="min-h-10 px-3.5 py-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] hover:border-[#9C7A54] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Activity className={`w-3.5 h-3.5 text-[#9C7A54] ${diagLoading ? 'animate-pulse' : ''}`} />
              <span>{diagLoading ? (isFa ? 'تست پورت و شبکه...' : 'Testing Port...') : isFa ? 'تست پورت و شبکه Gemini' : 'Test Gemini Port'}</span>
            </button>

            <button
              type="button"
              onClick={handleRunAudit}
              disabled={auditLoading}
              className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              <span>{auditLoading ? (isFa ? 'در حال تحلیل با Gemini...' : 'Running Gemini Audit...') : isFa ? 'تحلیل هوشمند سئو با Gemini' : 'Run Gemini SEO Audit'}</span>
            </button>
          </div>
        </div>

        {diagResult && (
          <div className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${diagResult.tcpReachable ? 'border-[#2F684E]/30 bg-[#E8F2EC]/70 text-[#1C1B18]' : 'border-[#9E3333]/35 bg-[#FAEAEA] text-[#1C1B18]'}`}>
            <div className="space-y-1">
              <div className="font-black flex items-center gap-2">
                <span>
                  {isFa
                    ? `نتیجه تست شبکه و پورت ${diagResult.port} برای ${diagResult.hostname}`
                    : `Network & Port ${diagResult.port} Diagnostics for ${diagResult.hostname}`}
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E2DBD0]" dir="ltr">
                  {diagResult.model}
                </span>
              </div>
              <p className="text-[11px] text-[#6E675F]" dir="ltr">
                DNS: {diagResult.dnsResolved ? `OK (${diagResult.resolvedIp || 'resolved'})` : 'FAIL'} · TCP Port {diagResult.port}: {diagResult.tcpReachable ? `OPEN (${diagResult.tcpLatencyMs}ms)` : 'BLOCKED'} · BaseURL: {diagResult.isCustomBaseUrl ? `Custom (${diagResult.targetOrigin})` : 'Default Google API'} · Key: {diagResult.geminiKeyConfigured ? 'Set in .env' : 'Missing'}
                {diagResult.error ? ` · ${diagResult.error}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDiagResult(null)}
              className="text-[11px] font-bold text-[#6E675F] hover:text-[#1C1B18] cursor-pointer"
            >
              {isFa ? 'بستن' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Real DB KPIs */}
        {metrics && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5">
              <span className="text-[11px] font-bold text-[#6E675F] block">
                {isFa ? 'آثار ایندکس‌شده / موجود' : 'Approved / In-Stock Artworks'}
              </span>
              <div className="text-xl font-black text-[#1C1B18] mt-1">
                {metrics.approvedProducts.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                <span className="text-xs font-bold text-[#9C7A54]">
                  ({metrics.inStockProducts.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'موجود' : 'in stock'})
                </span>
              </div>
              {metrics.pendingProducts > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('moderation')}
                  className="mt-1 text-[11px] font-bold text-[#A66E24] hover:underline cursor-pointer"
                >
                  {isFa
                    ? `${metrics.pendingProducts.toLocaleString('fa-IR')} اثر در صف تایید ←`
                    : `${metrics.pendingProducts} pending moderation →`}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5">
              <span className="text-[11px] font-bold text-[#6E675F] block">
                {isFa ? 'گالری‌ها و دسته‌های فعال' : 'Active Galleries & Categories'}
              </span>
              <div className="text-xl font-black text-[#1C1B18] mt-1">
                {metrics.activeStores.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'گالری · ' : 'galleries · '}
                  {metrics.activeCategories.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'دسته' : 'cats'}
                </span>
              </div>
              <span className="text-[11px] text-[#6E675F] block mt-1">
                {isFa
                  ? `${metrics.priceInquiryCategories.toLocaleString('fa-IR')} دسته در حالت استعلام قیمت`
                  : `${metrics.priceInquiryCategories} price-inquiry categories`}
              </span>
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5">
              <span className="text-[11px] font-bold text-[#6E675F] block">
                {isFa ? 'آدرس‌های موجود در Sitemap' : 'Live Sitemap URLs'}
              </span>
              <div className="text-xl font-black text-[#9C7A54] mt-1">
                {(overview?.sitemapSummary.totalUrls ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </div>
              <span className="text-[11px] text-[#6E675F] block mt-1">
                {isFa
                  ? `${overview?.sitemapSummary.productUrls ?? 0} اثر · ${overview?.sitemapSummary.storeUrls ?? 0} گالری · ${metrics.articlesCount} مقاله`
                  : `${overview?.sitemapSummary.productUrls ?? 0} artworks · ${overview?.sitemapSummary.storeUrls ?? 0} galleries · ${metrics.articlesCount} articles`}
              </span>
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5">
              <span className="text-[11px] font-bold text-[#6E675F] block">
                {isFa ? 'خروجی‌های استاندارد خزنده گوگل' : 'Live Crawler Endpoints'}
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: 'sitemap.xml', href: '/sitemap.xml' },
                  { label: 'robots.txt', href: '/robots.txt' },
                  { label: 'rss.xml', href: '/rss.xml' },
                ].map((ep) => (
                  <a
                    key={ep.label}
                    href={ep.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-[#9C7A54] hover:border-[#9C7A54]"
                  >
                    <span>{ep.label}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Content & Metadata Health Gaps */}
      {gaps && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DBD0]">
            <div>
              <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                {totalGaps === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2F684E]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#A66E24]" />
                )}
                <span>{isFa ? 'پایش واقعی نقایص متادیتا و سئو محتوا' : 'Live Metadata & Content Quality Gaps'}</span>
              </h4>
              <p className="text-xs text-[#6E675F] mt-0.5">
                {isFa
                  ? 'بررسی خودکار رکوردهای فعال دیتابیس برای یافتن فیلدهای خالی مؤثر بر سئو و ریچ‌اسنیپت گوگل'
                  : 'Real-time scan of approved catalog entities for missing SEO attributes.'}
              </p>
            </div>
            <span className="rounded-full border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-1 text-xs font-black text-[#1C1B18] tabular-nums">
              {totalGaps === 0
                ? isFa
                  ? 'بدون خطای متادیتا ✓'
                  : 'Zero metadata gaps ✓'
                : isFa
                ? `${totalGaps.toLocaleString('fa-IR')} مورد نیازمند تکمیل`
                : `${totalGaps} items need attention`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              {
                label: isFa ? 'آثار فاقد توضیحات فارسی' : 'Artworks missing FA description',
                count: gaps.productsMissingDescFa,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'ویرایش در کاتالوگ' : 'Edit in Catalog',
              },
              {
                label: isFa ? 'آثار فاقد عنوان انگلیسی (Slug سئو)' : 'Artworks missing English title',
                count: gaps.productsMissingTitleEn,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'تکمیل در کاتالوگ' : 'Fix in Catalog',
              },
              {
                label: isFa ? 'آثار فاقد ابعاد ثبت‌شده' : 'Artworks missing dimensions',
                count: gaps.productsMissingDimensions,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'تکمیل ابعاد' : 'Edit Dimensions',
              },
              {
                label: isFa ? 'آثار بدون هشتگ تخصصی' : 'Artworks without hashtags',
                count: gaps.productsMissingHashtags,
                actionTab: 'catalog' as const,
                actionLabel: isFa ? 'افزودن هشتگ' : 'Add Hashtags',
              },
              {
                label: isFa ? 'دسته‌بندی‌های فاقد توضیحات سئو' : 'Categories missing description',
                count: gaps.categoriesMissingDescFa,
                actionTab: 'categories' as const,
                actionLabel: isFa ? 'مدیریت دسته‌ها' : 'Edit Categories',
              },
              {
                label: isFa ? 'گالری‌های فعال بدون لوگو' : 'Active galleries missing logo',
                count: gaps.storesMissingLogo,
                actionTab: 'oversight' as const,
                actionLabel: isFa ? 'گزارش گالری‌ها' : 'Gallery Oversight',
              },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-2 ${
                  item.count > 0 ? 'border-[#A66E24]/30 bg-[#FAF1E2]/60' : 'border-[#E2DBD0] bg-[#FAF8F4]'
                }`}
              >
                <div className="space-y-1">
                  <span className="font-bold text-[#1C1B18] block">{item.label}</span>
                  <span
                    className={`text-sm font-black tabular-nums ${
                      item.count > 0 ? 'text-[#A66E24]' : 'text-[#2F684E]'
                    }`}
                  >
                    {item.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'مورد' : 'items'}
                  </span>
                </div>
                {item.count > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateToTab(item.actionTab)}
                    className="rounded-lg border border-[#A66E24]/35 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#A66E24] hover:bg-[#FAF1E2] cursor-pointer shrink-0"
                  >
                    {item.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Entity SERP + Schema Inspector & Robots/Sitemap Verification */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Real Entity SERP + Schema JSON-LD */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DBD0]">
              <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                <Search className="w-4 h-4 text-[#9C7A54]" />
                <span>{isFa ? 'پیش‌نمایش واقعی در گوگل و Schema JSON-LD' : 'Live SERP & JSON-LD Schema Inspector'}</span>
              </h4>
              <button
                type="button"
                onClick={handleOptimizeMeta}
                disabled={optimizingMeta}
                className="min-h-9 px-3 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className={`w-3.5 h-3.5 ${optimizingMeta ? 'animate-spin' : ''}`} />
                <span>
                  {optimizingMeta
                    ? isFa ? 'در حال بهینه‌سازی...' : 'Optimizing...'
                    : isFa ? 'پیشنهاد متا و کلمات کلیدی با Gemini' : 'Optimize Meta with Gemini'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'homepage', fa: 'صفحه اصلی', en: 'Home' },
                  { id: 'category', fa: `دسته‌ها (${overview.entities.categories.length})`, en: `Categories (${overview.entities.categories.length})` },
                  { id: 'store', fa: `گالری‌ها (${overview.entities.stores.length})`, en: `Stores (${overview.entities.stores.length})` },
                  { id: 'product', fa: `آثار (${overview.entities.products.length})`, en: `Products (${overview.entities.products.length})` },
                  { id: 'article', fa: `مجله (${overview.entities.articles.length})`, en: `Articles (${overview.entities.articles.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEntityType(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                    entityType === t.id
                      ? 'bg-[#2B2623] text-white border-[#2B2623]'
                      : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0] hover:border-[#9C7A54]'
                  }`}
                >
                  {isFa ? t.fa : t.en}
                </button>
              ))}
            </div>

            {entityType !== 'homepage' && (
              <select
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
              >
                {entityType === 'category' &&
                  overview.entities.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameFa} ({c.slug}) — {c.productCount} اثر
                    </option>
                  ))}
                {entityType === 'store' &&
                  overview.entities.stores.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.displayName} (/dotgallery/{s.slug}) — {s.productCount} اثر
                    </option>
                  ))}
                {entityType === 'product' &&
                  overview.entities.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleFa} ({p.sellerName})
                    </option>
                  ))}
                {entityType === 'article' &&
                  overview.entities.articles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            )}

            {/* Google Search Result Card Preview */}
            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-1.5" dir="ltr">
              <div className="text-[11px] font-mono text-[#9C7A54] truncate">{entityPreview.url}</div>
              <div className="text-base font-black text-[#1a0dab] leading-snug" dir={isFa ? 'rtl' : 'ltr'}>
                {entityPreview.title}
              </div>
              <p className="text-xs text-[#4d5156] leading-relaxed" dir={isFa ? 'rtl' : 'ltr'}>
                {entityPreview.description}
              </p>
            </div>

            {/* Schema JSON-LD */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F] flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-[#9C7A54]" />
                <span>{isFa ? 'خروجی واقعی Schema JSON-LD برای این صفحه:' : 'Generated JSON-LD Schema:'}</span>
              </span>
              <pre
                dir="ltr"
                className="max-h-56 overflow-auto rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 text-[11px] font-mono text-[#1C1B18]"
              >
                {JSON.stringify(entityPreview.schema, null, 2)}
              </pre>
            </div>

            {savedOverrideForEntity && (
              <div className="rounded-xl border border-[#2F684E]/35 bg-[#E8F2EC]/70 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-[#2F684E]">
                    {isFa ? 'متای ذخیره‌شده فعال در دیتابیس و SSR برای این صفحه:' : 'Active DB/SSR Override:'}
                  </span>
                  <button
                    type="button"
                    onClick={handleDeleteOverride}
                    disabled={savingOverride}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#9E3333]/35 bg-white px-2.5 py-1 text-[11px] font-bold text-[#9E3333] hover:bg-[#FAEAEA] cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{isFa ? 'بازگشت به پیش‌فرض' : 'Reset Override'}</span>
                  </button>
                </div>
                {savedOverrideForEntity.titleFa && (
                  <p className="font-bold text-[#1C1B18]">{savedOverrideForEntity.titleFa}</p>
                )}
                {savedOverrideForEntity.metaDescriptionFa && (
                  <p className="text-[11px] text-[#6E675F] leading-5">{savedOverrideForEntity.metaDescriptionFa}</p>
                )}
              </div>
            )}

            {optimizedMeta && (
              <div className="rounded-xl border border-[#9C7A54]/35 bg-[#EFE5D8]/50 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-[#7D5F3E] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#9C7A54]" />
                    <span>{isFa ? 'خروجی بهینه‌شده Gemini برای گوگل' : 'Gemini Optimized SEO Tags'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {optimizedMeta.model && (
                      <span className="font-mono text-[10px] text-[#9C7A54] bg-white px-2 py-0.5 rounded-md border border-[#E2DBD0]">
                        {optimizedMeta.model}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveOverride}
                      disabled={savingOverride}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2F684E] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90 cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3 h-3" />
                      <span>{savingOverride ? (isFa ? 'در حال ذخیره...' : 'Saving...') : isFa ? 'تثبیت در SSR و دیتابیس' : 'Save to SSR'}</span>
                    </button>
                  </div>
                </div>
                {optimizedMeta.optimizedTitleFa && (
                  <div>
                    <span className="text-[10px] font-bold text-[#6E675F] block">{isFa ? 'Title پیشنهادی (فارسی):' : 'Suggested Title (FA):'}</span>
                    <p className="font-black text-[#1a0dab] mt-0.5">{optimizedMeta.optimizedTitleFa}</p>
                  </div>
                )}
                {optimizedMeta.metaDescriptionFa && (
                  <div>
                    <span className="text-[10px] font-bold text-[#6E675F] block">{isFa ? 'Meta Description (فارسی):' : 'Meta Description (FA):'}</span>
                    <p className="text-[#1C1B18] leading-6 mt-0.5">{optimizedMeta.metaDescriptionFa}</p>
                  </div>
                )}
                {Array.isArray(optimizedMeta.focusKeywords) && optimizedMeta.focusKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {optimizedMeta.focusKeywords.map((kw, idx) => (
                      <span key={idx} className="rounded-lg bg-white border border-[#E2DBD0] px-2 py-0.5 text-[11px] font-bold text-[#9C7A54]">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}
                {Array.isArray(optimizedMeta.improvementNotesFa) && optimizedMeta.improvementNotesFa.length > 0 && (
                  <ul className="list-disc list-inside text-[11px] text-[#6E675F] space-y-0.5 pt-1">
                    {optimizedMeta.improvementNotesFa.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Right: Live Sitemap Sample, Robots.txt & SEO Article Publisher */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
              <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#9C7A54]" />
                <span>{isFa ? 'وضعیت خروجی Robots.txt و نمونه URLهای Sitemap' : 'Live robots.txt & Sitemap URLs'}</span>
              </h4>

              <pre
                dir="ltr"
                className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 text-[11px] font-mono text-[#1C1B18] overflow-x-auto"
              >
                {overview.robotsText}
              </pre>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#6E675F] block">
                  {isFa ? 'نمونه URLهای تاییدشده در Sitemap زنده:' : 'Verified live Sitemap URLs:'}
                </span>
                <div className="max-h-40 overflow-y-auto space-y-1" dir="ltr">
                  {overview.sitemapSummary.sampleUrls.map((u) => (
                    <div
                      key={u.loc}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] font-mono"
                    >
                      <span className="truncate text-[#1C1B18]">{u.loc}</span>
                      <span className="text-[#9C7A54] font-bold shrink-0">p:{u.priority}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Publish Real SEO Magazine Article */}
            <form onSubmit={handleCreateSeoArticle} className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
              <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#9C7A54]" />
                <span>{isFa ? 'انتشار مقاله تخصصی مجله گالری هنر (ثبت واقعی در RSS و Sitemap)' : 'Publish Indexed SEO Article'}</span>
              </h4>
              <input
                type="text"
                required
                value={articleTopic}
                onChange={(e) => setArticleTopic(e.target.value)}
                placeholder={isFa ? 'مثال: راهنمای انتخاب آثار هنری برای خانه' : 'e.g. A Guide to Choosing Art for Your Home'}
                className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
              />
              <div className="flex items-center gap-2">
                <select
                  value={articleCategory}
                  onChange={(e) => setArticleCategory(e.target.value)}
                  className="flex-1 min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
                >
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {isFa ? cat.nameFa : cat.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={articleGenerating || !articleTopic.trim()}
                  className="min-h-10 px-4 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {articleGenerating ? (isFa ? 'در حال تولید...' : 'Generating...') : isFa ? 'تولید و انتشار' : 'Generate & Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Audit Report Results */}
      {auditReport && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
            <div>
              <h4 className="text-sm font-black text-[#1C1B18]">
                {isFa ? 'گزارش تحلیل تخصصی سئو (مبتنی بر داده‌های سرور)' : 'Server-Backed Technical SEO Audit Report'}
              </h4>
              {auditReport.summaryFa && <p className="text-xs text-[#6E675F] mt-1 leading-6">{auditReport.summaryFa}</p>}
            </div>
            {typeof auditReport.healthScore === 'number' && (
              <div className="rounded-2xl border border-[#2F684E]/30 bg-[#E8F2EC] px-4 py-2 text-center tabular-nums">
                <span className="text-[10px] font-bold text-[#2F684E] block">{isFa ? 'امتیاز سلامت سئو' : 'SEO Score'}</span>
                <span className="text-xl font-black text-[#2F684E]">
                  {auditReport.healthScore.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {isFa ? '۱۰۰' : '100'}
                </span>
              </div>
            )}
          </div>

          {Array.isArray(auditReport.technicalChecklist) && auditReport.technicalChecklist.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {auditReport.technicalChecklist.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 font-black text-[#1C1B18]">
                    <span>{item.title}</span>
                    <span className="text-[10px] rounded-md bg-[#EFEAE0] px-2 py-0.5 text-[#9C7A54]">
                      {item.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6E675F] leading-5">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(auditReport.keywordStrategy) && auditReport.keywordStrategy.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-black text-[#1C1B18]">{isFa ? 'کلمات کلیدی پیشنهادی برای صفحات فعلی' : 'Target Keyword Strategy'}</h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {auditReport.keywordStrategy.map((kw, idx) => (
                  <div key={idx} className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 text-[11px] space-y-1">
                    <div className="font-black text-[#1C1B18]">{kw.keyword}</div>
                    <div className="text-[#6E675F]">
                      {kw.intent} · <span className="font-bold text-[#9C7A54]">{kw.volumeEstimate}</span>
                    </div>
                    <div className="font-mono text-[10px] text-[#6E675F]" dir="ltr">
                      {kw.targetPage}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(auditReport.next24hActionPlan) && auditReport.next24hActionPlan.length > 0 && (
            <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5 space-y-1.5 text-xs">
              <span className="font-black text-[#1C1B18] block">{isFa ? 'اقدامات اولویت‌دار بعدی:' : 'Priority Next Actions:'}</span>
              <ul className="list-disc list-inside space-y-1 text-[#6E675F]">
                {auditReport.next24hActionPlan.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
