/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState, useMemo, useEffect, useRef } from 'react';
import { Category, Language } from './types';
import SEO from './components/SEO';
import { useAuth } from './contexts/AuthContext';
import { useReviews } from './contexts/ReviewsContext';
import { createSlug, setClientSeoOverrides } from './utils/seo';
import {
  RESERVED_GALLERY_SLUGS,
  normalizeGalleryPath,
  productPath,
  productIdFromPath,
  storePath,
  resolveProductPath,
  resolveStorePath,
} from './utils/productPath';
import { resolveBaseType, resolveCategoryDef, getEffectiveProductCategorySlug, CORE_BASE_TYPES } from './utils/productCategories';
import { isProductPubliclyVisible } from './utils/productVisibility';
import ErrorBoundary from './components/common/ErrorBoundary';
import { Code } from 'lucide-react';
import { resolveLanguageFromLocation } from './utils/navigationState';
import {
  resolveProductArConfig,
  resolveProductTitle,
  shouldOpenQrForLiveEnvironment,
} from './utils/arLaunchHelpers';
import { buildArtworkQrUrl } from './utils/galleryFilters';
import { sanitizeSafeAssetUrl } from './utils/siteSettings';
import i18n from './i18n';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, SCULPTURE_MATERIALS } from './data';
import { initVisitorAnalyticsTracker } from './utils/visitorTracker';

const DashboardPanels = lazy(() => import('./components/DashboardPanels'));
const ProductSelectScreen = lazy(() => import('./components/ProductSelectScreen'));
const ARCamera = lazy(() => import('./components/ARCamera'));
const InPlaceARModal = lazy(() => import('./components/common/InPlaceARModal'));
const ARQrModal = lazy(() => import('./components/common/ARQrModal'));
const RugExpoViewer = lazy(() => import('./components/RugExpoViewer'));
const FinalSelectionTest = lazy(() => import('./components/FinalSelectionTest'));
const Select5RugsStep = lazy(() => import('./components/premadeDecor/Select5RugsStep'));
const SelectDecorSceneStep = lazy(() => import('./components/premadeDecor/SelectDecorSceneStep'));
const PremadeDecorViewer = lazy(() => import('./components/premadeDecor/PremadeDecorViewer'));
const CompanyProductsScreen = lazy(() => import('./components/CompanyProductsScreen'));
const CartPage = lazy(() => import('./components/CartPage'));
const AboutPage = lazy(() => import('./components/AboutPage'));
const ContactPage = lazy(() => import('./components/ContactPage'));
const BlogPage = lazy(() => import('./components/BlogPage'));
const LegalPage = lazy(() => import('./components/LegalPage'));
const AuthPortal = lazy(() => import('./components/AuthPortal'));
const IframeEmbedModal = lazy(() => import('./components/IframeEmbedModal'));
const ProductDetailsPage = lazy(() => import('./components/ProductDetailsPage'));
const ArtGallery = lazy(() => import('./components/ArtGallery'));
const ArtistProfile = lazy(() => import('./components/ArtGallery').then((m) => ({ default: m.ArtistProfile })));
const FloatingChatWidget = lazy(() => import('./components/chat/FloatingChatWidget'));
const NotFoundPage = lazy(() => import('./components/NotFoundPage'));

type StaticPageRoute = 'about' | 'contact' | 'blog' | 'terms' | 'privacy' | 'return-policy' | null;
type NotFoundReason = 'page' | 'product' | 'store' | 'category' | 'article';

