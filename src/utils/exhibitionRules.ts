export type ExhibitionStatus = 'pending_review' | 'approved' | 'rejected' | 'archived';
export type ExhibitionItemType = 'painting' | 'sculpture';
export type ExhibitionItemStatus = 'pending' | 'approved' | 'rejected';
export type ExhibitionHostingPaymentStatus = 'unpaid' | 'pending_verification' | 'paid' | 'waived';

export const MIN_TICKET_VALIDITY_HOURS = 3;
export const MAX_TICKET_VALIDITY_HOURS = 720;

export interface ExhibitionConfig {
  maxArtworksPerExhibition: number;
  maxSculpturesPerExhibition: number;
  baseHostingFee: number;
  feePerPainting: number;
  feePerSculpture: number;
}

export const DEFAULT_EXHIBITION_CONFIG: ExhibitionConfig = {
  maxArtworksPerExhibition: 20,
  maxSculpturesPerExhibition: 5,
  baseHostingFee: 500_000,
  feePerPainting: 50_000,
  feePerSculpture: 150_000,
};

export interface ExhibitionItemRecord {
  id: string;
  exhibitionId: string;
  productId?: string | null;
  titleFa: string;
  ownerName: string;
  artworkType: ExhibitionItemType;
  imageUrl: string;
  glbUrl?: string | null;
  dimensionsText?: string | null;
  priceAmount?: number | null;
  sortOrder: number;
  status: ExhibitionItemStatus;
  adminNote?: string | null;
}

export interface ExhibitionRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  titleFa: string;
  summaryFa: string;
  artStyle: string;
  coverUrl: string;
  startsAt: number;
  endsAt: number;
  hasPaintings: boolean;
  hasSculptures: boolean;
  declaredTotalCount: number;
  declaredPaintingCount: number;
  declaredSculptureCount: number;
  enableWatermark: boolean;
  watermarkText?: string | null;
  ticketPrice: number;
  ticketValidityHours: number | null;
  hostingFeeAmount: number;
  hostingPaymentStatus: ExhibitionHostingPaymentStatus;
  hostingReceiptNumber?: string | null;
  status: ExhibitionStatus;
  adminNote?: string | null;
  createdAt: number;
  updatedAt: number;
  items: ExhibitionItemRecord[];
  approvedItemCount?: number;
  ticketCount?: number;
  viewerHasAccess?: boolean;
  viewerTicketExpiresAt?: number | null;
}

export interface ExhibitionTicketRecord {
  id: string;
  exhibitionId: string;
  userId: string;
  ticketCode: string;
  amountPaid: number;
  receiptNumber?: string | null;
  status: 'pending' | 'paid' | 'revoked';
  issuedAt: number;
  expiresAt: number;
}

export interface ExhibitionSubmissionInput {
  titleFa: string;
  summaryFa: string;
  artStyle: string;
  coverUrl: string;
  startsAt: number;
  endsAt: number;
  hasPaintings: boolean;
  hasSculptures: boolean;
  declaredTotalCount: number;
  declaredPaintingCount: number;
  declaredSculptureCount: number;
  enableWatermark: boolean;
  watermarkText?: string;
  ticketPrice: number;
  ticketValidityHours: number | null;
  hostingReceiptNumber?: string;
  items: Array<{
    titleFa: string;
    ownerName: string;
    artworkType: ExhibitionItemType;
    imageUrl: string;
    glbUrl?: string | null;
    productId?: string | null;
    dimensionsText?: string | null;
    priceAmount?: number | null;
  }>;
}

export function normalizeExhibitionConfig(raw: Partial<ExhibitionConfig> | null | undefined): ExhibitionConfig {
  const safeInt = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    maxArtworksPerExhibition: safeInt(raw?.maxArtworksPerExhibition, DEFAULT_EXHIBITION_CONFIG.maxArtworksPerExhibition, 1, 200),
    maxSculpturesPerExhibition: safeInt(raw?.maxSculpturesPerExhibition, DEFAULT_EXHIBITION_CONFIG.maxSculpturesPerExhibition, 0, 50),
    baseHostingFee: safeInt(raw?.baseHostingFee, DEFAULT_EXHIBITION_CONFIG.baseHostingFee, 0, 500_000_000),
    feePerPainting: safeInt(raw?.feePerPainting, DEFAULT_EXHIBITION_CONFIG.feePerPainting, 0, 50_000_000),
    feePerSculpture: safeInt(raw?.feePerSculpture, DEFAULT_EXHIBITION_CONFIG.feePerSculpture, 0, 50_000_000),
  };
}

