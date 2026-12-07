import React, { useState, useMemo, useEffect, useRef } from 'react';
import { localAuthMode } from '../lib/localAuth';
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Store,
  Layers3,
  Images,
  Box,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Truck,
  MapPin,
  CheckCircle,
  FileText,
  Printer,
  Phone,
  User,
  X,
  ShieldCheck,
  Check,
  Sparkles,
  TicketPercent,
  ImageOff,
  Globe,
} from 'lucide-react';
import { Language } from '../types';
import { ProductItem, UserAddress, DiscountCoupon } from '../types/database';
import { useCart, type CartLine } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { createSlug } from '../utils/seo';
import { showAppToast } from './common/Toast';
import { logServerEvent } from '../utils/serverLogger';
import { secureGetItem, secureSetItem } from '../utils/secureStorage';
import {
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { resolveEffectiveDiscount } from '../utils/discount';
import { calculateCouponDiscount } from '../utils/coupon';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import AddressLocationMap from './common/AddressLocationMap';
import { validateShippingDetails, normalizeReceiptNumber } from '../utils/orderValidation';
import { resolveProductDescription } from '../utils/galleryFilters';
import { setAppLanguage } from '../i18n';
import {
  INPUT_LIMITS,
  sanitizeCodeInput,
  sanitizeNumericString,
  sanitizePhoneInput,
  sanitizeTextInput,
} from '../utils/inputSanitizer';

function createOrderRequestKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

interface CartPageProps {
  language: Language;
  onBack: () => void;
  onOpenProduct: (product: ProductItem) => void;
  onLaunch3DSim: (product: ProductItem) => void;
  onLaunchAtelier?: (products: ProductItem[]) => void;
  onLaunchDecor?: (products: ProductItem[]) => void;
  onOpenStore?: (storeIdentifier: string) => void;
  onContinueShopping?: () => void;
}



export default function CartPage({
  language,
  onBack,
  onOpenProduct,
  onLaunch3DSim,
  onLaunchAtelier,
  onLaunchDecor,
  onOpenStore,
  onContinueShopping,
}: CartPageProps) {
  const { lines, setQuantity, remove, clear } = useCart();
  const { products, allUserProfiles, loading, user, openAuthModal, categories, storeCollections, isPreviewMode } = useAuth();
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();

  const cartProducts = useMemo(
    () =>
      lines
        .map((line) => {
          const product = products.find((p) => p.id === line.productId);
          return { line, product };
        })
        .filter((item): item is { line: CartLine; product: ProductItem } =>
          Boolean(item.product)
        ),
    [lines, products]
  );

  // Group cart items by effective category slug
  const groupedCart = useMemo(() => {
    const groups = new Map<string, typeof cartProducts>();
    for (const item of cartProducts) {
      const catSlug = getEffectiveProductCategorySlug(item.product, categories);
      const list = groups.get(catSlug) || [];
      list.push(item);
      groups.set(catSlug, list);
    }
    const orderedSlugs: string[] = [
      ...categories.map((c) => c.slug).filter((slug) => groups.has(slug)),
      ...Array.from(groups.keys()).filter((slug) => !categories.some((c) => c.slug === slug)),
    ];
    return orderedSlugs.map((slug) => {
      const def = resolveCategoryDef(slug, categories);
      const label = def ? (isFa ? def.nameFa : def.nameEn) : slug;
      return {
        category: slug,
        label,
        items: groups.get(slug) || [],
      };
    });
  }, [cartProducts, categories, isFa]);

  const rugProducts = useMemo(
    () =>
      cartProducts
        .filter(({ product }) => resolveBaseType(product.categorySlug || product.category, categories) === 'rug')
        .map((cp) => cp.product),
    [cartProducts, categories]
  );

  const totalQuantity = lines.reduce((acc, l) => acc + l.quantity, 0);

  const resolveLineUnitPrice = (line: CartLine, product: ProductItem): number | null => {
    const matchedVariant = line.variantId
      ? product.sizeVariants?.find((v) => v.id === line.variantId)
      : undefined;
    if (matchedVariant && Number.isFinite(matchedVariant.price)) {
      return matchedVariant.price;
    }
    return product.price ?? null;
  };

  const totalOriginalPrice = cartProducts.reduce((acc, { line, product }) => {
    const unitRaw = resolveLineUnitPrice(line, product);
    if (unitRaw != null && Number.isFinite(unitRaw)) {
      return acc + unitRaw * line.quantity;
    }
    return acc;
  }, 0);

  const totalPrice = cartProducts.reduce((acc, { line, product }) => {
    const unitRaw = resolveLineUnitPrice(line, product);
    const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
    if (disc.finalPrice != null && Number.isFinite(disc.finalPrice)) {
      return acc + disc.finalPrice * line.quantity;
    }
    return acc;
  }, 0);

  const totalDiscountSavings = Math.max(0, totalOriginalPrice - totalPrice);

  const inquiryBlockedItems = useMemo(
    () =>
      cartProducts.filter(({ line, product }) => {
        const rules = resolveProductOrderingRules(product, categories);
        const unitRaw = resolveLineUnitPrice(line, product);
        return rules.priceInquiryOnly || unitRaw == null;
      }),
    [cartProducts, categories]
  );
  const hasInquiryOnlyItems = inquiryBlockedItems.length > 0;

  // Interactive decision prompt + up-to-5 selection state
  const [wantsFinalSelection, setWantsFinalSelection] = useState<'ask' | 'atelier' | 'decor'>('ask');
  const [selectedAtelierCategory, setSelectedAtelierCategory] = useState<string>(() =>
    groupedCart[0]?.category || 'rug'
  );
  const [selectedAtelierIds, setSelectedAtelierIds] = useState<string[]>([]);
  const [selectedDecorIds, setSelectedDecorIds] = useState<string[]>([]);

  // Keep defaults synced sensibly when cart items load or change
  useEffect(() => {
    if (groupedCart.length > 0 && !groupedCart.some((g) => g.category === selectedAtelierCategory)) {
      setSelectedAtelierCategory(groupedCart[0].category);
    }
  }, [groupedCart, selectedAtelierCategory]);

  useEffect(() => {
    const categoryItems =
      groupedCart.find((g) => g.category === selectedAtelierCategory)?.items.map((i) => i.product.id) || [];
    setSelectedAtelierIds((prev) => {
      const valid = prev.filter((id) => categoryItems.includes(id));
      if (valid.length > 0) return valid.slice(0, 5);
      return categoryItems.slice(0, 5);
    });
  }, [groupedCart, selectedAtelierCategory]);

  useEffect(() => {
    const validRugs = rugProducts.map((r) => r.id);
    setSelectedDecorIds((prev) => {
      const kept = prev.filter((id) => validRugs.includes(id));
      if (kept.length > 0) return kept.slice(0, 5);
      return validRugs.slice(0, 5);
    });
  }, [rugProducts]);

  const toggleAtelierItem = (productId: string) => {
    setSelectedAtelierIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 5) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'سقف انتخاب ۵ اثر پر شده است' : 'Maximum 5 artworks allowed',
          message: isFa
            ? 'در آتلیه مقایسه حداکثر ۵ اثر هنری هم‌زمان قابل بررسی است. ابتدا یکی را از انتخاب خارج کنید.'
            : 'Comparison Atelier supports up to 5 artworks at a time. Deselect one item first.',
        });
        return prev;
      }
      return [...prev, productId];
    });
  };

  const toggleDecorRug = (productId: string) => {
    setSelectedDecorIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 5) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'سقف انتخاب ۵ اثر فرش پر شده است' : 'Maximum 5 rugs allowed',
          message: isFa
            ? 'در نمایش در فضای آماده می‌توانید حداکثر ۵ اثر را برای بررسی هم‌زمان انتخاب کنید.'
            : 'Room Scene Studio accepts up to 5 rugs at once.',
        });
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleLaunchSelectedAtelier = () => {
    const activeItems =
      groupedCart
        .find((g) => g.category === selectedAtelierCategory)
        ?.items.map((i) => i.product)
        .filter((p) => selectedAtelierIds.includes(p.id)) || [];

    if (activeItems.length === 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اثری انتخاب نشده است' : 'No artworks selected',
        message: isFa
          ? 'لطفاً بین ۱ تا ۵ اثر از این دسته‌بندی را برای ورود به آتلیه مقایسه تیک بزنید.'
          : 'Please choose 1 to 5 artworks from this category to launch Comparison Atelier.',
      });
      return;
    }

    onLaunchAtelier?.(activeItems.slice(0, 5));
  };

  const handleLaunchSelectedDecor = () => {
    const chosenRugs = rugProducts.filter((r) => selectedDecorIds.includes(r.id));
    if (chosenRugs.length === 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اثری انتخاب نشده است' : 'No rugs selected',
        message: isFa
          ? 'لطفاً بین ۱ تا ۵ اثر فرش را برای آزمایش در فضای آماده انتخاب کنید.'
          : 'Please choose 1 to 5 rugs to test in Premade Room Scenes.',
      });
      return;
    }

    onLaunchDecor?.(chosenRugs.slice(0, 5));
  };

  // Checkout Modal State
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'address' | 'payment' | 'invoice'>('address');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const orderRequest = useRef<string | null>(null);
  const [orderId, setOrderId] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [orderSummarySnapshot, setOrderSummarySnapshot] = useState<{
    items: typeof cartProducts;
    subtotalAmount?: number;
    couponCode?: string | null;
    couponDiscountAmount?: number;
    totalPrice: number;
    totalQuantity: number;
  } | null>(null);

  // Saved Addresses & Coupon State
  const [savedAddresses, setSavedAddresses] = useState<UserAddress[]>([]);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string>('');
  const [saveAddressToBook, setSaveAddressToBook] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    coupon: DiscountCoupon;
    cappedByMax: boolean;
  } | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState('');

  const [recipientName, setRecipientName] = useState(user?.displayName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [deliverySlot, setDeliverySlot] = useState('morning');
  const [pendingCheckoutAfterLogin, setPendingCheckoutAfterLogin] = useState(false);

  useEffect(() => {
    if (pendingCheckoutAfterLogin && user && !user.isSuspended) {
      setPendingCheckoutAfterLogin(false);
      setShowCheckout(true);
      setCheckoutStep('address');
    }
  }, [pendingCheckoutAfterLogin, user]);

  useEffect(() => {
    if (user?.displayName && !recipientName) {
      setRecipientName(user.displayName);
    }
    if (user?.phoneNumber && !recipientPhone) {
      setRecipientPhone(user.phoneNumber);
    }
  }, [user?.displayName, user?.phoneNumber, recipientName, recipientPhone]);

  // Fetch buyer saved addresses when signed in
  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedAddresses([]);
      setSelectedSavedAddressId('');
      return;
    }
    const loadSavedAddresses = async () => {
      try {
        let list: UserAddress[] = [];
        if (localAuthMode) {
          const res = await fetch('/api/local-addresses');
          if (res.ok) {
            const data = await res.json();
            list = Array.isArray(data.addresses) ? data.addresses : [];
          }
        } else if (isPreviewMode) {
          const local = await secureGetItem<UserAddress[]>(`npv_addresses_${user.uid}`, []);
          list = Array.isArray(local) ? local : [];
        }
        if (!active) return;
        setSavedAddresses(list);
        const defAddr = list.find((a) => a.isDefault) || list[0];
        if (defAddr && !address) {
          setSelectedSavedAddressId(defAddr.id);
          setRecipientName(defAddr.recipientName);
          setRecipientPhone(defAddr.recipientPhone);
          setProvince(defAddr.province);
          setCity(defAddr.city);
          setAddress(defAddr.address);
          setPostalCode(defAddr.postalCode || '');
          setLatitude(typeof defAddr.latitude === 'number' ? defAddr.latitude : null);
          setLongitude(typeof defAddr.longitude === 'number' ? defAddr.longitude : null);
          setSaveAddressToBook(false);
        }
      } catch {}
    };
    void loadSavedAddresses();
    return () => {
      active = false;
    };
  }, [user?.uid, isPreviewMode]);

  const applySavedAddress = (item: UserAddress) => {
    setSelectedSavedAddressId(item.id);
    setRecipientName(item.recipientName);
    setRecipientPhone(item.recipientPhone);
    setProvince(item.province);
    setCity(item.city);
    setAddress(item.address);
    setPostalCode(item.postalCode || '');
    setLatitude(typeof item.latitude === 'number' ? item.latitude : null);
    setLongitude(typeof item.longitude === 'number' ? item.longitude : null);
    setSaveAddressToBook(false);
  };

  // Compute live capped coupon deduction against current cart totalPrice
  const couponEval = useMemo(() => {
    if (!appliedCoupon || totalPrice <= 0) {
      return { discountAmount: 0, finalTotal: totalPrice, cappedByMax: false, valid: false };
    }
    return calculateCouponDiscount(appliedCoupon.coupon, totalPrice);
  }, [appliedCoupon, totalPrice]);

  useEffect(() => {
    if (appliedCoupon && totalPrice > 0 && !couponEval.valid) {
      setAppliedCoupon(null);
      setCouponError(
        isFa
          ? `حداقل مبلغ سبد برای کد ${appliedCoupon.coupon.code} رعایت نشده است.`
          : `Cart total no longer meets the minimum for ${appliedCoupon.coupon.code}.`
      );
    }
  }, [appliedCoupon, totalPrice, couponEval.valid, isFa]);

  const couponDiscountAmount = appliedCoupon && couponEval.valid ? couponEval.discountAmount : 0;
  const finalPayableTotal = Math.max(0, totalPrice - couponDiscountAmount);

  const resetPendingOrderKey = () => {
    orderRequest.current = null;
    try {
      sessionStorage.removeItem('npv_pending_order_key');
    } catch {}
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(isFa ? 'لطفاً کد تخفیف را وارد کنید.' : 'Enter a coupon code.');
      return;
    }
    if (!user) {
      showAppToast({
        type: 'info',
        title: isFa ? 'ورود برای استفاده از کد تخفیف' : 'Sign in required',
        message: isFa
          ? 'برای اعمال کد تخفیف (۱ بار برای هر پروفایل) ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in to apply a coupon code.',
      });
      openAuthModal?.();
      return;
    }
    setCouponValidating(true);
    setCouponError('');
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: totalPrice }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || (isFa ? 'کد تخفیف معتبر نیست.' : 'Invalid coupon.'));
        }
        setAppliedCoupon({ coupon: data.coupon, cappedByMax: Boolean(data.cappedByMax) });
        setCouponInput(data.coupon.code);
        resetPendingOrderKey();
        showAppToast({
          type: 'success',
          title: isFa ? `کد تخفیف ${data.coupon.code} اعمال شد` : `Coupon ${data.coupon.code} applied`,
          message: isFa
            ? `${Number(data.discountAmount).toLocaleString('fa-IR')} تومان از مبلغ فاکتور کسر گردید.`
            : `${Number(data.discountAmount).toLocaleString('en-US')} T discounted.`,
        });
      } else {
        const allCoupons = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
        const found = (Array.isArray(allCoupons) ? allCoupons : []).find((c) => c.code.toUpperCase() === code);
        if (!found) throw new Error(isFa ? 'کد تخفیف واردشده یافت نشد.' : 'Coupon not found.');
        const nowMs = Date.now();
        if (!found.isActive) throw new Error(isFa ? 'این کد تخفیف غیرفعال است.' : 'Coupon is disabled.');
        if (found.startsAt != null && nowMs < found.startsAt) {
          throw new Error(isFa ? 'زمان اعتبار این کد هنوز آغاز نشده است.' : 'Coupon not active yet.');
        }
        if (found.expiresAt != null && nowMs > found.expiresAt) {
          throw new Error(isFa ? 'مهلت این کد تخفیف به پایان رسیده است.' : 'Coupon expired.');
        }
        const redemptions = await secureGetItem<Array<{ couponId: string; userId: string }>>(
          'npv_coupon_redemptions',
          []
        );
        if (redemptions.some((r) => r.couponId === found.id && r.userId === user.uid)) {
          throw new Error(
            isFa
              ? 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).'
              : 'Coupon already used by this profile.'
          );
        }
        const calc = calculateCouponDiscount(found, totalPrice);
        if (!calc.valid) {
          throw new Error(
            calc.reason === 'min_order_not_met'
              ? isFa
                ? `حداقل مبلغ سبد برای این کد ${found.minOrderAmount.toLocaleString('fa-IR')} تومان است.`
                : `Min order amount is ${found.minOrderAmount}`
              : isFa
              ? 'امکان اعمال این کد وجود ندارد.'
              : 'Cannot apply coupon.'
          );
        }
        setAppliedCoupon({ coupon: found, cappedByMax: calc.cappedByMax });
        setCouponInput(found.code);
        resetPendingOrderKey();
        showAppToast({
          type: 'success',
          title: isFa ? `کد تخفیف ${found.code} اعمال شد` : `Coupon ${found.code} applied`,
          message: isFa
            ? `${calc.discountAmount.toLocaleString('fa-IR')} تومان از مبلغ فاکتور کسر گردید.`
            : `${calc.discountAmount.toLocaleString('en-US')} T discounted.`,
        });
      }
    } catch (err: any) {
      setCouponError(err?.message || (isFa ? 'کد تخفیف معتبر نیست.' : 'Invalid coupon.'));
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
    resetPendingOrderKey();
  };

  const [paymentMethod, setPaymentMethod] = useState<'online' | 'card_to_card' | 'cod'>(localAuthMode ? 'cod' : 'online');
  const [receiptNumber, setReceiptNumber] = useState('');

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateShippingDetails({
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validation.valid) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اطلاعات ارسال معتبر نیست' : 'Invalid shipping details',
        message: validation.error,
      });
      return;
    }

    setRecipientName(validation.normalized.recipientName);
    setRecipientPhone(validation.normalized.recipientPhone);
    setProvince(validation.normalized.province);
    setCity(validation.normalized.city);
    setAddress(validation.normalized.address);
    setPostalCode(validation.normalized.postalCode);
    setLatitude(validation.normalized.latitude);
    setLongitude(validation.normalized.longitude);

    if (user && saveAddressToBook && !selectedSavedAddressId) {
      try {
        const addrPayload = {
          label: isFa ? 'آدرس سفارش' : 'Checkout Address',
          recipientName: validation.normalized.recipientName,
          recipientPhone: validation.normalized.recipientPhone,
          province: validation.normalized.province,
          city: validation.normalized.city,
          address: validation.normalized.address,
          postalCode: validation.normalized.postalCode,
          latitude: validation.normalized.latitude,
          longitude: validation.normalized.longitude,
          isDefault: savedAddresses.length === 0,
        };
        if (localAuthMode) {
          const res = await fetch('/api/local-addresses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(addrPayload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.address) {
              setSavedAddresses((prev) => [data.address, ...prev]);
              setSelectedSavedAddressId(data.address.id);
              setSaveAddressToBook(false);
            }
          }
        } else if (isPreviewMode) {
          const now = Date.now();
          const newAddr: UserAddress = {
            id: `addr-${now}`,
            userId: user.uid,
            ...addrPayload,
            createdAt: now,
            updatedAt: now,
          };
          const next = [newAddr, ...savedAddresses];
          await secureSetItem(`npv_addresses_${user.uid}`, next, 'persistent');
          setSavedAddresses(next);
          setSelectedSavedAddressId(newAddr.id);
          setSaveAddressToBook(false);
        }
      } catch {}
    }
    setCheckoutStep('payment');
  };

  const handleFinalizeOrder = async () => {
    if (!user) {
      setShowCheckout(false);
      setPendingCheckoutAfterLogin(true);
      showAppToast({
        type: 'info',
        title: isFa ? 'ورود به حساب کاربری الزامی است' : 'Sign in required',
        message: isFa
          ? 'برای ثبت رسمی سفارش و پیگیری ارسال، ابتدا وارد حساب کاربری شوید.'
          : 'Please sign in to place and track your order.',
      });
      openAuthModal?.();
      return;
    }

    if (user?.isSuspended) {
      showAppToast({
        type: 'error',
        title: isFa ? 'امکان ثبت سفارش وجود ندارد' : 'Order Blocked',
        message: user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود است. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود شده است.'
          : 'Your account has been suspended.',
      });
      return;
    }

    if (hasInquiryOnlyItems) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'وجود اثر نیازمند استعلام ارزش' : 'Price Inquiry Artworks in Basket',
        message: isFa
          ? 'یک یا چند اثر در سبد انتخاب شما در حالت استعلام ارزش هستند. ابتدا از صفحه اثر استعلام بگیرید یا از سبد حذف کنید.'
          : 'One or more artworks require a valuation inquiry before checkout.',
      });
      return;
    }

    const shippingCheck = validateShippingDetails({
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!shippingCheck.valid) {
      setCheckoutStep('address');
      showAppToast({
        type: 'warning',
        title: isFa ? 'اطلاعات ارسال نامعتبر است' : 'Invalid shipping details',
        message: shippingCheck.error,
      });
      return;
    }

    let normalizedReceipt: string | null = null;
    if (paymentMethod === 'card_to_card') {
      normalizedReceipt = normalizeReceiptNumber(receiptNumber);
      if (!normalizedReceipt) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'شماره پیگیری پرداخت الزامی است' : 'Receipt number required',
          message: isFa
            ? 'برای روش کارت به کارت، کد ارجاع یا پیگیری بانکی معتبر (حداقل ۶ کاراکتر) وارد کنید.'
            : 'Enter a valid bank reference number (at least 6 characters).',
        });
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const nowMs = Date.now();
      let generatedOrderId = `DVX-DEMO-${createOrderRequestKey()}`;
      const nowStr = new Date(nowMs).toLocaleDateString(isFa ? 'fa-IR' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const shippingText = `${shippingCheck.normalized.province}، ${shippingCheck.normalized.city} - ${shippingCheck.normalized.address} (کد پستی: ${shippingCheck.normalized.postalCode})`;

      // Submit real orders through the local server; demo orders stay in the browser.
      const orderRecord = {
        id: `ord-${nowMs}-${Math.random().toString(36).substring(2, 6)}`,
        invoice_number: generatedOrderId,
        user_id: user.uid,
        customer_name: shippingCheck.normalized.recipientName || user.displayName || 'مجموعه‌دار',
        customer_phone: shippingCheck.normalized.recipientPhone,
        shipping_address: shippingText,
        payment_method: paymentMethod,
        receipt_number: normalizedReceipt,
        shipping_latitude: shippingCheck.normalized.latitude,
        shipping_longitude: shippingCheck.normalized.longitude,
        notes: `روش پرداخت: ${paymentMethod}${normalizedReceipt ? ` · کد رهگیری: ${normalizedReceipt}` : ''}`,
        subtotal_amount: totalPrice,
        coupon_code: appliedCoupon?.coupon.code || null,
        coupon_discount_amount: couponDiscountAmount,
        total_amount: finalPayableTotal,
        status: 'submitted',
        created_at: nowMs,
      };

      if (cartProducts.length === 0 || cartProducts.length !== lines.length) {
        throw new Error(isFa ? 'سبد انتخاب نامعتبر است؛ آثار را دوباره بررسی کنید.' : 'Please check the artworks in your basket.');
      }
      if (localAuthMode) {
        const payload = {
          customerName: orderRecord.customer_name,
          customerPhone: orderRecord.customer_phone,
          shippingAddress: orderRecord.shipping_address,
          postalCode: shippingCheck.normalized.postalCode,
          latitude: shippingCheck.normalized.latitude,
          longitude: shippingCheck.normalized.longitude,
          paymentMethod,
          receiptNumber: normalizedReceipt || '',
          ...(appliedCoupon?.coupon.code ? { couponCode: appliedCoupon.coupon.code } : {}),
          items: cartProducts.map(({ line, product }) => {
            const unitRaw = resolveLineUnitPrice(line, product);
            const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
            return {
              product_id: product.id,
              quantity: line.quantity,
              expected_price: disc.finalPrice ?? unitRaw,
              ...(line.variantId ? { variant_id: line.variantId } : {}),
            };
          }),
        };
        if (!orderRequest.current) {
          try { orderRequest.current = sessionStorage.getItem('npv_pending_order_key'); } catch {}
        }
        if (!orderRequest.current) {
          orderRequest.current = createOrderRequestKey();
          try { sessionStorage.setItem('npv_pending_order_key', orderRequest.current); } catch {}
        }
        const response = await fetch('/api/local-orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, requestKey: orderRequest.current }) });
        const data = await response.json().catch(() => ({}));
        if (data.code === 'ORDER_REQUEST_MISMATCH') throw new Error(isFa ? 'درخواست قبلی با اطلاعات دیگری ثبت شده است. برای جلوگیری از ثبت تکراری، وضعیت سفارش را از مدیریت گالری پیگیری کنید.' : 'A previous request was placed with different details. Contact the gallery curator to check its status.');
        if (!response.ok || !data.invoice_number || typeof data.total_amount !== 'number') throw new Error(data.error || 'ثبت سفارش ناموفق بود.');
        generatedOrderId = data.invoice_number;
        orderRecord.subtotal_amount = typeof data.subtotal_amount === 'number' ? data.subtotal_amount : totalPrice;
        orderRecord.coupon_code = data.coupon_code || null;
        orderRecord.coupon_discount_amount = typeof data.coupon_discount_amount === 'number' ? data.coupon_discount_amount : 0;
        orderRecord.total_amount = data.total_amount;
        orderRequest.current = null;
        try { sessionStorage.removeItem('npv_pending_order_key'); } catch {}
      } else if (isPreviewMode) {
        const previewOrderRecord = {
          ...orderRecord,
          items: cartProducts.map(({ line, product }) => {
            const unitRaw = resolveLineUnitPrice(line, product);
            const disc = resolveEffectiveDiscount({ ...product, price: unitRaw }, storeCollections);
            return {
              id: `${orderRecord.id}-${product.id}-${line.variantId || 'base'}`,
              order_id: orderRecord.id,
              product_id: product.id,
              product_title: product.titleFa || product.titleEn || product.id,
              variant_id: line.variantId || null,
              variant_label: line.variantLabel || null,
              quantity: line.quantity,
              unit_price: disc.finalPrice ?? unitRaw,
            };
          }),
        };
        if (appliedCoupon && user) {
          const allCoupons = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
          const currentCoupon = allCoupons.find((c) => c.id === appliedCoupon.coupon.id);
          if (!currentCoupon || !currentCoupon.isActive) {
            throw new Error(isFa ? 'این کد تخفیف دیگر فعال نیست.' : 'Coupon is no longer active.');
          }
          const redemptions = await secureGetItem<
            Array<{ id: string; couponId: string; userId: string; orderId: string; discountAmount: number; redeemedAt: number }>
          >('npv_coupon_redemptions', []);
          if (redemptions.some((r) => r.couponId === currentCoupon.id && r.userId === user.uid)) {
            throw new Error(
              isFa
                ? 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).'
                : 'Coupon already used by this profile.'
            );
          }
          const calc = calculateCouponDiscount(currentCoupon, totalPrice);
          if (!calc.valid) {
            throw new Error(isFa ? 'امکان اعمال این کد تخفیف برای سبد فعلی وجود ندارد.' : 'Coupon not valid for current cart.');
          }
          await secureSetItem(
            'npv_coupon_redemptions',
            [
              {
                id: `red-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
                couponId: currentCoupon.id,
                userId: user.uid,
                orderId: orderRecord.id,
                discountAmount: calc.discountAmount,
                redeemedAt: nowMs,
              },
              ...redemptions,
            ],
            'persistent'
          );
          await secureSetItem(
            'npv_coupons',
            allCoupons.map((c) =>
              c.id === currentCoupon.id
                ? {
                    ...c,
                    usedCount: (c.usedCount || 0) + 1,
                    totalDiscounted: (c.totalDiscounted || 0) + calc.discountAmount,
                  }
                : c
            ),
            'persistent'
          );
        }
        const existingLocal = await secureGetItem<any[]>('npv_orders', []);
        await secureSetItem('npv_orders', [previewOrderRecord, ...existingLocal], 'persistent');
        const saved = await secureGetItem<any[]>('npv_orders', []);
        if (!saved.some(order => order.id === orderRecord.id)) throw new Error(isFa ? 'ذخیره سفارش آزمایشی ناموفق بود.' : 'Could not save the preview order.');
      } else {
        throw new Error(isFa ? 'سامانه ثبت سفارش محلی فعال نیست.' : 'The local order service is not enabled.');
      }

      setOrderId(generatedOrderId);
      setOrderDate(nowStr);
      setOrderSummarySnapshot({
        items: [...cartProducts],
        subtotalAmount: orderRecord.subtotal_amount,
        couponCode: orderRecord.coupon_code,
        couponDiscountAmount: orderRecord.coupon_discount_amount,
        totalPrice: orderRecord.total_amount,
        totalQuantity,
      });
      setIsSubmitting(false);
      setCheckoutStep('invoice');
      logServerEvent({
        category: 'order',
        action: 'ORDER_INVOICE_CREATED',
        message: `ثبت درخواست و پیش‌فاکتور ${generatedOrderId} (${totalQuantity} اثر، مبلغ ${orderRecord.total_amount.toLocaleString('fa-IR')} تومان)`,
        actorId: user?.uid,
        actorName: recipientName || user?.displayName,
        actorRole: user?.role || 'visitor',
        targetId: generatedOrderId,
        targetType: 'order',
        metadata: {
          subtotal: orderRecord.subtotal_amount,
          couponCode: orderRecord.coupon_code,
          couponDiscount: orderRecord.coupon_discount_amount,
          totalPrice: orderRecord.total_amount,
          totalQuantity,
          paymentMethod,
          province,
          city,
        },
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponError('');
      clear();
      showAppToast({
        type: 'success',
        title: isFa ? 'درخواست با موفقیت ثبت شد' : 'Acquisition registered successfully',
        message: isFa ? `شماره شناسنامه و فاکتور: ${generatedOrderId}` : `Invoice #${generatedOrderId}`,
      });
    } catch (err: any) {
      setIsSubmitting(false);
      showAppToast({ type: 'error', title: isFa ? 'ثبت سفارش ناموفق بود' : 'Order could not be placed', message: err?.message || (isFa ? 'دوباره تلاش کنید.' : 'Please try again.') });
    }
  };

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      {/* Top Header */}
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#1C1B18] shadow-sm transition hover:bg-[#EFEAE0] cursor-pointer"
              aria-label={isFa ? 'بازگشت' : 'Back'}
            >
              {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
            </button>
            <div>
              <p className="text-[11px] font-bold text-[#9C7A54]">
                {isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery'}
              </p>
              <h1 className="text-base font-black sm:text-lg text-[#1C1B18]">
                {isFa ? 'سبد انتخاب آثار و مقایسه نهایی' : 'Artwork Selection & Final Curation'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="cart-header-language-toggle"
              onClick={() => setAppLanguage(isFa ? 'en' : 'fa')}
              aria-label={isFa ? 'Switch to English' : 'تغییر به فارسی'}
              className="flex min-h-9 items-center gap-1 rounded-full border border-[#E2DBD0] bg-white px-2.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] transition cursor-pointer"
            >
              <Globe size={14} className="text-[#9C7A54]" />
              <span>{isFa ? 'EN' : 'فا'}</span>
            </button>
            {cartProducts.length > 0 && (
              <button
                type="button"
                onClick={clear}
                className="flex items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3.5 py-2 text-xs font-bold text-[#9E3333] transition hover:bg-[#FAEAEA] cursor-pointer"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">{isFa ? 'تخلیه سبد' : 'Clear Basket'}</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 rounded-full bg-[#EFEAE0] px-3.5 py-1.5 text-xs font-black text-[#1C1B18] tabular-nums">
              <ShoppingBag size={14} className="text-[#9C7A54]" />
              <span>
                {totalQuantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'اثر' : 'works'}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-8 sm:pt-8">
        {loading && cartProducts.length === 0 ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <div className="flex items-center gap-3 text-sm text-[#6E675F]">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2B2623] border-t-transparent" />
              <span>{isFa ? 'در حال بارگذاری سبد انتخاب آثار...' : 'Loading selected artworks...'}</span>
            </div>
          </div>
        ) : cartProducts.length === 0 ? (
          /* Empty State */
          <div className="mx-auto max-w-xl rounded-[28px] border border-[#E2DBD0] bg-white p-8 text-center sm:p-12 shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#EFEAE0] text-[#9C7A54]">
              <ShoppingBag size={36} />
            </div>
            <h2 className="mt-6 text-xl font-black sm:text-2xl text-[#1C1B18]">
              {isFa ? 'سبد انتخاب آثار شما خالی است' : 'Your selection basket is empty'}
            </h2>
            <p className="mt-3 text-xs sm:text-sm leading-7 text-[#6E675F]">
              {isFa
                ? 'آثار دلخواه خود را از میان تابلوها، دست‌بافته‌ها، مجسمه‌ها و آثار دکوراتیو گالری برگزینید تا دسته‌بندی شوند و بتوانید تا ۵ اثر را در آتلیه مقایسه یا نمایش در فضا بررسی کنید.'
                : 'Explore our curated collection and add your favorite artworks to compare up to 5 pieces in Atelier or Room Scene Studio.'}
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={onContinueShopping || onBack}
                className="rounded-full bg-[#2B2623] px-6 py-3 text-xs sm:text-sm font-bold text-[#F7F4EE] shadow transition hover:bg-[#171412] cursor-pointer"
              >
                {isFa ? 'ورود به گالری هنر dotVisionX' : 'Explore Art Gallery'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Interactive Question Banner: Final Selection & Room Scene Reuse (max 5 artworks) */}
            <section className="rounded-3xl border border-[#E2DBD0] bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-black text-[#1C1B18]">
                    <Sparkles size={16} className="text-[#9C7A54]" />
                    <span>
                      {isFa
                        ? 'آیا می‌خواهید آثار منتخب سبد را در آتلیه مقایسه یا نمایش در فضا ببینید؟'
                        : 'Would you like to preview your selected artworks in Comparison Atelier or Room Scene Studio?'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E675F] leading-6">
                    {isFa
                      ? 'ابزار آتلیه مقایسه و نمایش در فضای آماده هر کدام تا ۵ اثر هنری را هم‌زمان دریافت می‌کنند. یکی را انتخاب و تا ۵ اثر را نشان‌دار کنید.'
                      : 'Both Comparison Atelier and Room Scene Studio support up to 5 artworks at once. Pick a tool below and select up to 5 works.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onLaunchAtelier && (
                    <button
                      type="button"
                      onClick={() =>
                        setWantsFinalSelection((prev) => (prev === 'atelier' ? 'ask' : 'atelier'))
                      }
                      className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                        wantsFinalSelection === 'atelier'
                          ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                          : 'border border-[#D6CEC1] bg-[#EFEAE0] text-[#1C1B18] hover:bg-[#EFE5D8]'
                      }`}
                    >
                      <Layers3 size={15} />
                      <span>{isFa ? 'آتلیه مقایسه نهایی (تا ۵ اثر)' : 'Comparison Atelier (max 5)'}</span>
                    </button>
                  )}

                  {onLaunchDecor && rugProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setWantsFinalSelection((prev) => (prev === 'decor' ? 'ask' : 'decor'))
                      }
                      className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                        wantsFinalSelection === 'decor'
                          ? 'bg-[#9C7A54] text-white shadow-sm'
                          : 'border border-[#E2DBD0] bg-[#FAF8F4] text-[#7D5F3E] hover:bg-[#EFE5D8]'
                      }`}
                    >
                      <Images size={15} />
                      <span>{isFa ? 'نمایش در فضای آماده (تا ۵ اثر)' : 'Room Scene Studio (max 5)'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Step Picker for Atelier Comparison (up to 5 same-category artworks) */}
              {wantsFinalSelection === 'atelier' && (
                <div className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#6E675F] me-1">
                        {isFa ? 'دسته‌بندی مورد نظر:' : 'Category:'}
                      </span>
                      {groupedCart.map((group) => (
                        <button
                          key={group.category}
                          type="button"
                          onClick={() => setSelectedAtelierCategory(group.category)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer tabular-nums ${
                            selectedAtelierCategory === group.category
                              ? 'bg-[#2B2623] text-[#F7F4EE]'
                              : 'border border-[#E2DBD0] bg-white text-[#1C1B18] hover:bg-[#EFEAE0]'
                          }`}
                        >
                          {group.label} ({group.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-black text-[#1C1B18] tabular-nums">
                        {isFa
                          ? `${selectedAtelierIds.length.toLocaleString('fa-IR')} از ${(5).toLocaleString('fa-IR')} اثر انتخاب‌شده`
                          : `${selectedAtelierIds.length} of 5 selected`}
                      </span>
                      <button
                        type="button"
                        onClick={handleLaunchSelectedAtelier}
                        className="rounded-xl bg-[#2B2623] px-4 py-2 text-xs font-black text-[#F7F4EE] hover:bg-[#171412] transition shadow-sm cursor-pointer"
                      >
                        {isFa ? 'ورود به آتلیه مقایسه' : 'Launch Comparison Atelier'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(groupedCart.find((g) => g.category === selectedAtelierCategory)?.items || []).map(
                      ({ product }) => {
                        const checked = selectedAtelierIds.includes(product.id);
                        return (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => toggleAtelierItem(product.id)}
                            className={`flex items-center gap-3 rounded-xl border p-2.5 text-start transition cursor-pointer ${
                              checked
                                ? 'border-[#2B2623] bg-white shadow-xs'
                                : 'border-[#E2DBD0] bg-white/70 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                checked
                                  ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                                  : 'border-[#D6CEC1] bg-white'
                              }`}
                            >
                              {checked && <Check size={12} />}
                            </span>
                            {product.imageUrl && (
                              <img
                                src={product.imageUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[#1C1B18]">
                                {isFa ? product.titleFa : product.titleEn || product.titleFa}
                              </p>
                              <p className="truncate text-[10px] text-[#8A8177]">
                                {product.sellerName || 'dotVisionX Art'}
                              </p>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              )}

              {/* Step Picker for Room Scene Studio (up to 5 rugs) */}
              {wantsFinalSelection === 'decor' && rugProducts.length > 0 && (
                <div className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-[#7D5F3E]">
                        {isFa
                          ? 'انتخاب تا ۵ اثر برای مشاهده در فضای آماده'
                          : 'Pick up to 5 artworks for Room Scene Studio'}
                      </p>
                      <p className="text-[11px] text-[#6E675F] mt-0.5">
                        {isFa
                          ? 'آثاری را که می‌خواهید در تالار و فضای آماده ببینید نشان‌دار کنید (حداکثر ۵ اثر).'
                          : 'Check up to 5 rugs from your basket to test in room scenes.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-black text-[#7D5F3E] tabular-nums">
                        {isFa
                          ? `${selectedDecorIds.length.toLocaleString('fa-IR')} از ${(5).toLocaleString('fa-IR')} اثر انتخاب‌شده`
                          : `${selectedDecorIds.length} of 5 selected`}
                      </span>
                      <button
                        type="button"
                        onClick={handleLaunchSelectedDecor}
                        className="rounded-xl bg-[#9C7A54] px-4 py-2 text-xs font-black text-white hover:bg-[#7D5F3E] transition shadow-sm cursor-pointer"
                      >
                        {isFa ? 'نمایش در فضای آماده' : 'Open in Room Studio'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {rugProducts.map((rug) => {
                      const checked = selectedDecorIds.includes(rug.id);
                      return (
                        <button
                          key={rug.id}
                          type="button"
                          onClick={() => toggleDecorRug(rug.id)}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 text-start transition cursor-pointer ${
                            checked
                              ? 'border-[#9C7A54] bg-white shadow-xs'
                              : 'border-[#E2DBD0] bg-white/70 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              checked
                                ? 'border-[#9C7A54] bg-[#9C7A54] text-white'
                                : 'border-[#D6CEC1] bg-white'
                            }`}
                          >
                            {checked && <Check size={12} />}
                          </span>
                          {rug.imageUrl && (
                            <img
                              src={rug.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#1C1B18]">
                              {isFa ? rug.titleFa : rug.titleEn || rug.titleFa}
                            </p>
                            <p className="truncate text-[10px] text-[#8A8177]">
                              {rug.sellerName || 'dotVisionX Art'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Category-Grouped Basket Items + Sidebar */}
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Categorized Artworks List */}
              <div className="space-y-6 lg:col-span-8">
                {groupedCart.map((group) => (
                  <section key={group.category} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-2 px-1">
                      <h2 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                        <span>{group.label}</span>
                        <span className="text-xs font-bold text-[#8A8177] tabular-nums">
                          · {group.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                          {isFa ? 'اثر' : 'works'}
                        </span>
                      </h2>

                      <div className="flex items-center gap-2">
                        {resolveBaseType(group.category, categories) === 'rug' && onLaunchDecor && (
                          <button
                            type="button"
                            onClick={() => {
                              setWantsFinalSelection('decor');
                              if (group.items.length <= 5) {
                                onLaunchDecor(group.items.map((i) => i.product));
                              }
                            }}
                            className="text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                          >
                            {isFa ? 'نمایش در فضای آماده ←' : 'Room Scene →'}
                          </button>
                        )}
                        {onLaunchAtelier && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAtelierCategory(group.category);
                              setWantsFinalSelection('atelier');
                            }}
                            className="text-[11px] font-bold text-[#2B2623] hover:underline cursor-pointer"
                          >
                            {isFa ? 'مقایسه نهایی این دسته ←' : 'Compare category →'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {group.items.map(({ line, product }) => {
                        const seller = allUserProfiles.find(
                          (u) => u.uid === product.sellerId || u.displayName === product.sellerName
                        );
                        const sellerSlug =
                          createSlug(seller?.displayNameEn || '') ||
                          seller?.uid ||
                          createSlug(product.sellerName || '') ||
                          'store';
                        const matchedVariant = line.variantId
                          ? product.sizeVariants?.find((v) => v.id === line.variantId)
                          : undefined;
                        const baseUnitPrice = resolveLineUnitPrice(line, product);
                        const disc = resolveEffectiveDiscount({ ...product, price: baseUnitPrice }, storeCollections);
                        const itemRules = resolveProductOrderingRules(product, categories);
                        const unitLabel = isFa ? itemRules.unitLabelFa : itemRules.unitLabelEn;
                        const maxQty = itemRules.maxOrderQty;
                        const atMaxQty = maxQty != null && line.quantity >= maxQty;
                        const activeUnitPrice = disc.finalPrice ?? baseUnitPrice;
                        const variantLabel = matchedVariant?.label || line.variantLabel;
                        const displayWidthCm = matchedVariant?.widthCm ?? line.widthCm ?? product.width;
                        const displayHeightCm = matchedVariant?.heightCm ?? line.heightCm ?? product.height;
                        const formattedPrice = itemRules.priceInquiryOnly
                          ? isFa
                            ? 'نیازمند استعلام ارزش'
                            : 'Price Inquiry Only'
                          : activeUnitPrice != null && Number.isFinite(activeUnitPrice)
                            ? `${(activeUnitPrice * line.quantity).toLocaleString(
                                isFa ? 'fa-IR' : 'en-US'
                              )} ${isFa ? 'تومان' : 'tomans'}`
                            : isFa
                            ? 'استعلام ارزش از نگارخانه'
                            : 'Valuation on request';

                        const formattedOriginalPrice =
                          !itemRules.priceInquiryOnly && disc.hasDiscount && disc.originalPrice != null
                            ? `${(disc.originalPrice * line.quantity).toLocaleString(
                                isFa ? 'fa-IR' : 'en-US'
                              )} ${isFa ? 'تومان' : 'tomans'}`
                            : null;

                        const unitPrice =
                          !itemRules.priceInquiryOnly && activeUnitPrice != null && Number.isFinite(activeUnitPrice)
                            ? `${activeUnitPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                                isFa ? 'تومان' : 'tomans'
                              }`
                            : null;

                        const itemDescription = resolveProductDescription(product, language);

                        return (
                          <article
                            key={`${line.productId}::${line.variantId || ''}`}
                            className="group relative overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white p-4 sm:p-5 shadow-sm transition hover:border-[#9C7A54]"
                          >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                              <button
                                type="button"
                                onClick={() => onOpenProduct(product)}
                                className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EFEAE0] text-start cursor-pointer"
                                title={isFa ? 'مشاهده شناسنامه کامل اثر' : 'View artwork details'}
                              >
                                {!itemRules.priceInquiryOnly && disc.hasDiscount && (
                                  <span className="absolute start-1 top-1 z-10 rounded-lg bg-[#9E3333] px-1.5 py-0.5 text-[10px] font-black text-white shadow-xs tabular-nums">
                                    {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪` : `-${disc.discountPercent}%`}
                                  </span>
                                )}
                                {product.imageUrl ? (
                                  <img
                                    src={product.imageUrl}
                                    alt={isFa ? product.titleFa : product.titleEn || product.titleFa}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] text-[#8A8177]">
                                    <ImageOff size={18} />
                                    <span>{isFa ? 'بدون تصویر' : 'No image'}</span>
                                  </div>
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(product)}
                                    className="text-start text-sm sm:text-base font-black text-[#1C1B18] hover:text-[#9C7A54] transition cursor-pointer"
                                  >
                                    {isFa ? product.titleFa : product.titleEn || product.titleFa}
                                  </button>
                                  {variantLabel && (
                                    <span className="rounded-lg border border-[#E2DBD0] bg-[#EFE5D8] px-2 py-0.5 text-[11px] font-bold text-[#7D5F3E]">
                                      {variantLabel}
                                    </span>
                                  )}
                                </div>

                                {itemDescription && (
                                  <p className="mt-1 line-clamp-1 text-[11px] text-[#6E675F]">
                                    {itemDescription}
                                  </p>
                                )}

                                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#6E675F]">
                                  {product.sellerName && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenStore?.(sellerSlug)}
                                      className="inline-flex items-center gap-1 font-bold text-[#9C7A54] hover:text-[#7D5F3E] hover:underline cursor-pointer"
                                    >
                                      <Store size={13} />
                                      <span>{product.sellerName}</span>
                                    </button>
                                  )}

                                  {displayWidthCm && displayHeightCm && (
                                    <span className="tabular-nums">
                                      {displayWidthCm} × {displayHeightCm} {isFa ? 'سانتی‌متر' : 'cm'}
                                    </span>
                                  )}

                                  {product.material && <span>· {product.material}</span>}

                                  {maxQty != null && (
                                    <span className="rounded-md bg-[#EFEAE0] px-2 py-0.5 text-[10px] font-bold text-[#1C1B18] tabular-nums">
                                      {isFa
                                        ? maxQty === 1
                                          ? `اثر تک‌نسخه (حداکثر ۱ ${unitLabel})`
                                          : `سقف انتخاب: ${maxQty.toLocaleString('fa-IR')} ${unitLabel}`
                                        : `Max ${maxQty} ${unitLabel}`}
                                    </span>
                                  )}
                                </div>

                                {itemRules.priceInquiryOnly && (
                                  <p className="mt-2 rounded-xl border border-[#E2DBD0] bg-[#FAF1E2] px-3 py-1.5 text-[11px] font-bold text-[#A66E24] leading-5">
                                    {isFa
                                      ? 'این اثر در دسته‌بندی استعلام ارزش است و امکان ثبت نهایی آنلاین مستقیم ندارد؛ از صفحه اثر استعلام بگیرید یا از سبد حذف کنید.'
                                      : 'This category requires a valuation inquiry and cannot be checked out directly.'}
                                  </p>
                                )}

                                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAE0] pt-3">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-[#8A8177]">
                                      {isFa ? `تعداد (${unitLabel}):` : `Qty (${unitLabel}):`}
                                    </span>
                                    <div className="flex items-center rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-0.5">
                                      <button
                                        type="button"
                                        onClick={() => setQuantity(line.productId, line.quantity - 1, maxQty, line.variantId)}
                                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#1C1B18] hover:bg-white transition cursor-pointer"
                                        aria-label={isFa ? 'کاهش تعداد' : 'Decrease quantity'}
                                      >
                                        <Minus size={14} />
                                      </button>
                                      <span className="min-w-10 px-1 text-center text-xs font-bold tabular-nums">
                                        {line.quantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {unitLabel}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={atMaxQty}
                                        onClick={() => setQuantity(line.productId, line.quantity + 1, maxQty, line.variantId)}
                                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#1C1B18] hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                        aria-label={isFa ? 'افزایش تعداد' : 'Increase quantity'}
                                      >
                                        <Plus size={14} />
                                      </button>
                                    </div>
                                    {unitPrice && line.quantity > 1 && (
                                      <span className="text-[11px] text-[#8A8177] tabular-nums">
                                        ({unitPrice} {isFa ? `هر ${unitLabel}` : `per ${unitLabel}`})
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                                    {formattedOriginalPrice && (
                                      <span className="text-xs font-bold text-[#8A8177] line-through">
                                        {formattedOriginalPrice}
                                      </span>
                                    )}
                                    <span
                                      className={`text-sm font-black ${
                                        itemRules.priceInquiryOnly
                                          ? 'rounded-lg bg-[#FAF1E2] border border-[#E2DBD0] px-2.5 py-1 text-xs text-[#A66E24]'
                                          : formattedOriginalPrice
                                          ? 'text-[#9E3333]'
                                          : 'text-[#1C1B18]'
                                      }`}
                                    >
                                      {formattedPrice}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-2.5">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => onOpenProduct(product)}
                                  className="flex items-center gap-1 text-xs font-bold text-[#9C7A54] hover:text-[#7D5F3E] transition cursor-pointer"
                                >
                                  <span>{isFa ? 'شناسنامه اثر' : 'Details'}</span>
                                  {isFa ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onLaunch3DSim(product)}
                                  className="flex items-center gap-1 rounded-lg bg-[#EFEAE0] px-2.5 py-1 text-[11px] font-bold text-[#2B2623] hover:bg-[#E2DBD0] transition cursor-pointer"
                                >
                                  <Box size={13} />
                                  <span>{isFa ? 'مشاهده زنده در محیط' : 'Live Space Studio'}</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => remove(line.productId, line.variantId)}
                                className="flex min-h-9 items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-[#9E3333] hover:bg-[#FAEAEA] transition cursor-pointer"
                                aria-label={isFa ? 'حذف از سبد' : 'Remove item'}
                              >
                                <Trash2 size={13} />
                                <span className="text-[11px] font-bold">{isFa ? 'حذف' : 'Remove'}</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>

              {/* Sidebar Summary */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-3xl border border-[#E2DBD0] bg-white p-5 sm:p-6 shadow-sm">
                  <h3 className="text-base font-black text-[#1C1B18]">
                    {isFa ? 'خلاصه سبد انتخاب آثار' : 'Selection Summary'}
                  </h3>

                  <div className="mt-4 space-y-2.5 text-xs text-[#6E675F]">
                    {groupedCart.map((g) => (
                      <div key={g.category} className="flex justify-between">
                        <span>{g.label}:</span>
                        <span className="font-bold text-[#1C1B18] tabular-nums">
                          {g.items.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                          {isFa ? 'اثر' : 'works'}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-[#EFEAE0] pt-2">
                      <span>{isFa ? 'مجموع تعداد آثار:' : 'Total Artwork Count:'}</span>
                      <span className="font-bold text-[#1C1B18] tabular-nums">
                        {totalQuantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    </div>
                    {totalDiscountSavings > 0 && (
                      <>
                        <div className="flex justify-between text-[#8A8177] tabular-nums">
                          <span>{isFa ? 'ارزش پایه آثار:' : 'Original Valuation:'}</span>
                          <span className="line-through">
                            {totalOriginalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-[#9C7A54] tabular-nums">
                          <span>{isFa ? 'تخفیف نمایشگاهی:' : 'Exhibition Savings:'}</span>
                          <span>
                            −{totalDiscountSavings.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        </div>
                      </>
                    )}
                    {couponDiscountAmount > 0 && appliedCoupon && (
                      <div className="flex justify-between font-bold text-[#2F684E] tabular-nums">
                        <span>
                          {isFa
                            ? `کد امتیاز (${appliedCoupon.coupon.code}):`
                            : `Privilege Code (${appliedCoupon.coupon.code}):`}
                        </span>
                        <span>
                          −{couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-[#EFEAE0] pt-2.5 flex justify-between text-sm font-black text-[#1C1B18]">
                      <span>{isFa ? 'مجموع قابل پرداخت:' : 'Total Payable:'}</span>
                      <span className="tabular-nums">
                        {totalPrice > 0
                          ? `${finalPayableTotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                              isFa ? 'تومان' : 'tomans'
                            }`
                          : isFa
                          ? 'نیازمند استعلام'
                          : 'Valuation on request'}
                      </span>
                    </div>
                  </div>

                  {/* Discount Coupon Input Box */}
                  {totalPrice > 0 && !hasInquiryOnlyItems && (
                    <div className="mt-4 border-t border-[#EFEAE0] pt-4 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[#2B2623]">
                        <TicketPercent size={15} className="text-[#9C7A54]" />
                        <span>{isFa ? 'کد تخفیف مجموعه‌داران دارید؟' : 'Have a collector privilege code?'}</span>
                      </label>
                      {appliedCoupon ? (
                        <div className="rounded-xl border border-[#2F684E]/30 bg-[#E8F2EC] p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-black text-[#2F684E]" dir="ltr">
                              {appliedCoupon.coupon.code}
                            </span>
                            <button
                              type="button"
                              onClick={handleRemoveCoupon}
                              className="text-[11px] font-bold text-[#9E3333] hover:underline cursor-pointer"
                            >
                              {isFa ? 'حذف کد' : 'Remove'}
                            </button>
                          </div>
                          <p className="text-[11px] text-[#2F684E] tabular-nums">
                            {appliedCoupon.coupon.discountType === 'percent'
                              ? isFa
                                ? `${appliedCoupon.coupon.discountValue.toLocaleString('fa-IR')}٪ تخفیف${
                                    appliedCoupon.coupon.maxDiscountAmount
                                      ? ` (تا سقف ${appliedCoupon.coupon.maxDiscountAmount.toLocaleString('fa-IR')} تومان)`
                                      : ''
                                  } · ${couponDiscountAmount.toLocaleString('fa-IR')} تومان کسر شد`
                                : `${appliedCoupon.coupon.discountValue}% off · -${couponDiscountAmount.toLocaleString('en-US')} T`
                              : isFa
                              ? `${couponDiscountAmount.toLocaleString('fa-IR')} تومان تخفیف اعمال شد`
                              : `-${couponDiscountAmount.toLocaleString('en-US')} T applied`}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              maxLength={INPUT_LIMITS.code}
                              value={couponInput}
                              onChange={(e) => {
                                setCouponInput(sanitizeCodeInput(e.target.value, INPUT_LIMITS.code));
                                if (couponError) setCouponError('');
                              }}
                              placeholder={isFa ? 'کد امتیاز را وارد کنید...' : 'Enter code...'}
                              dir="ltr"
                              className="flex-1 min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs font-mono uppercase text-[#1C1B18] outline-none focus:border-[#9C7A54]"
                            />
                            <button
                              type="button"
                              disabled={couponValidating}
                              onClick={() => void handleApplyCoupon()}
                              className="min-h-10 rounded-xl bg-[#2B2623] px-4 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] disabled:opacity-50 transition cursor-pointer shrink-0"
                            >
                              {couponValidating ? '...' : isFa ? 'اعمال' : 'Apply'}
                            </button>
                          </div>
                          {couponError && (
                            <p role="alert" className="text-[11px] font-bold text-[#9E3333]">
                              {couponError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Smart Shortcuts */}
                  <div className="mt-5 border-t border-[#EFEAE0] pt-4 space-y-2">
                    <span className="block text-[11px] font-bold text-[#8A8177]">
                      {isFa ? 'شروع سریع چیدمان و مقایسه (تا ۵ اثر):' : 'Quick Curatorial Preview (up to 5):'}
                    </span>

                    {onLaunchAtelier && (
                      <button
                        type="button"
                        onClick={() => {
                          setWantsFinalSelection('atelier');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] p-3 text-start text-xs font-bold text-[#2B2623] transition hover:bg-[#E2DBD0] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Layers3 size={16} className="text-[#9C7A54]" />
                          <span>{isFa ? 'انتخاب تا ۵ اثر برای آتلیه مقایسه' : 'Pick up to 5 for Atelier'}</span>
                        </span>
                        <span className="text-[10px] font-black text-[#7D5F3E] tabular-nums">
                          {selectedAtelierIds.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}/{(5).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </button>
                    )}

                    {onLaunchDecor && rugProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setWantsFinalSelection('decor');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E2DBD0] bg-[#EFE5D8] p-3 text-start text-xs font-bold text-[#7D5F3E] transition hover:bg-[#E2DBD0] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Images size={16} className="text-[#9C7A54]" />
                          <span>{isFa ? 'نمایش آثار در فضای گالری آماده' : 'Preview Works in Gallery Room'}</span>
                        </span>
                        <span className="text-[10px] font-black text-[#9C7A54] tabular-nums">
                          {selectedDecorIds.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}/{(5).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="mt-5 space-y-2">
                    {hasInquiryOnlyItems && (
                      <div className="rounded-xl border border-[#A66E24]/30 bg-[#FAF1E2] p-3 text-xs font-bold text-[#A66E24] leading-5">
                        <p>
                          {isFa
                            ? `${inquiryBlockedItems.length.toLocaleString('fa-IR')} اثر در سبد شما نیازمند استعلام ارزش است. برای تکمیل سفارش آنلاین، ابتدا از شناسنامه اثر استعلام بگیرید یا موارد استعلامی را حذف کنید.`
                            : `${inquiryBlockedItems.length} artwork(s) require a valuation inquiry before direct acquisition.`}
                        </p>
                      </div>
                    )}

                    {!user && (
                      <p className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 text-[11px] font-medium text-[#6E675F] leading-5">
                        {isFa
                          ? 'برای ثبت رسمی سفارش و پیگیری ارسال، ورود به حساب کاربری پیش از تسویه الزامی است.'
                          : 'Signing in is required before completing your order.'}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={hasInquiryOnlyItems}
                      onClick={() => {
                        if (hasInquiryOnlyItems) {
                          showAppToast({
                            type: 'warning',
                            title: isFa ? 'وجود آثار نیازمند استعلام ارزش' : 'Valuation Inquiry Required',
                            message: isFa
                              ? 'برای ادامه ثبت سفارش آنلاین، ابتدا آثار دارای استعلام ارزش را از سبد حذف کنید.'
                              : 'Remove inquiry-only artworks to proceed with direct checkout.',
                          });
                          return;
                        }
                        if (!user) {
                          setPendingCheckoutAfterLogin(true);
                          showAppToast({
                            type: 'info',
                            title: isFa ? 'ورود برای ادامه تسویه' : 'Sign in to checkout',
                            message: isFa
                              ? 'لطفاً ابتدا وارد حساب کاربری خود شوید تا فرم نشانی و ثبت سفارش باز شود.'
                              : 'Please sign in first to proceed with checkout.',
                          });
                          openAuthModal?.();
                          return;
                        }
                        if (user?.isSuspended) {
                          showAppToast({
                            type: 'error',
                            title: isFa ? 'امکان ثبت درخواست وجود ندارد' : 'Account Suspended',
                            message: user.banReason?.trim()
                              ? isFa
                                ? `حساب کاربری شما مسدود است. دلیل: ${user.banReason.trim()}`
                                : `Account suspended: ${user.banReason.trim()}`
                              : isFa
                              ? 'حساب کاربری شما مسدود شده است.'
                              : 'Your account is suspended.',
                          });
                          return;
                        }
                        setShowCheckout(true);
                        setCheckoutStep('address');
                      }}
                      className="flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2B2623] py-3 text-xs sm:text-sm font-bold text-[#F7F4EE] shadow-md transition hover:bg-[#171412] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <CheckCircle size={17} />
                      <span>
                        {hasInquiryOnlyItems
                          ? isFa
                            ? 'ابتدا آثار استعلامی را حذف کنید'
                            : 'Remove Inquiry Artworks to Proceed'
                          : !user
                          ? isFa
                            ? 'ورود و تکمیل سفارش اثر'
                            : 'Sign In & Proceed to Checkout'
                          : isFa
                          ? 'تکمیل مشخصات و ثبت سفارش اثر'
                          : 'Proceed to Acquisition Checkout'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onContinueShopping || onBack}
                      className="w-full rounded-xl border border-[#D6CEC1] bg-white py-2.5 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                    >
                      {isFa ? 'ادامه انتخاب در گالری هنر dotVisionX' : 'Continue Browsing Gallery'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Multi-step Checkout Modal */}
      {showCheckout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="my-8 w-full max-w-xl rounded-[28px] border border-[#E2DBD0] bg-white p-5 sm:p-7 shadow-2xl text-start">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFE5D8] text-[#9C7A54]">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-base font-black text-[#1C1B18]">
                    {checkoutStep === 'invoice'
                      ? isFa
                        ? 'گواهی ثبت و رسید رسمی گالری'
                        : 'Official Gallery Acquisition Receipt'
                      : isFa
                      ? 'تسویه و نهایی‌سازی سفارش اثر'
                      : 'Acquisition Finalization'}
                  </h2>
                  <p className="text-[11px] text-[#6E675F]">
                    {checkoutStep === 'address' &&
                      (isFa ? 'مرحله ۱ از ۲: مشخصات تحویل‌گیرنده و نشانی' : 'Step 1 of 2: Delivery details')}
                    {checkoutStep === 'payment' &&
                      (isFa ? 'مرحله ۲ از ۲: شیوه پرداخت و تسویه' : 'Step 2 of 2: Payment method')}
                    {checkoutStep === 'invoice' &&
                      (isFa ? 'درخواست اثر با موفقیت ثبت شد' : 'Acquisition registered successfully')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFEAE0] text-[#6E675F] hover:bg-[#E2DBD0] transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {checkoutStep === 'address' && (
              <form onSubmit={handleProceedToPayment} className="mt-5 space-y-4 text-xs">
                {user && savedAddresses.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-[#2B2623] flex items-center gap-1.5">
                        <MapPin size={14} className="text-[#9C7A54]" />
                        <span>{isFa ? 'انتخاب سریع از دفترچه نشانی‌ها:' : 'Saved Addresses:'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSavedAddressId('');
                          setAddress('');
                          setPostalCode('');
                          setLatitude(null);
                          setLongitude(null);
                          setSaveAddressToBook(true);
                        }}
                        className="text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                      >
                        {isFa ? '+ نشانی جدید' : '+ New Address'}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 max-h-36 overflow-y-auto">
                      {savedAddresses.map((sa) => {
                        const active = selectedSavedAddressId === sa.id;
                        return (
                          <button
                            key={sa.id}
                            type="button"
                            onClick={() => applySavedAddress(sa)}
                            className={`rounded-xl border p-2.5 text-start transition cursor-pointer ${
                              active
                                ? 'border-[#9C7A54] bg-[#EFE5D8]'
                                : 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-black text-[#1C1B18]">
                              <span>{sa.label}</span>
                              {sa.isDefault && (
                                <span className="text-[10px] text-[#9C7A54]">
                                  {isFa ? 'پیش‌فرض' : 'Default'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-1 text-[11px] text-[#6E675F]">
                              {sa.province}، {sa.city} — {sa.address}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'نام و نام خانوادگی تحویل‌گیرنده *' : 'Recipient Name *'}
                    </label>
                    <div className="relative">
                      <User size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#8A8177]" />
                      <input
                        type="text"
                        required
                        maxLength={INPUT_LIMITS.name}
                        value={recipientName}
                        onChange={(e) => setRecipientName(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.name }))}
                        placeholder={isFa ? 'مثال: علی احمدی' : 'e.g. Ali Ahmadi'}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] py-2.5 ps-9 pe-3 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'شماره تماس همراه *' : 'Phone Number *'}
                    </label>
                    <div className="relative">
                      <Phone size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#8A8177]" />
                      <input
                        type="tel"
                        inputMode="tel"
                        required
                        maxLength={INPUT_LIMITS.phone}
                        dir="ltr"
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(sanitizePhoneInput(e.target.value, INPUT_LIMITS.phone))}
                        placeholder={isFa ? '۰۹۱۲۳۴۵۶۷۸۹' : '09123456789'}
                        className={`w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] py-2.5 ${isFa ? 'pr-9 pl-3 text-right' : 'pl-9 pr-3 text-left'} text-[#1C1B18] outline-none focus:border-[#9C7A54] transition tabular-nums`}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'استان' : 'Province'}
                    </label>
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition"
                    >
                      <option value="تهران">تهران</option>
                      <option value="اصفهان">اصفهان</option>
                      <option value="خراسان رضوی">خراسان رضوی</option>
                      <option value="فارس">فارس</option>
                      <option value="آذربایجان شرقی">آذربایجان شرقی</option>
                      <option value="مازندران">مازندران</option>
                      <option value="گیلان">گیلان</option>
                      <option value="البرز">البرز</option>
                      <option value="خوزستان">خوزستان</option>
                      <option value="قم">قم</option>
                      <option value="سایر">سایر استان‌ها</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'شهر' : 'City'}
                    </label>
                    <input
                      type="text"
                      maxLength={INPUT_LIMITS.title}
                      value={city}
                      onChange={(e) => setCity(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }))}
                      placeholder={isFa ? 'مثال: تهران' : 'City name'}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#2B2623] mb-1">
                    {isFa ? 'نشانی دقیق پستی، پلاک و واحد * (حداقل ۱۰ کاراکتر)' : 'Full Postal Address *'}
                  </label>
                  <div className="relative">
                    <MapPin size={15} className="absolute start-3 top-3 text-[#8A8177]" />
                    <textarea
                      rows={2}
                      required
                      minLength={10}
                      maxLength={INPUT_LIMITS.address}
                      value={address}
                      onChange={(e) => setAddress(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.address, multiline: true }))}
                      placeholder={isFa ? 'خیابان، کوچه، پلاک، واحد...' : 'Street address, building, unit...'}
                      className="w-full resize-none rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] py-2.5 ps-9 pe-3 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'کد پستی ۱۰ رقمی *' : '10-Digit Postal Code *'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={INPUT_LIMITS.postalCode}
                      dir="ltr"
                      value={postalCode}
                      onChange={(e) => setPostalCode(sanitizeNumericString(e.target.value, INPUT_LIMITS.postalCode))}
                      placeholder={isFa ? '۱۰ رقم بدون خط تیره' : '10-digit code'}
                      className={`w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition tabular-nums ${isFa ? 'text-right' : 'text-left'}`}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#2B2623] mb-1">
                      {isFa ? 'بازه زمانی تحویل' : 'Delivery Slot'}
                    </label>
                    <select
                      value={deliverySlot}
                      onChange={(e) => setDeliverySlot(e.target.value)}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 text-[#1C1B18] outline-none focus:border-[#9C7A54] transition"
                    >
                      <option value="morning">{isFa ? 'صبح (۹ تا ۱۳)' : 'Morning'}</option>
                      <option value="afternoon">{isFa ? 'عصر (۱۴ تا ۱۹)' : 'Afternoon'}</option>
                      <option value="express">{isFa ? 'هماهنگی تلفنی قبل از ارسال' : 'Call first'}</option>
                    </select>
                  </div>
                </div>

                <AddressLocationMap
                  language={language}
                  province={province}
                  latitude={latitude}
                  longitude={longitude}
                  onChange={({ latitude: lat, longitude: lng }) => {
                    setLatitude(lat);
                    setLongitude(lng);
                  }}
                  heightClass="h-44"
                />

                {user && !selectedSavedAddressId && (
                  <label className="inline-flex items-center gap-2 font-bold text-[#2B2623] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAddressToBook}
                      onChange={(e) => setSaveAddressToBook(e.target.checked)}
                      className="rounded border-[#D6CEC1]"
                    />
                    <span>
                      {isFa
                        ? 'ذخیره این نشانی در دفترچه حساب کاربری'
                        : 'Save this address to my address book'}
                    </span>
                  </label>
                )}

                <div className="mt-6 flex justify-end gap-2 pt-3 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    onClick={() => setShowCheckout(false)}
                    className="rounded-xl border border-[#D6CEC1] px-4 py-2.5 text-xs font-bold text-[#6E675F] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    {isFa ? 'انصراف' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 rounded-xl bg-[#2B2623] px-6 py-2.5 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] transition shadow-sm cursor-pointer"
                  >
                    <span>{isFa ? 'ادامه به مرحله پرداخت' : 'Continue to Payment'}</span>
                    {isFa ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                  </button>
                </div>
              </form>
            )}

            {checkoutStep === 'payment' && (
              <div className="mt-5 space-y-4 text-xs">
                <p className="text-[#6E675F] leading-5">
                  {isFa ? 'لطفاً شیوه پرداخت و تسویه حساب خود را انتخاب نمایید:' : 'Choose payment method:'}
                </p>

                <div className="space-y-2.5">
                  {!localAuthMode && <label
                    onClick={() => setPaymentMethod('online')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'online'
                        ? 'border-[#9C7A54] bg-[#FAF8F4]'
                        : 'border-[#E2DBD0] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'online'}
                      onChange={() => setPaymentMethod('online')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#1C1B18] flex items-center gap-1.5">
                          <CreditCard size={16} className="text-[#9C7A54]" />
                          <span>{isFa ? 'درگاه پرداخت اینترنتی شتاب' : 'Online Payment (Shetab)'}</span>
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#6E675F]">
                        {isFa
                          ? 'اتصال به درگاه بانکی شتاب و صدور گواهی پرداخت رسمی.'
                          : 'Secure online checkout with digital receipt.'}
                      </p>
                    </div>
                  </label>}

                  <label
                    onClick={() => setPaymentMethod('card_to_card')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'card_to_card'
                        ? 'border-[#9C7A54] bg-[#FAF8F4]'
                        : 'border-[#E2DBD0] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'card_to_card'}
                      onChange={() => setPaymentMethod('card_to_card')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <span className="font-black text-[#1C1B18]">
                        {isFa ? 'کارت به کارت / واریز به حساب رسمی گالری' : 'Bank Transfer'}
                      </span>
                      <p className="mt-1 text-[11px] text-[#6E675F]">
                        {isFa
                          ? 'واریز به شماره حساب رسمی و درج شماره پیگیری.'
                          : 'Direct transfer with reference number.'}
                      </p>
                      {paymentMethod === 'card_to_card' && (
                        <input
                          type="text"
                          required
                          maxLength={INPUT_LIMITS.code}
                          dir="ltr"
                          value={receiptNumber}
                          onChange={(e) => setReceiptNumber(sanitizeCodeInput(e.target.value, INPUT_LIMITS.code))}
                          placeholder={isFa ? 'شماره پیگیری / ارجاع بانکی (حداقل ۶ کاراکتر، الزامی)...' : 'Bank reference number (min 6 chars, required)...'}
                          className={`mt-3 w-full rounded-xl border border-[#E2DBD0] bg-white p-2.5 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] tabular-nums ${isFa ? 'text-right' : 'text-left'}`}
                        />
                      )}
                    </div>
                  </label>

                  <label
                    onClick={() => setPaymentMethod('cod')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                      paymentMethod === 'cod'
                        ? 'border-[#9C7A54] bg-[#FAF8F4]'
                        : 'border-[#E2DBD0] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <span className="font-black text-[#1C1B18] flex items-center gap-1.5">
                        <Truck size={16} className="text-[#9C7A54]" />
                        <span>{isFa ? 'پرداخت در محل هنگام تحویل اثر' : 'Cash on Delivery'}</span>
                      </span>
                      <p className="mt-1 text-[11px] text-[#6E675F]">
                        {isFa ? 'تسویه پس از تحویل و رویت اصل اثر.' : 'Pay upon physical delivery.'}
                      </p>
                    </div>
                  </label>
                </div>

                <div className="rounded-2xl bg-[#EFEAE0] p-4 text-xs font-bold text-[#1C1B18] space-y-1.5">
                  {couponDiscountAmount > 0 && appliedCoupon && (
                    <>
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#6E675F] tabular-nums">
                        <span>{isFa ? 'جمع آثار:' : 'Subtotal:'}</span>
                        <span>
                          {totalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#2F684E] tabular-nums">
                        <span>
                          {isFa
                            ? `کد امتیاز (${appliedCoupon.coupon.code}):`
                            : `Code (${appliedCoupon.coupon.code}):`}
                        </span>
                        <span>
                          −{couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between">
                    <span>{isFa ? 'مبلغ قابل پرداخت رسید:' : 'Total Payable Amount:'}</span>
                    <span className="text-sm font-black tabular-nums">
                      {totalPrice > 0
                        ? `${finalPayableTotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'tomans'}`
                        : isFa
                        ? 'نیازمند استعلام ابعاد'
                        : 'To be confirmed'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex justify-between gap-2 pt-3 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('address')}
                    className="flex items-center gap-1 rounded-xl border border-[#D6CEC1] px-4 py-2.5 text-xs font-bold text-[#6E675F] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    {isFa ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                    <span>{isFa ? 'بازگشت به نشانی' : 'Back'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleFinalizeOrder}
                    className="flex items-center gap-2 rounded-xl bg-[#2B2623] px-6 py-2.5 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] disabled:opacity-50 transition shadow-md cursor-pointer"
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#F7F4EE] border-t-transparent" />
                        <span>{isFa ? 'در حال ثبت...' : 'Processing...'}</span>
                      </span>
                    ) : (
                      <>
                        <ShieldCheck size={16} />
                        <span>{isFa ? 'تایید و ثبت نهایی سفارش اثر' : 'Confirm Acquisition'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {checkoutStep === 'invoice' && orderSummarySnapshot && (
              <div className="mt-5 space-y-4 text-xs">
                <div className="rounded-2xl border border-[#2F684E]/30 bg-[#E8F2EC] p-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#2F684E] text-white shadow-md mb-2">
                    <Check size={24} />
                  </div>
                  <h3 className="text-sm font-black text-[#2F684E]">
                    {isFa ? 'درخواست شما با موفقیت ثبت شد!' : 'Order Placed Successfully!'}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#2F684E]/90">
                    {isFa ? 'اطلاعات سفارش جهت هماهنگی بسته‌بندی و ارسال ثبت گردید.' : 'Your acquisition has been registered.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DBD0] pb-3">
                    <div>
                      <span className="block text-[10px] text-[#6E675F]">
                        {isFa ? 'شماره رسید گالری:' : 'Receipt No:'}
                      </span>
                      <span className="font-mono text-sm font-black text-[#1C1B18]">{orderId}</span>
                    </div>
                    <div className="text-end">
                      <span className="block text-[10px] text-[#6E675F]">{isFa ? 'تاریخ ثبت:' : 'Date:'}</span>
                      <span className="font-bold text-[#1C1B18]">{orderDate}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {orderSummarySnapshot.items.map(({ line, product: p }) => {
                      const matchedVar = line.variantId ? p.sizeVariants?.find((v) => v.id === line.variantId) : undefined;
                      const unitRaw = matchedVar?.price ?? p.price;
                      const d = resolveEffectiveDiscount({ ...p, price: unitRaw }, storeCollections);
                      const finalUnit = d.finalPrice ?? unitRaw;
                      const varLabel = matchedVar?.label || line.variantLabel;
                      return (
                      <div
                        key={`${line.productId}::${line.variantId || ''}`}
                        className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-[#E2DBD0]"
                      >
                        <div className="flex items-center gap-2.5">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={isFa ? p.titleFa || '' : p.titleEn || p.titleFa || ''}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#8A8177]">
                              <ImageOff size={15} />
                            </div>
                          )}
                          <div>
                            <span className="block font-bold text-[#1C1B18] line-clamp-1">
                              {isFa ? p.titleFa : p.titleEn || p.titleFa}
                              {varLabel ? ` (${varLabel})` : ''}
                            </span>
                            <span className="text-[10px] text-[#6E675F]">
                              {p.sellerName || (isFa ? 'نگارخانه همکار' : 'Partner Gallery')} ·{' '}
                              {line.quantity.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                              {isFa ? 'نسخه' : 'pcs'}
                              {d.hasDiscount ? ` · ${d.discountPercent}%` : ''}
                            </span>
                          </div>
                        </div>
                        <span className="font-bold text-[#2B2623] tabular-nums">
                          {finalUnit
                            ? `${(finalUnit * line.quantity).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${
                                isFa ? 'تومان' : 'T'
                              }`
                            : isFa
                            ? 'استعلامی'
                            : 'Inquiry'}
                        </span>
                      </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-[#E2DBD0] pt-3 space-y-1 tabular-nums">
                    {orderSummarySnapshot.couponDiscountAmount && orderSummarySnapshot.couponDiscountAmount > 0 ? (
                      <>
                        <div className="flex justify-between text-[#6E675F]">
                          <span>{isFa ? 'جمع قبل از کد امتیاز:' : 'Subtotal:'}</span>
                          <span>
                            {(orderSummarySnapshot.subtotalAmount || orderSummarySnapshot.totalPrice).toLocaleString(
                              isFa ? 'fa-IR' : 'en-US'
                            )}{' '}
                            {isFa ? 'تومان' : 'T'}
                          </span>
                        </div>
                        <div className="flex justify-between font-bold text-[#2F684E]">
                          <span>
                            {isFa
                              ? `کد امتیاز (${orderSummarySnapshot.couponCode || ''}):`
                              : `Code (${orderSummarySnapshot.couponCode || ''}):`}
                          </span>
                          <span>
                            −{orderSummarySnapshot.couponDiscountAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                            {isFa ? 'تومان' : 'T'}
                          </span>
                        </div>
                      </>
                    ) : null}
                    <div className="flex justify-between text-sm font-black text-[#1C1B18]">
                      <span>{isFa ? 'مبلغ نهایی رسید:' : 'Final Total:'}</span>
                      <span>
                        {orderSummarySnapshot.totalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                        {isFa ? 'تومان' : 'T'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 pt-3 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-xl border border-[#D6CEC1] bg-white px-4 py-2.5 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    <Printer size={15} />
                    <span>{isFa ? 'چاپ رسید رسمی گالری' : 'Print Receipt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowCheckout(false);
                      onContinueShopping?.();
                    }}
                    className="rounded-xl bg-[#2B2623] px-6 py-2.5 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] transition shadow-md cursor-pointer"
                  >
                    {isFa ? 'بازگشت به گالری هنر' : 'Back to Gallery'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