export default function App() {
  const { isAuthModalOpen, openAuthModal, closeAuthModal, authModalNotice, products, allProducts, user, selectBrand, clearBrandFilter, brandFilter, allUserProfiles, loading, categories, siteSettings } = useAuth();
  const { getProductRating } = useReviews();
  const toolCategories = ['rug-expo', 'premade-decor', 'final-selection-test'];
  const studioSlugToCategory: Record<string, Category> = {
    exhibition: 'rug-expo',
    room: 'premade-decor',
    compare: 'final-selection-test',
  };
  const categoryToStudioPath: Record<string, string> = {
    'rug-expo': '/dotgallery/studio/exhibition',
    'premade-decor': '/dotgallery/studio/room',
    'final-selection-test': '/dotgallery/studio/compare',
  };
  const isCatalogSlug = (seg: string) =>
    !toolCategories.includes(seg) &&
    (CORE_BASE_TYPES.includes(seg as any) ||
      categories.some(c => c.slug.toLowerCase() === seg.toLowerCase()));
  const isKnownCategorySlug = (seg: string) =>
    toolCategories.includes(seg) || isCatalogSlug(seg);
  const categoryPathFor = (cat: string) =>
    categoryToStudioPath[cat] ||
    (isCatalogSlug(cat) ? `/dotgallery/dotvisionx/${encodeURIComponent(cat)}` : `/${cat}`);
  const hasEntityQuery = (searchStr: string) => {
    const params = new URLSearchParams(searchStr);
    return ['category', 'productId', 'p', 'productName', 'slug', 'product', 'seller', 'brand', 'article'].some(key => params.has(key));
  };
  const isArtistsPath = (p: string) => /^\/(?:artists|dotgallery\/artists)\/?$/.test(p);
  const isLegacyGalleryHubPath = (p: string) => /^\/(?:art-gallery|dotgallery|decor|dotkala)\/?$/.test(p);
  const isGalleryLandingLocation = () => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    if (isArtistsPath(p) || isLegacyGalleryHubPath(p)) {
      return !hasEntityQuery(window.location.search);
    }
    return (p === '/' || p === '/index.html') && !hasEntityQuery(window.location.search);
  };
  const isAdmin = user?.role === 'admin';
  const isSeller = user?.role === 'seller';
  const suspendedSellerIds = useMemo(
    () => new Set(allUserProfiles.filter((profile) => profile.role === 'seller' && profile.isSuspended).map((profile) => profile.uid)),
    [allUserProfiles]
  );
  const publicProducts = useMemo(
    () => allProducts.filter((product) => isProductPubliclyVisible(product, suspendedSellerIds)),
    [allProducts, suspendedSellerIds]
  );
  const canViewProduct = (product: any) => {
    if (!product) return false;
    if (isAdmin) return true;
    if (isSeller && product.sellerId === user?.uid) return true;
    return isProductPubliclyVisible(product, suspendedSellerIds);
  };
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [showSim, setShowSim] = useState<boolean>(false);
  const [showAccount, setShowAccount] = useState(false);
  useEffect(() => {
    const open = () => { if (user) setShowAccount(true); else openAuthModal(); };
    window.addEventListener('npv-open-account', open);
    return () => window.removeEventListener('npv-open-account', open);
  }, [user, openAuthModal]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [customWidth, setCustomWidth] = useState<number>(150);
  const [customHeight, setCustomHeight] = useState<number>(220);
  const [selectedExpoId, setSelectedExpoId] = useState<string>('');
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'fa';
    const initial = resolveLanguageFromLocation(window.location.search, i18n.language || document.documentElement.lang);
    return initial;
  });
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'en' ? 'ltr' : 'rtl';
    if (i18n.language !== language) {
      void i18n.changeLanguage(language);
    }
    try {
      window.localStorage.setItem('npv_language', language);
    } catch {}
    if (typeof window !== 'undefined' && window.location.search.includes('lang=')) {
      const url = new URL(window.location.href);
      if (language === 'fa') url.searchParams.delete('lang');
      else url.searchParams.set('lang', language);
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    }
    window.dispatchEvent(new CustomEvent('npv-language-change', { detail: language }));
  }, [language]);
  useEffect(() => {
    const onRequestLanguage = (event: Event) => {
      const nextLang = (event as CustomEvent<{ language?: Language }>).detail?.language;
      if (nextLang === 'fa' || nextLang === 'en') {
        setLanguage((prev) => (prev === nextLang ? prev : nextLang));
      }
    };
    window.addEventListener('npv-request-language-change', onRequestLanguage);
    return () => window.removeEventListener('npv-request-language-change', onRequestLanguage);
  }, []);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const safeLogo = sanitizeSafeAssetUrl(siteSettings?.brand?.logoUrl);
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) return;
    if (!iconLink.dataset.defaultHref) {
      iconLink.dataset.defaultHref = iconLink.getAttribute('href') || '';
    }
    if (safeLogo) {
      iconLink.setAttribute('href', safeLogo);
    } else if (iconLink.dataset.defaultHref) {
      iconLink.setAttribute('href', iconLink.dataset.defaultHref);
    }
  }, [siteSettings?.brand?.logoUrl]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light'); // Day/Light mode default
  const [galleryRoute, setGalleryRoute] = useState(isGalleryLandingLocation);
  const [inPlaceAr, setInPlaceAr] = useState<{ product: any; mode: 'ar' | 'camera' } | null>(null);
  const [desktopQrProduct, setDesktopQrProduct] = useState<any | null>(null);
  const openInPlaceAr = (prod: any, mode: 'ar' | 'camera' = 'ar') => {
    if (!prod) return;
    // Desktop computers do not have native mobile camera live placement: open scan QR prompt directly.
    if (shouldOpenQrForLiveEnvironment()) {
      setDesktopQrProduct(prod);
      return;
    }
    setInPlaceAr({ product: prod, mode });
  };
  useEffect(() => {
    const syncGallery = () => {
      setGalleryRoute(isGalleryLandingLocation());
      setInPlaceAr(null);
      setDesktopQrProduct(null);
    };
    window.addEventListener('popstate', syncGallery);
    return () => window.removeEventListener('popstate', syncGallery);
  }, []);
  useEffect(() => {
    let active = true;
    fetch('/api/seo-overrides')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.overrides) {
          setClientSeoOverrides(data.overrides);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [finalTestStep, setFinalTestStep] = useState<'gallery' | 'sim'>('gallery');
  const [preselectedRugs, setPreselectedRugs] = useState<any[]>([]);
  const [premadeDecorStep, setPremadeDecorStep] = useState<'select-rugs' | 'select-decor' | 'viewer'>('select-rugs');
  const [premadeSelectedRugs, setPremadeSelectedRugs] = useState<any[]>([]);
  const [premadeDecorScene, setPremadeDecorScene] = useState<any | null>(null);
  const [isIframeModalOpen, setIsIframeModalOpen] = useState<boolean>(false);
  const [activeModalProduct, setActiveModalProduct] = useState<any | null>(null);
  const studioScrollRef = useRef<HTMLDivElement>(null);
  const visitorTrackerRef = useRef<ReturnType<typeof initVisitorAnalyticsTracker> | null>(null);
  useEffect(() => {
    const controller = initVisitorAnalyticsTracker();
    visitorTrackerRef.current = controller;
    return () => {
      controller.destroy();
      visitorTrackerRef.current = null;
    };
  }, []);
  useEffect(() => {
    visitorTrackerRef.current?.setActiveProductId(activeModalProduct?.id || null);
  }, [activeModalProduct?.id]);
  useEffect(() => {
    visitorTrackerRef.current?.notifyAuthChanged();
  }, [user?.uid, user?.role]);
  const brandFilterRef = useRef(brandFilter);
  const selectBrandRef = useRef(selectBrand);
  const clearBrandFilterRef = useRef(clearBrandFilter);
  useEffect(() => {
    brandFilterRef.current = brandFilter;
    selectBrandRef.current = selectBrand;
    clearBrandFilterRef.current = clearBrandFilter;
  }, [brandFilter, selectBrand, clearBrandFilter]);
  const [storeId, setStoreId] = useState<string | null>(() => {
    const match = window.location.pathname.match(/^\/store\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [storeCategorySlug, setStoreCategorySlug] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState<'decor' | 'compare' | null>(null);
  const [selectionProducts, setSelectionProducts] = useState<any[]>([]);
  const [selectionOrigin, setSelectionOrigin] = useState<{ product: any; gallery: boolean; category: Category | null; storeId: string | null } | null>(null);
  const isCartLocation = () => typeof window !== 'undefined' && (window.location.pathname === '/cart' || window.location.pathname === '/cart/');
  const [showCart, setShowCart] = useState(isCartLocation);
  const [staticPage, setStaticPage] = useState<StaticPageRoute>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname;
    if (p === '/about' || p === '/about/') return 'about';
    if (p === '/contact' || p === '/contact/') return 'contact';
    if (p === '/terms' || p === '/terms/') return 'terms';
    if (p === '/privacy' || p === '/privacy/') return 'privacy';
    if (p === '/return-policy' || p === '/return-policy/') return 'return-policy';
    if (p === '/blog' || p === '/blog/' || /^\/blog\/[^/]+\/?$/.test(p)) return 'blog';
    return null;
  });
  const [blogArticleSlug, setBlogArticleSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const m = window.location.pathname.match(/^\/blog\/([^/]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : null;
  });
  const [notFoundReason, setNotFoundReason] = useState<NotFoundReason | null>(null);

  useEffect(() => {
    const handleOpenProductById = (event: Event) => {
      const customEvent = event as CustomEvent<{ productId?: string }>;
      const targetId = customEvent.detail?.productId;
      if (!targetId) return;
      const pool = allProducts.length ? allProducts : products;
      const candidate = pool.find((item) => item.id === targetId);
      if (candidate && canViewProduct(candidate)) {
        setShowAccount(false);
        setNotFoundReason(null);
        window.history.pushState(
          {
            npvProductPage: true,
            npvOrigin: { gallery: galleryRoute, storeId, category: activeCategory, cart: showCart },
          },
          '',
          productPath(candidate, allUserProfiles, allProducts)
        );
        setActiveModalProduct(candidate);
      }
    };
    window.addEventListener('npv-open-product', handleOpenProductById);
    return () => window.removeEventListener('npv-open-product', handleOpenProductById);
  }, [allProducts, products, allUserProfiles, galleryRoute, storeId, activeCategory, showCart, isAdmin, isSeller, user, suspendedSellerIds]);

  const navigateToPath = (path: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    studioScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const syncRoute = () => {
      if (typeof window === 'undefined') return;
      let pathname = window.location.pathname;
      const migratedPath = normalizeGalleryPath(pathname);
      if (migratedPath !== pathname) {
        window.history.replaceState(window.history.state, '', migratedPath + window.location.search);
        pathname = migratedPath;
      }
      const params = new URLSearchParams(window.location.search);
      const navigationState = window.history.state;

      const langParam = params.get('lang') as Language;
      if (langParam === 'en' || langParam === 'fa') {
        setLanguage(langParam);
      }

      if (navigationState?.npvSelection) {
        const selected = navigationState.npvSelection as { mode: 'decor' | 'compare'; ids: string[]; originId: string; gallery?: boolean; category: Category | null; storeId: string | null };
        const available = (allProducts.length ? allProducts : products).filter(canViewProduct);
        const origin = available.find(item => item.id === selected.originId);
        setSelectionMode(selected.mode);
        setSelectionProducts(selected.ids.map(id => available.find(item => item.id === id)).filter(Boolean));
        if (origin) setSelectionOrigin({ product: origin, gallery: Boolean(selected.gallery), category: selected.category, storeId: selected.storeId });
      } else {
        setSelectionMode(null);
      }

      // Reset transient route flags cleanly before resolving current URL
      setNotFoundReason(null);

      // Legacy ?article=slug support -> normalize to /blog/:slug
      const legacyArticleParam = params.get('article');
      if (legacyArticleParam && (pathname === '/' || pathname === '/index.html')) {
        const target = `/blog/${encodeURIComponent(legacyArticleParam)}`;
        window.history.replaceState(window.history.state, '', target);
        setStaticPage('blog');
        setBlogArticleSlug(legacyArticleParam);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }

      // 0. Standalone info & blog pages (/about, /contact, /blog, /blog/:slug)
      if (pathname === '/about' || pathname === '/about/') {
        setStaticPage('about');
        setBlogArticleSlug(null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/contact' || pathname === '/contact/') {
        setStaticPage('contact');
        setBlogArticleSlug(null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/terms' || pathname === '/terms/') {
        setStaticPage('terms');
        setBlogArticleSlug(null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/privacy' || pathname === '/privacy/') {
        setStaticPage('privacy');
        setBlogArticleSlug(null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/return-policy' || pathname === '/return-policy/') {
        setStaticPage('return-policy');
        setBlogArticleSlug(null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      const blogMatch = pathname.match(/^\/blog(?:\/([^/]+))?\/?$/);
      if (blogMatch) {
        setStaticPage('blog');
        setBlogArticleSlug(blogMatch[1] ? decodeURIComponent(blogMatch[1]) : null);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      setStaticPage(null);
      setBlogArticleSlug(null);

      // 0b. Gallery landing & Artists directory (/, /dotgallery/artists, /artists, legacy /dotgallery, /decor, /dotkala, /art-gallery)
      if (isArtistsPath(pathname) || (isLegacyGalleryHubPath(pathname) && !hasEntityQuery(window.location.search))) {
        if (brandFilterRef.current) clearBrandFilterRef.current();
        if (isLegacyGalleryHubPath(pathname)) {
          window.history.replaceState(window.history.state, '', '/' + window.location.search);
        }
        setGalleryRoute(true);
        setShowCart(false);
        setStoreId(null);
        setStoreCategorySlug(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }

      // 1. Cart & Dashboard routes (private / noindex)
      if (pathname === '/cart' || pathname === '/cart/') {
        if (brandFilterRef.current) clearBrandFilterRef.current();
        setGalleryRoute(false);
        setShowCart(true);
        setStoreId(null);
        setStoreCategorySlug(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        return;
      }
      if (pathname === '/dashboard' || pathname === '/dashboard/') {
        if (brandFilterRef.current) clearBrandFilterRef.current();
        setShowCart(false);
        setGalleryRoute(true);
        setStoreId(null);
        setStoreCategorySlug(null);
        setActiveCategory(null);
        setShowSim(false);
        setActiveModalProduct(null);
        if (user) {
          setShowAccount(true);
        } else {
          openAuthModal();
        }
        return;
      }
      setShowCart(false);

      // 2. Removed /dotgallery/best-products legacy route -> redirect cleanly to category catalog or homepage
      const bestMatch = pathname.match(/^\/dotgallery\/best-products(?:\/([^/]+))?\/?$/);
      if (bestMatch) {
        const bestCatSlug = bestMatch[1] ? decodeURIComponent(bestMatch[1]) : '';
        setStoreId(null);
        setStoreCategorySlug(null);
        setShowSim(false);
        setActiveModalProduct(null);
        if (bestCatSlug && isCatalogSlug(bestCatSlug)) {
          const target = `/dotgallery/dotvisionx/${encodeURIComponent(bestCatSlug)}`;
          window.history.replaceState(window.history.state, '', target);
          setGalleryRoute(false);
          setActiveCategory(bestCatSlug as Category);
        } else {
          window.history.replaceState(window.history.state, '', '/');
          setActiveCategory(null);
          setGalleryRoute(true);
        }
        return;
      }

      // 2b. Standalone removed /dotgallery/studio hub -> forward directly to Virtual Exhibition Hall
      if (pathname === '/dotgallery/studio' || pathname === '/dotgallery/studio/') {
        if (brandFilterRef.current) clearBrandFilterRef.current();
        window.history.replaceState(window.history.state, '', '/dotgallery/studio/exhibition');
        setGalleryRoute(false);
        setStoreId(null);
        setStoreCategorySlug(null);
        setActiveCategory('rug-expo');
        setShowSim(false);
        return;
      }

      // 2c. Studio tool subroutes (/dotgallery/studio/compare | /room | /exhibition)
      const studioSubMatch = pathname.match(/^\/dotgallery\/studio\/([^/]+)\/?$/);
      if (studioSubMatch) {
        const mappedCat = studioSlugToCategory[decodeURIComponent(studioSubMatch[1]).toLowerCase()];
        if (mappedCat) {
          if (brandFilterRef.current) clearBrandFilterRef.current();
          setGalleryRoute(false);
          setStoreId(null);
          setStoreCategorySlug(null);
          setActiveCategory(mappedCat);
          if (mappedCat === 'final-selection-test') {
            setFinalTestStep(navigationState?.npvStep === 'sim' ? 'sim' : 'gallery');
          }
          if (mappedCat === 'premade-decor') {
            setPremadeDecorStep(
              navigationState?.npvStep === 'viewer'
                ? 'viewer'
                : navigationState?.npvStep === 'select-decor'
                ? 'select-decor'
                : 'select-rugs'
            );
          }
          if (params.get('view') === 'sim' || navigationState?.npvSim) {
            setShowSim(true);
            if (navigationState?.productId || params.get('productId') || params.get('p')) {
              setSelectedProductId(navigationState?.productId || params.get('productId') || params.get('p') || '');
            }
          } else {
            setShowSim(false);
          }
        } else if (!loading) {
          setGalleryRoute(false);
          setStoreId(null);
          setActiveCategory(null);
          setNotFoundReason('page');
        }
        return;
      }

      // 3. Product detail route (/dotgallery/:store/:cat/:prod or /product/:id)
      const matchedProduct = resolveProductPath(pathname, allProducts, allUserProfiles);
      const canonicalProductId = productIdFromPath(pathname);
      const productRouteMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
      const isDecorProductRoute = /^\/dotgallery\/[^/]+\/[^/]+\/[^/]+\/?$/.test(pathname);
      if (productRouteMatch || canonicalProductId || matchedProduct || isDecorProductRoute) {
        const lookupId = canonicalProductId || (productRouteMatch ? decodeURIComponent(productRouteMatch[1]) : '');
        const candidate =
          matchedProduct ||
          (lookupId ? (allProducts.length ? allProducts : products).find(item => item.id === lookupId) : undefined);
        const product = candidate && canViewProduct(candidate) ? candidate : null;
        const origin = navigationState?.npvOrigin;
        if (origin) {
          setGalleryRoute(Boolean(origin.gallery ?? origin.store));
          setStoreId(origin.storeId);
          setActiveCategory(origin.category);
          setShowSim(false);
        }
        if (product) {
          const canonical = productPath(product, allUserProfiles, allProducts);
          if (pathname !== canonical) {
            window.history.replaceState(window.history.state, '', canonical);
          }
          if (!origin) {
            setStoreId(null);
            setGalleryRoute(true);
          }
          setActiveModalProduct(product);
        } else if (!loading) {
          setGalleryRoute(false);
          setStoreId(null);
          setActiveModalProduct(null);
          setNotFoundReason('product');
        }
        return;
      }
      setActiveModalProduct(null);

      // 4. Root homepage
      if ((pathname === '/' || pathname === '/index.html') && !hasEntityQuery(window.location.search)) {
        setGalleryRoute(true);
        setStoreId(null);
        setActiveCategory(null);
        setShowSim(false);
        if (brandFilterRef.current) clearBrandFilterRef.current();
        return;
      }

      // 5. Catalog category route (/dotgallery/dotvisionx/:slug or legacy /dotgallery/npv/:slug)
      const motherCategory = pathname.match(/^\/dotgallery\/(?:dotvisionx|npv)\/([^/]+)\/?$/);
      if (motherCategory) {
        const catSlug = decodeURIComponent(motherCategory[1]);
        if (isCatalogSlug(catSlug)) {
          setGalleryRoute(false);
          setStoreId(null);
          setActiveCategory(catSlug as Category);
          const simActive = params.get('view') === 'sim' || Boolean(navigationState?.npvSim);
          setShowSim(simActive);
          const pid = params.get('productId') || params.get('p') || navigationState?.productId;
          if (simActive && pid) {
            setSelectedProductId(pid);
          }
        } else if (!loading) {
          setGalleryRoute(false);
          setStoreId(null);
          setActiveCategory(null);
          setNotFoundReason('category');
        }
        return;
      }

      // 6. Storefront routes (/dotgallery/:storeSlug, /dotgallery/:store--uid, /store/:uidOrSlug)
      const resolvedStore = resolveStorePath(pathname, allUserProfiles);
      const newStoreMatch = pathname.match(/^\/dotgallery\/[^/]+--([^/]+)(?:\/([^/]+))?\/?$/);
      const storeMatch = pathname.match(/^\/store\/([^/]+)\/?$/);
      const decorStoreOnlyMatch = pathname.match(/^\/dotgallery\/([^/]+)(?:\/([^/]+))?\/?$/);

      if (resolvedStore || newStoreMatch || storeMatch || decorStoreOnlyMatch) {
        let matchedSeller: any = resolvedStore && !resolvedStore.isSuspended ? resolvedStore : undefined;
        if (!matchedSeller && newStoreMatch) {
          const uid = decodeURIComponent(newStoreMatch[1]);
          matchedSeller = allUserProfiles.find(profile => profile.uid === uid && profile.role === 'seller' && !profile.isSuspended);
        }
        if (!matchedSeller && storeMatch) {
          const raw = decodeURIComponent(storeMatch[1]);
          matchedSeller = allUserProfiles.find(
            p =>
              p.role === 'seller' &&
              !p.isSuspended &&
              (p.uid === raw ||
                createSlug(p.displayNameEn || '') === createSlug(raw) ||
                createSlug(p.displayName || '') === createSlug(raw))
          );
        }
        if (!matchedSeller && decorStoreOnlyMatch) {
          const storeSeg = decodeURIComponent(decorStoreOnlyMatch[1]);
          if (!RESERVED_GALLERY_SLUGS.has(storeSeg.toLowerCase())) {
            matchedSeller = allUserProfiles.find(
              p =>
                p.role === 'seller' &&
                !p.isSuspended &&
                (p.uid === storeSeg ||
                  createSlug(p.displayNameEn || '') === createSlug(storeSeg) ||
                  createSlug(p.displayName || '') === createSlug(storeSeg))
            );
          }
        }

        if (matchedSeller) {
          const rawCategorySeg = (newStoreMatch?.[2] || decorStoreOnlyMatch?.[2])
            ? decodeURIComponent(newStoreMatch?.[2] || decorStoreOnlyMatch?.[2] || '')
            : '';
          setGalleryRoute(false);
          setStoreId(matchedSeller.uid);
          setStoreCategorySlug(rawCategorySeg && isCatalogSlug(rawCategorySeg) ? rawCategorySeg : null);
          setActiveCategory(null);
          setShowSim(false);
          if (newStoreMatch) {
            const suffix = rawCategorySeg && isCatalogSlug(rawCategorySeg) ? `/${rawCategorySeg}` : '';
            const target = storePath(matchedSeller, allUserProfiles) + suffix;
            if (pathname !== target) window.history.replaceState(window.history.state, '', target);
          }
        } else if (!loading) {
          setGalleryRoute(false);
          setStoreId(null);
          setStoreCategorySlug(null);
          setActiveCategory(null);
          setNotFoundReason('store');
        }
        return;
      }

      setStoreId(null);
      setStoreCategorySlug(null);

      // 7. Direct category/tool path or legacy product/seller query & segment links
      const catParam = params.get('category') as Category;
      const prodIdParam = params.get('productId') || params.get('p');
      const prodNameParam = params.get('productName') || params.get('slug') || params.get('product');
      const sellerParam = params.get('seller') || params.get('brand');

      const decodedPath = decodeURIComponent(pathname);
      const pathSegments = ['/dotgallery', '/dotgallery/', '/dotgallery/studio', '/dotgallery/studio/', '/decor', '/decor/', '/decor/studio', '/decor/studio/', '/cart', '/cart/'].includes(decodedPath)
        ? []
        : decodedPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);

      if (pathSegments.length === 2 && isKnownCategorySlug(pathSegments[0])) {
        const seller = allUserProfiles.find(
          profile =>
            profile.role === 'seller' &&
            !profile.isSuspended &&
            [profile.displayName, profile.displayNameEn, profile.uid].some(
              name => name && createSlug(name) === createSlug(pathSegments[1])
            )
        );
        if (seller) {
          selectBrandRef.current(seller.displayName);
          setGalleryRoute(false);
          setActiveCategory(pathSegments[0] as Category);
        } else if (!loading) {
          setGalleryRoute(false);
          setNotFoundReason('store');
        }
        return;
      }

      if (pathSegments.length === 1) {
        const seg = pathSegments[0];
        if (isKnownCategorySlug(seg)) {
          setGalleryRoute(false);
          setActiveCategory(seg as Category);
          if (seg === 'final-selection-test') {
            setFinalTestStep(navigationState?.npvStep === 'sim' ? 'sim' : 'gallery');
          }
          if (seg === 'premade-decor') {
            setPremadeDecorStep(
              navigationState?.npvStep === 'viewer'
                ? 'viewer'
                : navigationState?.npvStep === 'select-decor'
                ? 'select-decor'
                : 'select-rugs'
            );
          }
          if (params.get('view') === 'sim' || navigationState?.npvSim) {
            setShowSim(true);
            if (navigationState?.productId || prodIdParam) {
              setSelectedProductId(navigationState?.productId || prodIdParam || '');
            }
          } else if (!prodIdParam && !prodNameParam) {
            setShowSim(false);
            return;
          }
        }
        if (seg === 'p' || seg === 'index.html' || seg === 'assets' || seg === 'api') {
          return;
        }
      }

      // Build combined visible products array
      let combinedProducts: any[] = [];
      if (allProducts && allProducts.length > 0) {
        combinedProducts = allProducts.filter(canViewProduct);
      } else if (products && products.length > 0) {
        combinedProducts = products.filter(canViewProduct);
      }

      const pathSellerSlug = pathSegments.length >= 2 ? pathSegments[0] : (pathSegments.length === 1 && !isKnownCategorySlug(pathSegments[0]) ? pathSegments[0] : '');
      const pathProductSlug = pathSegments.length >= 2 ? pathSegments[1] : (pathSegments.length === 1 && !isKnownCategorySlug(pathSegments[0]) ? pathSegments[0] : '');

      const targetProdId = prodIdParam || (pathProductSlug && pathProductSlug.startsWith('prod-') ? pathProductSlug : '');
      const targetProductSlug = prodNameParam || (pathSegments.length >= 2 ? pathProductSlug : (prodIdParam ? '' : pathProductSlug));
      const targetSellerSlug = sellerParam || pathSellerSlug;

      let foundProduct: any = null;
      if (targetProdId) {
        foundProduct = combinedProducts.find((p: any) => p.id === targetProdId);
      }

      if (!foundProduct && targetProductSlug && (pathSegments.length >= 2 || prodNameParam || prodIdParam)) {
        const normProdSlug = createSlug(targetProductSlug);
        const normSellerSlug = targetSellerSlug ? createSlug(targetSellerSlug) : '';

        if (normSellerSlug) {
          foundProduct = combinedProducts.find((p: any) => {
            const pTitleEnSlug = createSlug(p.titleEn || p.title_en || '');
            const pTitleFaSlug = createSlug(p.titleFa || p.title_fa || p.title || '');
            const pIdSlug = createSlug(p.id);
            const matchesProd = normProdSlug === pTitleEnSlug || normProdSlug === pTitleFaSlug || normProdSlug === pIdSlug;
            if (!matchesProd) return false;
            const sNameEnSlug = createSlug(p.sellerNameEn || p.seller_name_en || '');
            const sNameFaSlug = createSlug(p.sellerName || p.seller_name || '');
            return normSellerSlug === sNameEnSlug || normSellerSlug === sNameFaSlug;
          });
        }

        if (!foundProduct) {
          foundProduct = combinedProducts.find((p: any) => {
            const pTitleEnSlug = createSlug(p.titleEn || p.title_en || '');
            const pTitleFaSlug = createSlug(p.titleFa || p.title_fa || p.title || '');
            const pIdSlug = createSlug(p.id);
            return normProdSlug === pTitleEnSlug || normProdSlug === pTitleFaSlug || normProdSlug === pIdSlug;
          });
        }
      }

      if (foundProduct) {
        setSelectedProductId(foundProduct.id);
        if (foundProduct.width) setCustomWidth(foundProduct.width);
        if (foundProduct.height) setCustomHeight(foundProduct.height);

        const cat: Category = getEffectiveProductCategorySlug(foundProduct, categories) || catParam || 'rug';
        const seller = foundProduct.sellerName || foundProduct.seller_name || targetSellerSlug;
        if (seller && selectBrandRef.current) selectBrandRef.current(seller);

        setGalleryRoute(false);
        setActiveCategory(cat);
        if (params.get('view') === 'sim' || navigationState?.npvSim) {
          setShowSim(true);
        } else {
          setActiveModalProduct(foundProduct);
        }
        return;
      }

      // If explicit productId/productName query was given and product doesn't exist
      if ((prodIdParam || prodNameParam) && !loading) {
        setGalleryRoute(false);
        setNotFoundReason('product');
        return;
      }

      // Check if targetSellerSlug matches an ACTUAL active seller or visible product's seller
      if (targetSellerSlug) {
        const normSellerSlug = createSlug(targetSellerSlug);
        const compactSeller = normSellerSlug.replace(/[\s_-]+/g, '');
        const matchedProfile = allUserProfiles.find(u => {
          if (u.role !== 'seller' || u.isSuspended) return false;
          const dFa = (u.displayName || '').toLowerCase().trim();
          const dEn = (u.displayNameEn || '').toLowerCase().trim();
          const uId = (u.uid || '').toLowerCase().trim();
          return (
            dFa === targetSellerSlug.toLowerCase().trim() ||
            dEn === targetSellerSlug.toLowerCase().trim() ||
            uId === targetSellerSlug.toLowerCase().trim() ||
            createSlug(dFa) === normSellerSlug ||
            createSlug(dEn) === normSellerSlug ||
            dFa.replace(/[\s_-]+/g, '') === compactSeller ||
            dEn.replace(/[\s_-]+/g, '') === compactSeller
          );
        });

        if (matchedProfile) {
          window.history.replaceState(window.history.state, '', storePath(matchedProfile, allUserProfiles));
          setGalleryRoute(false);
          setStoreId(matchedProfile.uid);
          setActiveCategory(null);
          setShowSim(false);
          return;
        }

        // If path has unmatched segments (not a real seller, category, or product)
        if (!loading && pathSegments.length >= 1) {
          setGalleryRoute(false);
          setActiveCategory(null);
          setNotFoundReason('page');
        }
        return;
      }

      if (catParam) {
        if (isKnownCategorySlug(catParam)) {
          setGalleryRoute(false);
          setActiveCategory(catParam);
          if (catParam === 'final-selection-test') {
            setFinalTestStep(navigationState?.npvStep === 'sim' ? 'sim' : 'gallery');
          }
        } else if (!loading) {
          setGalleryRoute(false);
          setNotFoundReason('category');
        }
        return;
      }

      // Any remaining unrecognized path -> 404
      if (!loading && pathSegments.length >= 1) {
        setGalleryRoute(false);
        setActiveCategory(null);
        setNotFoundReason('page');
      }
    };

    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [loading, products, allProducts, allUserProfiles, categories, user]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.hash) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    studioScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [galleryRoute, storeId, activeCategory, showSim, showCart, staticPage, notFoundReason, activeModalProduct?.id, premadeDecorStep, finalTestStep]);

  const bgClass = theme === 'light' ? 'bg-[#F7F4EE]' : 'bg-[#121110]';

  // Find active product (modal or simulator) for dynamic SEO tags
  const activeSeoSourceProduct = useMemo(() => {
    if (activeModalProduct) return activeModalProduct;
    if (!selectedProductId) return null;
    const rawPool = allProducts.length ? allProducts : products;
    return rawPool.find((p: any) => p.id === selectedProductId) || null;
  }, [activeModalProduct, selectedProductId, allProducts, products]);

  const activeProduct = useMemo(() => {
    const found: any = activeSeoSourceProduct;
    if (!found) return null;
    return {
      id: found.id,
      nameFa: found.titleFa || found.title || '',
      nameEn: found.titleEn || found.title || '',
      type: (found.type || found.category || 'carpet') as any,
      descriptionFa: found.descriptionFa || found.description || '',
      descriptionEn: found.descriptionEn || found.description || '',
      baseColor: '#ffffff',
      accentColor: '#000000',
      thumbnailGradient: '',
      imageUrl: found.imageUrl,
      customTextureUrl: found.imageUrl,
      price: found.price,
      stockStatus: found.stockStatus,
    };
  }, [activeSeoSourceProduct]);

  const activeProductRatingStats = useMemo(() => {
    if (!activeSeoSourceProduct?.id) return undefined;
    const stats = getProductRating(activeSeoSourceProduct.id);
    if (!stats || stats.reviewCount <= 0) return undefined;
    return {
      avgRating: stats.avgRating,
      reviewCount: stats.reviewCount,
      reviews: stats.reviews.slice(0, 5).map((r) => ({
        author: r.userName || (language === 'fa' ? 'کاربر گالری' : 'Gallery Collector'),
        comment: r.comment,
        rating: r.rating,
        date: new Date(r.createdAt || Date.now()).toISOString().split('T')[0],
      })),
    };
  }, [activeSeoSourceProduct?.id, getProductRating, language]);

  const activeProductCategoryDef = useMemo(() => {
    if (!activeSeoSourceProduct) return null;
    const slug = getEffectiveProductCategorySlug(activeSeoSourceProduct, categories);
    return resolveCategoryDef(slug, categories) || null;
  }, [activeSeoSourceProduct, categories]);

  const isDashboardRoute = typeof window !== 'undefined' && /^\/dashboard\/?$/.test(window.location.pathname);

  const handleSelectCategory = (cat: Category | null, replace = false) => {
    setStoreId(null);
    setShowCart(false);
    if (!cat) {
      if (brandFilter) clearBrandFilter();
      window.history.pushState({ npvNavigation: true }, '', '/');
      setGalleryRoute(true);
      setActiveCategory(null);
      setShowSim(false);
      return;
    }
    setGalleryRoute(false);
    setActiveCategory(cat);
    setShowSim(false);
    setSelectedProductId('');
    setSelectedExpoId('');
    if (cat === 'final-selection-test') {
      setFinalTestStep('gallery');
    }
    if (cat === 'premade-decor') {
      setPremadeDecorStep('select-rugs');
      setPremadeSelectedRugs([]);
      setPremadeDecorScene(null);
    }

    if (typeof window !== 'undefined') {
      const targetPath = categoryPathFor(cat);
      if (window.location.pathname !== targetPath) {
        if (replace) window.history.replaceState({ ...window.history.state, category: cat }, '', targetPath);
        else window.history.pushState({ category: cat, npvNavigation: true }, '', targetPath);
      }
    }
  };

  const openProductDetails = (product: any) => {
    window.history.pushState({ npvProductPage: true, npvOrigin: { gallery: galleryRoute, storeId, category: activeCategory, cart: showCart } }, '', productPath(product, allUserProfiles, allProducts));
    setActiveModalProduct(product);
  };

  const closeProductDetails = () => {
    if (window.history.state?.npvProductPage) window.history.back();
    else if (showCart) {
      setActiveModalProduct(null);
    } else {
      window.history.replaceState({}, '', '/');
      setActiveModalProduct(null);
      setActiveCategory(null);
      setStoreId(null);
      setGalleryRoute(true);
    }
  };

  const leaveProductDetails = (path: string) => {
    if (window.location.pathname.startsWith('/product/') || productIdFromPath(window.location.pathname) || resolveProductPath(window.location.pathname, allProducts, allUserProfiles)) window.history.pushState({ npvNavigation: true }, '', path);
  };

  // Launch handlers: open AR / 3D preview in-place without navigating away or altering URL
  const handleLaunchAR = (prod: any) => {
    openInPlaceAr(prod, 'camera');
  };

  const beginProductSelection = (prod: any, mode: 'decor' | 'compare') => {
    const category: Category = getEffectiveProductCategorySlug(prod, categories) || 'rug';
    setSelectionOrigin({ product: prod, gallery: galleryRoute, category: activeCategory, storeId });
    setGalleryRoute(false);
    setStoreId(null);
    setShowCart(false);
    setSelectionProducts([prod]);
    setSelectionMode(mode);
    setActiveModalProduct(null);
    setActiveCategory(category);
    setShowSim(false);
    window.history.pushState({ npvNavigation: true, npvSelection: { mode, ids: [prod.id], originId: prod.id, gallery: galleryRoute, category: activeCategory, storeId } }, '', categoryPathFor(category));
  };

  const handleLaunchDecor = (prod: any, chooseMore = false) => {
    if (chooseMore) { beginProductSelection(prod, 'decor'); return; }
    setGalleryRoute(false);
    setStoreId(null);
    setShowCart(false);
    setActiveModalProduct(null);
    setPremadeSelectedRugs([prod]);
    setPremadeDecorStep('select-decor');
    setActiveCategory('premade-decor');
    window.history.pushState({ npvNavigation: true, npvStep: 'select-decor', category: 'premade-decor' }, '', '/dotgallery/studio/room');
  };

  const handleLaunchDecorBatch = (prods: any[]) => {
    const selected = (Array.isArray(prods) ? prods : [prods]).filter(Boolean).slice(0, 5);
    if (selected.length === 0) return;
    setGalleryRoute(false);
    setStoreId(null);
    setShowCart(false);
    setActiveModalProduct(null);
    setPremadeSelectedRugs(selected);
    setPremadeDecorStep('select-decor');
    setActiveCategory('premade-decor');
    window.history.pushState({ npvNavigation: true, npvStep: 'select-decor', category: 'premade-decor' }, '', '/dotgallery/studio/room');
  };

  const handleLaunchAtelier = (prod: any, chooseMore = false) => {
    if (chooseMore) { beginProductSelection(prod, 'compare'); return; }
    setGalleryRoute(false);
    setStoreId(null);
    setShowCart(false);
    setActiveModalProduct(null);
    setPreselectedRugs([{ ...prod, nameFa: prod.nameFa || prod.titleFa, nameEn: prod.nameEn || prod.titleEn, customTextureUrl: prod.customTextureUrl || prod.imageUrl }]);
    setSelectedProductId(prod.id);
    setFinalTestStep('sim');
    setActiveCategory('final-selection-test');
    window.history.pushState({ npvNavigation: true, npvStep: 'sim', category: 'final-selection-test' }, '', '/dotgallery/studio/compare');
  };

  const handleLaunchAtelierBatch = (prods: any[]) => {
    const selected = (Array.isArray(prods) ? prods : [prods]).filter(Boolean).slice(0, 5);
    if (selected.length === 0) return;
    const normalized = selected.map((item) => ({
      ...item,
      nameFa: item.nameFa || item.titleFa,
      nameEn: item.nameEn || item.titleEn,
      customTextureUrl: item.customTextureUrl || item.imageUrl,
    }));
    setGalleryRoute(false);
    setStoreId(null);
    setShowCart(false);
    setActiveModalProduct(null);
    setPreselectedRugs(normalized);
    setSelectedProductId(normalized[0].id);
    setFinalTestStep('sim');
    setActiveCategory('final-selection-test');
    window.history.pushState({ npvNavigation: true, npvStep: 'sim', category: 'final-selection-test' }, '', '/dotgallery/studio/compare');
  };

  const handleLaunch3DSim = (prod: any) => {
    openInPlaceAr(prod, 'ar');
  };

  const openStorefront = (sellerName: string) => {
    const seller = allUserProfiles.find(profile => profile.role === 'seller' && (profile.uid === sellerName || profile.displayName === sellerName || profile.displayNameEn === sellerName));
    if (!seller) return;
    if (brandFilter) clearBrandFilter();
    window.history.pushState({ npvNavigation: true, storeId: seller.uid }, '', storePath(seller, allUserProfiles));
    setGalleryRoute(false);
    setShowCart(false);
    setActiveModalProduct(null);
    setStoreId(seller.uid);
    setActiveCategory(null);
    setShowSim(false);
  };

  const openCartPage = () => {
    if (brandFilter) clearBrandFilter();
    if (typeof window !== 'undefined') {
      window.history.pushState({ npvNavigation: true }, '', '/cart');
    }
    setShowCart(true);
    setGalleryRoute(false);
    setStoreId(null);
    setActiveCategory(null);
    setShowSim(false);
    setActiveModalProduct(null);
  };

  const leaveCartToStore = () => {
    if (window.history.state?.npvNavigation) {
      window.history.back();
    } else {
      window.history.pushState({ npvNavigation: true }, '', '/');
      setShowCart(false);
      setStoreId(null);
      setActiveCategory(null);
      setShowSim(false);
      setGalleryRoute(true);
    }
  };

  const handleViewSellerBoutique = openStorefront;
  const goBackToStore = () => {
    if (window.history.state?.npvNavigation) window.history.back();
    else {
      window.history.replaceState({}, '', '/');
      setStoreId(null);
      setActiveCategory(null);
      setShowCart(false);
      setShowSim(false);
      setGalleryRoute(true);
    }
  };

  const accountPanel = showAccount && user && <Suspense fallback={<div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1C1B18] text-[#F7F4EE]">در حال آماده‌سازی پنل...</div>}>
    <DashboardPanels
      accountMode
      language={language}
      theme={theme}
      onClose={() => setShowAccount(false)}
      onOpenStore={openStorefront}
      onOpenProduct={(prod) => {
        setShowAccount(false);
        openProductDetails(prod);
      }}
      onLaunchSim={(category, presetId) => {
        setShowAccount(false);
        setGalleryRoute(false);
        setShowCart(false);
        setStoreId(null);
        setActiveCategory(category);
        setShowSim(false);
        window.history.pushState({ npvNavigation: true }, '', categoryPathFor(category));
        localStorage.setItem('npv_active_preset_id', presetId);
      }}
    />
  </Suspense>;

  const inPlaceArOverlay = inPlaceAr ? (
    <Suspense fallback={null}>
      <InPlaceARModal
        isOpen={true}
        onClose={() => setInPlaceAr(null)}
        product={inPlaceAr.product}
        initialMode={inPlaceAr.mode}
        language={language}
        setLanguage={setLanguage}
        theme={theme}
        setTheme={setTheme}
        onOpenDetails={activeModalProduct ? undefined : openProductDetails}
      />
    </Suspense>
  ) : null;

  const desktopQrOverlay = desktopQrProduct ? (
    <Suspense fallback={null}>
      <ARQrModal
        isOpen={true}
        onClose={() => setDesktopQrProduct(null)}
        title={resolveProductTitle(desktopQrProduct, language)}
        sellerName={desktopQrProduct.sellerName}
        imageUrl={desktopQrProduct.imageUrl}
        qrUrl={buildArtworkQrUrl(
          typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
          productPath(desktopQrProduct, allUserProfiles, allProducts),
          true
        )}
        language={language}
      />
    </Suspense>
  ) : null;

  if (galleryRoute) {
    return <>
      <SEO
        language={language}
        entityKey={activeProduct ? `product:${activeProduct.id}` : isArtistsPath(typeof window !== 'undefined' ? window.location.pathname : '/') ? 'path:/dotgallery/artists' : 'homepage'}
        title={
          activeProduct
            ? undefined
            : isArtistsPath(typeof window !== 'undefined' ? window.location.pathname : '/')
            ? language === 'fa'
              ? 'هنرمندان و نگارخانه‌ها | گالری هنر dotVisionX'
              : 'Gallery Artists & Studios | dotVisionX'
            : undefined
        }
        description={
          activeProduct
            ? undefined
            : isArtistsPath(typeof window !== 'undefined' ? window.location.pathname : '/')
            ? language === 'fa'
              ? 'معرفی هنرمندان معاصر، نگارخانه‌ها و کلکسیون‌های آثار هنری تاییدشده در dotVisionX.'
              : 'Meet partner artists and curated art studios featured on dotVisionX.'
            : undefined
        }
        product={activeProduct}
        categoryDef={activeProductCategoryDef}
        price={activeSeoSourceProduct?.price ?? null}
        priceInquiryOnly={Boolean(activeProductCategoryDef?.priceInquiryOnly)}
        stockStatus={activeSeoSourceProduct?.stockStatus}
        sellerName={activeSeoSourceProduct?.sellerName}
        ratingStats={activeProductRatingStats}
      />
      <ErrorBoundary language={language}>
        <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">{language === 'fa' ? 'در حال بارگذاری گالری...' : 'Loading gallery...'}</div>}>
          <ArtGallery language={language} products={publicProducts} loading={loading} artistsPage={isArtistsPath(window.location.pathname)} onHome={() => navigateToPath('/')} onArtists={() => navigateToPath('/dotgallery/artists')} onArtist={artistId => { setGalleryRoute(false); openStorefront(artistId); }} onPreview={prod => openInPlaceAr(prod, 'ar')} onProduct={openProductDetails} onAccount={() => user ? setShowAccount(true) : openAuthModal()} onCart={() => { setGalleryRoute(false); openCartPage(); }} onSelectCategory={category => navigateToPath(categoryPathFor(category))} onOpenStudio={() => navigateToPath('/dotgallery/studio/exhibition')} />
        </Suspense>
      </ErrorBoundary>
      {activeModalProduct && <Suspense fallback={null}><ProductDetailsPage isOpen={true} onClose={closeProductDetails} product={activeModalProduct} onSelectProduct={setActiveModalProduct} language={language} theme={theme} onLaunchAR={handleLaunchAR} onLaunchDecor={(product, more) => { setGalleryRoute(false); handleLaunchDecor(product, more); }} onLaunchAtelier={(product, more) => { setGalleryRoute(false); handleLaunchAtelier(product, more); }} onLaunch3DSim={handleLaunch3DSim} onViewSellerBoutique={value => { setGalleryRoute(false); handleViewSellerBoutique(value); }} onOpenCart={() => { setGalleryRoute(false); openCartPage(); }} /></Suspense>}
      {inPlaceArOverlay}
      {desktopQrOverlay}
      {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}{accountPanel}
      <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
    </>;
  }

  if (notFoundReason) {
    return (
      <>
        <ErrorBoundary language={language}>
          <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">در حال بارگذاری...</div>}>
            <NotFoundPage language={language} reason={notFoundReason} onNavigate={navigateToPath} />
          </Suspense>
        </ErrorBoundary>
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </>
    );
  }

  if (staticPage) {
    return (
      <>
        <ErrorBoundary language={language}>
          <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">در حال بارگذاری...</div>}>
            {staticPage === 'about' ? (
              <AboutPage language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
            ) : staticPage === 'contact' ? (
              <ContactPage language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
            ) : staticPage === 'terms' || staticPage === 'privacy' || staticPage === 'return-policy' ? (
              <LegalPage page={staticPage} language={language} onNavigate={navigateToPath} onOpenCart={openCartPage} />
            ) : (
              <BlogPage language={language} articleSlug={blogArticleSlug} onNavigate={navigateToPath} onOpenCart={openCartPage} />
            )}
          </Suspense>
        </ErrorBoundary>
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </>
    );
  }

  if (showCart) {
    return (
      <div className={`min-h-screen ${bgClass} ${theme === 'dark' ? 'dark' : ''}`}>
        <SEO category="cart" language={language} noIndex={true} />
        <ErrorBoundary language={language}>
          <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">در حال آماده‌سازی سبد انتخاب آثار...</div>}>
            <CartPage
              language={language}
              onBack={leaveCartToStore}
              onOpenProduct={openProductDetails}
              onLaunch3DSim={(prod) => handleLaunch3DSim(prod)}
              onLaunchAtelier={(prods) => {
                setShowCart(false);
                handleLaunchAtelierBatch(prods);
              }}
              onLaunchDecor={(prods) => {
                setShowCart(false);
                handleLaunchDecorBatch(prods);
              }}
              onOpenStore={openStorefront}
              onContinueShopping={leaveCartToStore}
            />
          </Suspense>
        </ErrorBoundary>
        {activeModalProduct && (
          <Suspense fallback={null}>
            <ProductDetailsPage
              isOpen={true}
              onClose={closeProductDetails}
              product={activeModalProduct} onSelectProduct={setActiveModalProduct}
              language={language}
              theme={theme}
              onLaunchAR={handleLaunchAR}
              onLaunchDecor={handleLaunchDecor}
              onLaunchAtelier={handleLaunchAtelier}
              onLaunch3DSim={handleLaunch3DSim}
              onViewSellerBoutique={handleViewSellerBoutique}
              onOpenCart={openCartPage}
            />
          </Suspense>
        )}
        {inPlaceArOverlay}
        {desktopQrOverlay}
        {isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}
        {accountPanel}
        <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
      </div>
    );
  }

  if (storeId) {
    const storefront = allUserProfiles.find(profile => profile.uid === storeId && profile.role === 'seller' && !profile.isSuspended);
    const filteredStoreProducts = publicProducts.filter(
      product =>
        product.sellerId === storefront?.uid &&
        (!storeCategorySlug || getEffectiveProductCategorySlug(product, categories) === storeCategorySlug)
    );
    return <>
      {storefront && (
        <SEO
          language={language}
          entityKey={activeProduct ? `product:${activeProduct.id}` : `store:${storefront.uid}`}
          title={
            activeProduct
              ? undefined
              : language === 'fa'
              ? `${storefront.displayName} | گالری هنر dotVisionX`
              : `${storefront.displayNameEn || storefront.displayName} | dotVisionX`
          }
          description={
            activeProduct
              ? undefined
              : storefront.companyDescription || storefront.companySlogan || undefined
          }
          image={activeProduct ? undefined : storefront.companyLogo}
          product={activeProduct}
          categoryDef={activeProductCategoryDef}
          price={activeSeoSourceProduct?.price ?? null}
          priceInquiryOnly={Boolean(activeProductCategoryDef?.priceInquiryOnly)}
          stockStatus={activeSeoSourceProduct?.stockStatus}
          sellerName={activeSeoSourceProduct?.sellerName || storefront.displayName}
          ratingStats={activeProductRatingStats}
        />
      )}
      <ErrorBoundary language={language}><Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">در حال آماده‌سازی صفحه هنرمند...</div>}>
      {loading ? (
        <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] p-8 text-[#1C1B18]">
          <div className="flex items-center gap-3 text-sm text-[#6E675F]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#9C7A54] border-t-transparent" />
            <span>در حال آماده‌سازی اطلاعات هنرمند...</span>
          </div>
        </main>
      ) : storefront ? (
        <div key={storefront.uid}><ArtistProfile language={language} artist={storefront} products={filteredStoreProducts} onHome={() => navigateToPath('/')} onArtists={() => navigateToPath('/dotgallery/artists')} onProduct={openProductDetails} onPreview={prod => openInPlaceAr(prod, 'ar')} onAccount={() => user ? setShowAccount(true) : openAuthModal()} onCart={openCartPage} /></div>
      ) : (
        <NotFoundPage language={language} reason="store" onNavigate={navigateToPath} />
      )}
    </Suspense></ErrorBoundary>{activeModalProduct && <Suspense fallback={null}><ProductDetailsPage isOpen={true} onClose={closeProductDetails} product={activeModalProduct} onSelectProduct={setActiveModalProduct} language={language} theme={theme} onLaunchAR={handleLaunchAR} onLaunchDecor={handleLaunchDecor} onLaunchAtelier={handleLaunchAtelier} onLaunch3DSim={handleLaunch3DSim} onViewSellerBoutique={handleViewSellerBoutique} onOpenCart={openCartPage} /></Suspense>}{inPlaceArOverlay}{desktopQrOverlay}{isAuthModalOpen && <Suspense fallback={null}><AuthPortal onClose={closeAuthModal} language={language} noticeMessage={authModalNotice} /></Suspense>}{accountPanel}<Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense></>;
  }

  return (
    <div ref={studioScrollRef} className={`fixed inset-0 w-screen h-screen ${language === 'fa' ? 'lang-fa' : 'lang-en'} ${(activeCategory === null || activeCategory === 'final-selection-test' || !showSim) ? 'overflow-y-auto' : 'overflow-hidden'} ${bgClass} ${theme === 'dark' ? 'dark' : ''} select-none transition-colors duration-300`}>
      {/* Dynamic Meta Tags Manager */}
      <SEO 
        category={activeCategory} 
        categoryDef={activeProduct ? activeProductCategoryDef : (activeCategory ? resolveCategoryDef(activeCategory, categories) : null)}
        product={activeProduct}
        price={activeSeoSourceProduct?.price ?? null}
        priceInquiryOnly={Boolean((activeProduct ? activeProductCategoryDef : (activeCategory ? resolveCategoryDef(activeCategory, categories) : null))?.priceInquiryOnly)}
        stockStatus={activeSeoSourceProduct?.stockStatus}
        sellerName={activeSeoSourceProduct?.sellerName}
        ratingStats={activeProductRatingStats}
        entityKey={activeProduct ? `product:${activeProduct.id}` : activeCategory ? `category:${activeCategory}` : 'homepage'}
        language={language} 
      />

      {/* Floating Embed Code Button for Admin & Sellers */}
      {(isAdmin || isSeller) && !showSim && !showAccount && !isAuthModalOpen && !activeModalProduct && (
        <button
          type="button"
          onClick={() => setIsIframeModalOpen(true)}
          title={language === 'fa' ? 'دریافت کد آی‌فریم برای قرار دادن در وب‌سایت (iFrame Embed)' : 'Get iFrame Embed Code'}
          className="fixed top-[76px] end-3 md:top-auto md:bottom-6 md:end-6 z-30 flex items-center gap-2 px-3 py-2 rounded-full bg-[#2B2623]/95 hover:bg-[#171412] border border-[#9C7A54]/40 text-[#EFE5D8] text-xs shadow-lg backdrop-blur-md transition-all hover:scale-105 cursor-pointer"
        >
          <Code className="w-3.5 h-3.5 text-[#9C7A54]" />
          <span className="font-semibold hidden sm:inline">{language === 'fa' ? 'کد Embed آی‌فریم' : 'iFrame Code'}</span>
        </button>
      )}

      {/* iFrame Embed Modal */}
      {isIframeModalOpen && (
        <Suspense fallback={null}>
          <IframeEmbedModal
            isOpen={true}
            onClose={() => setIsIframeModalOpen(false)}
            language={language}
          />
        </Suspense>
      )}
      <ErrorBoundary language={language}>
      <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-sm text-[#6E675F]">{language === 'fa' ? 'در حال آماده‌سازی...' : 'Loading...'}</div>}>
      {activeCategory === null ? (
        <ArtGallery
          language={language}
          products={publicProducts}
          loading={loading}
          artistsPage={false}
          onHome={() => navigateToPath('/')}
          onArtists={() => navigateToPath('/dotgallery/artists')}
          onArtist={openStorefront}
          onPreview={prod => openInPlaceAr(prod, 'ar')}
          onProduct={openProductDetails}
          onAccount={() => user ? setShowAccount(true) : openAuthModal()}
          onCart={openCartPage}
          onSelectCategory={category => navigateToPath(categoryPathFor(category))}
          onOpenStudio={() => navigateToPath('/dotgallery/studio/exhibition')}
        />
      ) : activeCategory === 'premade-decor' ? (
        premadeDecorStep === 'select-rugs' ? (
          <Select5RugsStep
            initialSelectedRugs={premadeSelectedRugs}
            onBack={goBackToStore}
            onProceedToDecor={(selectedRugs) => {
              setPremadeSelectedRugs(selectedRugs);
              window.history.pushState({ npvNavigation: true, npvStep: 'select-decor' }, '', '?step=select-decor');
              setPremadeDecorStep('select-decor');
            }}
            language={language}
            theme={theme}
          />
        ) : premadeDecorStep === 'select-decor' ? (
          <SelectDecorSceneStep
            onBack={() => window.history.state?.npvStep ? window.history.back() : setPremadeDecorStep('select-rugs')}
            onSelectScene={(scene) => {
              setPremadeDecorScene(scene);
              window.history.pushState({ npvNavigation: true, npvStep: 'viewer' }, '', '?step=viewer');
              setPremadeDecorStep('viewer');
            }}
            language={language}
            theme={theme}
            selectedRugsCount={premadeSelectedRugs.length}
          />
        ) : (
          <PremadeDecorViewer
            scene={premadeDecorScene}
            selectedRugs={premadeSelectedRugs}
            onBack={() => window.history.state?.npvStep ? window.history.back() : setPremadeDecorStep('select-decor')}
            language={language}
            theme={theme}
          />
        )
      ) : activeCategory === 'final-selection-test' ? (
        finalTestStep === 'gallery' ? (
          <CompanyProductsScreen
            initialSelectedItems={preselectedRugs}
            onBackHome={goBackToStore}
            onProceedTo3DSim={(selected) => {
              setPreselectedRugs(selected);
              window.history.pushState({ npvNavigation: true, npvStep: 'sim' }, '', '?step=sim');
              setFinalTestStep('sim');
            }}
            language={language}
            setLanguage={setLanguage}
            theme={theme}
            setTheme={setTheme}
          />
        ) : (
          <FinalSelectionTest
            onBack={(selected) => { setPreselectedRugs(selected); if (window.history.state?.npvStep) window.history.back(); else setFinalTestStep('gallery'); }}
            language={language}
            setLanguage={setLanguage}
            theme={theme}
            setTheme={setTheme}
            initialProductId={selectedProductId}
            initialSelectedRugs={preselectedRugs}
          />
        )
      ) : !showSim ? (
        <ProductSelectScreen
          onOpenAccount={() => setShowAccount(true)}
          onOpenCart={openCartPage}
          category={activeCategory}
          selection={selectionMode ? {
            products: selectionProducts,
            onToggle: product => setSelectionProducts(current => { const next = current.some(item => item.id === product.id) ? current.filter(item => item.id !== product.id) : current.length < 5 ? [...current, product] : current; if (window.history.state?.npvSelection) window.history.replaceState({ ...window.history.state, npvSelection: { ...window.history.state.npvSelection, ids: next.map(item => item.id) } }, ''); return next; }),
            onFinish: () => {
              if (selectionMode === 'decor') {
                setPremadeSelectedRugs(selectionProducts);
                setPremadeDecorStep('select-decor');
                setActiveCategory('premade-decor');
                window.history.pushState({ npvNavigation: true, npvStep: 'select-decor' }, '', '/dotgallery/studio/room');
              } else {
                setPreselectedRugs(selectionProducts.map(item => ({ ...item, nameFa: item.nameFa || item.titleFa, nameEn: item.nameEn || item.titleEn, customTextureUrl: item.customTextureUrl || item.imageUrl })));
                setSelectedProductId(selectionProducts[0]?.id || '');
                setFinalTestStep('sim');
                setActiveCategory('final-selection-test');
                window.history.pushState({ npvNavigation: true, npvStep: 'sim' }, '', '/dotgallery/studio/compare');
              }
              setSelectionMode(null);
            }
          } : undefined}
          onBack={() => {
            if (selectionMode && selectionOrigin) {
              setSelectionMode(null);
              if (window.history.state?.npvSelection) {
                window.history.back();
              } else {
                setGalleryRoute(selectionOrigin.gallery);
                setStoreId(selectionOrigin.storeId);
                setActiveCategory(selectionOrigin.category);
                setActiveModalProduct(selectionOrigin.product);
                window.history.replaceState({ npvProductPage: true, npvOrigin: selectionOrigin }, '', productPath(selectionOrigin.product, allUserProfiles, allProducts));
              }
              return;
            }
            if (activeCategory === 'rug-expo') {
              goBackToStore();
              return;
            }
            goBackToStore();
          }}
          onSelectCategory={(cat) => handleSelectCategory(cat, true)}
          onOpenProductModal={openProductDetails}
          onOpenDirectAR={(prod) => openInPlaceAr(prod, 'ar')}
          onLaunchSim={(productId, width, height, expoId) => {
            setSelectedProductId(productId);
            setCustomWidth(width);
            setCustomHeight(height);
            setSelectedExpoId(expoId || '');
            window.history.pushState({ npvNavigation: true, npvSim: true, productId }, '', `${categoryPathFor(activeCategory || 'rug')}?view=sim`);
            setShowSim(true);
          }}
          language={language}
          theme={theme}
        />
      ) : (() => {
        const handleExitSim = () => {
          if (window.history.state?.npvSim) {
            window.history.back();
          } else {
            setShowSim(false);
            window.history.replaceState({ ...window.history.state, npvSim: false }, '', categoryPathFor(activeCategory || 'rug'));
          }
        };
        if (activeCategory === 'rug-expo') {
          return (
            <RugExpoViewer
              onBack={handleExitSim}
              language={language}
              setLanguage={setLanguage}
              theme={theme}
              setTheme={setTheme}
              initialExpoId={selectedExpoId}
            />
          );
        }
        const simPool = allProducts.length > 0 ? allProducts : products;
        const simProduct = simPool.find((item: any) => item.id === selectedProductId) || null;
        const simConfig = resolveProductArConfig(simProduct, categories, activeCategory);
        const simInitialMaterials =
          simConfig.presetKey === 'table-rug'
            ? TABLO_RUG_MATERIALS
            : simConfig.presetKey === 'sculpture'
            ? SCULPTURE_MATERIALS
            : RUG_MATERIALS;
        return (
          <ARCamera
            category={simConfig.presetKey}
            initialMaterials={simInitialMaterials}
            defaultPlacementMode={simConfig.placementMode}
            defaultPattern="single"
            defaultGlossiness={simConfig.defaultGlossiness}
            defaultMetallic={simConfig.defaultMetallic}
            isRepeating={false}
            onBackToMenu={handleExitSim}
            language={language}
            setLanguage={setLanguage}
            theme={theme}
            setTheme={setTheme}
            defaultWidth={customWidth || simConfig.defaultWidthCm}
            defaultHeight={customHeight || simConfig.defaultHeightCm}
            initialProductId={selectedProductId}
          />
        );
      })()}
      </Suspense>
      </ErrorBoundary>

      {/* Product Details Page */}
      {activeModalProduct && (
        <Suspense fallback={null}>
          <ProductDetailsPage
            isOpen={true}
            onClose={closeProductDetails}
            product={activeModalProduct} onSelectProduct={setActiveModalProduct}
            language={language}
            theme={theme}
            onLaunchAR={handleLaunchAR}
            onLaunchDecor={handleLaunchDecor}
            onLaunchAtelier={handleLaunchAtelier}
            onLaunch3DSim={handleLaunch3DSim}
            onViewSellerBoutique={handleViewSellerBoutique}
            onOpenCart={openCartPage}
          />
        </Suspense>
      )}

      {inPlaceArOverlay}
      {desktopQrOverlay}

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthPortal
            onClose={closeAuthModal}
            language={language}
            noticeMessage={authModalNotice}
          />
        </Suspense>
      )}
      {accountPanel}
      <Suspense fallback={null}><FloatingChatWidget language={language} /></Suspense>
    </div>
  );
}