export function calculateExhibitionHostingFee(
  counts: { paintingCount: number; sculptureCount: number },
  config: ExhibitionConfig = DEFAULT_EXHIBITION_CONFIG
): number {
  const paintings = Math.max(0, Math.round(Number(counts.paintingCount) || 0));
  const sculptures = Math.max(0, Math.round(Number(counts.sculptureCount) || 0));
  if (paintings === 0 && sculptures === 0) return 0;
  return config.baseHostingFee + paintings * config.feePerPainting + sculptures * config.feePerSculpture;
}

export function validateExhibitionSubmission(
  input: ExhibitionSubmissionInput,
  config: ExhibitionConfig = DEFAULT_EXHIBITION_CONFIG
): { ok: true; hostingFeeAmount: number } | { ok: false; errorFa: string; errorEn: string } {
  if (!input.titleFa || input.titleFa.trim().length < 3) {
    return {
      ok: false,
      errorFa: 'عنوان نمایشگاه باید حداقل ۳ کاراکتر باشد.',
      errorEn: 'Exhibition title must be at least 3 characters.',
    };
  }
  if (!input.artStyle || input.artStyle.trim().length < 2) {
    return {
      ok: false,
      errorFa: 'ذکر سبک هنری نمایشگاه الزامی است.',
      errorEn: 'Art style is required.',
    };
  }
  if (!input.summaryFa || input.summaryFa.trim().length < 10) {
    return {
      ok: false,
      errorFa: 'توضیح کوتاه نمایشگاه باید حداقل ۱۰ کاراکتر باشد.',
      errorEn: 'Summary must be at least 10 characters.',
    };
  }
  if (!Number.isFinite(input.startsAt) || !Number.isFinite(input.endsAt) || input.endsAt <= input.startsAt) {
    return {
      ok: false,
      errorFa: 'زمان پایان نمایشگاه باید بعد از زمان شروع باشد.',
      errorEn: 'End time must be after start time.',
    };
  }

  const total = Math.round(Number(input.declaredTotalCount));
  const paintings = Math.round(Number(input.declaredPaintingCount));
  const sculptures = Math.round(Number(input.declaredSculptureCount));

  if (!Number.isFinite(total) || total < 1) {
    return {
      ok: false,
      errorFa: 'تعداد کل آثار اعلامی باید حداقل ۱ اثر باشد.',
      errorEn: 'Declared total artworks must be at least 1.',
    };
  }
  if (total > config.maxArtworksPerExhibition) {
    return {
      ok: false,
      errorFa: `حداکثر تعداد مجاز آثار در هر نمایشگاه ${config.maxArtworksPerExhibition.toLocaleString('fa-IR')} اثر است.`,
      errorEn: `Maximum artworks per exhibition is ${config.maxArtworksPerExhibition}.`,
    };
  }
  if (paintings < 0 || sculptures < 0 || paintings + sculptures !== total) {
    return {
      ok: false,
      errorFa: 'جمع تعداد تابلوها و مجسمه‌های اعلام‌شده باید برابر با تعداد کل آثار باشد.',
      errorEn: 'Paintings + sculptures count must equal declared total artworks.',
    };
  }
  if (sculptures > config.maxSculpturesPerExhibition) {
    return {
      ok: false,
      errorFa: `حداکثر تعداد مجاز مجسمه در هر نمایشگاه ${config.maxSculpturesPerExhibition.toLocaleString('fa-IR')} اثر است.`,
      errorEn: `Maximum sculptures per exhibition is ${config.maxSculpturesPerExhibition}.`,
    };
  }
  if (input.hasSculptures !== (sculptures > 0)) {
    return {
      ok: false,
      errorFa: 'وضعیت وجود مجسمه با تعداد مجسمه‌های اعلام‌شده همخوانی ندارد.',
      errorEn: 'Sculpture flag does not match declared sculpture count.',
    };
  }
  if (input.hasPaintings !== (paintings > 0)) {
    return {
      ok: false,
      errorFa: 'وضعیت وجود تابلو با تعداد تابلوهای اعلام‌شده همخوانی ندارد.',
      errorEn: 'Painting flag does not match declared painting count.',
    };
  }

  const items = Array.isArray(input.items) ? input.items : [];
  if (items.length === 0) {
    return {
      ok: false,
      errorFa: 'حداقل یک اثر باید برای بررسی در نمایشگاه ثبت شود.',
      errorEn: 'At least one artwork must be attached for review.',
    };
  }
  if (items.length > total) {
    return {
      ok: false,
      errorFa: 'تعداد آثار پیوست‌شده از تعداد کل اعلام‌شده بیشتر است.',
      errorEn: 'Attached artworks exceed declared total count.',
    };
  }
  const actualSculptures = items.filter((i) => i.artworkType === 'sculpture').length;
  const actualPaintings = items.filter((i) => i.artworkType === 'painting').length;
  if (actualSculptures > sculptures) {
    return {
      ok: false,
      errorFa: 'تعداد مجسمه‌های پیوست‌شده از مقدار اعلام‌شده بیشتر است.',
      errorEn: 'Attached sculptures exceed declared sculpture count.',
    };
  }
  if (actualPaintings > paintings) {
    return {
      ok: false,
      errorFa: 'تعداد تابلوهای پیوست‌شده از مقدار اعلام‌شده بیشتر است.',
      errorEn: 'Attached paintings exceed declared painting count.',
    };
  }

  for (const item of items) {
    if (!item.titleFa?.trim() || !item.ownerName?.trim() || !item.imageUrl?.trim()) {
      return {
        ok: false,
        errorFa: 'هر اثر باید دارای عنوان، نام صاحب اثر و تصویر آپلودشده باشد.',
        errorEn: 'Each artwork must include title, owner name, and uploaded image.',
      };
    }
  }

  const ticketPrice = Math.max(0, Math.round(Number(input.ticketPrice) || 0));
  if (ticketPrice > 0) {
    const validity = Math.round(Number(input.ticketValidityHours));
    if (!Number.isFinite(validity) || validity < MIN_TICKET_VALIDITY_HOURS) {
      return {
        ok: false,
        errorFa: `برای نمایشگاه‌های بلیطی، حداقل اعتبار هر بلیط باید ${MIN_TICKET_VALIDITY_HOURS.toLocaleString('fa-IR')} ساعت باشد.`,
        errorEn: `Paid exhibition tickets must remain valid for at least ${MIN_TICKET_VALIDITY_HOURS} hours.`,
      };
    }
    if (validity > MAX_TICKET_VALIDITY_HOURS) {
      return {
        ok: false,
        errorFa: `حداکثر مدت اعتبار هر بلیط ${MAX_TICKET_VALIDITY_HOURS.toLocaleString('fa-IR')} ساعت است.`,
        errorEn: `Maximum ticket validity is ${MAX_TICKET_VALIDITY_HOURS} hours.`,
      };
    }
  }

  const hostingFeeAmount = calculateExhibitionHostingFee(
    { paintingCount: paintings, sculptureCount: sculptures },
    config
  );
  return { ok: true, hostingFeeAmount };
}

export function isExhibitionTicketActive(
  ticket: Pick<ExhibitionTicketRecord, 'status' | 'expiresAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!ticket) return false;
  return ticket.status === 'paid' && Number(ticket.expiresAt) > nowMs;
}

export function computeExhibitionPhase(
  exhibition: Pick<ExhibitionRecord, 'startsAt' | 'endsAt'>,
  nowMs = Date.now()
): 'upcoming' | 'live' | 'ended' {
  if (nowMs < Number(exhibition.startsAt)) return 'upcoming';
  if (nowMs > Number(exhibition.endsAt)) return 'ended';
  return 'live';
}

export function formatExhibitionPhaseFa(phase: 'upcoming' | 'live' | 'ended'): string {
  if (phase === 'live') return 'در حال برگزاری';
  if (phase === 'upcoming') return 'به‌زودی';
  return 'پایان‌یافته';
}
