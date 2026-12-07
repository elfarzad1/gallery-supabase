import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  Check,
  Copy,
  Heart,
  ImageOff,
  Layers,
  LayoutGrid,
  MessageSquare,
  Share2,
  Sparkles,
  Store,
  ChevronLeft,
  ChevronRight,
  Send,
  Minus,
  Plus,
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { productPath } from '../utils/productPath';
import { updateDynamicMetaTags } from '../utils/seo';
import { useReviews } from '../contexts/ReviewsContext';
import { useCart } from '../contexts/CartContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import ProductReviewsModal from './ProductReviewsModal';
import ProductQASection from './ProductQASection';
import TopHeaderTools from './TopHeaderTools';
import AndroidAREngine from './arcamera/AndroidAREngine';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import {
  resolveBaseType,
  resolveCategoryDef,
  getEffectiveProductCategorySlug,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import {
  isCtaScrolledOutAbove,
  resolveStickyCtaDescriptor,
  setMobileDockAction,
  setProductStickyCta,
} from '../utils/mobileBottomDock';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isProductPubliclyVisible,
  isRenewableExpired,
} from '../utils/productVisibility';
import { resolveEffectiveDiscount } from '../utils/discount';
import { formatGlbSizeMb } from '../utils/storageUploader';
import ARQrModal from './common/ARQrModal';
import { buildArtworkQrUrl, resolveProductDescription } from '../utils/galleryFilters';
import { shouldOpenQrForLiveEnvironment } from '../utils/arLaunchHelpers';
import { recordRecentlyViewedId } from '../utils/recentlyViewed';
import { rankSimilarArtworks } from '../utils/similarArtworks';
import RecentlyViewedSection from './gallery/RecentlyViewedSection';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  language: Language;
  theme: 'light' | 'dark';
  onLaunchAR: (product: any) => void;
  onLaunchDecor: (product: any, chooseMore?: boolean) => void;
  onLaunchAtelier: (product: any, chooseMore?: boolean) => void;
  onLaunch3DSim: (product: any) => void;
  onViewSellerBoutique?: (sellerName: string) => void;
  onOpenCart?: () => void;
  onSelectProduct?: (product: any) => void;
}

