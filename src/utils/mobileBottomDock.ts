export interface MobileDockAction {
  id: string;
  label: string;
  subLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  progress?: number | null;
  variant?: 'ar' | 'camera';
  hideMenuButton?: boolean;
  onClick: () => void;
}

export interface ProductStickyCta {
  id: string;
  label: string;
  mode: 'cart' | 'inquiry';
  inCart?: boolean;
  sent?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function shouldHideDockMenuButton(
  dockAction: MobileDockAction | null,
  stickyCta: ProductStickyCta | null
): boolean {
  return Boolean(dockAction?.hideMenuButton || stickyCta);
}

export function isCtaScrolledOutAbove(rectBottom: number, headerThresholdPx = 68): boolean {
  if (!Number.isFinite(rectBottom)) return false;
  return rectBottom < headerThresholdPx;
}

export function resolveStickyCtaDescriptor(params: {
  isFa: boolean;
  isPriceInquiry: boolean;
  hasPrice: boolean;
  isOutOfStock: boolean;
  isInCart: boolean;
  inquirySent: boolean;
  inquiryLoading: boolean;
}): {
  mode: 'cart' | 'inquiry';
  label: string;
  shouldGlow: boolean;
  disabled: boolean;
} | null {
  const {
    isFa,
    isPriceInquiry,
    hasPrice,
    isOutOfStock,
    isInCart,
    inquirySent,
    inquiryLoading,
  } = params;

  if (isPriceInquiry || !hasPrice) {
    return {
      mode: 'inquiry',
      label: inquiryLoading
        ? isFa
          ? 'در حال ارسال...'
          : 'Sending...'
        : inquirySent
        ? isFa
          ? 'استعلام ثبت شد ✓'
          : 'Inquiry Sent ✓'
        : isFa
        ? 'استعلام قیمت'
        : 'Price Inquiry',
      shouldGlow: !inquirySent && !inquiryLoading,
      disabled: inquirySent || inquiryLoading,
    };
  }

  if (isOutOfStock) {
    return null;
  }

  return {
    mode: 'cart',
    label: isInCart
      ? isFa
        ? 'مشاهده سبد خرید ✓'
        : 'View Basket ✓'
      : isFa
      ? 'افزودن به سبد خرید'
      : 'Add to Cart',
    shouldGlow: !isInCart,
    disabled: false,
  };
}

type DockListener = (action: MobileDockAction | null) => void;
type StickyCtaListener = (cta: ProductStickyCta | null) => void;

let currentDockAction: MobileDockAction | null = null;
const dockListeners = new Set<DockListener>();

let currentStickyCta: ProductStickyCta | null = null;
const stickyCtaListeners = new Set<StickyCtaListener>();

export function setMobileDockAction(action: MobileDockAction | null) {
  currentDockAction = action;
  dockListeners.forEach((listener) => listener(currentDockAction));
}

export function getMobileDockAction(): MobileDockAction | null {
  return currentDockAction;
}

export function subscribeMobileDockAction(listener: DockListener): () => void {
  dockListeners.add(listener);
  listener(currentDockAction);
  return () => {
    dockListeners.delete(listener);
  };
}

export function setProductStickyCta(cta: ProductStickyCta | null) {
  currentStickyCta = cta;
  stickyCtaListeners.forEach((listener) => listener(currentStickyCta));
}

export function getProductStickyCta(): ProductStickyCta | null {
  return currentStickyCta;
}

export function subscribeProductStickyCta(listener: StickyCtaListener): () => void {
  stickyCtaListeners.add(listener);
  listener(currentStickyCta);
  return () => {
    stickyCtaListeners.delete(listener);
  };
}
