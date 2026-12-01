import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpLeft, Grid2X2, Search, ShoppingBag, Sparkles, Store, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { productPath, storePath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { showAppToast } from './common/Toast';

interface TopHeaderToolsProps {
  language?: 'fa' | 'en';
  variant?: 'light' | 'dark';
  onOpenCart?: () => void;
  showCart?: boolean;
  onAfterNavigate?: () => void;
  className?: string;
}

export default function TopHeaderTools({
  language = 'fa',
  variant = 'light',
  onOpenCart,
  showCart = true,
  onAfterNavigate,
  className = '',
}: TopHeaderToolsProps) {
  const { allProducts, allUserProfiles, activeCategories, user, openAuthModal } = useAuth();
  const { lines } = useCart();

  const [query, setQuery] = useState('');
  const [desktopFocused, setDesktopFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const isFa = language !== 'en';
  const isLight = variant !== 'dark';

  const count = useMemo(
    () => lines.reduce((total, line) => total + line.quantity, 0),
    [lines]
  );

  const suspendedSellerIds = useMemo(
    () => new Set(allUserProfiles.filter((p) => p.role === 'seller' && p.isSuspended).map((p) => p.uid)),
    [allUserProfiles]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const matchingCategories = useMemo(() => {
    if (!normalizedQuery) return [];
    return activeCategories
      .filter((cat) =>
        [cat.nameFa, cat.nameEn, cat.slug, cat.descriptionFa]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(normalizedQuery))
      )
      .slice(0, 4);
  }, [activeCategories, normalizedQuery]);

  const matchingStores = useMemo(() => {
    if (!normalizedQuery) return [];
    return allUserProfiles
      .filter(
        (p) =>
          p.role === 'seller' &&
          !p.isSuspended &&
          [p.displayName, p.displayNameEn, p.companySlogan]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(normalizedQuery))
      )
      .slice(0, 4);
  }, [allUserProfiles, normalizedQuery]);

  const matchingProducts = useMemo(() => {
    if (!normalizedQuery) return [];
    return allProducts
      .filter(
        (p) =>
          isProductPubliclyVisible(p, suspendedSellerIds) &&
          [p.titleFa, p.titleEn, p.sellerName, p.material, ...(p.tags || [])]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(normalizedQuery))
      )
      .slice(0, 6);
  }, [allProducts, normalizedQuery, suspendedSellerIds]);

  const hasResults =
    matchingCategories.length > 0 ||
    matchingStores.length > 0 ||
    matchingProducts.length > 0;

  useEffect(() => {
    if (!desktopFocused && !mobileSearchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDesktopFocused(false);
        setMobileSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDesktopFocused(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopFocused, mobileSearchOpen]);

  useEffect(() => {
    if (mobileSearchOpen) {
      requestAnimationFrame(() => mobileInputRef.current?.focus());
    }
  }, [mobileSearchOpen]);

  const navigateTo = (path: string, e?: React.MouseEvent) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
    }
    setDesktopFocused(false);
    setMobileSearchOpen(false);
    setQuery('');
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onAfterNavigate?.();
  };

  const handleCartClick = () => {
    if (!user) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign in required',
        message: isFa
          ? 'برای دسترسی به سبد انتخاب آثار، ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in first to access your selection bag.',
        actionLabel: isFa ? 'ورود / ثبت‌نام' : 'Sign in',
        onAction: () =>
          openAuthModal(
            isFa
              ? 'لطفاً برای استفاده از سبد انتخاب آثار وارد حساب کاربری خود شوید.'
              : 'Please sign in to access your selection bag.'
          ),
      });
      openAuthModal(
        isFa
          ? 'لطفاً برای استفاده از سبد انتخاب آثار وارد حساب کاربری خود شوید.'
          : 'Please sign in to access your selection bag.'
      );
      return;
    }

    if (count === 0) {
      showAppToast({
        type: 'info',
        title: isFa ? 'سبد انتخاب آثار شما خالیست' : 'Your selection bag is empty',
        message: isFa
          ? 'از میان بخش‌های گالری یا آتلیه هنرمندان، آثار دلخواه خود را اضافه کنید.'
          : 'Browse gallery collections or artists and add artworks to your selection.',
      });
      return;
    }

    if (onOpenCart) {
      onOpenCart();
    } else {
      navigateTo('/cart');
    }
  };

  const renderResultsList = () => {
    if (!normalizedQuery) {
      return (
        <div className="p-3 text-center text-xs text-[#6E675F]">
          {isFa
            ? 'نام اثر هنری، بخش گالری، هشتگ یا نام هنرمند را وارد کنید...'
            : 'Type an artwork, collection, hashtag, or artist name...'}
        </div>
      );
    }

    if (!hasResults) {
      return (
        <div className="p-4 text-center text-xs font-bold text-[#6E675F]">
          {isFa ? 'موردی مطابق با جستجوی شما یافت نشد.' : 'No matching artworks found.'}
        </div>
      );
    }

    return (
      <div className="max-h-[65dvh] overflow-y-auto divide-y divide-[#E2DBD0] text-[#1C1B18]">
        {matchingCategories.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#6E675F]">
              {isFa ? 'بخش‌ها و دسته‌بندی آثار' : 'Collections'}
            </p>
            {matchingCategories.map((cat) => {
              const target = `/dotgallery/dotvisionx/${cat.slug}`;
              return (
                <a
                  key={cat.slug}
                  href={target}
                  onClick={(e) => navigateTo(target, e)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[#EFEAE0] transition"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Grid2X2 size={14} className="shrink-0 text-[#9C7A54]" />
                    <span className="truncate">{isFa ? cat.nameFa : cat.nameEn}</span>
                  </span>
                  <ArrowUpLeft size={14} className="shrink-0 text-[#8A8177]" />
                </a>
              );
            })}
          </div>
        )}

        {matchingStores.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#6E675F]">
              {isFa ? 'هنرمندان و نگارخانه‌ها' : 'Artists & Ateliers'}
            </p>
            {matchingStores.map((seller) => {
              const target = storePath(seller, allUserProfiles);
              return (
                <a
                  key={seller.uid}
                  href={target}
                  onClick={(e) => navigateTo(target, e)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[#EFEAE0] transition"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {seller.companyLogo ? (
                      <img
                        src={seller.companyLogo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-lg border border-[#E2DBD0] object-contain bg-white"
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#2B2623]">
                        <Store size={13} />
                      </span>
                    )}
                    <span className="truncate">
                      {isFa ? seller.displayName : seller.displayNameEn || seller.displayName}
                    </span>
                  </span>
                  <ArrowUpLeft size={14} className="shrink-0 text-[#8A8177]" />
                </a>
              );
            })}
          </div>
        )}

        {matchingProducts.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#6E675F]">
              {isFa ? 'آثار هنری' : 'Artworks'}
            </p>
            {matchingProducts.map((prod) => {
              const target = productPath(prod, allUserProfiles, allProducts);
              return (
                <a
                  key={prod.id}
                  href={target}
                  onClick={(e) => navigateTo(target, e)}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[#EFEAE0] transition"
                >
                  {prod.imageUrl ? (
                    <img
                      src={prod.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[#E2DBD0]"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#6E675F]">
                      <Sparkles size={14} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#1C1B18]">
                      {isFa ? prod.titleFa : prod.titleEn || prod.titleFa}
                    </p>
                    <p className="truncate text-[10px] text-[#6E675F]">
                      {prod.sellerName || 'dotVisionX'}
                      {prod.price != null ? ` · ${prod.price.toLocaleString('fa-IR')} تومان` : ''}
                    </p>
                  </div>
                  <ArrowUpLeft size={14} className="shrink-0 text-[#8A8177]" />
                </a>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const isSearchPopoverOpen = (desktopFocused || mobileSearchOpen) && Boolean(normalizedQuery);

  return (
    <div ref={wrapperRef} className={`relative flex items-center gap-1.5 sm:gap-2 shrink-0 ${className}`}>
      {/* Unified Always-Visible Search Bar (Mobile + Desktop) */}
      <div className="relative">
        <div
          className={`flex h-9 sm:h-10 w-36 min-[390px]:w-44 sm:w-52 md:w-60 lg:w-64 items-center gap-1.5 sm:gap-2 rounded-full border px-2.5 sm:px-3 transition focus-within:ring-2 ${
            isLight
              ? 'border-[#E2DBD0] bg-white text-[#1C1B18] focus-within:border-[#2B2623] focus-within:ring-[#9C7A54]/20'
              : 'border-white/15 bg-white/10 text-white focus-within:border-[#9C7A54] focus-within:ring-[#9C7A54]/25'
          }`}
        >
          <Search size={14} className={isLight ? 'text-[#6E675F] shrink-0' : 'text-[#EFE5D8] shrink-0'} />
          <input
            ref={mobileInputRef}
            type="search"
            value={query}
            onFocus={() => setDesktopFocused(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDesktopFocused(true);
            }}
            placeholder={isFa ? 'جستجو در آثار هنری...' : 'Search artworks...'}
            aria-label={isFa ? 'جستجو در آثار و هنرمندان' : 'Search artworks and artists'}
            className={`min-w-0 flex-1 bg-transparent text-[11px] sm:text-xs font-medium outline-none ${
              isLight ? 'placeholder:text-[#8A8177]' : 'placeholder:text-[#EFE5D8]/60'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isFa ? 'پاک کردن جستجو' : 'Clear search'}
              className="text-[#6E675F] hover:text-[#1C1B18] cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {isSearchPopoverOpen && (
          <div className="fixed inset-x-3 top-16 z-[75] md:inset-x-auto md:absolute md:end-0 md:top-full md:mt-2 md:w-80 overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white shadow-2xl">
            {renderResultsList()}
          </div>
        )}
      </div>

      {/* Top Header Collection Bag Button */}
      {showCart && (
        <button
          type="button"
          onClick={handleCartClick}
          aria-label={
            !user
              ? isFa
                ? 'سبد انتخاب آثار (نیازمند ورود)'
                : 'Selection bag (Sign in required)'
              : count === 0
              ? isFa
                ? 'سبد انتخاب آثار خالیست'
                : 'Selection bag is empty'
              : isFa
              ? `سبد انتخاب آثار، ${count} اثر`
              : `Selection bag, ${count} artworks`
          }
          className={`relative flex h-9 sm:h-10 shrink-0 items-center gap-1 sm:gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-bold transition active:scale-95 cursor-pointer ${
            isLight
              ? 'border-[#E2DBD0] bg-white text-[#2B2623] hover:bg-[#EFEAE0]'
              : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          <ShoppingBag size={15} className="shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">{isFa ? 'سبد انتخاب' : 'Selection'}</span>
          {user && count > 0 && (
            <span className="flex h-4.5 min-w-4.5 sm:h-5 sm:min-w-5 items-center justify-center rounded-full bg-[#9C7A54] px-1 sm:px-1.5 text-[10px] font-black text-white tabular-nums">
              {count.toLocaleString('fa-IR')}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
