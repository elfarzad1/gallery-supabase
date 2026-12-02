import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpLeft,
  BookOpen,
  Camera,
  Compass,
  FileText,
  Grid2X2,
  Home,
  Images,
  Info,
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
  Trophy,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { CategoryDefinition } from '../types/database';
import { productPath, storePath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { subscribeMobileDockAction, type MobileDockAction } from '../utils/mobileBottomDock';

const MAIN_LINKS = [
  { path: '/', label: 'صفحه نخست dotVisionX', icon: Home },
  { path: '/dotgallery', label: 'دات‌گالری · کاتالوگ آثار', icon: Store },
  { path: '/dotgallery/artists', label: 'هنرمندان و نگارخانه‌ها', icon: Sparkles },
  { path: '/dotgallery/best-products', label: 'آثار برگزیده', icon: Trophy },
  { path: '/dotgallery/studio', label: 'استودیو سه‌بعدی و AR', icon: Compass },
];

const EXPERIENCE_LINKS = [
  { path: '/dotgallery/studio/compare', legacyPath: '/final-selection-test', label: 'مقایسه آثار در فضا', icon: Layers3 },
  { path: '/dotgallery/studio/room', legacyPath: '/premade-decor', label: 'پرو در چیدمان آماده', icon: Images },
  { path: '/dotgallery/studio/exhibition', legacyPath: '/rug-expo', label: 'نمایشگاه مجازی ۳بعدی', icon: Grid2X2 },
];

const INFO_LINKS = [
  { path: '/about', label: 'درباره گالری', icon: Info },
  { path: '/contact', label: 'تماس با ما', icon: Phone },
  { path: '/blog', label: 'مجله هنر', icon: BookOpen },
  { path: '/terms', label: 'قوانین و مقررات', icon: FileText },
  { path: '/privacy', label: 'حریم خصوصی', icon: Lock },
  { path: '/return-policy', label: 'شرایط مرجوعی', icon: RotateCcw },
];

function getCurrentRouteLabel(pathname: string, categories: CategoryDefinition[]): string {
  if (pathname === '/about' || pathname === '/about/') return 'درباره گالری';
  if (pathname === '/contact' || pathname === '/contact/') return 'تماس با ما';
  if (pathname === '/terms' || pathname === '/terms/') return 'قوانین و مقررات';
  if (pathname === '/privacy' || pathname === '/privacy/') return 'حریم خصوصی';
  if (pathname === '/return-policy' || pathname === '/return-policy/') return 'شرایط مرجوعی و لغو';
  if (pathname === '/blog' || pathname === '/blog/' || pathname.startsWith('/blog/')) return 'مجله هنر';
  if (pathname === '/artists' || pathname === '/artists/' || pathname === '/dotgallery/artists' || pathname === '/dotgallery/artists/') return 'هنرمندان و نگارخانه‌ها';
  if (pathname === '/dotgallery' || pathname === '/dotgallery/' || pathname === '/decor' || pathname === '/decor/') return 'دات‌گالری · کاتالوگ آثار';
  if (pathname.startsWith('/dotgallery/best-products') || pathname.startsWith('/decor/best-products')) return 'آثار برگزیده';
  if (pathname === '/dotgallery/studio' || pathname === '/dotgallery/studio/' || pathname === '/decor/studio') return 'استودیو سه‌بعدی و AR';
  if (pathname.startsWith('/cart')) return 'سبد انتخاب آثار';
  if (pathname.includes('/rug-expo') || pathname.includes('/studio/exhibition')) return 'نمایشگاه ۳بعدی';
  if (pathname.includes('/premade-decor') || pathname.includes('/studio/room')) return 'چیدمان آماده';
  if (pathname.includes('/final-selection-test') || pathname.includes('/studio/compare')) return 'مقایسه آثار در فضا';
  const matchedCategory = categories.find(
    (c) =>
      pathname === `/dotgallery/dotvisionx/${c.slug}` ||
      pathname === `/decor/dotvisionx/${c.slug}` ||
      pathname === `/dotgallery/npv/${c.slug}` ||
      pathname === `/decor/npv/${c.slug}` ||
      pathname.endsWith(`/${c.slug}`) ||
      pathname.includes(`/${c.slug}/`)
  );
  if (matchedCategory) return matchedCategory.nameFa;
  if (pathname.includes('/table-rug')) return 'آثار کلکسیونی و قابی';
  if (pathname.includes('/sculpture')) return 'مجسمه و آثار حجمی';
  if (pathname.includes('/rug')) return 'هنر کف و فرش دستباف';
  if (pathname.startsWith('/store/') || pathname.startsWith('/dotgallery/') || pathname.startsWith('/decor/')) return 'آتلیه و اثر هنری';
  return 'دسترسی سریع';
}

function getRoleLabel(role?: string): string {
  if (role === 'admin') return 'کیوریتور ارشد';
  if (role === 'seller') return 'هنرمند / نگارخانه';
  return 'مجموعه‌دار';
}

export default function GlobalNavigation() {
  const { allProducts, allUserProfiles, user, openAuthModal, categories, activeCategories } = useAuth();
  const {
    unreadUserChatCount,
    unreadBroadcastCount,
    unreadAdminChatCount,
    unreadSellerChatCount,
  } = useContactMessages();

  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'categories' | 'stores'>('categories');
  const [query, setQuery] = useState('');
  const [dockAction, setDockAction] = useState<MobileDockAction | null>(null);
  const [isSimActive, setIsSimActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'sim' || !!window.history.state?.npvSim;
  });

  useEffect(() => subscribeMobileDockAction(setDockAction), []);

  const syncLocationState = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    setPathname(window.location.pathname);
    setIsSimActive(params.get('view') === 'sim' || !!window.history.state?.npvSim);
  }, []);

  useEffect(() => {
    window.addEventListener('popstate', syncLocationState);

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

  const navigateTo = useCallback((path: string, e?: React.MouseEvent) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
    }
    setMenuOpen(false);
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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

  if (isSimActive) return null;

  const routeLabel = getCurrentRouteLabel(pathname, categories);
  const chatUnreadBadge = !user
    ? 0
    : user.role === 'admin'
    ? unreadAdminChatCount
    : user.role === 'seller'
    ? unreadSellerChatCount
    : unreadUserChatCount + unreadBroadcastCount;

  const handleChatButtonClick = () => {
    if (!user) {
      openAuthModal('برای استفاده از چت و پشتیبانی آنلاین، ابتدا وارد حساب کاربری خود شوید.');
      return;
    }
    window.dispatchEvent(new Event('npv-open-chat'));
  };

  return (
    <div dir="rtl">
      <div
        className={`fixed bottom-0 inset-x-0 border-t border-[#E2DBD0] bg-[#FFFFFF]/95 backdrop-blur-md shadow-[0_-8px_28px_rgba(28,27,24,0.10)] pb-[env(safe-area-inset-bottom)] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform md:bottom-4 md:left-1/2 md:right-auto md:inset-x-auto md:-translate-x-1/2 md:w-auto md:max-w-[94vw] md:rounded-full md:border md:border-[#E2DBD0] md:pb-0 md:shadow-[0_14px_38px_rgba(28,27,24,0.16)] ${
          dockAction ? 'z-[60] md:z-[45]' : 'z-[45]'
        }`}
      >
        <div
          className={`mx-auto flex max-w-3xl items-center justify-center py-2 md:gap-2 md:px-3 md:py-2 ${
            dockAction ? 'gap-1.5 px-2' : 'gap-2.5 sm:gap-3.5 px-3'
          }`}
        >
          {/* First Button: Menu Toggle */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label="باز کردن منوی بخش‌های گالری و هنرمندان"
            className={`flex h-10 shrink-0 items-center justify-center rounded-full bg-[#2B2623] font-bold text-[#F7F4EE] shadow-sm transition hover:bg-[#171412] active:scale-95 cursor-pointer ${
              dockAction ? 'gap-1 px-2.5 text-[11px] sm:px-3 sm:text-xs md:gap-1.5' : 'gap-1.5 px-3.5 text-xs'
            }`}
          >
            <Menu size={15} className="shrink-0" />
            <span className="inline whitespace-nowrap">منو</span>
          </button>

          {/* Inline Current Page / Route Indicator on tablet/desktop rounded pill */}
          <span
            className="hidden md:inline-flex h-10 max-w-[160px] shrink-0 items-center truncate rounded-full bg-[#EFEAE0] px-3 text-[11px] font-bold text-[#6E675F] border border-[#E2DBD0]"
            title={routeLabel}
          >
            <span className="truncate">{routeLabel}</span>
          </span>

          {/* Contextual Mobile AR / Camera Pill Action */}
          {dockAction && (
            <button
              type="button"
              onClick={dockAction.onClick}
              disabled={dockAction.disabled || dockAction.loading}
              className={`md:hidden flex h-10 min-w-0 shrink items-center gap-1 rounded-full px-2.5 text-[11px] font-black text-[#F7F4EE] shadow-sm transition active:scale-95 disabled:opacity-55 cursor-pointer ${
                dockAction.loading
                  ? 'bg-[#2B2623]'
                  : 'bg-[#2B2623] hover:bg-[#171412] ring-1 ring-[#9C7A54]/60'
              }`}
            >
              {dockAction.loading ? (
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" />
              ) : (
                <Camera size={14} className="shrink-0 text-[#EFE5D8]" />
              )}
              <span className="max-w-[92px] min-[390px]:max-w-[116px] truncate">{dockAction.label}</span>
            </button>
          )}

          {/* Chat Button inside Bottom Dock */}
          <button
            type="button"
            onClick={handleChatButtonClick}
            aria-label={!user ? 'گفت‌وگوی آنلاین (نیازمند ورود)' : 'گفت‌وگوی آنلاین و پیام‌ها'}
            className={`relative flex h-10 shrink-0 items-center justify-center rounded-full bg-[#EFEAE0] font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer ${
              dockAction ? 'gap-1 px-2.5 text-[11px] sm:px-3 sm:text-xs md:gap-1.5' : 'gap-1.5 px-3.5 text-xs'
            }`}
          >
            <MessageSquare size={15} className="shrink-0 text-[#9C7A54]" />
            <span className="inline whitespace-nowrap">چت</span>
            {user && chatUnreadBadge > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9E3333] px-1.5 text-[10px] font-black text-white tabular-nums">
                {chatUnreadBadge.toLocaleString('fa-IR')}
              </span>
            )}
          </button>

          {/* Account Button */}
          <button
            type="button"
            onClick={() => {
              if (user) {
                window.dispatchEvent(new Event('npv-open-account'));
              } else {
                openAuthModal();
              }
            }}
            className={`flex h-10 shrink-0 items-center justify-center rounded-full bg-[#EFEAE0] font-bold text-[#1C1B18] transition hover:bg-[#E2DBD0] active:scale-95 cursor-pointer ${
              dockAction ? 'gap-1 px-2.5 text-[11px] sm:px-3 sm:text-xs md:gap-1.5' : 'gap-1.5 px-3.5 text-xs'
            }`}
          >
            <UserRound size={15} className="shrink-0 text-[#2B2623]" />
            <span className="inline whitespace-nowrap">
              {user ? 'پنل من' : 'ورود'}
            </span>
          </button>
        </div>
      </div>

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
              aria-label="منوی گالری، آثار و هنرمندان"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-y-0 right-0 flex h-[100dvh] w-[min(92vw,420px)] flex-col overflow-hidden bg-[#F7F4EE] text-[#1C1B18] shadow-2xl border-l border-[#E2DBD0]"
            >
              <header className="flex items-center justify-between gap-3 border-b border-[#E2DBD0] bg-white px-5 py-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] text-[#9C7A54]">
                    <Store size={18} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-[#1C1B18] truncate">
                      منوی گالری و هنرمندان
                    </h2>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#6E675F]">
                      مسیر فعلی: {routeLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="بستن منو"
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
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#2B2623] p-4 text-right text-[#F7F4EE] shadow-sm transition hover:bg-[#171412] cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <UserRound size={19} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black">
                      {user ? user.displayName || user.email : 'ورود یا ثبت‌نام در گالری'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D6CEC1]">
                      {user
                        ? `نقش: ${getRoleLabel(user.role)} · باز کردن پنل`
                        : 'ورود برای سبد انتخاب آثار و پنل اختصاصی'}
                    </p>
                  </div>
                </div>
                <ArrowUpLeft size={17} className="shrink-0 opacity-80" />
              </button>

              {/* Unified Search */}
              <div className="space-y-2">
                <span className="flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white px-3 focus-within:border-[#9C7A54]">
                  <Search size={16} className="text-[#8A8177]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جست‌وجوی نام اثر، بخش یا هنرمند..."
                    className="h-11 min-w-0 flex-1 bg-transparent text-xs font-medium text-[#1C1B18] placeholder:text-[#8A8177] outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="پاک کردن جست‌وجو"
                      className="text-[#8A8177] hover:text-[#1C1B18] cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </span>

                {normalizedQuery && matchingProducts.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl border border-[#E2DBD0] bg-white p-2.5">
                    <p className="px-1 text-[11px] font-bold text-[#6E675F]">آثار هنری مرتبط</p>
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
                              {prod.titleFa || prod.titleEn}
                            </p>
                            <p className="truncate text-[10px] text-[#6E675F]">
                              {prod.sellerName || 'dotVisionX Atelier'}
                              {prod.price != null
                                ? ` · ${prod.price.toLocaleString('fa-IR')} تومان`
                                : ''}
                            </p>
                          </div>
                          <ArrowUpLeft size={14} className="shrink-0 text-[#8A8177]" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Segmented Switcher: Categories vs Artists */}
              <div
                role="tablist"
                aria-label="جابجایی سریع بین بخش‌ها و هنرمندان"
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
                  <span>بخش‌ها و مدیوم‌ها</span>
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
                    هنرمندان ({matchingSellers.length.toLocaleString('fa-IR')})
                  </span>
                </button>
              </div>

              {menuTab === 'categories' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6E675F]">بخش‌ها و مدیوم‌های هنری</p>
                    <div className="grid grid-cols-1 gap-2 text-xs font-bold">
                      <a
                        href="/"
                        onClick={(e) => navigateTo('/', e)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 transition ${
                          pathname === '/'
                            ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                            : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18] hover:border-[#9C7A54]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2B2623] text-[#F7F4EE]">
                            <Home size={15} />
                          </span>
                          <div className="min-w-0">
                            <span className="block font-black truncate">تالار اصلی گالری</span>
                            <span className="mt-0.5 block text-[10px] font-normal text-[#6E675F] truncate">
                              بازگشت به صفحه اصلی dotVisionX
                            </span>
                          </div>
                        </div>
                        <ArrowUpLeft size={15} className="shrink-0 text-[#9C7A54]" />
                      </a>
                      {activeCategories.map((cat) => {
                        const catPath = `/dotgallery/dotvisionx/${cat.slug}`;
                        const isActive = pathname === catPath || pathname === `/dotgallery/npv/${cat.slug}` || pathname === `/${cat.slug}`;
                        return (
                          <a
                            key={cat.slug}
                            href={catPath}
                            onClick={(e) => navigateTo(catPath, e)}
                            className={`flex items-center justify-between rounded-xl border px-4 py-3 transition ${
                              isActive
                                ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="block font-black truncate">{cat.nameFa}</span>
                              <span className="mt-0.5 block text-[10px] font-normal text-[#6E675F] truncate">
                                {cat.descriptionFa || cat.nameEn}
                              </span>
                            </div>
                            <ArrowUpLeft size={15} className="shrink-0 text-[#8A8177]" />
                          </a>
                        );
                      })}
                    </div>
                  </div>

                  {/* Main Pages */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6E675F]">بخش‌های اصلی گالری</p>
                    <nav className="grid grid-cols-2 gap-2 text-xs font-bold">
                      {MAIN_LINKS.map((item) => {
                        const Icon = item.icon;
                        const isActive =
                          item.path === '/'
                            ? pathname === '/'
                            : pathname === item.path ||
                              (item.path !== '/dotgallery' && pathname.startsWith(item.path));
                        return (
                          <a
                            key={item.path}
                            href={item.path}
                            onClick={(e) => navigateTo(item.path, e)}
                            className={`flex items-center gap-2 rounded-xl border p-3 transition ${
                              isActive
                                ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                            }`}
                          >
                            <Icon size={15} className="shrink-0 text-[#9C7A54]" />
                            <span className="truncate">{item.label}</span>
                          </a>
                        );
                      })}
                    </nav>
                  </div>

                  {/* Smart Experiences */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6E675F]">ابزارهای نمایش در فضا و شبیه‌سازی</p>
                    <div className="grid gap-1.5 text-xs font-bold">
                      {EXPERIENCE_LINKS.map((exp) => {
                        const Icon = exp.icon;
                        const isActive = pathname.startsWith(exp.path) || pathname.startsWith(exp.legacyPath);
                        return (
                          <a
                            key={exp.path}
                            href={exp.path}
                            onClick={(e) => navigateTo(exp.path, e)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                              isActive
                                ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Icon size={15} className="text-[#9C7A54]" />
                              {exp.label}
                            </span>
                            <ArrowUpLeft size={14} className="text-[#8A8177]" />
                          </a>
                        );
                      })}
                    </div>
                  </div>

                  {/* Website Info Pages */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6E675F]">آشنایی و ارتباط با گالری</p>
                    <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-bold">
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
                            className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-[11px] transition ${
                              isActive
                                ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                            }`}
                          >
                            <Icon size={14} className="shrink-0 text-[#9C7A54]" />
                            <span className="truncate">{item.label}</span>
                          </a>
                        );
                      })}
                    </nav>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-black text-[#6E675F]">فهرست هنرمندان و نگارخانه‌های همکار</span>
                    <span className="font-bold text-[#8A8177] tabular-nums">
                      {matchingSellers.length.toLocaleString('fa-IR')} نگارخانه
                    </span>
                  </div>
                  {matchingSellers.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E2DBD0] bg-white p-4 text-center text-xs text-[#6E675F]">
                      هنرمند یا نگارخانه‌ای با این نام یافت نشد.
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
                                  {seller.displayName}
                                </span>
                                <span className="block truncate text-[10px] font-normal text-[#6E675F] tabular-nums">
                                  {activeCount.toLocaleString('fa-IR')} اثر فعال
                                  {seller.companySlogan ? ` · ${seller.companySlogan}` : ''}
                                </span>
                              </div>
                            </div>
                            <ArrowUpLeft size={14} className="shrink-0 text-[#8A8177]" />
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