export default function ProductDetailsPage({
  isOpen,
  onClose,
  product: initialProduct,
  language,
  onLaunchAR,
  onLaunchDecor,
  onLaunchAtelier,
  onLaunch3DSim,
  onViewSellerBoutique,
  onOpenCart,
  onSelectProduct,
}: Props) {
  const { favorites, toggleFavorite, allUserProfiles, allProducts, user, openAuthModal, categories, storeCollections } = useAuth();
  const { getProductRating, loadProductReviews } = useReviews();
  const { lines, add, setQuantity, remove } = useCart();
  const { sendPriceInquiry } = useContactMessages();

  const [activeProduct, setActiveProduct] = useState<any>(initialProduct);
  const [choice, setChoice] = useState<'decor' | 'compare' | null>(null);
  const [showReviews, setShowReviews] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [useProxy, setUseProxy] = useState(false);
  const [imageSlide, setImageSlide] = useState(0);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isGeneratingAR, setIsGeneratingAR] = useState(false);
  const [arGlbUrl, setArGlbUrl] = useState<string | null>(null);
  const [arUsdzUrl, setArUsdzUrl] = useState<string | null>(null);
  const [arDimensions, setArDimensions] = useState<{ widthMeters: number; heightMeters: number }>({
    widthMeters: 1.5,
    heightMeters: 2.0,
  });
  const [showSingleProductARModal, setShowSingleProductARModal] = useState(false);
  const [showARSettings, setShowARSettings] = useState(false);
  const [placementMode, setPlacementMode] = useState<'floor' | 'wall'>('floor');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [mediaViewMode, setMediaViewMode] = useState<'3d' | 'image'>('3d');
  const [showQrModal, setShowQrModal] = useState(false);
  const [isScrolledPastImage, setIsScrolledPastImage] = useState(false);
  const [isScrolledPastPrimaryCta, setIsScrolledPastPrimaryCta] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const imageBoxRef = useRef<HTMLDivElement | null>(null);
  const primaryCtaRef = useRef<HTMLDivElement | null>(null);
  const handleLiveARRef = useRef<() => void>(() => {});
  const handleStickyActionRef = useRef<() => void>(() => {});

  useEffect(() => {
    setActiveProduct(initialProduct);
  }, [initialProduct?.id]);

  const product = activeProduct || initialProduct;

  useEffect(() => {
    setImageFailed(false);
    setUseProxy(false);
    setChoice(null);
    setShowReviews(false);
    setShowQrModal(false);
    setImageSlide(0);
    setInquirySent(false);
    setInquiryLoading(false);
    setToastMessage(null);
    setIsScrolledPastImage(false);
    setIsScrolledPastPrimaryCta(false);
    const baseType = resolveBaseType(product?.categorySlug || product?.category, categories);
    setPlacementMode(baseType === 'table-rug' ? 'wall' : 'floor');
    setMediaViewMode('3d');
    setSelectedVariantId(
      Array.isArray(product?.sizeVariants) && product.sizeVariants.length > 0
        ? product.sizeVariants[0].id
        : ''
    );
    setShowARSettings(false);
    if (isOpen && product?.id) {
      loadProductReviews(product.id);
      recordRecentlyViewedId(product.id);
    }
  }, [product?.id, isOpen, categories, loadProductReviews]);

  useEffect(() => {
    if (!isOpen || !product) return;
    const effectiveSlug = getEffectiveProductCategorySlug(product, categories);
    const hasGlb = resolveBaseType(effectiveSlug, categories) === 'sculpture' && Boolean(product.glbFileUrl);
    if (hasGlb || showSingleProductARModal) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [isOpen, product, categories, showSingleProductARModal]);

  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(product?.id);

  useEffect(() => {
    if (!isOpen || !product) {
      setIsScrolledPastImage(false);
      setIsScrolledPastPrimaryCta(false);
      return;
    }

    const containerEl = pageContainerRef.current;
    const imgEl = imageBoxRef.current;
    const ctaEl = primaryCtaRef.current;

    const updateScrollState = () => {
      if (imgEl) {
        const imgRect = imgEl.getBoundingClientRect();
        // Once user scrolls past the bottom of the product image box, yield to the highlighted in-page AR toolbar
        setIsScrolledPastImage(imgRect.bottom < 72);
      } else {
        setIsScrolledPastImage(false);
      }

      if (ctaEl) {
        const ctaRect = ctaEl.getBoundingClientRect();
        setIsScrolledPastPrimaryCta(isCtaScrolledOutAbove(ctaRect.bottom, 76));
      } else {
        setIsScrolledPastPrimaryCta(false);
      }
    };

    updateScrollState();

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        () => updateScrollState(),
        { root: containerEl, threshold: [0, 0.1, 0.5, 1] }
      );
      if (imgEl) observer.observe(imgEl);
      if (ctaEl) observer.observe(ctaEl);
    }

    containerEl?.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    return () => {
      observer?.disconnect();
      containerEl?.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [isOpen, product?.id]);

  useEffect(() => {
    if (!isOpen || !product || showSingleProductARModal || isScrolledPastImage || isScrolledPastPrimaryCta) {
      setMobileDockAction(null);
      return;
    }

    setMobileDockAction({
      id: 'product-live-ar',
      label: isGeneratingAR
        ? isFa
          ? 'در حال آماده‌سازی...'
          : 'Preparing...'
        : isFa
        ? 'مشاهده زنده در محیط'
        : 'Live Space View',
      loading: isGeneratingAR,
      disabled: isGeneratingAR,
      variant: 'ar',
      onClick: () => handleLiveARRef.current(),
    });

    return () => {
      setMobileDockAction(null);
    };
  }, [isOpen, product?.id, showSingleProductARModal, isScrolledPastImage, isScrolledPastPrimaryCta, isGeneratingAR, isFa]);

  if (!isOpen || !product) return null;

  const title =
    (isFa ? product.titleFa || product.nameFa : product.titleEn || product.nameEn) ||
    product.titleFa ||
    product.nameFa ||
    product.title ||
    '';
  const sellerName = product.sellerName || product.seller_name || (isFa ? 'نگارخانه همکار' : 'Partner gallery');
  const seller = allUserProfiles.find(
    profile => profile.uid === product.sellerId || profile.displayName === sellerName
  );
  const effectiveCatSlug = getEffectiveProductCategorySlug(product, categories);
  const categoryDef = resolveCategoryDef(effectiveCatSlug, categories);
  const baseType = resolveBaseType(effectiveCatSlug, categories);
  const isRug = baseType === 'rug';
  const isSculpture = baseType === 'sculpture';
  const hasGlbModel = Boolean(isSculpture && product.glbFileUrl);
  const officialCollection = product.collectionId
    ? storeCollections.find(c => c.id === product.collectionId)
    : undefined;
  const rating = getProductRating(product.id);
  const image = product.customTextureUrl || product.imageUrl;
  const artworkDescription = resolveProductDescription(product, isFa ? 'fa' : 'en');
  const isArDeepLink =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('ar') === '1';

  const orderingRules = resolveProductOrderingRules(product, categories);
  const sizeVariants: Array<{ id: string; label: string; widthCm: number; heightCm: number; price: number }> =
    Array.isArray(product.sizeVariants) ? product.sizeVariants : [];
  const selectedVariant =
    sizeVariants.length > 0
      ? sizeVariants.find((v) => v.id === selectedVariantId) || sizeVariants[0]
      : undefined;
  const activePrice = selectedVariant ? selectedVariant.price : product.price;
  const effectiveWidthCm = selectedVariant?.widthCm ?? product.width;
  const effectiveHeightCm = selectedVariant?.heightCm ?? product.height;

  const hasPrice =
    activePrice != null && Number.isFinite(Number(activePrice)) && Number(activePrice) > 0;
  const discountInfo = resolveEffectiveDiscount({ ...product, price: activePrice }, storeCollections);
  const stockStatus = getEffectiveStockStatus(product);
  const renewalDaysLeft = getRenewalRemainingDays(product);
  const renewableExpired = isRenewableExpired(product);
  const isOutOfStock = stockStatus !== 'in_stock';
  const selectedVariantKey = selectedVariant?.id || '';
  const cartLine = lines.find(
    (l) => l.productId === product.id && (l.variantId || '') === selectedVariantKey
  );
  const cartQty = cartLine?.quantity ?? 0;
  const isInCart = cartQty > 0;
  const unitLabel = isFa ? orderingRules.unitLabelFa : orderingRules.unitLabelEn;
  const maxOrderCap = orderingRules.maxOrderQty ?? 99;
  const variantCartPayload = selectedVariant
    ? {
        variantId: selectedVariant.id,
        variantLabel: selectedVariant.label,
        widthCm: selectedVariant.widthCm,
        heightCm: selectedVariant.heightCm,
      }
    : undefined;

  const stickyCtaDescriptor = resolveStickyCtaDescriptor({
    isFa,
    isPriceInquiry: Boolean(orderingRules.priceInquiryOnly),
    hasPrice,
    isOutOfStock,
    isInCart,
    inquirySent,
    inquiryLoading,
  });

  useEffect(() => {
    if (!isOpen || !product || showSingleProductARModal || showQrModal || !isScrolledPastPrimaryCta || !stickyCtaDescriptor) {
      setProductStickyCta(null);
      return;
    }
    setProductStickyCta({
      id: `sticky-cta-${product.id}`,
      label: stickyCtaDescriptor.label,
      mode: stickyCtaDescriptor.mode,
      inCart: stickyCtaDescriptor.mode === 'cart' ? isInCart : false,
      sent: stickyCtaDescriptor.mode === 'inquiry' ? inquirySent : false,
      loading: stickyCtaDescriptor.mode === 'inquiry' ? inquiryLoading : false,
      disabled: stickyCtaDescriptor.disabled,
      onClick: () => handleStickyActionRef.current(),
    });
    return () => {
      setProductStickyCta(null);
    };
  }, [
    isOpen,
    product?.id,
    showSingleProductARModal,
    showQrModal,
    isScrolledPastPrimaryCta,
    stickyCtaDescriptor?.label,
    stickyCtaDescriptor?.mode,
    stickyCtaDescriptor?.disabled,
    isInCart,
    inquirySent,
    inquiryLoading,
  ]);

  const launchChoice = (chooseMore: boolean) => {
    if (choice === 'decor') onLaunchDecor(product, chooseMore);
    if (choice === 'compare') onLaunchAtelier(product, chooseMore);
    setChoice(null);
  };

  const sellerAllowsDirectChat = Boolean(
    seller && !seller.isSuspended && seller.allowDirectChat === true
  );

  const handleProductChat = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای گفت‌وگو با هنرمند یا نگارخانه ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in to chat with the artist or gallery.'
      );
      return;
    }
    if (user.isSuspended) {
      setToastMessage(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است و امکان ارسال پیام ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود است و امکان ارسال پیام ندارید.'
          : 'Your account is suspended.'
      );
      setTimeout(() => setToastMessage(null), 5000);
      return;
    }
    window.dispatchEvent(
      new CustomEvent('npv-open-chat', {
        detail: {
          productRef: {
            id: product.id,
            title,
            sellerName,
            sellerId: product.sellerId,
            imageUrl: image || '',
          },
          requestedSellerId: product.sellerId,
          requestedSellerName: sellerName,
          requestedSellerMode: true,
        },
      })
    );
  };

  const handlePriceInquiry = async () => {
    if (!user) {
      openAuthModal(isFa ? 'برای استعلام قیمت ابتدا وارد حساب کاربری شوید.' : 'Please sign in to request a price.');
      return;
    }
    if (user.isSuspended) {
      setToastMessage(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است و امکان ثبت استعلام ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود است و امکان ثبت استعلام ندارید.'
          : 'Your account is suspended.'
      );
      setTimeout(() => setToastMessage(null), 5000);
      return;
    }
    if (inquirySent || inquiryLoading) return;
    setInquiryLoading(true);

    const success = await sendPriceInquiry({
      id: product.id,
      title,
      sellerName,
      sellerId: product.sellerId,
      imageUrl: image,
    });

    setInquiryLoading(false);
    if (success) {
      setInquirySent(true);
      setToastMessage(
        sellerAllowsDirectChat
          ? isFa
            ? `درخواست استعلام قیمت شما ثبت شد و مستقیم برای نگارخانه «${sellerName}» ارسال گردید.`
            : `Your price inquiry was sent directly to ${sellerName}.`
          : isFa
          ? 'درخواست استعلام قیمت شما ثبت شد و به تیم کیوریشن و پشتیبانی ارسال گردید.'
          : 'Your price inquiry has been submitted to admin.'
      );
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}${productPath(product, allUserProfiles, allProducts)}` : '';

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(shareUrl);
      setToastMessage(isFa ? 'لینک مستقیم اثر با موفقیت کپی شد.' : 'Artwork link copied to clipboard.');
      setTimeout(() => setToastMessage(null), 4000);
      setShowShareModal(false);
    } catch {
      setToastMessage(shareUrl);
    }
  };

  const handleShareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: isFa ? `مشاهده و پرو آنلاین اثر «${title}» در گالری هنر dotVisionX:` : `Check out ${title} on dotVisionX Art Gallery:`,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    setShowShareModal(true);
  };

  const handleLiveARClick = async () => {
    if (shouldOpenQrForLiveEnvironment()) {
      setShowQrModal(true);
      return;
    }
    if (isGeneratingAR) return;

    if (hasGlbModel && product.glbFileUrl) {
      setArDimensions({
        widthMeters: (effectiveWidthCm || 80) / 100,
        heightMeters: (effectiveHeightCm || 120) / 100,
      });
      setArUsdzUrl(null);
      setArGlbUrl(product.glbFileUrl);
      setShowSingleProductARModal(true);
      return;
    }

    setIsGeneratingAR(true);
    setToastMessage(
      isFa
        ? 'در حال آماده‌سازی نمایش زنده اثر در فضای شما...'
        : 'Preparing live space preview...'
    );

    try {
      const { generateSingleProductAR, triggerAppleQuickLook } = await import('../utils/singleProductARExporter');
      const result = await generateSingleProductAR({
        ...product,
        width: effectiveWidthCm,
        height: effectiveHeightCm,
        title,
        imageUrl: image || '',
        placementMode,
      });
      setIsGeneratingAR(false);
      setToastMessage(null);
      setArDimensions({ widthMeters: result.widthM, heightMeters: result.heightM });

      if (result.isApple && result.usdzUrl) {
        setArUsdzUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return result.usdzUrl!;
        });
        triggerAppleQuickLook(result.usdzUrl, image || '');
      } else if (result.glbUrl) {
        setArGlbUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return result.glbUrl!;
        });
        setShowSingleProductARModal(true);
      } else {
        onLaunchAR(product);
      }
    } catch (err) {
      console.error('AR Generation failed, falling back:', err);
      setIsGeneratingAR(false);
      setToastMessage(null);
      setToastMessage(isFa ? 'آماده‌سازی نمایش زنده در فضا انجام نشد. لطفاً دوباره تلاش کنید.' : 'Could not prepare live space view. Please try again.');
    }
  };

  handleLiveARRef.current = handleLiveARClick;
  handleStickyActionRef.current = () => {
    if (orderingRules.priceInquiryOnly || !hasPrice) {
      void handlePriceInquiry();
      return;
    }
    if (isOutOfStock) return;
    if (isInCart) {
      if (onOpenCart) onOpenCart();
      return;
    }
    add(product.id, orderingRules.maxOrderQty, variantCartPayload);
    setToastMessage(isFa ? 'به سبد انتخاب آثار اضافه شد.' : 'Added to selection basket.');
    setTimeout(() => setToastMessage(null), 3500);
  };

  const relatedProducts = rankSimilarArtworks(
    product,
    allProducts || [],
    categories,
    8,
    isProductPubliclyVisible
  );

  return (
    <div ref={pageContainerRef} className={`fixed inset-0 overflow-y-auto bg-[#F7F4EE] text-[#1C1B18] ${choice || showReviews || showShareModal || showSingleProductARModal || showARSettings ? 'z-[100]' : 'z-40'}`} dir={isFa ? 'rtl' : 'ltr'}>
      {toastMessage && (
        <div className="fixed top-4 start-1/2 -translate-x-1/2 z-60 flex items-center gap-2 rounded-2xl bg-[#2B2623] px-5 py-3 text-xs font-bold text-[#F7F4EE] shadow-xl animate-fade-in">
          <Check size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      <header className={`sticky top-0 z-10 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <button type="button" onClick={onClose} className="flex min-h-11 shrink-0 items-center gap-1.5 text-xs sm:text-sm font-bold text-[#1C1B18]">
            {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
            {isFa ? 'بازگشت' : 'Back'}
          </button>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} showCart={Boolean(onOpenCart)} />
            <button
              type="button"
              onClick={handleShareNative}
              aria-label={isFa ? 'اشتراک‌گذاری اثر' : 'Share artwork'}
              className="relative flex h-9 sm:h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-2.5 sm:px-3 text-xs font-bold text-[#2B2623] hover:border-[#9C7A54] transition cursor-pointer"
            >
              <Share2 size={15} />
              <span className="hidden sm:inline">{isFa ? 'اشتراک' : 'Share'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col px-4 pb-28 pt-5 sm:px-8 sm:pt-8">
        {isArDeepLink && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#9C7A54]/40 bg-[#EFE5D8] px-4 py-3 text-xs text-[#1C1B18] shadow-xs">
            <div className="flex items-center gap-2 font-bold">
              <Sparkles size={16} className="shrink-0 text-[#9C7A54]" />
              <span>
                {isFa
                  ? 'پیش‌نمایش زنده در فضا آماده است؛ برای دیدن اثر با دوربین گوشی دکمه زیر را لمس کنید.'
                  : 'Live space preview is ready — tap to open your camera view.'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLiveARClick}
              disabled={isGeneratingAR}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#2B2623] px-4 py-1.5 text-xs font-black text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer"
            >
              <Camera size={14} />
              <span>{isFa ? 'مشاهده زنده در محیط' : 'Live Space View'}</span>
            </button>
          </div>
        )}
        <div className="grid gap-7 md:grid-cols-2 md:gap-12">
          <div>
            <div
              ref={imageBoxRef}
              onTouchStart={event => {
                touchStartX.current = event.touches[0].clientX;
              }}
              onTouchEnd={event => {
                if (!hasGlbModel && touchStartX.current !== null && Math.abs(event.changedTouches[0].clientX - touchStartX.current) > 40) {
                  setImageSlide(current => (current === 0 ? 1 : 0));
                }
                touchStartX.current = null;
              }}
              className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[26px] bg-[#EFEAE0] border border-[#E2DBD0] shadow-xs"
            >
              {hasGlbModel && mediaViewMode === '3d' ? (
                <>
                  {React.createElement('model-viewer', {
                    src: product.glbFileUrl,
                    poster: image || undefined,
                    alt: title,
                    ar: true,
                    'ar-modes': 'webxr scene-viewer quick-look',
                    'ar-placement': isSculpture ? 'floor' : placementMode === 'wall' ? 'wall' : 'floor',
                    'camera-controls': true,
                    'auto-rotate': true,
                    'shadow-intensity': '1',
                    exposure: '1.05',
                    style: {
                      width: '100%',
                      height: '100%',
                      display: 'block',
                      background: 'radial-gradient(circle at 50% 42%, #FAF8F4 0%, #E7DFD2 100%)',
                    },
                  })}
                  <div className="pointer-events-none absolute top-3 start-3 flex items-center gap-1.5 rounded-full bg-[#181614]/85 px-3 py-1 text-[11px] font-bold text-[#F7F4EE] backdrop-blur-md">
                    <span>GLB 3D</span>
                    {product.glbFileSizeBytes ? (
                      <span dir="ltr" className="text-[#C4A47C] tabular-nums">
                        · {formatGlbSizeMb(product.glbFileSizeBytes)}
                      </span>
                    ) : null}
                  </div>
                </>
              ) : image && !imageFailed ? (
                <img
                  src={useProxy ? `/api/proxy-image?url=${encodeURIComponent(image)}` : image}
                  alt={title}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full ${imageSlide === 0 ? 'object-cover' : 'object-contain'}`}
                  onError={() => {
                    if (!useProxy && /^https?:\/\//i.test(image)) setUseProxy(true);
                    else setImageFailed(true);
                  }}
                />
              ) : (
                <ImageOff size={36} className="text-[#8A8177]" />
              )}
            </div>

            <div className="mt-3 flex justify-center gap-2">
              {hasGlbModel ? (
                <>
                  <button
                    type="button"
                    aria-pressed={mediaViewMode === '3d'}
                    onClick={() => setMediaViewMode('3d')}
                    className={`min-h-10 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                      mediaViewMode === '3d' ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' : 'bg-white text-[#1C1B18] border-[#E2DBD0]'
                    }`}
                  >
                    {isFa ? 'نمای ۳بعدی (GLB)' : '3D Model (GLB)'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={mediaViewMode === 'image'}
                    onClick={() => setMediaViewMode('image')}
                    className={`min-h-10 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                      mediaViewMode === 'image' ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' : 'bg-white text-[#1C1B18] border-[#E2DBD0]'
                    }`}
                  >
                    {isFa ? 'تصویر کاور' : 'Cover Image'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    aria-pressed={imageSlide === 0}
                    onClick={() => setImageSlide(0)}
                    className={`min-h-10 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                      imageSlide === 0 ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' : 'bg-white text-[#1C1B18] border-[#E2DBD0]'
                    }`}
                  >
                    {isFa ? 'نمای نزدیک' : 'Close view'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={imageSlide === 1}
                    onClick={() => setImageSlide(1)}
                    className={`min-h-10 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                      imageSlide === 1 ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' : 'bg-white text-[#1C1B18] border-[#E2DBD0]'
                    }`}
                  >
                    {isFa ? 'تصویر کامل' : 'Full image'}
                  </button>
                </>
              )}
            </div>

            <div className="mt-5 rounded-[24px] border border-[#D6CEC1] bg-gradient-to-b from-white via-[#FAF8F4] to-[#EFEAE0] p-4 sm:p-5 shadow-md">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
                  <Sparkles size={16} className="text-[#9C7A54]" />
                  <span>{isFa ? 'شبیه‌ساز و ابزارهای سه‌بعدی' : 'Interactive 3D & Live Studio'}</span>
                </span>
                <span className="rounded-lg bg-[#EFE5D8] border border-[#9C7A54]/30 px-2.5 py-0.5 text-[10px] font-black text-[#7D5F3E]">
                  {isFa ? 'پیش‌نمایش زنده' : 'Live View'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleLiveARClick}
                  disabled={isGeneratingAR}
                  data-testid="product-live-space-btn"
                  className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#2B2623] bg-[#2B2623] hover:bg-[#171412] px-3.5 py-2.5 text-start text-xs font-black text-[#F7F4EE] shadow-sm active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
                >
                  {isGeneratingAR ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                  ) : (
                    <Camera size={20} className="text-[#EFE5D8] shrink-0" />
                  )}
                  <div>
                    <span className="block">
                      {isGeneratingAR
                        ? (isFa ? 'در حال آماده‌سازی...' : 'Preparing...')
                        : (isFa ? 'مشاهده زنده در محیط' : 'Live Space View')}
                    </span>
                    <span className="block text-[10px] font-medium text-[#D6CEC1]">
                      {shouldOpenQrForLiveEnvironment()
                        ? (isFa ? 'اسکن سریع برای اجرا روی گوشی یا تبلت' : 'Scan to launch on phone or tablet')
                        : (isFa ? 'نمایش مستقیم با دوربین' : 'Instant camera preview')}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setChoice('compare')}
                  className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#D6CEC1] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1C1B18] shadow-2xs hover:border-[#9C7A54] hover:bg-[#FAF8F4] transition cursor-pointer"
                >
                  <Layers size={19} className="text-[#9C7A54] shrink-0" />
                  <div>
                    <span className="block">{isFa ? 'آتلیه مقایسه آثار' : 'Compare Atelier'}</span>
                    <span className="block text-[10px] font-normal text-[#6E675F]">
                      {isFa ? 'بررسی هم‌زمان چند اثر هنری' : 'Compare with others'}
                    </span>
                  </div>
                </button>

                {/* 3. Room Decor Fitting (for Rugs) */}
                {isRug && (
                  <button
                    type="button"
                    onClick={() => setChoice('decor')}
                    className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#D6CEC1] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#1C1B18] shadow-2xs hover:border-[#9C7A54] hover:bg-[#FAF8F4] transition cursor-pointer"
                  >
                    <LayoutGrid size={19} className="text-[#9C7A54] shrink-0" />
                    <div>
                      <span className="block">{isFa ? 'نمایش در فضای آماده' : 'Room Scene Fitting'}</span>
                      <span className="block text-[10px] font-normal text-[#6E675F]">
                        {isFa ? 'چیدمان در تالار و فضای زندگی' : 'In furnished gallery scene'}
                      </span>
                    </div>
                  </button>
                )}

                {/* 4. Layout Mode Settings */}
                <button
                  type="button"
                  onClick={() => setShowARSettings(open => !open)}
                  aria-expanded={showARSettings}
                  className={`flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs font-bold shadow-2xs transition cursor-pointer ${
                    showARSettings
                      ? 'border-[#2B2623] bg-[#EFEAE0] text-[#1C1B18]'
                      : 'border-[#D6CEC1] bg-white text-[#1C1B18] hover:border-[#9C7A54] hover:bg-[#FAF8F4]'
                  }`}
                >
                  <Box size={19} className="text-[#9C7A54] shrink-0" />
                  <div>
                    <span className="block">{isFa ? 'تنظیمات چیدمان و ابعاد' : 'Layout Mode & Surface Size'}</span>
                    <span className="block text-[10px] font-normal text-[#6E675F]">
                      {isFa ? 'تنظیم جهت نمایش، چیدمان و اندازه' : 'Configure placement, layout & size'}
                    </span>
                  </div>
                </button>

              </div>
              {showARSettings && <div className="mt-4 space-y-4 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4">
                {isSculpture ? (
                  <p className="text-xs leading-6 text-[#6E675F]">
                    {isFa
                      ? 'این مجسمه دارای مدل سه‌بعدی استاندارد GLB است و در مقیاس واقعی روی سطح زمین یا پایه نمایش داده می‌شود.'
                      : 'This sculpture uses a native GLB 3D model and anchors upright on floor surfaces in AR.'}
                  </p>
                ) : (
                  <div>
                    <p className="mb-2 text-xs font-bold text-[#1C1B18]">{isFa ? 'جهت نمایش در فضای شما' : 'Placement in your space'}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(['floor', 'wall'] as const).map(mode => <button type="button" key={mode} aria-pressed={placementMode === mode} onClick={() => setPlacementMode(mode)} className={`min-h-11 rounded-xl border px-3 text-xs font-bold cursor-pointer ${placementMode === mode ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]' : 'border-[#E2DBD0] bg-white text-[#1C1B18]'}`}>{mode === 'floor' ? (isFa ? 'افقی (زمین)' : 'Horizontal (floor)') : (isFa ? 'عمودی (دیوار)' : 'Vertical (wall)')}</button>)}
                    </div>
                  </div>
                )}
                <p className="text-xs text-[#6E675F]">{isFa ? 'این تنظیمات هنگام انتخاب «مشاهده زنده در محیط» اعمال می‌شوند.' : 'These settings apply when you start Live Space View.'}</p>
              </div>}
            </div>
          </div>

          {/* Right Column (Artwork Info, Valuation & Actions) */}
          <div>
            <p className="text-xs font-bold text-[#9C7A54]">
              {isFa ? 'اثر هنری نگارخانه همکار' : 'Partner gallery artwork'}
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-2xl font-black leading-snug sm:text-3xl text-[#1C1B18] flex-1 min-w-0">
                {title}
              </h1>
              <button
                type="button"
                onClick={handleProductChat}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#D6CEC1] bg-[#EFEAE0] px-3.5 py-2 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54] hover:bg-[#EFE5D8] active:scale-95 cursor-pointer"
              >
                <MessageSquare size={15} className="shrink-0 text-[#9C7A54]" />
                <span>{isFa ? 'گفت‌وگو با هنرمند' : 'Message Gallery'}</span>
              </button>
            </div>

            {sizeVariants.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'انتخاب ابعاد و نسخه موجود:' : 'Select Available Size:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {sizeVariants.map((variant) => {
                    const isSelectedVar = selectedVariant?.id === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`rounded-xl border px-3.5 py-2 text-start transition cursor-pointer ${
                          isSelectedVar
                            ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE] shadow-xs'
                            : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                        }`}
                      >
                        <span className="block text-xs font-black">{variant.label}</span>
                        <span className={`block text-[10px] tabular-nums mt-0.5 ${isSelectedVar ? 'text-[#EFE5D8]' : 'text-[#8A8177]'}`}>
                          {variant.widthCm}×{variant.heightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                          {!orderingRules.priceInquiryOnly && variant.price > 0
                            ? ` · ${variant.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Gallery & Favorite */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onViewSellerBoutique?.(seller?.uid || sellerName)}
                className="flex items-center gap-2 text-sm font-bold text-[#9C7A54] hover:text-[#7D5F3E] hover:underline cursor-pointer"
              >
                <Store size={18} />
                <span>{sellerName}</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareNative}
                  aria-label={isFa ? 'اشتراک‌گذاری' : 'Share'}
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] transition cursor-pointer"
                >
                  <Share2 size={16} />
                  <span>{isFa ? 'اشتراک' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={favorites.includes(product.id)}
                  onClick={() => toggleFavorite(product.id)}
                  className="flex min-h-11 items-center gap-2 rounded-full border border-[#E2DBD0] bg-white px-4 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] transition cursor-pointer"
                >
                  <Heart
                    size={17}
                    className={favorites.includes(product.id) ? 'fill-[#9E3333] text-[#9E3333]' : ''}
                  />
                  <span>{isFa ? 'علاقه‌مندی' : 'Favorite'}</span>
                </button>
              </div>
            </div>

            {/* Prominent Curatorial Description & Artwork Summary */}
            <section aria-label={isFa ? 'توضیحات اثر هنری' : 'Artwork description'} className="mt-5 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 sm:p-5">
              <h2 className="text-xs font-black text-[#9C7A54]">
                {isFa ? 'معرفی و توضیحات اثر' : 'About This Artwork'}
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-[#1C1B18]">
                {artworkDescription ||
                  (isFa
                    ? 'اثر هنری منتخب نگارخانه؛ مشخصات فنی، ابعاد و اصالت اثر در کادر مشخصات پایین درج شده است.'
                    : 'Curated gallery artwork. Full dimensions, material, and provenance details are listed below.')}
              </p>
            </section>

            {/* PRICE & PRICE INQUIRY SECTION */}
            <div className="mt-6 rounded-2xl border border-[#E2DBD0] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-[#8A8177]">
                  {orderingRules.priceInquiryOnly
                    ? isFa
                      ? 'وضعیت ارزش‌گذاری اثر'
                      : 'Category Valuation Policy'
                    : isFa
                    ? 'ارزش اعلام‌شده نگارخانه'
                    : 'Gallery price'}
                </p>
                {!orderingRules.priceInquiryOnly && hasPrice && discountInfo.hasDiscount ? (
                  <span className="rounded-xl bg-[#9E3333] px-2.5 py-0.5 text-[11px] font-black text-white tabular-nums">
                    {isFa
                      ? `${discountInfo.discountPercent.toLocaleString('fa-IR')}٪ شرایط ویژه (${
                          discountInfo.source === 'collection' ? 'مجموعه' : 'اثر'
                        })`
                      : `${discountInfo.discountPercent}% OFF (${discountInfo.source})`}
                  </span>
                ) : orderingRules.priceInquiryOnly || !hasPrice ? (
                  <span className="rounded-xl bg-[#FAF1E2] border border-[#E2DBD0] px-2.5 py-0.5 text-[11px] font-bold text-[#A66E24]">
                    {isFa ? 'نیازمند استعلام ارزش' : 'Price Inquiry Required'}
                  </span>
                ) : null}
              </div>

              {orderingRules.priceInquiryOnly || !hasPrice ? (
                <div className="mt-3 flex flex-col gap-2.5">
                  {orderingRules.priceInquiryOnly && orderingRules.showLastPriceOnInquiry && hasPrice ? (
                    <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF1E2]/70 p-3.5 text-xs leading-6 text-[#1C1B18]">
                      <p className="font-bold">
                        {isFa
                          ? `آخرین ارزش ثبت‌شده برای این اثر ${Number(activePrice).toLocaleString('fa-IR')} تومان بوده ولی با توجه به اصالت و تغییرات، برای دریافت ارزش روز روی دکمه استعلام کلیک کنید.`
                          : `The last recorded valuation for this piece was ${Number(activePrice).toLocaleString('en-US')} tomans; please inquire below for current availability and valuation.`}
                      </p>
                      <p className="mt-1.5 text-[11px] text-[#6E675F]">
                        {sellerAllowsDirectChat
                          ? isFa
                            ? `درخواست شما مستقیم به گفت‌وگوی نگارخانه «${sellerName}» ارسال می‌شود.`
                            : `Your inquiry will be sent directly to ${sellerName}.`
                          : isFa
                          ? 'درخواست شما برای بررسی و اعلام ارزش روز به کیوریتور گالری ارسال می‌شود.'
                          : 'Your inquiry will be routed to curatorial support.'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#6E675F] leading-6">
                      {sellerAllowsDirectChat
                        ? isFa
                          ? `ارزش‌گذاری این اثر به‌صورت استعلامی ثبت شده است. با زدن دکمه زیر، درخواست شما مستقیم در گفت‌وگوی نگارخانه «${sellerName}» ثبت می‌شود.`
                          : `Valuation is determined on demand. Click below to message ${sellerName} directly.`
                        : isFa
                        ? 'ارزش‌گذاری این اثر با توجه به اصالت، نسخه یا ابعاد سفارشی به‌صورت استعلامی است. با زدن دکمه زیر، درخواست شما فوراً به پشتیبانی گالری ارسال می‌شود.'
                        : 'Valuation for this artwork is quoted on demand. Click below to submit an instant inquiry.'}
                    </p>
                  )}

                  <div ref={primaryCtaRef}>
                    <button
                      type="button"
                      disabled={inquirySent || inquiryLoading}
                      onClick={handlePriceInquiry}
                      className={`mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition shadow-xs cursor-pointer ${
                        inquirySent
                          ? 'bg-[#2F684E] text-white cursor-default'
                          : 'bg-[#9C7A54] text-white hover:bg-[#7D5F3E]'
                      }`}
                    >
                      {inquiryLoading ? (
                        <span className="flex items-center gap-2">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                          <span>{isFa ? 'در حال ارسال استعلام...' : 'Sending inquiry...'}</span>
                        </span>
                      ) : inquirySent ? (
                        <span className="flex items-center gap-2">
                          <Check size={18} />
                          <span>
                            {sellerAllowsDirectChat
                              ? isFa
                                ? '✓ درخواست استعلام مستقیم به نگارخانه ارسال شد'
                                : '✓ Inquiry Sent to Gallery'
                              : isFa
                              ? '✓ درخواست استعلام برای مدیریت گالری ارسال شد'
                              : '✓ Inquiry Submitted to Curator'}
                          </span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <MessageSquare size={17} />
                          <span>{isFa ? 'استعلام ارزش اثر' : 'Inquire Valuation'}</span>
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ) : discountInfo.hasDiscount && discountInfo.originalPrice != null && discountInfo.finalPrice != null ? (
                <div className="mt-2 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                    <span className="text-sm font-bold text-[#8A8177] line-through">
                      {discountInfo.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                    </span>
                    <span className="text-2xl font-black text-[#9E3333]">
                      {discountInfo.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#2F684E] tabular-nums">
                    <span>
                      {isFa
                        ? `کاهش ویژه: ${discountInfo.savingsAmount.toLocaleString('fa-IR')} تومان`
                        : `You save ${discountInfo.savingsAmount.toLocaleString('en-US')} T`}
                    </span>
                    {discountInfo.endsAt && (
                      <span className="text-[#8A8177]">
                        · {isFa ? 'اعتبار تا' : 'Ends'}: {new Date(discountInfo.endsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-2xl font-black text-[#1C1B18] tabular-nums">
                  {Number(activePrice).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                  <span className="ms-2 text-xs font-bold text-[#8A8177]">/ {unitLabel}</span>
                </p>
              )}
            </div>

            {/* Status Notice Banner if Acquired / Unavailable */}
            {isOutOfStock && (
              <div
                className={`mt-4 rounded-2xl border p-3.5 text-xs font-bold leading-6 ${
                  stockStatus === 'out_of_stock_permanent' || renewableExpired
                    ? 'border-[#E2DBD0] bg-[#FAEAEA] text-[#9E3333]'
                    : 'border-[#E2DBD0] bg-[#FAF1E2] text-[#A66E24]'
                }`}
              >
                {stockStatus === 'out_of_stock_permanent'
                  ? isFa
                    ? 'این اثر به مجموعه خصوصی واگذار شده و از نمایشگاه عمومی خارج شده است.'
                    : 'This artwork has been permanently acquired and removed from public exhibition.'
                  : renewableExpired
                  ? isFa
                    ? 'مهلت تمدید نمایش این اثر به پایان رسیده است و در آرشیو قرار دارد.'
                    : 'The exhibition renewal window for this artwork has expired.'
                  : isFa
                  ? `رزرو یا ناموجود موقت (در انتظار تمدید توسط هنرمند یا نگارخانه${renewalDaysLeft != null ? ` · ${renewalDaysLeft.toLocaleString('fa-IR')} روز تا پایان مهلت` : ''})`
                  : `Temporarily unavailable${renewalDaysLeft != null ? ` (${renewalDaysLeft} days remaining)` : ''}`}
              </div>
            )}

            {/* Selection Basket Action + Toggleable Add/Cancel + Unit Stepper */}
            {!orderingRules.priceInquiryOnly && hasPrice && (
              <div className="mt-4 space-y-2">
                <div ref={primaryCtaRef} className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      if (isInCart) {
                        remove(product.id, selectedVariant?.id);
                      } else {
                        add(product.id, orderingRules.maxOrderQty, variantCartPayload);
                      }
                    }}
                    className={`min-h-12 flex-1 rounded-xl px-5 text-sm font-bold transition shadow-sm cursor-pointer ${
                      isOutOfStock
                        ? 'bg-[#EFEAE0] text-[#8A8177] cursor-not-allowed'
                        : isInCart
                        ? 'border-2 border-[#2B2623] bg-[#EFE5D8] text-[#1C1B18] hover:border-[#9E3333] hover:bg-[#FAEAEA] hover:text-[#9E3333]'
                        : 'bg-[#2B2623] text-[#F7F4EE] hover:bg-[#171412]'
                    }`}
                  >
                    {isOutOfStock
                      ? isFa
                        ? 'در حال حاضر واگذار شده است'
                        : 'Currently Unavailable'
                      : isInCart
                      ? isFa
                        ? '✓ در سبد انتخاب آثار (کلیک مجدد برای لغو)'
                        : '✓ In Selection Basket (Click to remove)'
                      : isFa
                      ? `افزودن به سبد انتخاب آثار`
                      : `Add to selection basket`}
                  </button>

                  {!isOutOfStock && (
                    <div className="flex min-h-12 items-center rounded-xl border border-[#E2DBD0] bg-white px-1.5 shadow-2xs">
                      <button
                        type="button"
                        disabled={!isInCart}
                        onClick={() => {
                          if (cartQty <= 1) remove(product.id, selectedVariant?.id);
                          else setQuantity(product.id, cartQty - 1, orderingRules.maxOrderQty, selectedVariant?.id);
                        }}
                        aria-label={isFa ? 'کاهش تعداد' : 'Decrease quantity'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-35 transition cursor-pointer"
                      >
                        <Minus size={15} />
                      </button>

                      <span className="min-w-16 px-2 text-center text-xs font-black text-[#1C1B18] tabular-nums">
                        {(cartQty || 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {unitLabel}
                      </span>

                      <button
                        type="button"
                        disabled={cartQty >= maxOrderCap}
                        onClick={() => {
                          if (!isInCart) add(product.id, orderingRules.maxOrderQty, variantCartPayload);
                          else setQuantity(product.id, cartQty + 1, orderingRules.maxOrderQty, selectedVariant?.id);
                        }}
                        aria-label={isFa ? 'افزایش تعداد' : 'Increase quantity'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-35 transition cursor-pointer"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  )}

                  {isInCart && !isOutOfStock && onOpenCart && (
                    <button
                      type="button"
                      onClick={onOpenCart}
                      className="min-h-12 rounded-xl border border-[#2B2623] bg-white px-4 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                    >
                      {isFa ? 'مشاهده سبد انتخاب' : 'View Basket'}
                    </button>
                  )}
                </div>

                {!isOutOfStock && (
                  <p className="text-[11px] font-medium text-[#6E675F] tabular-nums">
                    {orderingRules.maxOrderQty === 1
                      ? isFa
                        ? `واحد انتخاب: ${unitLabel} · اثر منحصربه‌فرد (حداکثر ۱ ${unitLabel} در هر انتخاب)`
                        : `Unit: ${unitLabel} · Unique piece (max 1 ${unitLabel} per order)`
                      : orderingRules.maxOrderQty != null
                      ? isFa
                        ? `واحد انتخاب: ${unitLabel} · سقف مجاز: حداکثر ${orderingRules.maxOrderQty.toLocaleString('fa-IR')} ${unitLabel}`
                        : `Unit: ${unitLabel} · Limit: max ${orderingRules.maxOrderQty} ${unitLabel}`
                      : isFa
                      ? `واحد محاسبه و ثبت: ${unitLabel}`
                      : `Unit: ${unitLabel}`}
                  </p>
                )}
              </div>
            )}

            {/* Specs Grid */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              {categoryDef && (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'دسته‌بندی' : 'Category'}</span>
                  <span className="mt-1 block text-sm font-bold text-[#1C1B18]">{isFa ? categoryDef.nameFa : categoryDef.nameEn}</span>
                </div>
              )}
              {officialCollection && (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'مجموعه نگارخانه' : 'Gallery Collection'}</span>
                  <span className="mt-1 block text-sm font-bold text-[#1C1B18]">{isFa ? officialCollection.nameFa : officialCollection.nameEn || officialCollection.nameFa}</span>
                </div>
              )}
              {product.material && (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'متریال / تکنیک' : 'Material'}</span>
                  <span className="mt-1 block text-sm font-bold text-[#1C1B18]">{product.material}</span>
                </div>
              )}
              {effectiveWidthCm > 0 && effectiveHeightCm > 0 && (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'ابعاد' : 'Dimensions'}</span>
                  <span className="mt-1 block text-sm font-bold text-[#1C1B18] tabular-nums">
                    {effectiveWidthCm} × {effectiveHeightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                  </span>
                </div>
              )}
              {hasGlbModel && product.glbFileSizeBytes ? (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'حجم فایل سه‌بعدی (GLB)' : '3D Model File (GLB)'}</span>
                  <span dir="ltr" className="mt-1 inline-block text-sm font-bold text-[#1C1B18] tabular-nums">
                    {formatGlbSizeMb(product.glbFileSizeBytes)}
                  </span>
                </div>
              ) : null}
              {product.color && (
                <div className="rounded-xl bg-white p-3 border border-[#E2DBD0]">
                  <span className="block text-xs text-[#8A8177]">{isFa ? 'پالت رنگی' : 'Color'}</span>
                  <span className="mt-1 block text-sm font-bold text-[#1C1B18]">{product.color}</span>
                </div>
              )}
            </div>

            {/* Tags */}
            {Array.isArray(product.tags) && product.tags.filter((t: string) => !(officialCollection && t.startsWith('collection:'))).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {Array.from(
                  new Set(
                    product.tags
                      .filter((t: string) => !(officialCollection && t.startsWith('collection:')))
                      .map((tag: string) => {
                        if (tag.startsWith('collection:')) {
                          return `${isFa ? 'مجموعه' : 'Collection'}: ${tag.slice(11)}`;
                        }
                        if (isFa && /(واقعیت_افزوده|واقعیت افزوده|شبیه‌ساز_AR|پرو_آنلاین_AR|^AR$)/i.test(tag)) {
                          return 'مشاهده_در_فضا';
                        }
                        return tag;
                      })
                  )
                ).map((displayTag: string) => (
                  <span
                    key={displayTag}
                    className="rounded-full bg-white px-3 py-1 text-xs text-[#6E675F] border border-[#E2DBD0]"
                  >
                    {displayTag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Related & Recommended Artworks Section */}
        {relatedProducts.length > 0 && (
          <section className="mt-12 border-t border-[#E2DBD0] pt-8">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-black text-[#1C1B18]">
                  {isFa ? 'آثار هم‌سبک و پیشنهادی' : 'Related & Curated Artworks'}
                </h2>
                <p className="mt-1 text-xs text-[#8A8177]">
                  {isFa
                    ? 'آثار هم‌خوان از همین دسته و نگارخانه برای مقایسه و انتخاب'
                    : 'Matching works from this category and gallery for comparison'}
                </p>
              </div>
              <span className="text-xs font-bold text-[#1C1B18] bg-[#EFEAE0] px-3 py-1 rounded-full">
                {relatedProducts.length} {isFa ? 'اثر مشابه' : 'works'}
              </span>
            </div>

            <div className="-mx-2 flex gap-3.5 overflow-x-auto px-2 pb-2 scrollbar-none">
              {relatedProducts.map(relItem => {
                const relTitle = isFa ? (relItem.titleFa || relItem.titleEn) : (relItem.titleEn || relItem.titleFa);
                const relImg = relItem.imageUrl;
                const relRules = resolveProductOrderingRules(relItem, categories);
                const relHasPrice = relItem.price != null && Number.isFinite(Number(relItem.price)) && Number(relItem.price) > 0;
                const relDisc = resolveEffectiveDiscount(relItem, storeCollections);

                return (
                  <button
                    key={relItem.id}
                    type="button"
                    onClick={() => {
                      setActiveProduct(relItem);
                      onSelectProduct?.(relItem);
                      pageContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="relative flex w-44 sm:w-52 shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white text-start transition-all duration-200 hover:-translate-y-1 hover:border-[#9C7A54] hover:shadow-md group cursor-pointer"
                  >
                    {!relRules.priceInquiryOnly && relDisc.hasDiscount && (
                      <span className="absolute start-2 top-2 z-10 rounded-lg bg-[#9E3333] px-2 py-0.5 text-[10px] font-black text-white shadow-sm tabular-nums">
                        {isFa ? `${relDisc.discountPercent.toLocaleString('fa-IR')}٪` : `-${relDisc.discountPercent}%`}
                      </span>
                    )}
                    <div className="aspect-square w-full overflow-hidden bg-[#EFEAE0]">
                      {relImg ? (
                        <img
                          src={relImg}
                          alt={relTitle}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#8A8177]">
                          <ImageOff size={24} />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-3">
                      <span className="line-clamp-1 text-xs font-black text-[#1C1B18] group-hover:text-[#9C7A54]">
                        {relTitle}
                      </span>
                      <span className="mt-1 line-clamp-1 text-[11px] text-[#8A8177]">
                        {relItem.sellerName || (isFa ? 'نگارخانه همکار' : 'Partner Gallery')}
                      </span>
                      <div className="mt-2.5 pt-2 border-t border-[#EFEAE0] flex items-center justify-between">
                        {!relRules.priceInquiryOnly && relHasPrice ? (
                          relDisc.hasDiscount && relDisc.originalPrice != null && relDisc.finalPrice != null ? (
                            <span className="flex flex-wrap items-center gap-1.5 tabular-nums">
                              <span className="text-[10px] text-[#8A8177] line-through">
                                {relDisc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                              </span>
                              <span className="text-xs font-black text-[#9E3333]">
                                {relDisc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#1C1B18] tabular-nums">
                              {Number(relItem.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] font-bold text-[#A66E24] bg-[#FAF1E2] px-2 py-0.5 rounded-md">
                            {isFa ? 'استعلام ارزش' : 'Inquiry'}
                          </span>
                        )}
                        <span className="text-[10px] text-[#9C7A54] font-bold group-hover:underline">
                          {isFa ? 'مشاهده' : 'View'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <RecentlyViewedSection
          products={(allProducts || []).filter((p) => isProductPubliclyVisible(p))}
          categories={categories}
          language={language}
          excludeProductId={product.id}
          variant="details"
          onSelectProduct={(recentItem) => {
            setActiveProduct(recentItem);
            onSelectProduct?.(recentItem);
            pageContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Reviews Section */}
        <section className="mt-12 border-t border-[#E2DBD0] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-[#1C1B18]">{isFa ? 'دیدگاه‌های مخاطبان و مجموعه‌داران' : 'Collector Reviews'}</h2>
              <p className="mt-1 text-xs text-[#8A8177] tabular-nums">
                {rating.reviewCount
                  ? `${rating.avgRating.toFixed(1)} / 5 · ${rating.reviewCount} ${isFa ? 'دیدگاه' : 'reviews'}`
                  : isFa
                  ? 'هنوز دیدگاهی ثبت نشده است.'
                  : 'No reviews yet.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReviews(true)}
              className="min-h-11 rounded-full border border-[#D6CEC1] bg-white px-5 text-xs font-bold text-[#1C1B18] hover:bg-[#EFEAE0] transition cursor-pointer"
            >
              {isFa ? 'ثبت و مشاهده دیدگاه‌ها' : 'Read and write reviews'}
            </button>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {rating.reviews.slice(0, 4).map(review => (
              <article key={review.id} className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
                <div className="flex justify-between gap-3 text-xs font-bold text-[#1C1B18]">
                  <span>{review.userName}</span>
                  <span className="tabular-nums text-[#9C7A54]">{review.rating} / 5</span>
                </div>
                <p className="mt-2.5 whitespace-pre-line text-sm leading-7 text-[#6E675F]">{review.comment}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Public Collector Q&A Section */}
        <ProductQASection
          productId={product.id}
          sellerId={product.sellerId}
          language={language}
        />

        {seller?.companySlogan && (
          <p className="mt-8 text-xs text-[#8A8177] border-t border-[#E2DBD0] pt-4">{seller.companySlogan}</p>
        )}
      </main>

      {/* Choice Modal (Choose more or just this) */}
      {choice && (
        <div
          className="fixed inset-0 z-20 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="choice-title"
        >
          <div className="w-full max-w-md rounded-[24px] border border-[#E2DBD0] bg-white p-6 shadow-xl">
            <h2 id="choice-title" className="text-lg font-black text-[#1C1B18]">
              {isFa ? 'آثار دیگری هم اضافه می‌کنید؟' : 'Add more artworks?'}
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#6E675F]">
              {isFa
                ? 'این اثر در انتخاب شما می‌ماند؛ می‌توانید تا چهار اثر دیگر از همین دسته برای مقایسه اضافه کنید.'
                : 'This artwork stays selected. You can add up to four more from the same category.'}
            </p>
            <div className="mt-6 grid gap-2">
              <button
                type="button"
                onClick={() => launchChoice(true)}
                className="min-h-12 rounded-xl bg-[#2B2623] px-4 text-sm font-bold text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer"
              >
                {isFa ? 'بله، انتخاب آثار دیگر' : 'Yes, choose more'}
              </button>
              <button
                type="button"
                onClick={() => launchChoice(false)}
                className="min-h-12 rounded-xl border border-[#D6CEC1] px-4 text-sm font-bold text-[#1C1B18] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                {isFa ? 'نه، فقط همین اثر' : 'No, just this artwork'}
              </button>
              <button
                type="button"
                onClick={() => setChoice(null)}
                className="min-h-11 text-xs text-[#8A8177] hover:underline cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reviews Modal */}
      {showReviews && (
        <ProductReviewsModal
          isOpen
          onClose={() => setShowReviews(false)}
          productId={product.id}
          productTitle={title}
          sellerId={product.sellerId || 'system-preset'}
          sellerName={sellerName}
          language={language}
        />
      )}

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[24px] border border-[#E2DBD0] bg-white p-5 shadow-2xl text-start">
            <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-3">
              <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                <Share2 size={16} className="text-[#9C7A54]" />
                <span>{isFa ? 'اشتراک‌گذاری اثر هنری' : 'Share Artwork'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EFEAE0] text-[#6E675F] hover:bg-[#E2DBD0] transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#6E675F]">
              {isFa
                ? 'پیوند نمایش در فضا و شناسنامه این اثر را با دوستان، طراحان و مجموعه‌داران به اشتراک بگذارید:'
                : 'Share this artwork AR preview and curatorial specs with friends or collectors:'}
            </p>

            <div className="mt-4 space-y-2">
              {/* Copy link */}
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3 text-xs font-bold text-[#1C1B18] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Copy size={16} className="text-[#9C7A54]" />
                  <span>{isFa ? 'کپی لینک مستقیم اثر' : 'Copy Direct Link'}</span>
                </span>
                <span className="text-[11px] text-[#8A8177]">{isFa ? 'کلیک کنید' : 'Click'}</span>
              </button>

              {/* WhatsApp */}
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `${title}\n${isFa ? 'مشاهده و نمایش در فضا در گالری هنر dotVisionX:' : 'View on dotVisionX Art Gallery:'}\n${shareUrl}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#E8F2EC] p-3 text-xs font-bold text-[#2F684E] hover:opacity-90 transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-[#2F684E] ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در واتس‌اپ' : 'Share via WhatsApp'}</span>
                </span>
                <span className="text-[11px] text-[#2F684E]">WhatsApp</span>
              </a>

              {/* Telegram */}
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
                  `${title} - ${isFa ? 'مشاهده زنده در محیط در گالری هنر dotVisionX' : 'dotVisionX Art Gallery Live Space Preview'}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] p-3 text-xs font-bold text-[#1C1B18] hover:bg-[#EFE5D8] transition"
              >
                <span className="flex items-center gap-2">
                  <Send size={16} className={`text-[#9C7A54] ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال در تلگرام' : 'Share via Telegram'}</span>
                </span>
                <span className="text-[11px] text-[#6E675F]">Telegram</span>
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Full-Screen Android / WebXR High-Resolution Engine Modal */}
      {showSingleProductARModal && arGlbUrl && (
        <div className="fixed inset-0 z-[999] bg-[#181614]/95 backdrop-blur-xl flex flex-col p-3 md:p-6">
          <div className="flex items-center justify-between gap-3 pb-3 mb-2 border-b border-white/10 text-[#F7F4EE] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Camera className="w-5 h-5 text-[#C4A47C] shrink-0" />
              <h3 className="text-sm font-black text-[#F7F4EE] truncate">
                {title || (isFa ? 'نمایش زنده سه‌بعدی در محیط' : 'Live 3D Space Preview')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowSingleProductARModal(false);
                if (arGlbUrl && arGlbUrl.startsWith('blob:')) URL.revokeObjectURL(arGlbUrl);
                setArGlbUrl(null);
              }}
              className="min-h-10 px-4 py-1.5 bg-[#2B2623] hover:bg-[#3A332F] text-[#F7F4EE] rounded-xl text-xs font-bold border border-white/15 transition cursor-pointer shrink-0"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
          <div className="flex-1 min-h-0 w-full rounded-2xl overflow-hidden border border-white/15 relative bg-[#141210] shadow-2xl">
            <AndroidAREngine
              gltfUrl={arGlbUrl}
              usdzUrl={arUsdzUrl}
              title={title}
              dimensions={arDimensions}
              placementMode={isSculpture ? 'floor' : placementMode}
              category={isSculpture ? 'sculpture' : placementMode === 'wall' ? 'wall-non-repeatable' : 'floor-non-repeatable'}
              arExposure={1.08}
              arToneMapping="neutral"
              arShadowIntensity={1.15}
              arEnvironmentImage="neutral"
              isLight={false}
              isFa={isFa}
              className="w-full h-full"
            />
          </div>
        </div>
      )}
      <ARQrModal
        isOpen={showQrModal}
        onClose={() => setShowQrModal(false)}
        title={title}
        sellerName={sellerName}
        imageUrl={image || undefined}
        qrUrl={buildArtworkQrUrl(
          typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
          productPath(product, allUserProfiles, allProducts),
          true
        )}
        language={language}
        onOpenDirectAR={shouldOpenQrForLiveEnvironment() ? undefined : handleLiveARClick}
      />
    </div>
  );
}
