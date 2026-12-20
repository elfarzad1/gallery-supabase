import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Search,
  Share2,
  Sparkles,
  User,
} from 'lucide-react';
import { Language } from '../types';
import { MagazineArticle } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { resolveSiteLogo } from '../utils/siteSettings';
import { productPath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { extractArticleHeadings, formatReadingTime, selectRelatedArtworksForArticle } from '../utils/blogHelpers';
import { showAppToast } from './common/Toast';
import SiteFooter from './common/SiteFooter';
import SEO from './SEO';
import NotFoundPage from './NotFoundPage';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { INPUT_LIMITS, sanitizeSearchQuery } from '../utils/inputSanitizer';

interface BlogPageProps {
  language: Language;
  articleSlug?: string | null;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

const BLOG_CATEGORIES: { value: string; fa: string; en: string }[] = [
  { value: 'همه', fa: 'همه', en: 'All' },
  { value: 'کیوریشن و فضا', fa: 'کیوریشن و فضا', en: 'Curation & Space' },
  { value: 'مجموعه‌داری و هنر', fa: 'مجموعه‌داری و هنر', en: 'Collecting & Art' },
  { value: 'معماری و نور', fa: 'معماری و نور', en: 'Architecture & Light' },
  { value: 'تکنولوژی و AR', fa: 'فناوری نمایش در فضا', en: 'Space Display Tech' },
];

function resolveBlogCategoryLabel(catFa: string | undefined, catEn: string | undefined, isFa: boolean): string {
  if (isFa) {
    if (catFa && catFa.includes('تکنولوژی') && catFa.includes('AR')) return 'فناوری نمایش در فضا';
    return catFa || '';
  }
  if (catEn && catEn.trim()) return catEn.trim();
  const normalized = (catFa || '').trim();
  if (normalized.includes('کیوریشن')) return 'Curation & Space';
  if (normalized.includes('مجموعه‌داری')) return 'Collecting & Art';
  if (normalized.includes('معماری')) return 'Architecture & Light';
  if (normalized.includes('تکنولوژی') || normalized.includes('AR')) return 'Space Display Tech';
  return normalized || 'Journal';
}

function ArticleCover({
  src,
  alt,
  className = 'h-48',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex w-full items-center justify-center bg-[#EFEAE0] text-[#8A8177] ${className}`}
      >
        <BookOpen size={30} strokeWidth={1.3} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full object-cover ${className}`}
    />
  );
}

function renderFormattedContent(content: string) {
  const blocks = content.split(/\n{2,}/).filter((b) => b.trim());
  let secIdx = 0;
  return blocks.map((block, index) => {
    const trimmed = block.trim();
    if (trimmed.startsWith('### ')) {
      secIdx += 1;
      return (
        <h2
          id={`article-sec-${secIdx}`}
          key={index}
          className="scroll-mt-24 pt-3 text-base sm:text-lg font-black text-[#1C1B18]"
        >
          {trimmed.replace(/^###\s+/, '')}
        </h2>
      );
    }
    const lines = trimmed.split('\n');
    if (lines.length > 1 && lines[0].startsWith('### ')) {
      secIdx += 1;
      return (
        <div key={index} className="pt-3 space-y-2">
          <h2
            id={`article-sec-${secIdx}`}
            className="scroll-mt-24 text-base sm:text-lg font-black text-[#1C1B18]"
          >
            {lines[0].replace(/^###\s+/, '')}
          </h2>
          <p className="text-sm leading-8 text-[#6E675F] whitespace-pre-line">
            {lines.slice(1).join('\n')}
          </p>
        </div>
      );
    }
    return (
      <p key={index} className="text-sm leading-8 text-[#6E675F] whitespace-pre-line">
        {trimmed}
      </p>
    );
  });
}

export default function BlogPage({ language, articleSlug, onNavigate, onOpenCart }: BlogPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(articleSlug);
  const { magazineArticles, siteSettings, allProducts, allUserProfiles } = useAuth();
  const [copiedShare, setCopiedShare] = useState(false);
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const brand = siteSettings.brand;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;

  const [categoryFilter, setCategoryFilter] = useState<string>('همه');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalArticles, setTotalArticles] = useState<number>(magazineArticles.length);
  const [serverArticles, setServerArticles] = useState<MagazineArticle[]>([]);
  const [hasServerCatalog, setHasServerCatalog] = useState<boolean>(false);
  const [allFetchedArticles, setAllFetchedArticles] = useState<MagazineArticle[] | null>(null);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(Boolean(articleSlug));

  // Fetch paginated list on /blog
  useEffect(() => {
    if (articleSlug) return;
    let active = true;
    setLoadingList(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '6',
      category: categoryFilter,
      search: searchQuery,
    });
    fetch(`/api/articles?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data && data.status === 'success' && Array.isArray(data.articles)) {
          const serverTotal = Number(data.total ?? data.articles.length);
          const unfilteredEmpty = categoryFilter === 'همه' && !searchQuery.trim() && serverTotal === 0;
          setHasServerCatalog(!unfilteredEmpty && (serverTotal > 0 || hasServerCatalog));
          setServerArticles(data.articles);
          setTotalPages(data.totalPages || 1);
          setTotalArticles(unfilteredEmpty ? magazineArticles.length : serverTotal);
        }
      })
      .catch(() => {
        // Fallback smoothly to context magazineArticles
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [articleSlug, page, categoryFilter, searchQuery, magazineArticles.length, hasServerCatalog]);

  // Ensure direct navigation to /blog/:slug has fresh server article data
  useEffect(() => {
    if (!articleSlug) {
      setLoadingDetail(false);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetch('/api/articles?all=true')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data && Array.isArray(data.articles)) {
          setAllFetchedArticles(data.articles);
        }
      })
      .catch(() => {
        // Use magazineArticles from context
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [articleSlug]);

  const combinedArticles = useMemo(() => {
    const map = new Map<string, MagazineArticle>();
    for (const item of magazineArticles) {
      map.set(item.id, item);
    }
    for (const item of allFetchedArticles || []) {
      map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [magazineArticles, allFetchedArticles]);

  const filteredFallbackList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedArticles.filter((art) => {
      const catMatch =
        categoryFilter === 'همه' ||
        (art.categoryFa || '').includes(categoryFilter) ||
        (categoryFilter.includes('کیوریشن') && (art.categoryFa || '').includes('کیوریشن'));
      if (!catMatch) return false;
      if (!q) return true;
      return [art.titleFa, art.titleEn, art.summaryFa, art.summaryEn, art.categoryFa, ...(art.targetKeywords || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [combinedArticles, categoryFilter, searchQuery]);

  const displayedList = useMemo(() => {
    if (hasServerCatalog) {
      return serverArticles;
    }
    return filteredFallbackList;
  }, [hasServerCatalog, serverArticles, filteredFallbackList]);

  const displayedTotalArticles = hasServerCatalog ? totalArticles : filteredFallbackList.length;

  const activeArticle = useMemo(() => {
    if (!articleSlug) return null;
    const normalized = decodeURIComponent(articleSlug).trim().toLowerCase();
    return (
      combinedArticles.find(
        (art) =>
          (art.slug && art.slug.toLowerCase() === normalized) ||
          art.id.toLowerCase() === normalized
      ) || null
    );
  }, [articleSlug, combinedArticles]);

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    return combinedArticles
      .filter((a) => a.id !== activeArticle.id)
      .slice(0, 3);
  }, [combinedArticles, activeArticle]);

  const suspendedSellerIds = useMemo(
    () => new Set(allUserProfiles.filter((p) => p.role === 'seller' && p.isSuspended).map((p) => p.uid)),
    [allUserProfiles]
  );

  const relatedArtworks = useMemo(() => {
    if (!activeArticle) return [];
    const publicWorks = allProducts.filter((p) => isProductPubliclyVisible(p, suspendedSellerIds));
    return selectRelatedArtworksForArticle(
      activeArticle.targetKeywords,
      isFa ? activeArticle.titleFa : activeArticle.titleEn || activeArticle.titleFa,
      publicWorks,
      4
    );
  }, [activeArticle, allProducts, suspendedSellerIds, isFa]);

  const handleShareArticle = async (title: string) => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedShare(true);
      showAppToast({ type: 'success', title: isFa ? 'لینک مقاله کپی شد' : 'Article link copied' });
      window.setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      // User dismissed native share dialog
    }
  };

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  // Article Detail View (/blog/:slug)
  if (articleSlug) {
    if (loadingDetail && !activeArticle) {
      return (
        <main dir={isFa ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center bg-[#F7F4EE] p-8 text-[#1C1B18]">
          <div className="flex items-center gap-3 text-sm text-[#6E675F]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#9C7A54] border-t-transparent" />
            <span>{isFa ? 'در حال بارگذاری یادداشت...' : 'Loading article...'}</span>
          </div>
        </main>
      );
    }

    if (!activeArticle) {
      return <NotFoundPage language={language} reason="article" onNavigate={onNavigate} />;
    }

    const artSlug = activeArticle.slug || activeArticle.id;
    const artTitle = isFa ? activeArticle.titleFa : activeArticle.titleEn || activeArticle.titleFa;
    const artSummary = isFa
      ? activeArticle.summaryFa
      : activeArticle.summaryEn || activeArticle.summaryFa;
    const artContent = isFa
      ? activeArticle.contentFa
      : activeArticle.contentEn || activeArticle.contentFa;

    return (
      <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
        <SEO
          title={`${artTitle} | ${isFa ? 'مجله هنر و کیوریشن dotVisionX' : 'dotVisionX Editorial Journal'}`}
          description={artSummary}
          keywords={activeArticle.targetKeywords}
          image={activeArticle.coverImage}
          type="article"
          language={language}
          url={typeof window !== 'undefined' ? window.location.href : undefined}
          article={{
            title: artTitle,
            description: artSummary,
            image: activeArticle.coverImage,
            author: activeArticle.author,
            publishedAt: activeArticle.publishedAt,
            keywords: activeArticle.targetKeywords,
            slug: artSlug,
            category: isFa ? activeArticle.categoryFa : activeArticle.categoryEn || activeArticle.categoryFa,
          }}
          breadcrumbs={[
            { name: isFa ? 'صفحه نخست' : 'Home', url: '/' },
            { name: isFa ? 'مجله هنر و کیوریشن' : 'dotVisionX Editorial', url: '/blog' },
            { name: artTitle, url: `/blog/${encodeURIComponent(artSlug)}` },
          ]}
        />

        <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-[#2B2623] hover:text-[#9C7A54] shrink-0"
            >
              {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
              <span>{isFa ? 'مجله هنر' : 'Editorial'}</span>
            </a>

            <div className="flex items-center gap-2 shrink-0">
              <TopHeaderTools language={language} onOpenCart={onOpenCart} showCart={false} />
              <button
                type="button"
                onClick={() => handleShareArticle(artTitle)}
                className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#2B2623] hover:border-[#9C7A54] transition cursor-pointer"
              >
                {copiedShare ? <Check size={14} className="text-[#2F684E]" /> : <Share2 size={14} />}
                <span className="hidden sm:inline">{copiedShare ? (isFa ? 'کپی شد' : 'Copied') : (isFa ? 'اشتراک' : 'Share')}</span>
              </button>
            </div>
          </div>
        </header>

        <article className="mx-auto max-w-4xl px-5 pt-8 sm:px-8 sm:pt-12 space-y-8">
          <header className="space-y-4">
            <p className="text-xs font-bold text-[#9C7A54] flex flex-wrap items-center gap-2 tabular-nums">
              <span>{resolveBlogCategoryLabel(activeArticle.categoryFa, activeArticle.categoryEn, isFa)}</span>
              <span className="text-[#D6CEC1]">·</span>
              <span className="inline-flex items-center gap-1 text-[#6E675F] font-medium">
                <Clock size={13} className="text-[#9C7A54]" />
                <span>{formatReadingTime(artContent, isFa, isFa ? activeArticle.readTimeFa : activeArticle.readTimeEn)}</span>
              </span>
              <span className="text-[#D6CEC1]">·</span>
              <span className="text-[#6E675F] font-medium">{activeArticle.publishedAt}</span>
              {activeArticle.isAiGenerated && (
                <>
                  <span className="text-[#D6CEC1]">·</span>
                  <span className="inline-flex items-center gap-1 text-[#7D5F3E]">
                    <Sparkles size={13} />
                    <span>{isFa ? 'تحلیل هوشمند گالری' : 'Curatorial AI Note'}</span>
                  </span>
                </>
              )}
            </p>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black leading-[1.45] text-[#1C1B18]">
              {artTitle}
            </h1>

            <p className="text-sm sm:text-base leading-8 text-[#6E675F]">{artSummary}</p>

            <div className="flex items-center gap-2 text-xs text-[#6E675F] pt-1">
              <User size={14} className="text-[#9C7A54]" />
              <span>{activeArticle.author || 'هیئت تحریریه گالری dotVisionX'}</span>
            </div>
          </header>

          <div className="overflow-hidden rounded-[24px] border border-[#E2DBD0] bg-white">
            <ArticleCover src={activeArticle.coverImage} alt={artTitle} className="h-64 sm:h-96" />
          </div>

          {extractArticleHeadings(artContent).length >= 2 && (
            <nav
              aria-label={isFa ? 'فهرست مطالب مقاله' : 'Table of contents'}
              className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 sm:p-5 space-y-2.5"
            >
              <p className="text-xs font-black text-[#1C1B18]">
                {isFa ? 'فهرست مطالب' : 'In This Article'}
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-2 text-xs">
                {extractArticleHeadings(artContent).map((h, i) => (
                  <li key={h.id}>
                    <a
                      href={`#${h.id}`}
                      className="text-[#7D5F3E] hover:text-[#1C1B18] hover:underline font-bold"
                    >
                      {(i + 1).toLocaleString(isFa ? 'fa-IR' : 'en-US')}. {h.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className="rounded-[24px] border border-[#E2DBD0] bg-white p-6 sm:p-10 space-y-5">
            {renderFormattedContent(artContent)}

            {activeArticle.targetKeywords && activeArticle.targetKeywords.length > 0 && (
              <div className="mt-8 border-t border-[#E2DBD0] pt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6E675F]">
                <span className="font-bold text-[#1C1B18]">
                  {isFa ? 'کلیدواژه‌های مرتبط:' : 'Keywords:'}
                </span>
                {activeArticle.targetKeywords.map((kw, idx) => (
                  <span key={idx} className="text-[#9C7A54]">
                    #{kw}
                  </span>
                ))}
              </div>
            )}
          </div>

          {relatedArticles.length > 0 && (
            <section className="pt-4 space-y-4">
              <h2 className="text-lg font-black text-[#1C1B18]">
                {isFa ? 'یادداشت‌های مرتبط در مجله گالری' : 'Related Curatorial Guides'}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {relatedArticles.map((rel) => {
                  const slug = rel.slug || rel.id;
                  const path = `/blog/${encodeURIComponent(slug)}`;
                  const relTitle = isFa ? rel.titleFa : rel.titleEn || rel.titleFa;
                  return (
                    <a
                      key={rel.id}
                      href={path}
                      onClick={(e) => handleLinkClick(path, e)}
                      className="group overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white transition hover:border-[#9C7A54]"
                    >
                      <ArticleCover src={rel.coverImage} alt={relTitle} className="h-36" />
                      <div className="p-4 space-y-1.5">
                        <p className="text-[11px] font-bold text-[#9C7A54]">
                          {resolveBlogCategoryLabel(rel.categoryFa, rel.categoryEn, isFa)}
                        </p>
                        <h3 className="text-xs font-black leading-6 text-[#1C1B18] group-hover:text-[#9C7A54] line-clamp-2">
                          {relTitle}
                        </h3>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {relatedArtworks.length > 0 && (
            <section className="pt-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-black text-[#1C1B18]">
                  {isFa ? 'آثار هنری مرتبط با این یادداشت' : 'Related Gallery Artworks'}
                </h2>
                <a
                  href="/#artworks"
                  onClick={(e) => handleLinkClick('/#artworks', e)}
                  className="text-xs font-bold text-[#7D5F3E] hover:underline"
                >
                  {isFa ? 'همه آثار ←' : 'All works →'}
                </a>
              </div>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                {relatedArtworks.map((work) => {
                  const target = productPath(work, allUserProfiles, allProducts);
                  const titleText = isFa ? work.titleFa : work.titleEn || work.titleFa;
                  return (
                    <a
                      key={work.id}
                      href={target}
                      onClick={(e) => handleLinkClick(target, e)}
                      className="group overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white transition hover:border-[#9C7A54]"
                    >
                      <div className="flex aspect-[4/5] items-center justify-center bg-[#EFEAE0] p-3">
                        <img
                          src={work.imageUrl}
                          alt={titleText}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain transition duration-500 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-3 space-y-0.5">
                        <p className="truncate text-xs font-black text-[#1C1B18] group-hover:text-[#9C7A54]">
                          {titleText}
                        </p>
                        <p className="truncate text-[11px] text-[#6E675F]">
                          {isFa ? work.sellerName : work.sellerNameEn || work.sellerName}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </article>
        <SiteFooter language={language} onNavigate={onNavigate} className="mt-14" />
      </div>
    );
  }

  // Blog Index View (/blog)
  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      <SEO
        title={isFa ? 'مجله هنر و کیوریشن | گالری dotVisionX' : 'dotVisionX Curatorial Journal & AR Guides'}
        description={
          isFa
            ? 'یادداشت‌ها و مقالات تخصصی کیوریشن، انتخاب آثار هنری، نورپردازی فضا و پیش‌نمایش زنده در فضا در گالری dotVisionX.'
            : 'Read curated essays on selecting artworks, gallery lighting, and visualizing pieces in 3D & live space view.'
        }
        keywords={
          isFa
            ? ['مجله گالری هنر dotVisionX', 'کیوریشن آثار هنری', 'مشاهده زنده هنر در فضا']
            : ['art gallery journal', 'curatorial guide', 'live art preview']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه نخست' : 'Home', url: '/' },
          { name: isFa ? 'مجله هنر و کیوریشن' : 'dotVisionX Journal', url: '/blog' },
        ]}
      />

      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex min-w-0 items-center gap-2 sm:gap-2.5 text-xs sm:text-sm font-black"
          >
            <img
              src={activeLogo}
              alt={isFa ? `لوگوی ${brand.nameFa}` : `${brand.nameEn} Logo`}
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="truncate">
              {wordmark}
            </span>
          </a>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} showCart={false} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14 space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end justify-between">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-bold text-[#9C7A54] flex items-center gap-1.5">
              <BookOpen size={15} />
              <span>{isFa ? 'مجله هنر و یادداشت‌های کیوریشن dotVisionX' : 'dotVisionX Curatorial Journal'}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl font-black text-[#1C1B18]">
              {isFa ? 'دانشنامه و روایت‌های گالری هنر' : 'Art & Curation Guides'}
            </h1>
            <p className="text-xs sm:text-sm leading-7 text-[#6E675F] tabular-nums">
              {isFa
                ? `${displayedTotalArticles.toLocaleString('fa-IR')} یادداشت و راهنمای تخصصی برای درک بهتر آثار هنری، نورپردازی و پیش‌نمایش سه‌بعدی در فضا`
                : `${displayedTotalArticles} curated essays for smarter 3D and AR art selection`}
            </p>
          </div>

          <label className="relative block w-full sm:w-72">
            <span className="sr-only">{isFa ? 'جستجو در مقالات' : 'Search articles'}</span>
            <Search
              size={16}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#8A8177]"
            />
            <input
              type="text"
              maxLength={INPUT_LIMITS.search}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(sanitizeSearchQuery(e.target.value));
                setPage(1);
              }}
              placeholder={isFa ? 'جستجو در عنوان یا کلیدواژه...' : 'Search articles...'}
              className="w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-white ps-10 pe-4 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] placeholder:text-[#8A8177]"
            />
          </label>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {BLOG_CATEGORIES.map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => {
                setCategoryFilter(cat.value);
                setPage(1);
              }}
              className={`min-h-9 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                categoryFilter === cat.value
                  ? 'bg-[#2B2623] text-[#F7F4EE]'
                  : 'border border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
              }`}
            >
              {isFa ? cat.fa : cat.en}
            </button>
          ))}
        </div>

        {/* Articles Grid */}
        {loadingList ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-[22px] border border-[#E2DBD0] bg-white p-4 space-y-3 animate-pulse"
              >
                <div className="h-44 w-full rounded-xl bg-[#EFEAE0]" />
                <div className="h-3 w-1/3 rounded bg-[#EFEAE0]" />
                <div className="h-4 w-5/6 rounded bg-[#EFEAE0]" />
                <div className="h-3 w-full rounded bg-[#EFEAE0]" />
              </div>
            ))}
          </div>
        ) : displayedList.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[#D6CEC1] bg-white p-12 text-center space-y-3">
            <BookOpen size={28} className="mx-auto text-[#8A8177]" />
            <p className="text-sm font-bold text-[#1C1B18]">
              {isFa ? 'یادداشتی با این جستجو یافت نشد.' : 'No matching articles found.'}
            </p>
            {(categoryFilter !== 'همه' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('همه');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="text-xs font-bold text-[#9C7A54] underline cursor-pointer"
              >
                {isFa ? 'نمایش همه یادداشت‌ها' : 'Reset filters'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {displayedList.map((art) => {
              const slug = art.slug || art.id;
              const target = `/blog/${encodeURIComponent(slug)}`;
              const title = isFa ? art.titleFa : art.titleEn || art.titleFa;
              const summary = isFa ? art.summaryFa : art.summaryEn || art.summaryFa;
              return (
                <a
                  key={art.id}
                  href={target}
                  onClick={(e) => handleLinkClick(target, e)}
                  className="group flex flex-col overflow-hidden rounded-[22px] border border-[#E2DBD0] bg-white transition hover:-translate-y-0.5 hover:border-[#9C7A54]"
                >
                  <div className="overflow-hidden bg-[#EFEAE0]">
                    <ArticleCover
                      src={art.coverImage}
                      alt={title}
                      className="h-48 transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-3">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold text-[#9C7A54] flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>{resolveBlogCategoryLabel(art.categoryFa, art.categoryEn, isFa)}</span>
                        <span className="text-[#D6CEC1]">·</span>
                        <span className="text-[#6E675F] font-medium">
                          {formatReadingTime(
                            isFa ? art.contentFa || art.summaryFa : art.contentEn || art.summaryEn || art.summaryFa,
                            isFa,
                            isFa ? art.readTimeFa : art.readTimeEn
                          )}
                        </span>
                      </p>
                      <h2 className="text-base font-black leading-7 text-[#1C1B18] group-hover:text-[#9C7A54]">
                        {title}
                      </h2>
                      <p className="text-xs leading-6 text-[#6E675F] line-clamp-2">{summary}</p>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#E2DBD0] pt-3 text-xs font-bold text-[#2B2623] tabular-nums">
                      <span>{isFa ? 'مطالعه کامل یادداشت' : 'Read Article'}</span>
                      <span className="text-[11px] font-medium text-[#8A8177]">{art.publishedAt}</span>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E2DBD0] pt-5 text-xs tabular-nums">
            <button
              type="button"
              disabled={page <= 1 || loadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-white px-4 font-bold text-[#1C1B18] disabled:opacity-40 cursor-pointer"
            >
              {isFa ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
              <span>{isFa ? 'صفحه قبل' : 'Previous'}</span>
            </button>
            <span className="font-bold text-[#6E675F]">
              {isFa
                ? `صفحه ${page.toLocaleString('fa-IR')} از ${totalPages.toLocaleString('fa-IR')}`
                : `Page ${page} of ${totalPages}`}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loadingList}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-white px-4 font-bold text-[#1C1B18] disabled:opacity-40 cursor-pointer"
            >
              <span>{isFa ? 'صفحه بعد' : 'Next'}</span>
              {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
            </button>
          </div>
        )}

      </main>
      <SiteFooter language={language} onNavigate={onNavigate} className="mt-14" />
    </div>
  );
}
