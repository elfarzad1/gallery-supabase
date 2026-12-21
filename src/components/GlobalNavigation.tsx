import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  FileText,
  Globe,
  Grid2X2,
  Heart,
  Home,
  Images,
  Info,
  Landmark,
  Layers3,
  Lock,
  Menu,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { CategoryDefinition } from '../types/database';
import { productPath, storePath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import {
  shouldHideDockMenuButton,
  subscribeMobileDockAction,
  subscribeProductStickyCta,
  type MobileDockAction,
  type ProductStickyCta,
} from '../utils/mobileBottomDock';
import { resolveLanguageFromLocation, shouldHideGlobalDock } from '../utils/navigationState';
import { SUPPORTED_LANGUAGES, setAppLanguage } from '../i18n';
import { INPUT_LIMITS, sanitizeSearchQuery } from '../utils/inputSanitizer';

const MAIN_LINKS = [
  { path: '/', labelFa: 'صفحه نخست گالری', labelEn: 'Gallery Home', icon: Home },
  { path: '/dotgallery/artists', labelFa: 'هنرمندان و نگارخانه‌ها', labelEn: 'Artists & Galleries', icon: Sparkles },
];

const EXPERIENCE_LINKS = [
  { path: '/dotgallery/studio/compare', legacyPath: '/final-selection-test', labelFa: 'مقایسه آثار در فضا', labelEn: 'Compare in Space', icon: Layers3 },
  { path: '/dotgallery/exhibitions', legacyPath: '/exhibitions', labelFa: 'نمایشگاه‌های زمان‌بندی‌شده', labelEn: 'Scheduled Exhibitions', icon: Landmark },
];

const INFO_LINKS = [
  { path: '/about', labelFa: 'درباره گالری', labelEn: 'About Gallery', icon: Info },
  { path: '/contact', labelFa: 'تماس با ما', labelEn: 'Contact', icon: Phone },
  { path: '/blog', labelFa: 'مجله هنر', labelEn: 'Art Journal', icon: BookOpen },
  { path: '/terms', labelFa: 'قوانین و مقررات', labelEn: 'Terms', icon: FileText },
  { path: '/privacy', labelFa: 'حریم خصوصی', labelEn: 'Privacy', icon: Lock },
  { path: '/return-policy', labelFa: 'شرایط مرجوعی', labelEn: 'Returns', icon: RotateCcw },
];

function getCurrentRouteLabel(
  pathname: string,
  categories: CategoryDefinition[],
  isFa: boolean
): string {
  if (pathname === '/about' || pathname === '/about/') return isFa ? 'درباره گالری' : 'About';
  if (pathname === '/contact' || pathname === '/contact/') return isFa ? 'تماس با ما' : 'Contact';
  if (pathname === '/terms' || pathname === '/terms/') return isFa ? 'قوانین و مقررات' : 'Terms';
  if (pathname === '/privacy' || pathname === '/privacy/') return isFa ? 'حریم خصوصی' : 'Privacy';
  if (pathname === '/return-policy' || pathname === '/return-policy/') return isFa ? 'شرایط مرجوعی و لغو' : 'Return Policy';
  if (pathname === '/blog' || pathname === '/blog/' || pathname.startsWith('/blog/')) return isFa ? 'مجله هنر' : 'Art Journal';
  if (pathname === '/artists' || pathname === '/artists/' || pathname === '/dotgallery/artists' || pathname === '/dotgallery/artists/') return isFa ? 'هنرمندان و نگارخانه‌ها' : 'Artists';
  if (pathname === '/' || pathname === '/dotgallery' || pathname === '/dotgallery/' || pathname === '/decor' || pathname === '/decor/') return isFa ? 'گالری هنر' : 'Gallery';
  if (pathname.startsWith('/cart')) return isFa ? 'سبد انتخاب آثار' : 'Selection Basket';
  if (pathname.startsWith('/dotgallery/exhibitions') || pathname === '/exhibitions' || pathname === '/exhibitions/') return isFa ? 'نمایشگاه‌ها' : 'Exhibitions';
  if (pathname.includes('/rug-expo') || pathname.includes('/studio/exhibition') || pathname === '/dotgallery/studio' || pathname === '/dotgallery/studio/' || pathname === '/decor/studio') return isFa ? 'تالار سه‌بعدی' : '3D Showroom';
  if (pathname.includes('/final-selection-test') || pathname.includes('/studio/compare')) return isFa ? 'مقایسه آثار در فضا' : 'Compare Suite';
  const matchedCategory = categories.find(
    (c) =>
      pathname === `/dotgallery/dotvisionx/${c.slug}` ||
      pathname === `/decor/dotvisionx/${c.slug}` ||
      pathname === `/dotgallery/npv/${c.slug}` ||
      pathname === `/decor/npv/${c.slug}` ||
      pathname.endsWith(`/${c.slug}`) ||
      pathname.includes(`/${c.slug}/`)
  );
  if (matchedCategory) return isFa ? matchedCategory.nameFa : matchedCategory.nameEn || matchedCategory.nameFa;
  if (pathname.includes('/table-rug')) return isFa ? 'آثار کلکسیونی و قابی' : 'Wall Art';
  if (pathname.includes('/sculpture')) return isFa ? 'مجسمه و آثار حجمی' : '3D Sculpture';
  if (pathname.includes('/rug')) return isFa ? 'آثار دکوراتیو کف' : 'Floor Art';
  if (pathname.startsWith('/store/') || pathname.startsWith('/dotgallery/') || pathname.startsWith('/decor/')) return isFa ? 'آتلیه و اثر هنری' : 'Atelier & Art';
  return isFa ? 'دسترسی سریع' : 'Quick Nav';
}

function getRoleLabel(role: string | undefined, isFa: boolean): string {
  if (role === 'admin') return isFa ? 'کیوریتور ارشد' : 'Senior Curator';
  if (role === 'seller') return isFa ? 'هنرمند / نگارخانه' : 'Artist / Gallery';
  return isFa ? 'مجموعه‌دار' : 'Collector';
}

export default function GlobalNavigation() {
  const { allProducts, allUserProfiles, user, openAuthModal, categories, activeCategories } = useAuth();
  const { lines } = useCart();
  const {
    unreadUserChatCount,
    unreadBroadcastCount,
    unreadAdminChatCount,
    unreadSellerChatCount,
  } = useContactMessages();
  const cartCount = useMemo(
    () => lines.reduce((total, line) => total + line.quantity, 0),
    [lines]
  );

  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [search, setSearch] = useState(() =>
    typeof window !== 'undefined' ? window.location.search : ''
  );
  const [language, setLanguage] = useState<'fa' | 'en'>(() =>
    typeof window !== 'undefined'
      ? resolveLanguageFromLocation(window.location.search, document.documentElement.lang)
      : 'fa'
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'categories' | 'stores'>('categories');
  const [openGroups, setOpenGroups] = useState<{
    explore: boolean;
    studio: boolean;
    support: boolean;
  }>({
    explore: true,
    studio: true,
    support: false,
  });
  const [query, setQuery] = useState('');
  const [dockAction, setDockAction] = useState<MobileDockAction | null>(null);
  const [stickyCta, setStickyCta] = useState<ProductStickyCta | null>(null);
  const [isDockHidden, setIsDockHidden] = useState(() => {
    if (typeof window === 'undefined') return false;
    return shouldHideGlobalDock(
      window.location.pathname,
      window.location.search,
      window.history.state
    );
  });

  const toggleGroup = (key: 'explore' | 'studio' | 'support') => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => subscribeMobileDockAction(setDockAction), []);
  useEffect(() => subscribeProductStickyCta(setStickyCta), []);

  const syncLocationState = useCallback(() => {
    if (typeof window === 'undefined') return;
    const nextPath = window.location.pathname;
    const nextSearch = window.location.search;
    setPathname(nextPath);
    setSearch(nextSearch);
    setLanguage(resolveLanguageFromLocation(nextSearch, document.documentElement.lang));
    setIsDockHidden(shouldHideGlobalDock(nextPath, nextSearch, window.history.state));
  }, []);

  useEffect(() => {
    const onLangEvent = (event: Event) => {
      const detail = (event as CustomEvent<'fa' | 'en'>).detail;
      if (detail === 'fa' || detail === 'en') {
        setLanguage(detail);
      }
    };
    window.addEventListener('popstate', syncLocationState);
    window.addEventListener('npv-language-change', onLangEvent);

    const origPushState = window.history.pushState.bind(window.history);
    const origReplaceState = window.history.replaceState.bind(window.history);

    window.history.pushState = function (...args) {
      origPushState(...args);
      queueMicrotask(syncLocationState);
    };
    window.history.replaceState = function (...args) {
      origReplaceState(...args);
      queueMicrotask(syncLocationState);
    };

    return () => {
      window.removeEventListener('popstate', syncLocationState);
      window.removeEventListener('npv-language-change', onLangEvent);
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
    };
  }, [syncLocationState]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const isFa = language === 'fa';
  const NavArrow = isFa ? ArrowUpLeft : ArrowUpRight;

  const navigateTo = useCallback((path: string, e?: React.MouseEvent) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
    }
    setMenuOpen(false);
    const targetUrl = !isFa && !path.includes('lang=')
      ? `${path}${path.includes('?') ? '&' : '?'}lang=en`
      : path;
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({ npvNavigation: true }, '', targetUrl);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isFa]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingSellers = useMemo(() => {
    return allUserProfiles
      .filter(
        (p) =>
          p.role === 'seller' &&
          !p.isSuspended &&
          (!normalizedQuery ||
            [p.displayName, p.displayNameEn, p.companySlogan].some((val) =>
              val?.toLowerCase().includes(normalizedQuery)
            ))
      )
      .slice(0, normalizedQuery ? 12 : 24);
  }, [allUserProfiles, normalizedQuery]);

  const suspendedSellerIds = useMemo(
    () => new Set(allUserProfiles.filter(p => p.role === 'seller' && p.isSuspended).map(p => p.uid)),
    [allUserProfiles]
  );

  const matchingProducts = useMemo(() => {
    if (!normalizedQuery) return [];
    return allProducts
      .filter(
        (p) =>
          isProductPubliclyVisible(p, suspendedSellerIds) &&
          [p.titleFa, p.titleEn, p.sellerName, p.material, ...(p.tags || [])].some((val) =>
            val?.toLowerCase().includes(normalizedQuery)
          )
      )
      .slice(0, 6);
  }, [allProducts, normalizedQuery, suspendedSellerIds]);

  if (isDockHidden) return null;

  const routeLabel = getCurrentRouteLabel(pathname, categories, isFa);
  const chatUnreadBadge = !user
    ? 0
    : user.role === 'admin'
    ? unreadAdminChatCount
    : user.role === 'seller'
    ? unreadSellerChatCount
    : unreadUserChatCount + unreadBroadcastCount;

  const handleChatButtonClick = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای استفاده از چت و پشتیبانی آنلاین، ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in first to use live curatorial chat.'
      );
      return;
    }
    window.dispatchEvent(new Event('npv-open-chat'));
  };

  const hideMenuInDock = shouldHideDockMenuButton(dockAction, stickyCta);
  const isCompactDock = Boolean(dockAction && stickyCta);
  const isCompareActive = pathname.includes('/studio/compare') || pathname.includes('/final-selection-test');
  const isExpoActive = pathname.startsWith('/dotgallery/exhibitions') || pathname === '/exhibitions' || pathname === '/exhibitions/';
  const isCartActive = pathname.startsWith('/cart');

  const handleOpenFavorites = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای مشاهده آثار نشان‌شده و علاقه‌مندی‌ها ابتدا وارد حساب کاربری شوید.'
          : 'Please sign in to view your saved favorites.'
      );
      return;
    }
    window.dispatchEvent(new CustomEvent('npv-open-account', { detail: { tab: 'favorites' } }));
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'}>
      <div
        aria-hidden="true"
        className="hidden md:block pointer-events-none fixed inset-x-0 bottom-0 h-20 z-[44] bg-gradient-to-t from-[#F7F4EE]/90 via-[#F7F4EE]/40 to-transparent"
      />
      <nav
        aria-label={isFa ? 'نوار ناوبری پایین' : 'Bottom navigation dock'}
        className={`fixed bottom-0 inset-x-0 border-t border-[#E2DBD0] bg-[#FFFFFF]/96 backdrop-blur-md shadow-[0_-8px_28px_rgba(28,27,24,0.10)] pb-[env(safe-area-inset-bottom)] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform md:bottom-4 md:left-1/2 md:right-auto md:inset-x-auto md:-translate-x-1/2 md:w-auto md:max-w-[96vw] md:rounded-full md:border md:border-[#E2DBD0] md:pb-0 md:shadow-[0_14px_38px_rgba(28,27,24,0.16)] ${
          dockAction ? 'z-[60] md:z-[45]' : 'z-[45]'
        }`}
      >
        {isCompactDock ? (
          /* Product Page Dock: Spacious View in Space + Glowy Add to Cart / Inquiry */
          <div className="mx-auto flex max-w-4xl items-center justify-center gap-1.5 px-2 py-2 sm:gap-2.5 sm:px-3">
            {dockAction && (
              <button
                type="button"
                data-testid="dock-ar-action"
                onClick={dockAction.onClick}
                disabled={dockAction.disabled || dockAction.loading}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#2B2623] px-3 text-[11px] font-black text-[#F7F4EE] shadow-sm transition hover:bg-[#171412] active:scale-95 disabled:opacity-55 cursor-pointer ring-1 ring-[#9C7A54]/60 sm:px-4 sm:text-xs"
              >
                {dockAction.loading ? (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" />
                ) : (
                  <Camera size={14} className="shrink-0 text-[#EFE5D8]" />
                )}
                <span className="whitespace-nowrap">{dockAction.label}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleChatButtonClick}
              aria-label={isFa ? 'گفت‌وگوی آنلاین و پیام‌ها' : 'Live Chat & Messages'}
              className="relative flex h-10 shrink-0 items-center justify-center gap-1 rounded-full bg-[#EFEAE0] px-2.5 text-[11px] font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer sm:px-3 sm:text-xs"
            >
              <MessageSquare size={14} className="shrink-0 text-[#9C7A54]" />
              <span className="whitespace-nowrap">{isFa ? 'چت' : 'Chat'}</span>
              {user && chatUnreadBadge > 0 && (
                <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#9E3333] px-1 text-[10px] font-black text-white tabular-nums">
                  {chatUnreadBadge.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (user) {
                  window.dispatchEvent(new Event('npv-open-account'));
                } else {
                  openAuthModal();
                }
              }}
              className="hidden min-[410px]:flex h-10 shrink-0 items-center justify-center gap-1 rounded-full bg-[#EFEAE0] px-2.5 text-[11px] font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer sm:px-3 sm:text-xs"
            >
              <UserRound size={14} className="shrink-0 text-[#2B2623]" />
              <span className="whitespace-nowrap">
                {user ? (isFa ? 'پنل من' : 'Panel') : isFa ? 'ورود' : 'Login'}
              </span>
            </button>

            {stickyCta && (
              <button
                type="button"
                data-testid="dock-sticky-cta"
                onClick={stickyCta.onClick}
                disabled={stickyCta.disabled || stickyCta.loading}
                className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-black text-white transition active:scale-95 cursor-pointer disabled:cursor-default sm:px-4 sm:text-xs ${
                  stickyCta.sent || stickyCta.inCart
                    ? 'bg-[#2F684E] hover:bg-[#26543F] shadow-sm'
                    : 'bg-gradient-to-l from-[#9C7A54] via-[#B28C62] to-[#7D5F3E] hover:brightness-105 npv-glow-cta ring-1 ring-[#EFE5D8]/60'
                }`}
              >
                {stickyCta.loading ? (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" />
                ) : stickyCta.sent || stickyCta.inCart ? (
                  <Check size={14} className="shrink-0" aria-hidden="true" />
                ) : stickyCta.mode === 'inquiry' ? (
                  <MessageSquare size={14} className="shrink-0" aria-hidden="true" />
                ) : (
                  <ShoppingBag size={14} className="shrink-0" aria-hidden="true" />
                )}
                <span className="whitespace-nowrap">{stickyCta.label}</span>
              </button>
            )}
          </div>
        ) : (
          /* Standard Dock: Bold Display Modes, Compare, Favorites, Cart, Menu & Account */
          <div className={`mx-auto grid ${hideMenuInDock ? 'grid-cols-5' : 'grid-cols-6'} items-center gap-0.5 px-1.5 py-1.5 md:flex md:items-center md:justify-center md:gap-1.5 md:px-2.5 md:py-2`}>
            {/* Menu */}
            {!hideMenuInDock && (
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-label={isFa ? 'باز کردن منوی بخش‌های گالری و هنرمندان' : 'Open gallery navigation menu'}
                className="flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 rounded-xl md:rounded-full bg-[#2B2623] md:px-3.5 text-[10px] md:text-xs font-black text-[#F7F4EE] shadow-xs transition hover:bg-[#171412] active:scale-95 cursor-pointer"
              >
                <Menu size={16} className="shrink-0" />
                <span className="whitespace-nowrap">{isFa ? 'منو' : 'Menu'}</span>
              </button>
            )}

            {/* Compare Suite (boldly highlighted so visitors discover it!) */}
            <a
              href="/dotgallery/studio/compare"
              onClick={(e) => navigateTo('/dotgallery/studio/compare', e)}
              data-testid="dock-compare-btn"
              className={`flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 rounded-xl md:rounded-full md:px-3.5 text-[10px] md:text-xs font-black transition active:scale-95 cursor-pointer ${
                isCompareActive
                  ? 'bg-[#9C7A54] text-white shadow-sm'
                  : 'bg-[#EFE5D8] text-[#2B2623] ring-1 ring-[#9C7A54]/35 hover:bg-[#E5D6C3]'
              }`}
            >
              <Layers3 size={16} className={`shrink-0 ${isCompareActive ? 'text-white' : 'text-[#7D5F3E]'}`} />
              <span className="whitespace-nowrap">{isFa ? 'مقایسه' : 'Compare'}</span>
            </a>

            {/* Exhibitions — Prominently highlighted on BOTH mobile and desktop */}
            <a
              href="/dotgallery/exhibitions"
              onClick={(e) => navigateTo('/dotgallery/exhibitions', e)}
              data-testid="dock-exhibitions-btn"
              className={`relative flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 shrink-0 rounded-xl md:rounded-full md:px-4 text-[10px] md:text-xs font-black transition active:scale-95 cursor-pointer ${
                isExpoActive
                  ? 'bg-[#7D5F3E] text-white shadow-md ring-2 ring-[#9C7A54]/50'
                  : 'bg-[#9C7A54] text-white shadow-sm ring-1 ring-[#7D5F3E]/40 hover:bg-[#7D5F3E]'
              }`}
            >
              <Landmark size={16} className="shrink-0 text-white" />
              <span className="whitespace-nowrap">{isFa ? 'نمایشگاه' : 'Exhibits'}</span>
            </a>

            {/* Favorites */}
            <button
              type="button"
              onClick={handleOpenFavorites}
              data-testid="dock-favorites-btn"
              aria-label={isFa ? 'علاقه‌مندی‌های من' : 'My favorites'}
              className="flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 rounded-xl md:rounded-full bg-[#FAF8F4] md:bg-[#EFEAE0] md:px-3.5 text-[10px] md:text-xs font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer"
            >
              <Heart size={16} className="shrink-0 text-[#9C7A54]" />
              <span className="whitespace-nowrap">{isFa ? 'علاقه' : 'Favs'}</span>
            </button>

            {/* Cart */}
            <a
              href="/cart"
              onClick={(e) => navigateTo('/cart', e)}
              data-testid="dock-cart-btn"
              aria-label={isFa ? 'سبد خرید و انتخاب آثار' : 'Cart'}
              className={`relative flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 rounded-xl md:rounded-full md:px-3.5 text-[10px] md:text-xs font-black transition active:scale-95 cursor-pointer ${
                isCartActive
                  ? 'bg-[#2B2623] text-[#F7F4EE]'
                  : 'bg-[#FAF8F4] md:bg-[#EFEAE0] text-[#1C1B18] hover:bg-[#E2DBD0]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <ShoppingBag size={16} className={`shrink-0 ${isCartActive ? 'text-[#EFE5D8]' : 'text-[#2B2623]'}`} />
                {user && cartCount > 0 && (
                  <span className="absolute -top-1.5 -end-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#9C7A54] px-1 text-[9px] font-black text-white tabular-nums md:hidden">
                    {cartCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{isFa ? 'سبد' : 'Cart'}</span>
              {user && cartCount > 0 && (
                <span className="hidden md:flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9C7A54] px-1.5 text-[10px] font-black text-white tabular-nums">
                  {cartCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              )}
            </a>

            {/* Chat (Desktop dock button; mobile opens cleanly from menu/header/floating chat icon) */}
            <button
              type="button"
              onClick={handleChatButtonClick}
              aria-label={isFa ? 'گفت‌وگوی آنلاین و پیام‌ها' : 'Live Chat & Messages'}
              className="hidden md:flex relative h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#EFEAE0] px-3.5 text-xs font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer"
            >
              <MessageSquare size={15} className="shrink-0 text-[#9C7A54]" />
              <span className="whitespace-nowrap">{isFa ? 'چت' : 'Chat'}</span>
              {user && chatUnreadBadge > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9E3333] px-1.5 text-[10px] font-black text-white tabular-nums">
                  {chatUnreadBadge.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              )}
            </button>

            {/* Account */}
            <button
              type="button"
              onClick={() => {
                if (user) {
                  window.dispatchEvent(new Event('npv-open-account'));
                } else {
                  openAuthModal();
                }
              }}
              className="flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-12 md:h-10 rounded-xl md:rounded-full bg-[#FAF8F4] md:bg-[#EFEAE0] md:px-3.5 text-[10px] md:text-xs font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer"
            >
              <UserRound size={16} className="shrink-0 text-[#2B2623]" />
              <span className="whitespace-nowrap">
                {user ? (isFa ? 'پنل من' : 'Panel') : isFa ? 'ورود' : 'Login'}
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* Animated Viewport Slide-Out Side Menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="global-nav-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[95] bg-[#181614]/55 backdrop-blur-[2px]"
            onClick={() => setMenuOpen(false)}
          >
            <motion.aside
              key="global-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={isFa ? 'منوی گالری، آثار و هنرمندان' : 'Gallery, artworks, and artists menu'}
              initial={{ x: isFa ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isFa ? '100%' : '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className={`fixed inset-y-0 flex h-[100dvh] w-[min(92vw,420px)] flex-col overflow-hidden bg-[#F7F4EE] text-[#1C1B18] shadow-2xl border-[#E2DBD0] ${
                isFa ? 'right-0 border-l' : 'left-0 border-r'
              }`}
            >
              <header className="flex items-center justify-between gap-3 border-b border-[#E2DBD0] bg-white px-5 py-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] text-[#9C7A54]">
                    <Store size={18} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-[#1C1B18] truncate">
                      {isFa ? 'منوی گالری و هنرمندان' : 'Gallery & Artists Menu'}
                    </h2>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#6E675F]">
                      {isFa ? `مسیر فعلی: ${routeLabel}` : `Current: ${routeLabel}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={isFa ? 'بستن منو' : 'Close menu'}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] text-[#1C1B18] transition hover:border-[#9C7A54] hover:bg-[#EFEAE0] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </header>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {/* Quick Account Card */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (!user) openAuthModal();
                    else window.dispatchEvent(new Event('npv-open-account'));
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#2B2623] p-4 text-start text-[#F7F4EE] shadow-sm transition hover:bg-[#171412] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <UserRound size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black">
                        {user
                          ? user.displayName || user.email
                          : isFa
                          ? 'ورود یا ثبت‌نام در گالری'
                          : 'Sign In or Join Gallery'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#D6CEC1]">
                        {user
                          ? isFa
                            ? `نقش: ${getRoleLabel(user.role, true)} · باز کردن پنل`
                            : `Role: ${getRoleLabel(user.role, false)} · Open panel`
                          : isFa
                          ? 'ورود برای سبد انتخاب آثار و پنل اختصاصی'
                          : 'Access selection bag and private collector panel'}
                      </p>
                    </div>
                  </div>
                  <NavArrow size={17} className="shrink-0 opacity-80" />
                </button>

                {/* Accessible Language Selector (Great for Mobile Thumb Navigation) */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2DBD0] bg-white px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-xs font-bold text-[#1C1B18]">
                    <Globe size={15} className="text-[#9C7A54]" aria-hidden="true" />
                    <span>{isFa ? 'زبان نمایش' : 'Language'}</span>
                  </span>
                  <div className="flex items-center gap-1 rounded-xl bg-[#EFEAE0] p-1" role="group" aria-label={isFa ? 'انتخاب زبان' : 'Select language'}>
                    {SUPPORTED_LANGUAGES.map((opt) => {
                      const active = language === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setAppLanguage(opt.code as 'fa' | 'en')}
                          className={`min-h-8 rounded-lg px-3 text-[11px] font-black transition cursor-pointer ${
                            active
                              ? 'bg-[#2B2623] text-[#F7F4EE] shadow-xs'
                              : 'text-[#6E675F] hover:text-[#1C1B18]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Unified Search */}
                <div className="space-y-2">
                  <span className="npv-field-box flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white px-3">
                    <Search size={16} className="text-[#8A8177]" />
                    <input
                      value={query}
                      maxLength={INPUT_LIMITS.search}
                      onChange={(e) => setQuery(sanitizeSearchQuery(e.target.value))}
                      placeholder={
                        isFa
                          ? 'جست‌وجوی نام اثر، بخش یا هنرمند...'
                          : 'Search artwork, collection, or artist...'
                      }
                      className="h-11 min-w-0 flex-1 bg-transparent text-xs font-medium text-[#1C1B18] placeholder:text-[#8A8177] outline-none"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label={isFa ? 'پاک کردن جست‌وجو' : 'Clear search'}
                        className="text-[#8A8177] hover:text-[#1C1B18] cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </span>

                  {normalizedQuery && matchingProducts.length > 0 && (
                    <div className="space-y-1.5 rounded-2xl border border-[#E2DBD0] bg-white p-2.5">
                      <p className="px-1 text-[11px] font-bold text-[#6E675F]">
                        {isFa ? 'آثار هنری مرتبط' : 'Matching Artworks'}
                      </p>
                      {matchingProducts.map((prod) => {
                        const target = productPath(prod, allUserProfiles, allProducts);
                        return (
                          <a
                            key={prod.id}
                            href={target}
                            onClick={(e) => navigateTo(target, e)}
                            className="flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-[#FAF8F4]"
                          >
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#9C7A54]">
                                <Sparkles size={15} />
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[#1C1B18]">
                                {isFa ? prod.titleFa || prod.titleEn : prod.titleEn || prod.titleFa}
                              </p>
                              <p className="truncate text-[10px] text-[#6E675F]">
                                {prod.sellerName || 'dotVisionX Atelier'}
                                {prod.price != null
                                  ? ` · ${prod.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                                      isFa ? 'تومان' : 'T'
                                    }`
                                  : ''}
                              </p>
                            </div>
                            <NavArrow size={14} className="shrink-0 text-[#8A8177]" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Segmented Switcher: Categorized Sections vs Artists */}
                <div
                  role="tablist"
                  aria-label={isFa ? 'جابجایی سریع بین دسته‌بندی منو و هنرمندان' : 'Switch between categorized menu and artists'}
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={menuTab === 'categories'}
                    onClick={() => setMenuTab('categories')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-black transition cursor-pointer ${
                      menuTab === 'categories'
                        ? 'bg-white text-[#1C1B18] shadow-sm'
                        : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Grid2X2 size={14} />
                    <span>{isFa ? 'دسته‌بندی بخش‌ها' : 'Sections & Themes'}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={menuTab === 'stores'}
                    onClick={() => setMenuTab('stores')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-black transition cursor-pointer ${
                      menuTab === 'stores'
                        ? 'bg-white text-[#1C1B18] shadow-sm'
                        : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Store size={14} />
                    <span className="tabular-nums">
                      {isFa
                        ? `هنرمندان (${matchingSellers.length.toLocaleString('fa-IR')})`
                        : `Artists (${matchingSellers.length})`}
                    </span>
                  </button>
                </div>

                {menuTab === 'categories' ? (
                  <div className="space-y-3">
                    {/* Group 1: Gallery & Art Categories */}
                    <section className="overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white">
                      <button
                        type="button"
                        aria-expanded={openGroups.explore}
                        onClick={() => toggleGroup('explore')}
                        className="flex w-full items-center justify-between gap-2 bg-[#FAF8F4] px-4 py-3 text-xs font-black text-[#1C1B18] cursor-pointer hover:bg-[#EFEAE0] transition"
                      >
                        <span className="flex items-center gap-2">
                          <Grid2X2 size={15} className="text-[#9C7A54]" aria-hidden="true" />
                          <span>{isFa ? '۱. گالری و دسته‌بندی آثار' : '1. Gallery & Art Mediums'}</span>
                        </span>
                        <span className="flex items-center gap-2 text-[11px] font-bold text-[#6E675F]">
                          <span className="tabular-nums">
                            {(MAIN_LINKS.length + activeCategories.length).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                          </span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform ${openGroups.explore ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>

                      {openGroups.explore && (
                        <div className="space-y-2 border-t border-[#E2DBD0] p-3">
                          <nav className="grid grid-cols-2 gap-1.5 text-xs font-bold">
                            {MAIN_LINKS.map((item) => {
                              const Icon = item.icon;
                              const isActive =
                                item.path === '/'
                                  ? pathname === '/'
                                  : pathname === item.path || pathname.startsWith(item.path);
                              return (
                                <a
                                  key={item.path}
                                  href={item.path}
                                  onClick={(e) => navigateTo(item.path, e)}
                                  className={`flex items-center gap-2 rounded-xl border p-2.5 transition ${
                                    isActive
                                      ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                      : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18] hover:border-[#9C7A54]'
                                  }`}
                                >
                                  <Icon size={14} className="shrink-0 text-[#9C7A54]" />
                                  <span className="truncate">{isFa ? item.labelFa : item.labelEn}</span>
                                </a>
                              );
                            })}
                          </nav>

                          <div className="grid grid-cols-1 gap-1.5 text-xs font-bold pt-1">
                            {activeCategories.map((cat) => {
                              const catPath = `/dotgallery/dotvisionx/${cat.slug}`;
                              const isActive =
                                pathname === catPath ||
                                pathname === `/dotgallery/npv/${cat.slug}` ||
                                pathname === `/${cat.slug}`;
                              return (
                                <a
                                  key={cat.slug}
                                  href={catPath}
                                  onClick={(e) => navigateTo(catPath, e)}
                                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                                    isActive
                                      ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                      : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className="block font-black truncate">
                                      {isFa ? cat.nameFa : cat.nameEn || cat.nameFa}
                                    </span>
                                    <span className="mt-0.5 block text-[10px] font-normal text-[#6E675F] truncate">
                                      {isFa
                                        ? cat.descriptionFa || cat.nameEn
                                        : cat.descriptionEn || cat.nameFa}
                                    </span>
                                  </div>
                                  <NavArrow size={14} className="shrink-0 text-[#8A8177]" />
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Group 2: Spatial Preview & 3D Studio */}
                    <section className="overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white">
                      <button
                        type="button"
                        aria-expanded={openGroups.studio}
                        onClick={() => toggleGroup('studio')}
                        className="flex w-full items-center justify-between gap-2 bg-[#FAF8F4] px-4 py-3 text-xs font-black text-[#1C1B18] cursor-pointer hover:bg-[#EFEAE0] transition"
                      >
                        <span className="flex items-center gap-2">
                          <Layers3 size={15} className="text-[#9C7A54]" aria-hidden="true" />
                          <span>{isFa ? '۲. استودیو و مشاهده در فضا' : '2. Studio & Spatial Tools'}</span>
                        </span>
                        <span className="flex items-center gap-2 text-[11px] font-bold text-[#6E675F]">
                          <span className="tabular-nums">
                            {EXPERIENCE_LINKS.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                          </span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform ${openGroups.studio ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>

                      {openGroups.studio && (
                        <div className="grid gap-1.5 border-t border-[#E2DBD0] p-3 text-xs font-bold">
                          {EXPERIENCE_LINKS.map((exp) => {
                            const Icon = exp.icon;
                            const isActive =
                              pathname.startsWith(exp.path) || pathname.startsWith(exp.legacyPath);
                            return (
                              <a
                                key={exp.path}
                                href={exp.path}
                                onClick={(e) => navigateTo(exp.path, e)}
                                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                                  isActive
                                    ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                    : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18] hover:border-[#9C7A54]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <Icon size={15} className="text-[#9C7A54]" />
                                  {isFa ? exp.labelFa : exp.labelEn}
                                </span>
                                <NavArrow size={14} className="text-[#8A8177]" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Group 3: Info, Journal, Contact & Legal */}
                    <section className="overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white">
                      <button
                        type="button"
                        aria-expanded={openGroups.support}
                        onClick={() => toggleGroup('support')}
                        className="flex w-full items-center justify-between gap-2 bg-[#FAF8F4] px-4 py-3 text-xs font-black text-[#1C1B18] cursor-pointer hover:bg-[#EFEAE0] transition"
                      >
                        <span className="flex items-center gap-2">
                          <Info size={15} className="text-[#9C7A54]" aria-hidden="true" />
                          <span>{isFa ? '۳. راهنما، تماس و قوانین' : '3. Info, Journal & Legal'}</span>
                        </span>
                        <span className="flex items-center gap-2 text-[11px] font-bold text-[#6E675F]">
                          <span className="tabular-nums">
                            {INFO_LINKS.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                          </span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform ${openGroups.support ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>

                      {openGroups.support && (
                        <nav className="grid grid-cols-2 gap-1.5 border-t border-[#E2DBD0] p-3 text-xs font-bold">
                          {INFO_LINKS.map((item) => {
                            const Icon = item.icon;
                            const isActive =
                              item.path === '/blog'
                                ? pathname === '/blog' || pathname.startsWith('/blog/')
                                : pathname === item.path;
                            return (
                              <a
                                key={item.path}
                                href={item.path}
                                onClick={(e) => navigateTo(item.path, e)}
                                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] transition ${
                                  isActive
                                    ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                    : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18] hover:border-[#9C7A54]'
                                }`}
                              >
                                <Icon size={14} className="shrink-0 text-[#9C7A54]" />
                                <span className="truncate">{isFa ? item.labelFa : item.labelEn}</span>
                              </a>
                            );
                          })}
                        </nav>
                      )}
                    </section>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[#6E675F]">
                        {isFa ? 'فهرست هنرمندان و نگارخانه‌های همکار' : 'Partner Artists & Galleries'}
                      </span>
                      <span className="font-bold text-[#8A8177] tabular-nums">
                        {isFa
                          ? `${matchingSellers.length.toLocaleString('fa-IR')} نگارخانه`
                          : `${matchingSellers.length} studios`}
                      </span>
                    </div>
                    {matchingSellers.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#E2DBD0] bg-white p-4 text-center text-xs text-[#6E675F]">
                        {isFa
                          ? 'هنرمند یا نگارخانه‌ای با این نام یافت نشد.'
                          : 'No matching artist or studio found.'}
                      </p>
                    ) : (
                      <div className="grid gap-1.5">
                        {matchingSellers.map((seller) => {
                          const path = storePath(seller, allUserProfiles);
                          const activeCount = allProducts.filter(
                            (p) => isProductPubliclyVisible(p, suspendedSellerIds) && p.sellerId === seller.uid
                          ).length;
                          return (
                            <a
                              key={seller.uid}
                              href={path}
                              onClick={(e) => navigateTo(path, e)}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-3 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {seller.companyLogo &&
                                (seller.companyLogo.startsWith('http') ||
                                  seller.companyLogo.startsWith('/') ||
                                  seller.companyLogo.startsWith('data:')) ? (
                                  <img
                                    src={seller.companyLogo}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[#E2DBD0] object-contain bg-[#FAF8F4]"
                                  />
                                ) : (
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#9C7A54]">
                                    <Store size={15} />
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <span className="block truncate font-black text-[#1C1B18]">
                                    {isFa
                                      ? seller.displayName
                                      : seller.displayNameEn || seller.displayName}
                                  </span>
                                  <span className="block truncate text-[10px] font-normal text-[#6E675F] tabular-nums">
                                    {isFa
                                      ? `${activeCount.toLocaleString('fa-IR')} اثر فعال`
                                      : `${activeCount} active works`}
                                    {seller.companySlogan ? ` · ${seller.companySlogan}` : ''}
                                  </span>
                                </div>
                              </div>
                              <NavArrow size={14} className="shrink-0 text-[#8A8177]" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
