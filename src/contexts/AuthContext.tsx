import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  UserProfile, 
  ProductItem, 
  UserInteraction, 
  UserRole, 
  ProductType,
  MagazineArticle,
  CategoryDefinition,
  CategoryFilterKey,
  StoreCollection,
  HeroSlide,
} from '../types/database';
import { localAuthMode, localAuthRequest } from '../lib/localAuth';
import decorRoomBeige from '../assets/images/decor_room_beige.webp';
import decorRoomBlack from '../assets/images/decor_room_black.webp';
import decorRoomCream from '../assets/images/decor_room_cream.webp';
import decorRoomIvory from '../assets/images/decor_room_ivory.webp';
import decorRoomRed from '../assets/images/decor_room_red.webp';
import decorRoomTeal from '../assets/images/decor_room_teal.webp';
import bronzeHorizonSculptureImg from '../assets/images/bronze_horizon_sculpture_1795951186967.jpg';
import travertineTotemSculptureImg from '../assets/images/travertine_totem_sculpture_1795951186801.jpg';
import { BUILTIN_MATERIALS } from '../data';
import { generateAutoTags } from '../utils/aiTagging';
import { deleteImageFromStorage } from '../utils/storageUploader';
import { logServerEvent } from '../utils/serverLogger';
import { getAuthHeaders } from '../utils/authHeaders';
import { secureGetItem, secureSetItem, purgeSensitiveClientStorage } from '../utils/secureStorage';
import { createSlug } from '../utils/seo';
import { isKnownNonBrandPath } from '../utils/productPath';
import { DEFAULT_HERO_SLIDES } from '../utils/heroSlides';
import {
  RENEWAL_WINDOW_MS,
  getEffectiveStockStatus,
  isProductPubliclyVisible,
} from '../utils/productVisibility';
import {
  allowedProductCategories,
  CORE_BASE_TYPES,
  DEFAULT_CATEGORIES,
  displayCategoryHashtags,
  DEFAULT_CATEGORY_FILTERS,
  resolveBaseType,
  resolveCategoryDef,
} from '../utils/productCategories';
import { sanitizeLegacyRemovedModelUrl } from '../utils/sculptureHelpers';
import { findDuplicateProductInStore } from '../utils/productTitleUniqueness';
import { showAppToast } from '../components/common/Toast';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isPreviewMode: boolean;
  serverStatus: 'connected' | 'error' | 'checking' | 'offline';
  serverLatency: number | null;
  checkServerConnection: () => Promise<boolean>;
  products: ProductItem[];
  allProducts: ProductItem[];
  interactions: UserInteraction[];
  categories: CategoryDefinition[];
  activeCategories: CategoryDefinition[];
  createCategory: (input: Omit<CategoryDefinition, 'id' | 'createdAt'> & { id?: string }) => Promise<CategoryDefinition>;
  updateCategory: (id: string, updates: Partial<CategoryDefinition>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  storeCollections: StoreCollection[];
  createStoreCollection: (input: { nameFa: string; nameEn?: string; description?: string; sellerId?: string; discountPercent?: number | null; discountStartsAt?: number | null; discountEndsAt?: number | null }) => Promise<StoreCollection>;
  updateStoreCollection: (id: string, updates: Partial<StoreCollection>) => Promise<void>;
  deleteStoreCollection: (id: string) => Promise<void>;
  heroSlides: HeroSlide[];
  activeHeroSlides: HeroSlide[];
  createHeroSlide: (input: Omit<HeroSlide, 'id' | 'createdAt'> & { id?: string }) => Promise<HeroSlide>;
  updateHeroSlide: (id: string, updates: Partial<HeroSlide>) => Promise<void>;
  deleteHeroSlide: (id: string) => Promise<void>;
  brandFilter: string | null;
  clearBrandFilter: () => void;
  selectBrand: (brandName: string) => void;
  allUserProfiles: UserProfile[];
  updateSellerProfile: (updates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string }) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string, role: UserRole, acceptedTerms?: boolean) => Promise<{
    requiresEmailVerification: boolean;
    email?: string;
    maskedEmail?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
    devCodeHint?: string;
  }>;
  verifyEmailActivation: (email: string, code: string) => Promise<void>;
  resendEmailActivation: (email: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  requestMobileOtp: (phone: string) => Promise<{
    phoneE164: string;
    phoneLocal: string;
    maskedPhone: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    isExistingUser: boolean;
    devCodeHint?: string;
  }>;
  verifyMobileOtp: (phone: string, code: string, displayName?: string, acceptedTerms?: boolean) => Promise<void>;
  requestEmailVerification: () => Promise<{
    email: string;
    maskedEmail: string;
    alreadyVerified?: boolean;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyEmailVerification: (code: string) => Promise<void>;
  requestEmailChange: (newEmail: string, currentPassword?: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyEmailChange: (newEmail: string, code: string) => Promise<void>;
  hasPassword: boolean;
  adminEmailLocked: boolean;
  requestPasswordChangeCode: (currentPassword?: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyPasswordChangeCode: (code: string, currentPassword: string | undefined, newPassword: string) => Promise<void>;
  requestPasswordRecovery: (email: string) => Promise<{
    email: string;
    maskedEmail: string;
    cooldownSeconds: number;
    expiresInSeconds: number;
    devCodeHint?: string;
  }>;
  verifyPasswordRecovery: (email: string, code: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  isAuthModalOpen: boolean;
  authModalNotice: string | null;
  openAuthModal: (notice?: string | null) => void;
  closeAuthModal: () => void;
  favorites: string[];
  toggleFavorite: (productId: string) => Promise<void>;
  addProduct: (product: Omit<ProductItem, 'id' | 'createdAt'> & { sellerId?: string; sellerName?: string; sellerNameEn?: string }) => Promise<void>;
  approveProduct: (productId: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  updateProduct: (productId: string, updates: Partial<ProductItem>) => Promise<void>;
  trackInteraction: (productId: string, action: 'click' | 'favorite' | 'simulate') => Promise<void>;
  getRecommendations: () => ProductItem[];
  fetchUsers: () => Promise<UserProfile[]>;
  updateUserRole: (targetUid: string, newRole: UserRole) => Promise<void>;
  updateUserProfileAdmin: (targetUid: string, updates: Partial<UserProfile>) => Promise<void>;
  loadInteractions: (force?: boolean) => Promise<void>;
  refreshProducts: () => Promise<void>;
  refreshCurrentUser: () => Promise<void>;
  refreshMagazineArticles: () => Promise<void>;
  magazineArticles: MagazineArticle[];
  addMagazineArticle: (article: MagazineArticle) => void;
  deleteMagazineArticle: (articleId: string) => void;
  generateAiArticle: (targetKeyword?: string, category?: string, options?: { storeName?: string; categoryName?: string; productNames?: string[] }) => Promise<MagazineArticle | null>;
}

export const INITIAL_MAGAZINE_ARTICLES: MagazineArticle[] = [
  {
    id: 'art-1',
    titleFa: 'راهنمای کامل پیش‌نمایش آثار هنری روی دیوار و کف با واقعیت افزوده (AR)',
    titleEn: 'Complete Guide to Artworks & Wall Pieces in AR',
    slug: 'guide-artwork-spatial-ar',
    categoryFa: 'کیوریشن و چیدمان هنر',
    readTimeFa: '۵ دقیقه مطالعه',
    targetKeywords: ['واقعیت افزوده هنر', 'پیش‌نمایش تابلو روی دیوار', 'مقیاس واقعی اثر هنری', 'گالری آنلاین dotVisionX'],
    seoScore: 99,
    estimatedMonthlyTraffic: 4200,
    summaryFa: 'چگونه پیش از انتخاب اثر هنری یا دیوارکوب، ابعاد دقیق، نورپردازی و بافت آن را با دوربین موبایل در فضای خودتان ببینید؟',
    contentFa: `انتخاب یک اثر هنری برای فضای زندگی یا کار نیازمند دیدن تناسب ابعاد، رنگ و نور در محیط واقعی است. با فناوری واقعیت افزوده (AR) و استودیوی سه‌بعدی dotVisionX، بدون حدس زدن نتیجه می‌توانید اثر را در فضای خود تجربه کنید.\n\n### ۱. سنجش دقیق ابعاد با مقیاس سانتی‌متری\nاستودیوی نمایش dotVisionX به شما اجازه می‌دهد ابعاد فیزیکی هر تابلو یا اثر بافت‌دار را با دقت میلی‌متری در فضا بسنجید.\n\n### ۲. آزمایش نور گالری در روز، غروب و شب\nیکی از قابلیت‌های منحصربه‌فرد dotVisionX، تغییر نورپردازی نمایشگاهی از روشنایی روز به غروب و شب است تا بازتاب رنگ‌دانه‌ها و بافت اثر به‌درستی دیده شود.\n\n### ۳. پیش‌نمایش زنده با دوربین موبایل\nبا انتخاب گزینه نمایش در فضا (AR)، می‌توانید اثر مورد نظر را مستقیماً روی دیوار یا کف محیط خود قرار داده و تصویر نهایی را با دوستان یا معماران به اشتراک بگذارید.`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۵',
    coverImage: 'https://images.unsplash.com/photo-1577720643272-265f09367456?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  },
  {
    id: 'art-2',
    titleFa: 'چگونه آثار هنر کف و تابلوهای دست‌بافت را برای فضای معاصر انتخاب کنیم؟',
    titleEn: 'Curating Contemporary Floor Art and Handwoven Tapestries',
    slug: 'curating-floor-art-contemporary-space',
    categoryFa: 'مجموعه‌داری و هنر',
    readTimeFa: '۴ دقیقه مطالعه',
    targetKeywords: ['هنر کف معاصر', 'تابلو هنری دست‌بافت', 'چیدمان گالری در خانه', 'انتخاب اثر کلکسیونی'],
    seoScore: 97,
    estimatedMonthlyTraffic: 3800,
    summaryFa: 'اصول کیوریشن، تناسب رنگ و انتخاب ابعاد آثار هنری کف و دیواری در فضاهای مینیمال و مدرن.',
    contentFa: `آثار هنر کف و بافت‌های دست‌ساز نقطه کانونی هر معماری معاصر هستند. هماهنگی پالت رنگی اثر با مبلمان و نور محیط، جان تازه‌ای به فضا می‌بخشد.\n\n### نکات کیوریتورهای گالری:\n• ایجاد حاشیه تنفس بصری در پیرامون اثر برای دیده‌شدن قاب و نقوش مرکزی.\n• انتخاب میان آثار ترنج‌محور برای تمرکز فضا یا آثار انتزاعی و افشان برای وسعت‌بخشی بصری.\n• استفاده از مقایسه آتلیه‌ای dotVisionX برای سنجش هم‌زمان چند اثر از هنرمندان مختلف پیش از تصمیم نهایی.`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۸',
    coverImage: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  },
  {
    id: 'art-3',
    titleFa: 'نقش دیوارنگاره‌ها و آثار میکس‌مدیا در هویت‌بخشی به معماری داخلی',
    titleEn: 'Murals & Mixed-Media Artworks in Modern Architecture',
    slug: 'murals-mixed-media-architecture',
    categoryFa: 'هنر و معماری',
    readTimeFa: '۶ دقیقه مطالعه',
    targetKeywords: ['دیوارنگاره هنری', 'تابلو میکس مدیا', 'گالری هنر مدرن', 'استودیو سه بعدی dotVisionX'],
    seoScore: 96,
    estimatedMonthlyTraffic: 2900,
    summaryFa: 'بررسی تاثیر بافت‌های برجسته، سنگ‌نگاره و آثار دیواری معاصر در فضاهای گالری و مسکونی.',
    contentFa: `دیوارنگاره‌ها و آثار میکس‌مدیا با ترکیب بافت، عمق و نور، دیوارهای ساده را به روایت‌های زنده هنری تبدیل می‌کنند.\n\n### ویژگی‌های کلیدی:\n• اصالت بافت و جزئیات لمس‌پذیر در مقیاس بزرگ\n• شبیه‌سازی بازتاب نور روی سطوح مات و برنز در استودیوی dotVisionX\n• قابلیت مشاهده ابعاد واقعی و هماهنگی با سایر آثار کلکسیون`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۲۰',
    coverImage: 'https://images.unsplash.com/photo-1547891654-e66ed7ebb968?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  }
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Safe helper for setting localStorage items without crashing on QuotaExceededError
export const safeLocalStorageSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    if (key === 'npv_demo_products') {
      try {
        const prods = JSON.parse(value);
        const sanitized = prods.map((p: any) => {
          if (p.imageUrl && p.imageUrl.startsWith('data:')) {
            return { ...p, imageUrl: '' };
          }
          return p;
        });
        localStorage.setItem(key, JSON.stringify(sanitized));
      } catch {
        // storage cleanup fallback ignored
      }
    }
  }
};

// Mapping helpers to/from PostgreSQL snake_case schema to TS camelCase models
const mapDbToUserProfile = (data: any): UserProfile => {
  return {
    uid: data.uid,
    email: data.email || '',
    displayName: data.display_name || '',
    displayNameEn: data.display_name_en || '',
    role: data.role || 'visitor',
    favorites: data.favorites || [],
    createdAt: Number(data.created_at || Date.now()),
    allowedCategories:
      (Array.isArray(data.allowed_categories) && data.allowed_categories.length > 0
        ? data.allowed_categories
        : undefined) ??
      data.custom_menu_config?.productCategoryAccess ??
      undefined,
    sculptureArEnabled: Boolean(
      data.sculpture_ar_enabled ?? data.custom_menu_config?.sculptureArEnabled ?? false
    ),
    sculptureArLimit:
      data.sculpture_ar_limit != null
        ? Number(data.sculpture_ar_limit)
        : (data.custom_menu_config?.sculptureArLimit ?? 0),
    maxImageSizeMb:
      data.max_image_size_mb != null
        ? Number(data.max_image_size_mb)
        : (data.custom_menu_config?.maxImageSizeMb ?? undefined),
    uploadLimit: data.upload_limit,
    maxCollections: data.max_collections != null ? Number(data.max_collections) : undefined,
    membershipExpiresAt: data.membership_expires_at ? Number(data.membership_expires_at) : undefined,
    isSuspended: data.is_suspended,
    banReason: data.ban_reason || undefined,
    allowDirectChat: Boolean(data.allow_direct_chat),
    phoneNumber: data.phone_number || undefined,
    phoneVerified: Boolean(data.phone_verified),
    phoneVerifiedAt: data.phone_verified_at ? Number(data.phone_verified_at) : undefined,
    emailVerified: Boolean(data.email_verified),
    emailVerifiedAt: data.email_verified_at ? Number(data.email_verified_at) : undefined,
    location: data.location || undefined,
    companyLogo: data.company_logo,
    companySlogan: data.company_slogan,
    companyDescription: data.company_description,
    storeSortOrder: data.store_sort_order != null ? Number(data.store_sort_order) : 1000,
    customMenuConfig: data.custom_menu_config,
    defaultLanguage: data.default_language,
  };
};

const mapUserProfileToDb = (profile: Partial<UserProfile>): any => {
  const data: any = {};
  if (profile.uid !== undefined) data.uid = profile.uid;
  if (profile.email !== undefined) data.email = profile.email;
  if (profile.displayName !== undefined) data.display_name = profile.displayName;
  if (profile.displayNameEn !== undefined) data.display_name_en = profile.displayNameEn;
  if (profile.role !== undefined) data.role = profile.role;
  if (profile.favorites !== undefined) data.favorites = profile.favorites;
  if (profile.createdAt !== undefined) data.created_at = profile.createdAt;
  if (profile.allowedCategories !== undefined) data.allowed_categories = profile.allowedCategories;
  if (profile.sculptureArEnabled !== undefined) data.sculpture_ar_enabled = Boolean(profile.sculptureArEnabled);
  if (profile.sculptureArLimit !== undefined) data.sculpture_ar_limit = Math.max(0, Math.floor(Number(profile.sculptureArLimit) || 0));
  if (profile.maxImageSizeMb !== undefined) data.max_image_size_mb = profile.maxImageSizeMb;
  if (profile.uploadLimit !== undefined) data.upload_limit = profile.uploadLimit;
  if (profile.maxCollections !== undefined) data.max_collections = profile.maxCollections;
  if (Object.prototype.hasOwnProperty.call(profile, 'membershipExpiresAt')) data.membership_expires_at = profile.membershipExpiresAt ?? null;
  if (profile.isSuspended !== undefined) data.is_suspended = profile.isSuspended;
  if (Object.prototype.hasOwnProperty.call(profile, 'banReason')) data.ban_reason = profile.banReason?.trim() || null;
  if (profile.allowDirectChat !== undefined) data.allow_direct_chat = profile.allowDirectChat;
  if (profile.phoneNumber !== undefined) data.phone_number = profile.phoneNumber;
  if (profile.phoneVerified !== undefined) data.phone_verified = profile.phoneVerified;
  if (profile.phoneVerifiedAt !== undefined) data.phone_verified_at = profile.phoneVerifiedAt;
  if (profile.location !== undefined) data.location = profile.location;
  if (profile.companyLogo !== undefined) data.company_logo = profile.companyLogo;
  if (profile.companySlogan !== undefined) data.company_slogan = profile.companySlogan;
  if (profile.companyDescription !== undefined) data.company_description = profile.companyDescription;
  if (profile.storeSortOrder !== undefined) data.store_sort_order = profile.storeSortOrder;
  if (profile.customMenuConfig !== undefined) data.custom_menu_config = profile.customMenuConfig;
  if (profile.defaultLanguage !== undefined) data.default_language = profile.defaultLanguage;
  return data;
};

const formatBanErrorMessage = (profile: Pick<UserProfile, 'banReason'>): string =>
  profile.banReason?.trim()
    ? `حساب کاربری شما توسط مدیریت مسدود شده است. دلیل: ${profile.banReason.trim()}`
    : 'حساب کاربری شما توسط مدیریت مسدود شده است. برای پیگیری با پشتیبانی تماس بگیرید.';

const isUserBlockedFromSession = (profile: UserProfile): boolean =>
  Boolean(profile.isSuspended && (profile.role === 'visitor' || Boolean(profile.banReason?.trim())));

const syncChatPoliciesToServer = async (profiles: UserProfile[]) => {
  if (typeof window === 'undefined') return;
  try {
    const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
    const sellerDirectChatMap: Record<string, boolean> = {};
    const suspendedUsersMap: Record<string, { isSuspended: boolean; banReason?: string }> = {};
    for (const p of profiles) {
      if (p.role === 'seller') {
        sellerDirectChatMap[p.uid] = Boolean(p.allowDirectChat);
      }
      if (p.isSuspended) {
        suspendedUsersMap[p.uid] = {
          isSuspended: true,
          banReason: p.banReason || undefined,
        };
      }
    }
    await fetch('/api/chat/sync-policies', {
      method: 'POST',
      headers,
      body: JSON.stringify({ sellerDirectChatMap, suspendedUsersMap }),
    });
  } catch {
    // non-fatal sync fallback
  }
};

const mapDbToProductItem = (data: any): ProductItem => {
  return {
    id: data.id,
    sellerId: data.seller_id,
    sellerName: data.seller_name,
    sellerNameEn: data.seller_name_en || '',
    titleFa: data.title_fa,
    titleEn: data.title_en,
    descriptionFa: data.description_fa,
    descriptionEn: data.description_en,
    imageUrl: data.image_url,
    glbFileUrl: sanitizeLegacyRemovedModelUrl(data.glb_file_url),
    glbFileSizeBytes:
      sanitizeLegacyRemovedModelUrl(data.glb_file_url) && data.glb_file_size_bytes != null
        ? Number(data.glb_file_size_bytes)
        : undefined,
    category: data.category,
    categorySlug: data.category_slug || data.category,
    collectionId: data.collection_id ?? null,
    tags: data.tags || [],
    color: data.color,
    material: data.material,
    createdAt: Number(data.created_at || Date.now()),
    approved: data.approved,
    hasNudity: data.has_nudity,
    width: data.width ? Number(data.width) : undefined,
    height: data.height ? Number(data.height) : undefined,
    price: data.price == null ? null : Number(data.price),
    stockStatus:
      data.stock_status === 'out_of_stock_renewable' ||
      data.stock_status === 'out_of_stock_permanent'
        ? data.stock_status
        : 'in_stock',
    outOfStockAt: data.out_of_stock_at != null ? Number(data.out_of_stock_at) : null,
    renewalDeadlineAt: data.renewal_deadline_at != null ? Number(data.renewal_deadline_at) : null,
    discountPercent: data.discount_percent != null ? Number(data.discount_percent) : null,
    discountStartsAt: data.discount_starts_at != null ? Number(data.discount_starts_at) : null,
    discountEndsAt: data.discount_ends_at != null ? Number(data.discount_ends_at) : null,
    discountUpdatedAt: data.discount_updated_at != null ? Number(data.discount_updated_at) : null,
    unitLabelFa: data.unit_label_fa ?? null,
    unitLabelEn: data.unit_label_en ?? null,
    maxOrderQty: data.max_order_qty != null ? Number(data.max_order_qty) : null,
    sizeVariants: Array.isArray(data.size_variants) ? data.size_variants : [],
  };
};

const mapProductItemToDb = (product: Partial<ProductItem>): any => {
  const data: any = {};
  if (product.id !== undefined) data.id = product.id;
  if (product.sellerId !== undefined) data.seller_id = product.sellerId;
  if (product.sellerName !== undefined) data.seller_name = product.sellerName;
  if (product.sellerNameEn !== undefined) data.seller_name_en = product.sellerNameEn;
  if (product.titleFa !== undefined) data.title_fa = product.titleFa;
  if (product.titleEn !== undefined) data.title_en = product.titleEn;
  if (product.descriptionFa !== undefined) data.description_fa = product.descriptionFa;
  if (product.descriptionEn !== undefined) data.description_en = product.descriptionEn;
  if (product.imageUrl !== undefined) {
    if (typeof product.imageUrl === 'string' && (product.imageUrl.startsWith('data:') || product.imageUrl.length > 2000)) {
      data.image_url = '';
    } else {
      data.image_url = product.imageUrl;
    }
  }
  if (product.category !== undefined) data.category = product.category;
  if (product.categorySlug !== undefined) data.category_slug = product.categorySlug;
  if (Object.prototype.hasOwnProperty.call(product, 'collectionId')) {
    data.collection_id = product.collectionId ?? null;
  }
  if (product.tags !== undefined) data.tags = product.tags;
  if (product.color !== undefined) data.color = product.color;
  if (product.material !== undefined) data.material = product.material;
  if (product.createdAt !== undefined) data.created_at = product.createdAt;
  if (product.approved !== undefined) data.approved = product.approved;
  if (product.price !== undefined) data.price = product.price;
  if (product.hasNudity !== undefined) data.has_nudity = product.hasNudity;
  if (product.width !== undefined) data.width = product.width;
  if (product.height !== undefined) data.height = product.height;
  if (product.stockStatus !== undefined) data.stock_status = product.stockStatus;
  if (Object.prototype.hasOwnProperty.call(product, 'outOfStockAt')) {
    data.out_of_stock_at = product.outOfStockAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'renewalDeadlineAt')) {
    data.renewal_deadline_at = product.renewalDeadlineAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountPercent')) {
    data.discount_percent = product.discountPercent ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountStartsAt')) {
    data.discount_starts_at = product.discountStartsAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountEndsAt')) {
    data.discount_ends_at = product.discountEndsAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'discountUpdatedAt')) {
    data.discount_updated_at = product.discountUpdatedAt ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'unitLabelFa')) {
    data.unit_label_fa = product.unitLabelFa?.trim() || null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'unitLabelEn')) {
    data.unit_label_en = product.unitLabelEn?.trim() || null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'maxOrderQty')) {
    data.max_order_qty = product.maxOrderQty ?? null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'glbFileUrl')) {
    data.glb_file_url = product.glbFileUrl ? String(product.glbFileUrl).trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'glbFileSizeBytes')) {
    data.glb_file_size_bytes = product.glbFileSizeBytes != null ? Number(product.glbFileSizeBytes) : null;
  }
  if (Object.prototype.hasOwnProperty.call(product, 'sizeVariants')) {
    data.size_variants = Array.isArray(product.sizeVariants) ? product.sizeVariants : [];
  }
  return data;
};

const mapDbToHeroSlide = (data: any): HeroSlide => ({
  id: String(data.id),
  label: data.label || '',
  title: String(data.title || ''),
  description: data.description || '',
  actionLabel: String(data.action_label || 'مشاهده'),
  targetType:
    data.target_type === 'studio' ||
    data.target_type === 'premade-decor' ||
    data.target_type === 'url'
      ? data.target_type
      : 'category',
  targetValue: String(data.target_value || 'categories'),
  imageUrl: String(data.image_url || 'preset:beige'),
  overlayEnabled: data.overlay_enabled !== false,
  overlayColor: String(data.overlay_color || '#1C1B18'),
  sortOrder: Number(data.sort_order ?? 0),
  isActive: data.is_active !== false,
  createdAt: Number(data.created_at || Date.now()),
});

const mapHeroSlideToDb = (slide: Partial<HeroSlide>): any => {
  const data: any = {};
  if (slide.id !== undefined) data.id = slide.id;
  if (slide.label !== undefined) data.label = slide.label;
  if (slide.title !== undefined) data.title = slide.title;
  if (slide.description !== undefined) data.description = slide.description;
  if (slide.actionLabel !== undefined) data.action_label = slide.actionLabel;
  if (slide.targetType !== undefined) data.target_type = slide.targetType;
  if (slide.targetValue !== undefined) data.target_value = slide.targetValue;
  if (slide.imageUrl !== undefined) data.image_url = slide.imageUrl;
  if (slide.overlayEnabled !== undefined) data.overlay_enabled = slide.overlayEnabled;
  if (slide.overlayColor !== undefined) data.overlay_color = slide.overlayColor;
  if (slide.sortOrder !== undefined) data.sort_order = slide.sortOrder;
  if (slide.isActive !== undefined) data.is_active = slide.isActive;
  if (slide.createdAt !== undefined) data.created_at = slide.createdAt;
  return data;
};

const mapDbToCategory = (data: any): CategoryDefinition => {
  const slug = String(data.slug || data.id || 'rug').trim();
  const fallback = DEFAULT_CATEGORIES.find(c => c.slug === slug);
  const filtersRaw = Array.isArray(data.filters_config)
    ? data.filters_config
    : (fallback?.filtersConfig || DEFAULT_CATEGORY_FILTERS);
  const hashtagsRaw = Array.isArray(data.hashtags)
    ? data.hashtags
    : (fallback?.hashtags || []);
  const materialsRaw = Array.isArray(data.materials_config)
    ? data.materials_config
    : (fallback?.materialsConfig || []);

  return {
    id: String(data.id || slug),
    slug,
    nameFa: String(data.name_fa || fallback?.nameFa || slug),
    nameEn: String(data.name_en || fallback?.nameEn || slug),
    descriptionFa: data.description_fa ?? fallback?.descriptionFa ?? '',
    descriptionEn: data.description_en ?? fallback?.descriptionEn ?? '',
    baseType: resolveBaseType(data.base_type || slug, DEFAULT_CATEGORIES),
    filtersConfig: filtersRaw as CategoryFilterKey[],
    hashtags: displayCategoryHashtags(slug, hashtagsRaw),
    materialsConfig: materialsRaw,
    coverImage: data.cover_image ?? fallback?.coverImage,
    sortOrder: Number(data.sort_order ?? fallback?.sortOrder ?? 0),
    isActive: data.is_active !== false,
    priceInquiryOnly: Boolean(data.price_inquiry_only ?? fallback?.priceInquiryOnly ?? false),
    showLastPriceOnInquiry: Boolean(data.show_last_price_on_inquiry ?? fallback?.showLastPriceOnInquiry ?? false),
    unitLabelFa: data.unit_label_fa ?? fallback?.unitLabelFa,
    unitLabelEn: data.unit_label_en ?? fallback?.unitLabelEn,
    maxOrderQty: data.max_order_qty != null ? Number(data.max_order_qty) : (fallback?.maxOrderQty ?? null),
    hasSizeVariants: Boolean(data.has_size_variants ?? fallback?.hasSizeVariants ?? false),
    createdAt: Number(data.created_at || Date.now()),
  };
};

const mapCategoryToDb = (cat: Partial<CategoryDefinition>): any => {
  const data: any = {};
  if (cat.id !== undefined) data.id = cat.id;
  if (cat.slug !== undefined) data.slug = cat.slug;
  if (cat.nameFa !== undefined) data.name_fa = cat.nameFa;
  if (cat.nameEn !== undefined) data.name_en = cat.nameEn;
  if (cat.descriptionFa !== undefined) data.description_fa = cat.descriptionFa;
  if (cat.descriptionEn !== undefined) data.description_en = cat.descriptionEn;
  if (cat.baseType !== undefined) data.base_type = cat.baseType;
  if (cat.filtersConfig !== undefined) data.filters_config = cat.filtersConfig;
  if (cat.hashtags !== undefined) data.hashtags = cat.hashtags;
  if (cat.materialsConfig !== undefined) data.materials_config = cat.materialsConfig;
  if (cat.coverImage !== undefined) data.cover_image = cat.coverImage;
  if (cat.sortOrder !== undefined) data.sort_order = cat.sortOrder;
  if (cat.isActive !== undefined) data.is_active = cat.isActive;
  if (cat.priceInquiryOnly !== undefined) data.price_inquiry_only = Boolean(cat.priceInquiryOnly);
  if (cat.showLastPriceOnInquiry !== undefined) data.show_last_price_on_inquiry = Boolean(cat.showLastPriceOnInquiry);
  if (Object.prototype.hasOwnProperty.call(cat, 'unitLabelFa')) data.unit_label_fa = cat.unitLabelFa?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(cat, 'unitLabelEn')) data.unit_label_en = cat.unitLabelEn?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(cat, 'maxOrderQty')) data.max_order_qty = cat.maxOrderQty ?? null;
  if (cat.hasSizeVariants !== undefined) data.has_size_variants = Boolean(cat.hasSizeVariants);
  if (cat.createdAt !== undefined) data.created_at = cat.createdAt;
  return data;
};

async function localCategoryRequest(id?: string, category?: CategoryDefinition) {
  let response: Response;
  try {
    response = await fetch(`/api/local-catalog/categories${id ? `/${encodeURIComponent(id)}` : ''}`, category ? {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapCategoryToDb(category)),
    } : id ? { method: 'DELETE', credentials: 'same-origin' } : { credentials: 'same-origin' });
  } catch (err: any) {
    throw new Error(
      err?.message === 'Failed to fetch'
        ? 'خطای ارتباط شبکه با سرور دسته‌بندی‌ها؛ اتصال اینترنت یا وضعیت سرور را بررسی کنید.'
        : err?.message || 'خطا در ارتباط با دسته‌بندی‌ها'
    );
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'خطا در ارتباط با دسته‌بندی‌ها');
  return result;
}

async function localCatalogRequest(path: string, method = 'GET', body?: Record<string, unknown>) {
  const retryDelaysMs = [700, 1800];
  let lastError: unknown;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.onLine === false) {
      await new Promise<void>((resolve) => {
        const finish = () => {
          window.removeEventListener('online', finish);
          clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, 15_000);
        window.addEventListener('online', finish, { once: true });
      });
    }

    try {
      const response = await fetch(`/api/local-catalog/${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) return result;

      if ([502, 503, 504].includes(response.status) && attempt < retryDelaysMs.length) {
        lastError = new Error(result.error || 'خطا در ارتباط با پایگاه داده');
        await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        continue;
      }
      throw new Error(result.error || 'خطا در ارتباط با پایگاه داده');
    } catch (err: any) {
      const isNetworkErr = err instanceof TypeError || err?.message === 'Failed to fetch';
      if (isNetworkErr && attempt < retryDelaysMs.length) {
        lastError = err;
        await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        continue;
      }
      throw new Error(
        isNetworkErr
          ? 'خطای شبکه هنگام ثبت یا دریافت اطلاعات از سرور (Failed to fetch): اتصال موقتاً قطع شده، سرور در حال ری‌استارت است یا پراکسی سرور درخواست را مسدود کرده است.'
          : err?.message || 'خطا در ارتباط با پایگاه داده'
      );
    }
  }

  throw lastError instanceof Error ? lastError : new Error('خطا در ارتباط با پایگاه داده');
}

const mapDbToStoreCollection = (data: any): StoreCollection => ({
  id: String(data.id),
  sellerId: String(data.seller_id),
  nameFa: String(data.name_fa || ''),
  nameEn: data.name_en || '',
  slug: String(data.slug || ''),
  description: data.description || '',
  sortOrder: Number(data.sort_order ?? 0),
  discountPercent: data.discount_percent != null ? Number(data.discount_percent) : null,
  discountStartsAt: data.discount_starts_at != null ? Number(data.discount_starts_at) : null,
  discountEndsAt: data.discount_ends_at != null ? Number(data.discount_ends_at) : null,
  discountUpdatedAt: data.discount_updated_at != null ? Number(data.discount_updated_at) : null,
  createdAt: Number(data.created_at || Date.now()),
});

const mapStoreCollectionToDb = (col: Partial<StoreCollection>): any => {
  const data: any = {};
  if (col.id !== undefined) data.id = col.id;
  if (col.sellerId !== undefined) data.seller_id = col.sellerId;
  if (col.nameFa !== undefined) data.name_fa = col.nameFa;
  if (col.nameEn !== undefined) data.name_en = col.nameEn;
  if (col.slug !== undefined) data.slug = col.slug;
  if (col.description !== undefined) data.description = col.description;
  if (col.sortOrder !== undefined) data.sort_order = col.sortOrder;
  if (Object.prototype.hasOwnProperty.call(col, 'discountPercent')) data.discount_percent = col.discountPercent ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountStartsAt')) data.discount_starts_at = col.discountStartsAt ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountEndsAt')) data.discount_ends_at = col.discountEndsAt ?? null;
  if (Object.prototype.hasOwnProperty.call(col, 'discountUpdatedAt')) data.discount_updated_at = col.discountUpdatedAt ?? null;
  if (col.createdAt !== undefined) data.created_at = col.createdAt;
  return data;
};

const mapDbToUserInteraction = (data: any): UserInteraction => {
  return {
    id: data.id,
    userId: data.user_id,
    productId: data.product_id,
    productTitle: data.product_title,
    category: data.category,
    tags: data.tags || [],
    action: data.action,
    timestamp: Number(data.timestamp || Date.now()),
  };
};

const DEFAULT_FALLBACK_PRODUCTS: ProductItem[] = [
  {
    id: 'prod-beheshti-1',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'اثر دست‌بافت کلکسیونی بهشتی — روایت افشان زرین',
    titleEn: 'Beheshti Collectors Handwoven Floor Piece — Golden Afshan',
    descriptionFa: 'اثر هنری دست‌بافت ابریشم طبیعی با رج‌شمار ۶۰، رنگ‌آمیزی گیاهی گرم و ترکیب‌بندی افشان اصیل',
    descriptionEn: 'Museum-grade pure silk handwoven floor artwork with natural botanical dyes.',
    imageUrl: decorRoomBeige,
    category: 'rug',
    tags: ['collection:کالکشن برگزیده بهشتی', 'دست‌بافت', 'ابریشم', 'افشان', 'بژ'],
    color: 'cream',
    material: 'ابریشم طبیعی و رنگ گیاهی',
    price: 88000000,
    width: 200,
    height: 300,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 10,
    approved: true
  },
  {
    id: 'prod-beheshti-2',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'اثر ترنج آیینی کاشان — نسخه محدود گالری',
    titleEn: 'Kashan Ceremonial Medallion Floor Artwork',
    descriptionFa: 'اثر فاخر دست‌بافت با چله ابریشم و زمینه عاجی، خلق‌شده در کارگاه استادان کاشان',
    descriptionEn: 'Limited-edition Kashan medallion floor piece crafted with pure silk warp.',
    imageUrl: decorRoomCream,
    category: 'rug',
    tags: ['collection:کالکشن برگزیده بهشتی', 'دست‌بافت', 'ترنج', 'کاشان', 'لاجوردی'],
    color: 'navy',
    material: 'کرک و ابریشم طبیعی',
    price: 115000000,
    width: 250,
    height: 350,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 9,
    approved: true
  },
  {
    id: 'prod-beheshti-3',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'بافت معاصر مینیمال — سری خاکستری و عاجی ۹۰۴',
    titleEn: 'Contemporary Minimalist Weave 904',
    descriptionFa: 'ترکیب‌بندی انتزاعی با پالت خنثی طوسی و عاجی، مناسب فضاهای گالری و معماری معاصر',
    descriptionEn: 'Contemporary abstract weave with soft ivory and warm stone palette.',
    imageUrl: decorRoomIvory,
    category: 'rug',
    tags: ['collection:سری معاصر و انتزاعی', 'معاصر', 'پشم دست‌ریس', 'عاجی', 'مینیمال'],
    color: 'gray',
    material: 'پشم دست‌ریس',
    price: 46000000,
    width: 200,
    height: 290,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 8,
    approved: true
  },
  {
    id: 'prod-beheshti-4',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'اثر پتینه فیروزه‌ای — سری ۱۰۸ آتلیه',
    titleEn: 'Teal Patina Studio Edition 108',
    descriptionFa: 'بافت پتینه‌شده با سایه‌روشن ابریشم‌گون و هارمونی آرام فیروزه‌ای',
    descriptionEn: 'Distressed patina textile artwork with soft mineral teal undertones.',
    imageUrl: decorRoomTeal,
    category: 'rug',
    tags: ['collection:سری معاصر و انتزاعی', 'وینتیج', 'پتینه', 'فیروزه‌ای'],
    color: 'teal',
    material: 'پشم و ابریشم مصنوعی',
    price: 39000000,
    width: 170,
    height: 240,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 7,
    approved: true
  },
  {
    id: 'prod-beheshti-5',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'تابلوی نقاشی‌فرش باغ ایرانی — اثر قابی بهشتی',
    titleEn: 'Persian Botanical Tapestry — Framed Artwork',
    descriptionFa: 'تابلو دست‌بافت چله ابریشم با قاب چوب گردو و جزئیات ظریف گل و مرغ',
    descriptionEn: 'Exquisite silk warp framed wall tapestry depicting a Persian botanical garden.',
    imageUrl: decorRoomRed,
    category: 'table-rug',
    tags: ['collection:تابلوهای دست‌بافت', 'دست‌بافت', 'تابلوی هنری', 'باغ ایرانی', 'ابریشم'],
    color: 'red',
    material: 'ابریشم و پشم مرینوس',
    price: 36000000,
    width: 85,
    height: 120,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 6,
    approved: true
  },
  {
    id: 'prod-beheshti-6',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'تابلوی مینیاتور ضامن آهو — نسخه امضاشده گالری',
    titleEn: 'Miniature Tableau — Signed Gallery Edition',
    descriptionFa: 'اثر ابریشمی ریزبافت الهام‌گرفته از نگارگری کلاسیک ایرانی با قاب برنز مات',
    descriptionEn: 'Masterpiece miniature wall artwork inspired by classic Persian painting.',
    imageUrl: decorRoomBlack,
    category: 'table-rug',
    tags: ['collection:تابلوهای دست‌بافت', 'دست‌بافت', 'مینیاتور', 'کلکسیونی'],
    color: 'black',
    material: 'چله ابریشم اعلا',
    price: 64000000,
    width: 100,
    height: 145,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 5,
    approved: true
  },
  {
    id: 'prod-beheshti-7',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'مجسمه افق برنزی — تندیس سه‌بعدی معاصر',
    titleEn: 'Bronze Horizon Contemporary Sculpture',
    descriptionFa: 'مجسمه دست‌ساز برنز پتینه‌شده روی پایه سنگ تراورتن با قابلیت نمایش سه‌بعدی و واقعیت افزوده در فضای شما',
    descriptionEn: 'Handcrafted patinated bronze sculpture on honed travertine plinth with interactive 3D and AR viewing.',
    imageUrl: bronzeHorizonSculptureImg,
    category: 'sculpture',
    tags: ['collection:مجسمه‌های واقعیت افزوده', 'مجسمه', 'برنز', 'سه‌بعدی', 'AR'],
    color: 'brown',
    material: 'برنز و سنگ تراورتن',
    price: 54000000,
    width: 65,
    height: 110,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 4,
    approved: true
  },
  {
    id: 'prod-beheshti-8',
    sellerId: 'seller-beheshti-rug',
    sellerName: 'نگارخانه بهشتی',
    sellerNameEn: 'Beheshti Atelier',
    titleFa: 'تندیس توتم تراورتن — فرم حجمی معماری',
    titleEn: 'Travertine Totem Architectural Sculpture',
    descriptionFa: 'اثر حجمی مینیمال تراش‌خورده از سنگ تراورتن طبیعی و دیسک برنزی، آماده جانمایی سه‌بعدی در تالار و فضای زندگی',
    descriptionEn: 'Minimalist carved travertine totem sculpture with brushed bronze halo for spatial AR placement.',
    imageUrl: travertineTotemSculptureImg,
    category: 'sculpture',
    tags: ['collection:مجسمه‌های واقعیت افزوده', 'مجسمه', 'سنگ تراورتن', 'تندیس', 'AR'],
    color: 'ivory',
    material: 'سنگ تراورتن طبیعی',
    price: 42000000,
    width: 55,
    height: 125,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 3,
    approved: true
  },
  {
    id: 'prod-salar-1',
    sellerId: 'seller-salar-tabriz',
    sellerName: 'آتلیه سالار تبریز',
    sellerNameEn: 'Salar Tabriz Gallery',
    titleFa: 'اثر دست‌بافت تبریز — گنبد مسجد کبود',
    titleEn: 'Salar Tabriz Blue Mosque Artwork',
    descriptionFa: 'اثر کلکسیونی تبریز با گره متراکم، رنگ‌آمیزی لاجوردی و نقشه هندسی شمسه',
    descriptionEn: 'Tabriz fine-knot collector piece featuring historic dome geometry.',
    imageUrl: decorRoomTeal,
    category: 'rug',
    tags: ['collection:گنجینه تبریز', 'دست‌بافت', 'تبریز', 'لاجوردی', 'شمسه'],
    color: 'blue',
    material: 'پشم مرینوس و ابریشم',
    price: 95000000,
    width: 200,
    height: 300,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
    approved: true
  },
  {
    id: 'prod-salar-2',
    sellerId: 'seller-salar-tabriz',
    sellerName: 'آتلیه سالار تبریز',
    sellerNameEn: 'Salar Tabriz Gallery',
    titleFa: 'اثر هندسی هریس — روایت رنگ‌رزی گیاهی',
    titleEn: 'Salar Heris Geometric Folk Artwork',
    descriptionFa: 'اثر اصیل هریس با رنگ‌رزی طبیعی و فرم‌های هندسی پرقدرت',
    descriptionEn: 'Authentic Heris geometric textile piece dyed with natural pigments.',
    imageUrl: decorRoomRed,
    category: 'rug',
    tags: ['collection:گنجینه تبریز', 'دست‌بافت', 'هریس', 'لاجورد و لاکی', 'هندسی'],
    color: 'red',
    material: 'پشم دست‌ریس گوسفندی',
    price: 78000000,
    width: 220,
    height: 320,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 11,
    approved: true
  },
  {
    id: 'prod-salar-3',
    sellerId: 'seller-salar-tabriz',
    sellerName: 'آتلیه سالار تبریز',
    sellerNameEn: 'Salar Tabriz Gallery',
    titleFa: 'تابلوی ابریشمی نوازندگان بازار — رج ۷۰ تبریز',
    titleEn: 'Salar Tabriz Musicians Tableau — 70 Raj',
    descriptionFa: 'تابلوی دیواری ابریشمی ریزبافت تبریز رج ۷۰ با طیف بیش از ۱۲۰ رنگ طبیعی',
    descriptionEn: '70-raj ultra-fine Tabriz silk wall artwork with 120 natural hues.',
    imageUrl: decorRoomCream,
    category: 'table-rug',
    tags: ['collection:کلکسیون نگارگری تبریز', 'دست‌بافت', 'تابلوی دیواری', 'ابریشم'],
    color: 'cream',
    material: 'ابریشم طبیعی خالص',
    price: 49000000,
    width: 90,
    height: 130,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 9,
    approved: true
  }
];

// Generate initial products from built-in materials or default seeds
const getSeedProducts = (): ProductItem[] => {
  if (BUILTIN_MATERIALS.length === 0) {
    return DEFAULT_FALLBACK_PRODUCTS;
  }
  return BUILTIN_MATERIALS.map((mat) => {
    let category: ProductType = 'rug';
    if (mat.id.includes('tablo')) {
      category = 'table-rug';
    } else if (mat.id.includes('sculpture')) {
      category = 'sculpture';
    }

    const tags = generateAutoTags(
      mat.nameFa,
      mat.nameEn,
      category,
      mat.baseColor,
      mat.type
    );

    return {
      id: mat.id,
      sellerId: 'system-preset',
      sellerName: 'dotVisionX Prime',
      titleFa: mat.nameFa,
      titleEn: mat.nameEn,
      descriptionFa: mat.descriptionFa,
      descriptionEn: mat.descriptionEn,
      imageUrl: mat.imageUrl || '',
      category,
      tags,
      color: mat.baseColor,
      material: mat.type,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 5, // 5 days ago
    };
  });
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [adminEmailLocked, setAdminEmailLocked] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPreviewMode] = useState<boolean>(!localAuthMode);
  const [serverStatus, setServerStatus] = useState<'connected' | 'error' | 'checking' | 'offline'>('checking');
  const [serverLatency, setServerLatency] = useState<number | null>(null);

  const [magazineArticles, setMagazineArticles] = useState<MagazineArticle[]>(INITIAL_MAGAZINE_ARTICLES);

  const articlesLoadedRef = useRef<boolean>(false);

  // Lazy-load articles from server database when blog/SEO panels are opened
  const refreshMagazineArticles = useCallback(async () => {
    try {
      const res = await fetch('/api/articles?all=true');
      if (!res.ok) throw new Error('دریافت مقاله‌ها ناموفق بود.');
      const data = await res.json();
      if (data && Array.isArray(data.articles) && (localAuthMode || data.articles.length > 0)) {
        setMagazineArticles(data.articles);
      }
      articlesLoadedRef.current = true;
    } catch (err) {
      console.warn('Could not fetch articles from server:', err);
    }
  }, []);

  const addMagazineArticle = useCallback(async (article: MagazineArticle) => {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/articles', {
        method: 'POST',
        headers,
        body: JSON.stringify(article)
      });
      if (!res.ok) throw new Error('ذخیره مقاله ناموفق بود.');
      const data = await res.json();
      if (data && data.status === 'success') {
        refreshMagazineArticles();
      }
    } catch (e) {
      if (localAuthMode) throw e;
      console.warn('Failed to post article to server:', e);
    }
  }, [refreshMagazineArticles]);

  const deleteMagazineArticle = useCallback(async (articleId: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/articles/${articleId}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) throw new Error('حذف مقاله ناموفق بود.');
      const data = await res.json();
      if (data && data.status === 'success') {
        refreshMagazineArticles();
      }
    } catch (e) {
      if (localAuthMode) throw e;
      console.warn('Failed to delete article on server:', e);
    }
  }, [refreshMagazineArticles]);

  const checkServerConnection = useCallback(async (): Promise<boolean> => {
    setServerStatus('checking');
    const start = performance.now();
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Health check failed');
      const end = performance.now();
      setServerStatus('connected');
      setServerLatency(Math.round(end - start));
      return true;
    } catch {
      setServerStatus('error');
      setServerLatency(null);
      return false;
    }
  }, []);

  const [rawProducts, setRawProductsInternal] = useState<ProductItem[]>([]);
  const rawProductsRef = useRef(rawProducts);
  rawProductsRef.current = rawProducts;
  const setRawProducts = useCallback((list: ProductItem[] | ((prev: ProductItem[]) => ProductItem[])) => {
    if (typeof list === 'function') {
      setRawProductsInternal((prev) => {
        const next = list(prev);
        const seen = new Set<string>();
        return next.filter((p) => {
          if (!p || !p.id) return false;
          if (seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
      });
    } else {
      const seen = new Set<string>();
      const filtered = list.filter((p) => {
        if (!p || !p.id) return false;
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
      setRawProductsInternal(filtered);
    }
  }, []);
  const [interactions, setInteractions] = useState<UserInteraction[]>([]);
  const interactionsLoadedRef = useRef<boolean>(false);
  const interactionsOwnerRef = useRef<string | null>(null);
  const productScopeRef = useRef<string>('public');
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;
  const [allUserProfiles, setAllUserProfiles] = useState<UserProfile[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(DEFAULT_CATEGORIES);
  const activeCategories = useMemo(
    () =>
      [...(categories.length > 0 ? categories : DEFAULT_CATEGORIES)]
        .filter(c => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );
  const [storeCollections, setStoreCollections] = useState<StoreCollection[]>([]);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>(DEFAULT_HERO_SLIDES);
  const activeHeroSlides = useMemo(
    () =>
      [...(heroSlides.length > 0 ? heroSlides : DEFAULT_HERO_SLIDES)]
        .filter(s => s.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [heroSlides]
  );

  const generateAiArticle = useCallback(async (
    targetKeyword?: string,
    category?: string,
    options?: { storeName?: string; categoryName?: string; productNames?: string[] }
  ): Promise<MagazineArticle | null> => {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const catalogContext = {
        stores: allUserProfiles
          .filter((u) => u.role === 'seller' && !u.isSuspended && u.displayName)
          .map((u) => u.displayName.trim())
          .slice(0, 15),
        categories: activeCategories.map((c) => c.nameFa).filter(Boolean).slice(0, 15),
        products: rawProductsRef.current
          .filter((p) => p.approved !== false && (p.stockStatus || 'in_stock') === 'in_stock')
          .map((p) => p.titleFa)
          .filter(Boolean)
          .slice(0, 20),
      };
      const res = await fetch('/api/generate-seo-article', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          targetKeyword,
          category,
          storeName: options?.storeName,
          categoryName: options?.categoryName,
          productNames: options?.productNames,
          catalogContext,
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطای سرور (${res.status}) در تولید مقاله با Gemini.`);
      }
      if (data && data.article) {
        refreshMagazineArticles();
        return data.article;
      }
    } catch (err) {
      console.warn('Failed to generate AI article:', err);
      throw err;
    }
    return null;
  }, [refreshMagazineArticles, allUserProfiles, activeCategories]);

  // Auth Portal Modal States
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);

  const openAuthModal = useCallback((notice?: string | null) => {
    setAuthModalNotice(notice || null);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthModalNotice(null);
  }, []);

  const [guestFavorites, setGuestFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('npv_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const favorites = useMemo(() => {
    return user ? user.favorites : guestFavorites;
  }, [user, guestFavorites]);

  // Load public partner store profiles ONLY (non-PII view)
  const loadAllUserProfiles = useCallback(async (_previewMode: boolean, knownProducts?: ProductItem[]) => {
    let list: UserProfile[] = [];
    if (localAuthMode) {
      try {
        const result = await localCatalogRequest('sellers');
        list = result.sellers.map(mapDbToUserProfile);
      } catch (error) {
        console.warn('[dotVisionX data] Could not load local store profiles.', error);
      }
    } else {
      const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
      list = previewUsers.filter(u => u.role === 'seller');
    }

    // Auto-discover and register partner stores from product catalog
    const prods = knownProducts || rawProductsRef.current;
    const existingUids = new Set(list.map(u => u.uid));
    const existingNames = new Set(list.map(u => (u.displayName || '').toLowerCase().trim()));

    for (const p of prods) {
      const sId = p.sellerId || '';
      const sName = (p.sellerName || '').trim();
      if (!sName || sId === 'system-preset') continue;

      if (!existingUids.has(sId) && !existingNames.has(sName.toLowerCase())) {
        existingUids.add(sId);
        existingNames.add(sName.toLowerCase());
        list.push({
          uid: sId || `seller-${createSlug(sName)}`,
          email: '',
          displayName: sName,
          displayNameEn: p.sellerNameEn || '',
          role: 'seller',
          companyLogo: p.imageUrl || '',
          companySlogan: 'هنرمند و نگارخانه همکار در گالری هنر dotVisionX',
          companyDescription: `خالق و ارائه‌دهنده آثار هنری اصیل (${p.titleFa || 'مجموعه گالری'}) همراه با شناسنامه اصالت و قابلیت پیش‌نمایش در فضا.`,
          sculptureArEnabled: sId === 'seller-beheshti-rug',
          sculptureArLimit: sId === 'seller-beheshti-rug' ? 5 : 0,
          favorites: [],
          createdAt: p.createdAt || Date.now(),
        });
      }
    }

    setAllUserProfiles(list);
    return list;
  }, []);

  const refreshProductsForProfile = useCallback(async (_activeProfile: UserProfile | null, _force = false) => {
    if (!localAuthMode) return;
    const response = await fetch('/api/local-catalog/products', { credentials: 'same-origin' });
    if (!response.ok) throw new Error('خطا در دریافت آثار گالری از پایگاه داده');
    const data = await response.json();
    productScopeRef.current = _activeProfile?.role === 'admin' ? 'admin' : _activeProfile?.role === 'seller' ? `seller:${_activeProfile.uid}` : 'public';
    setRawProducts(data.products.map(mapDbToProductItem));
  }, [setRawProducts]);

  const refreshProducts = useCallback(async () => {
    await refreshProductsForProfile(userRef.current, true);
  }, [refreshProductsForProfile]);

  const refreshCurrentUser = useCallback(async () => {
    if (!localAuthMode) return;
    try {
      const result = await localAuthRequest('session');
      if (result.user) {
        const profile = mapDbToUserProfile(result.user);
        if (!isUserBlockedFromSession(profile)) {
          setUser(profile);
        }
      }
    } catch {
      // non-fatal background session sync
    }
  }, []);

  const loadInteractions = useCallback(async (force = false) => {
    const activeUser = userRef.current;
    const ownerKey = activeUser ? `${activeUser.role}:${activeUser.uid}` : 'guest';
    if (!force && interactionsLoadedRef.current && interactionsOwnerRef.current === ownerKey) {
      return;
    }

    if (localAuthMode) {
      if (!activeUser) setInteractions([]);
      else {
        try {
          const response = await fetch('/api/local-interactions', { credentials: 'same-origin' });
          if (!response.ok) throw new Error('Interactions unavailable');
          const result = await response.json();
          setInteractions(result.interactions.map(mapDbToUserInteraction));
        } catch { setInteractions([]); }
      }
      interactionsLoadedRef.current = true;
      interactionsOwnerRef.current = ownerKey;
      return;
    }

    try {
      const saved = await secureGetItem<UserInteraction[]>('npv_demo_interactions', []);
      setInteractions(saved);
    } catch {
      setInteractions([]);
    }
    interactionsLoadedRef.current = true;
    interactionsOwnerRef.current = ownerKey;
  }, []);

  const getInitialBrandFilter = (): string | null => {
    try {
      if (typeof window === 'undefined') return null;
      const path = window.location.pathname;
      if (isKnownNonBrandPath(path)) return null;
      const decoded = decodeURIComponent(path);
      const cleaned = decoded.replace(/^\/+|\/+$/g, '').trim();
      return cleaned || null;
    } catch {
      return null;
    }
  };

  const [brandFilter, setBrandFilter] = useState<string | null>(getInitialBrandFilter());

  // Prevent dynamically created category slugs from being interpreted as a store brand filter
  useEffect(() => {
    if (brandFilter && categories.some(c => c.slug.toLowerCase() === brandFilter.toLowerCase())) {
      setBrandFilter(null);
    }
  }, [brandFilter, categories]);

  const clearBrandFilter = useCallback(() => {
    setBrandFilter(null);
  }, []);

  const selectBrand = useCallback((brandName: string) => {
    setBrandFilter(brandName);
  }, []);

  const matchesBrand = useCallback((product: ProductItem, filter: string) => {
    if (!filter) return true;
    const cleanFilter = filter.toLowerCase().trim();
    const slugFilter = createSlug(cleanFilter);
    const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');

    const sName = (product.sellerName || '').toLowerCase().trim();
    const sNameEn = (product.sellerNameEn || '').toLowerCase().trim();
    const sId = (product.sellerId || '').toLowerCase().trim();

    // 1. Direct match on product seller properties
    if (sId && sId === cleanFilter) return true;
    if (sName === cleanFilter || (sNameEn && sNameEn === cleanFilter)) return true;
    if (createSlug(sName) === slugFilter || (sNameEn && createSlug(sNameEn) === slugFilter)) return true;
    if (sName.replace(/[\s_-]+/g, '') === compactFilter || (sNameEn && sNameEn.replace(/[\s_-]+/g, '') === compactFilter)) return true;
    if (compactFilter.length > 2 && (sName.replace(/[\s_-]+/g, '').includes(compactFilter) || compactFilter.includes(sName.replace(/[\s_-]+/g, '')))) return true;

    // 2. Cross-reference through allUserProfiles if available
    if (allUserProfiles && allUserProfiles.length > 0) {
      const profile = allUserProfiles.find(u => {
        const uName = (u.displayName || '').toLowerCase().trim();
        const uNameEn = (u.displayNameEn || '').toLowerCase().trim();
        const uId = (u.uid || '').toLowerCase().trim();
        return (
          uId === cleanFilter ||
          uName === cleanFilter ||
          (uNameEn && uNameEn === cleanFilter) ||
          createSlug(uName) === slugFilter ||
          (uNameEn && createSlug(uNameEn) === slugFilter) ||
          uName.replace(/[\s_-]+/g, '') === compactFilter ||
          (uNameEn && uNameEn.replace(/[\s_-]+/g, '') === compactFilter)
        );
      });

      if (profile) {
        if (product.sellerId && product.sellerId === profile.uid) return true;
        const profName = (profile.displayName || '').toLowerCase().trim();
        const profNameEn = (profile.displayNameEn || '').toLowerCase().trim();
        if (sName === profName || (profNameEn && sNameEn === profNameEn)) return true;
        if (createSlug(sName) === createSlug(profName) || (profNameEn && sNameEn && createSlug(sNameEn) === createSlug(profNameEn))) return true;
      }
    }

    return false;
  }, [allUserProfiles]);

  const publicRawProducts = useMemo(() => {
    const suspendedSellerIds = new Set<string>(
      allUserProfiles.filter(u => u.role === 'seller' && u.isSuspended).map(u => String(u.uid))
    );
    return rawProducts.filter(p => isProductPubliclyVisible(p, suspendedSellerIds));
  }, [rawProducts, allUserProfiles]);

  const products = useMemo(() => {
    if (!brandFilter) return publicRawProducts;
    return publicRawProducts.filter(p => matchesBrand(p, brandFilter));
  }, [publicRawProducts, brandFilter, matchesBrand]);

  // Initialize data from PostgreSQL API (localAuthMode) or local browser preview
  useEffect(() => {
    const checkAndEnforceMembership = (u: UserProfile): UserProfile => {
      if (u.role === 'seller' && u.membershipExpiresAt && u.membershipExpiresAt < Date.now() && !u.isSuspended) {
        return { ...u, isSuspended: true };
      }
      return u;
    };

    const initData = async () => {
      if (localAuthMode) {
        setRawProducts([]);
        void checkServerConnection();
        try {
          const result = await localAuthRequest('session');
          setAdminEmailLocked(Boolean(result.adminEmailLocked));
          const resolvedProfile = result.user ? checkAndEnforceMembership(mapDbToUserProfile(result.user)) : null;
          if (resolvedProfile && isUserBlockedFromSession(resolvedProfile)) {
            await localAuthRequest('logout', {}).catch(() => {});
            setUser(null);
            setHasPassword(false);
            showAppToast({
              type: 'error',
              title: 'دسترسی مسدود شده است',
              message: formatBanErrorMessage(resolvedProfile),
            });
          } else {
            setUser(resolvedProfile);
            setHasPassword(Boolean(result.hasPassword));
          }
          try {
            const data = await localCategoryRequest();
            const saved = data.categories.map(mapDbToCategory);
            setCategories([...saved, ...DEFAULT_CATEGORIES.filter(item => !saved.some((category: CategoryDefinition) => category.id === item.id || category.slug === item.slug))].sort((first, second) => first.sortOrder - second.sortOrder));
          } catch {
            showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت دسته‌بندی‌ها از پایگاه داده ناموفق بود.' });
          }
          try {
            const data = await localCatalogRequest('collections');
            setStoreCollections(data.collections.map(mapDbToStoreCollection));
          } catch {
            showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت کالکشن‌ها از پایگاه داده ناموفق بود.' });
          }
          try {
            const response = await fetch('/api/local-hero');
            if (!response.ok) throw new Error('Slides unavailable');
            const data = await response.json();
            setHeroSlides(data.slides.map(mapDbToHeroSlide));
          } catch {
            showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت اسلایدها از پایگاه داده ناموفق بود.' });
          }
          await loadAllUserProfiles(false, []);
          await refreshProductsForProfile(resolvedProfile && !isUserBlockedFromSession(resolvedProfile) ? resolvedProfile : null, true).catch(() => {
            showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'دریافت آثار گالری از پایگاه داده ناموفق بود.' });
          });
        } catch {
          setServerStatus('offline');
          setUser(null);
          showAppToast({ type: 'error', title: 'خطا در اتصال', message: 'اتصال به سرویس ورود برقرار نشد.' });
        } finally { setLoading(false); }
        return;
      }

      // Preview fallback when running without PostgreSQL localAuthMode
      void checkServerConnection();
      setLoading(false);

      const savedProducts = localStorage.getItem('npv_demo_products');
      const fallbackSculptures = DEFAULT_FALLBACK_PRODUCTS.filter((p) => p.category === 'sculpture');
      let previewProducts: ProductItem[] = savedProducts
        ? (JSON.parse(savedProducts) as ProductItem[])
            .filter(
              (p) => (p.category as string) !== 'floor-covering' && (p.category as string) !== 'wall-covering'
            )
            .map((p) => {
              const cleanGlb = sanitizeLegacyRemovedModelUrl(p.glbFileUrl);
              return cleanGlb !== p.glbFileUrl
                ? { ...p, glbFileUrl: cleanGlb, glbFileSizeBytes: cleanGlb ? p.glbFileSizeBytes : undefined }
                : p;
            })
        : getSeedProducts();
      if (savedProducts && !previewProducts.some((p) => p.category === 'sculpture')) {
        previewProducts = [...previewProducts, ...fallbackSculptures];
      }
      setRawProducts(previewProducts);
      if (!savedProducts || previewProducts.some((p) => p.category === 'sculpture')) {
        localStorage.setItem('npv_demo_products', JSON.stringify(previewProducts));
      }

      const savedInteractions = await secureGetItem<UserInteraction[]>('npv_demo_interactions', []);
      if (savedInteractions.length > 0) {
        setInteractions(savedInteractions);
      }

      const parsedSaved = await secureGetItem<UserProfile | null>('npv_demo_user', null);
      if (parsedSaved) {
        const previewList = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        const freshPreviewProfile = checkAndEnforceMembership(previewList.find(u => u.uid === parsedSaved.uid) || parsedSaved);
        if (isUserBlockedFromSession(freshPreviewProfile)) {
          localStorage.removeItem('npv_demo_user');
          setUser(null);
          showAppToast({
            type: 'error',
            title: 'حساب کاربری مسدود شده است',
            message: formatBanErrorMessage(freshPreviewProfile),
          });
        } else {
          setUser(freshPreviewProfile);
        }
      }

      try {
        const savedCats = localStorage.getItem('npv_demo_categories');
        if (savedCats) {
          const parsedCats = (JSON.parse(savedCats) as CategoryDefinition[]).filter(
            (c) => (c.baseType as string) !== 'floor-covering' && (c.baseType as string) !== 'wall-covering' && c.slug !== 'floor-covering' && c.slug !== 'wall-covering'
          );
          const mergedCats = [
            ...parsedCats.map(category => ({
              ...category,
              ...(category.slug === 'rug' ? { nameFa: 'هنر کف', nameEn: 'Floor Art' } : {}),
              hashtags: displayCategoryHashtags(category.slug, category.hashtags || []),
            })),
            ...DEFAULT_CATEGORIES.filter(item => !parsedCats.some(c => c.id === item.id || c.slug === item.slug)),
          ].sort((a, b) => a.sortOrder - b.sortOrder);
          setCategories(mergedCats);
          localStorage.setItem('npv_demo_categories', JSON.stringify(mergedCats));
        } else {
          localStorage.setItem('npv_demo_categories', JSON.stringify(DEFAULT_CATEGORIES));
        }
        const savedCols = localStorage.getItem('npv_demo_collections');
        if (savedCols) {
          const parsedCols = JSON.parse(savedCols) as StoreCollection[];
          if (Array.isArray(parsedCols)) setStoreCollections(parsedCols);
        }
        const savedSlides = localStorage.getItem('npv_demo_hero_slides');
        if (savedSlides) {
          const parsedSlides = JSON.parse(savedSlides) as HeroSlide[];
          if (Array.isArray(parsedSlides) && parsedSlides.length > 0) {
            setHeroSlides(parsedSlides);
          }
        } else {
          localStorage.setItem('npv_demo_hero_slides', JSON.stringify(DEFAULT_HERO_SLIDES));
        }
      } catch {
        // ignore local category/collection/hero storage read errors
      }

      await loadAllUserProfiles(true, previewProducts);
    };

    initData();
  }, [checkServerConnection, loadAllUserProfiles, refreshProductsForProfile, setRawProducts]);

  // SIGN IN
  const signIn = async (email: string, password: string) => {
    const loginEmail = email.trim().toLowerCase();

    if (localAuthMode) {
      const result = await localAuthRequest('login', { email: loginEmail, password });
      if (!result.user) throw new Error('Login failed.');
      const profile = mapDbToUserProfile(result.user);
      if (isUserBlockedFromSession(profile)) {
        await localAuthRequest('logout', {}).catch(() => {});
        setUser(null);
        throw new Error(formatBanErrorMessage(profile));
      }
      setUser(profile);
      setHasPassword(true);
      await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
      await loadAllUserProfiles(false).catch(() => {});
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const found = previewUsers.find(u => (u.email || '').trim().toLowerCase() === loginEmail);
    if (!found) {
      throw new Error('حساب کاربری با این ایمیل یافت نشد. لطفاً ابتدا ثبت‌نام کنید.');
    }
    const checked = found.role === 'seller' && found.membershipExpiresAt && found.membershipExpiresAt < Date.now() && !found.isSuspended
      ? { ...found, isSuspended: true }
      : found;
    if (isUserBlockedFromSession(checked)) {
      throw new Error(formatBanErrorMessage(checked));
    }
    setUser(checked);
    await secureSetItem('npv_demo_user', checked, 'persistent');
  };

  // SIGN UP (Sends activation email in PostgreSQL mode without logging in until verified)
  const signUp = async (email: string, password: string, displayName: string, _role: UserRole = 'visitor', acceptedTerms?: boolean) => {
    const targetEmail = email.trim().toLowerCase();
    const finalRole: UserRole = 'visitor';

    if (localAuthMode) {
      const result = await localAuthRequest('register', { email: targetEmail, password, displayName, role: finalRole, acceptedTerms });
      if (result.requiresEmailVerification) {
        return {
          requiresEmailVerification: true,
          email: String(result.email || targetEmail).trim().toLowerCase(),
          maskedEmail: String(result.maskedEmail || targetEmail),
          cooldownSeconds: Number(result.cooldownSeconds || 60),
          expiresInSeconds: Number(result.expiresInSeconds || 300),
          devCodeHint: typeof result.devCodeHint === 'string' ? result.devCodeHint : undefined,
        };
      }
      if (!result.user) throw new Error('Registration failed.');
      const profile = mapDbToUserProfile(result.user);
      setUser(profile);
      setHasPassword(true);
      await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
      await loadAllUserProfiles(false).catch(() => {});
      return { requiresEmailVerification: false };
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    if (previewUsers.some(u => (u.email || '').trim().toLowerCase() === targetEmail)) {
      throw new Error('این ایمیل قبلا ثبت شده است.');
    }
    const newU: UserProfile = {
      uid: 'user-' + Math.random().toString(36).slice(2, 11),
      email: targetEmail,
      displayName,
      role: finalRole,
      favorites: [],
      createdAt: Date.now(),
    };
    previewUsers.push(newU);
    await secureSetItem('npv_demo_users_list', previewUsers, 'persistent');
    setUser(newU);
    await secureSetItem('npv_demo_user', newU, 'persistent');
    return { requiresEmailVerification: false };
  };

  // VERIFY SIGNUP EMAIL ACTIVATION CODE
  const verifyEmailActivation = async (targetEmail: string, code: string) => {
    const res = await fetch('/api/auth/email-activation/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail.trim().toLowerCase(), code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد فعال‌سازی ایمیل نامعتبر یا منقضی شده است.');
    }
    if (!data.user) {
      throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
    }
    const profile = mapDbToUserProfile(data.user);
    if (isUserBlockedFromSession(profile)) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      throw new Error(formatBanErrorMessage(profile));
    }
    setUser(profile);
    setHasPassword(true);
    await refreshProductsForProfile(profile, true).catch(() => setRawProducts([]));
    await loadAllUserProfiles(false).catch(() => {});
  };

  // RESEND SIGNUP EMAIL ACTIVATION CODE
  const resendEmailActivation = async (targetEmail: string) => {
    const cleaned = targetEmail.trim().toLowerCase();
    const res = await fetch('/api/auth/email-activation/resend', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleaned }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال مجدد کد فعال‌سازی ایمیل.');
    }
    return {
      email: String(data.email || cleaned).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || cleaned),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  // REQUEST MOBILE OTP
  const requestMobileOtp = async (phone: string) => {
    const res = await fetch('/api/auth/otp/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید پیامکی.');
    }

    let isExisting = Boolean(data.isExistingUser);
    if (!isExisting && !localAuthMode) {
      try {
        const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        const targetE164 = String(data.phoneE164 || '');
        const targetLocal = String(data.phoneLocal || '');
        isExisting = previewUsers.some(
          (u) =>
            Boolean(u.phoneNumber) &&
            (u.phoneNumber === targetE164 || u.phoneNumber === targetLocal)
        );
      } catch {
        // ignore storage read error
      }
    }

    return {
      phoneE164: String(data.phoneE164 || ''),
      phoneLocal: String(data.phoneLocal || ''),
      maskedPhone: String(data.maskedPhone || ''),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 120),
      isExistingUser: isExisting,
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  // VERIFY MOBILE OTP & COMPLETE AUTH SESSION
  const verifyMobileOtp = async (phone: string, code: string, displayName?: string, acceptedTerms?: boolean) => {
    const res = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone,
        code,
        displayName: displayName?.trim() || undefined,
        ...(acceptedTerms !== undefined ? { acceptedTerms } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید اشتباه یا منقضی شده است.');
    }

    if (localAuthMode || (data.mode === 'local' && data.user)) {
      if (!data.user) {
        throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
      }
      const profile = mapDbToUserProfile(data.user);
      if (isUserBlockedFromSession(profile)) {
        await localAuthRequest('logout', {}).catch(() => {});
        setUser(null);
        throw new Error(formatBanErrorMessage(profile));
      }
      setUser(profile);
      await refreshProductsForProfile(profile, true).catch(() => {});
      await loadAllUserProfiles(false).catch(() => {});
      return;
    }

    // Browser preview session fallback when PostgreSQL localAuthMode is off
    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const matched = previewUsers.find(
      (u) =>
        (data.uid && u.uid === data.uid) ||
        u.phoneNumber === data.phoneE164 ||
        u.phoneNumber === data.phoneLocal
    );
    if (matched) {
      if (isUserBlockedFromSession(matched)) {
        throw new Error(formatBanErrorMessage(matched));
      }
      const updatedUser: UserProfile = {
        ...matched,
        displayName: matched.displayName?.trim() || data.displayName || displayName?.trim() || `کاربر ${String(data.phoneLocal || '').slice(-4)}`,
        phoneNumber: data.phoneE164 || matched.phoneNumber,
        phoneVerified: true,
        phoneVerifiedAt: Date.now(),
      };
      const updatedList = previewUsers.map((u) => (u.uid === updatedUser.uid ? updatedUser : u));
      await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    } else {
      const newMobileUser: UserProfile = {
        uid: data.uid || ('mobile-' + Math.random().toString(36).slice(2, 11)),
        email: '',
        displayName: (data.displayName || displayName?.trim() || `کاربر ${String(data.phoneLocal || '').slice(-4)}`).trim(),
        role: 'visitor',
        favorites: [],
        phoneNumber: data.phoneE164 || phone,
        phoneVerified: true,
        phoneVerifiedAt: Date.now(),
        createdAt: Date.now(),
      };
      previewUsers.push(newMobileUser);
      await secureSetItem('npv_demo_users_list', previewUsers, 'persistent');
      setUser(newMobileUser);
      await secureSetItem('npv_demo_user', newMobileUser, 'persistent');
    }
  };

  // EMAIL VERIFICATION (Authenticated)
  const requestEmailVerification = async () => {
    const res = await fetch('/api/auth/email-verification/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید ایمیل.');
    }
    return {
      email: String(data.email || '').trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || ''),
      alreadyVerified: Boolean(data.alreadyVerified),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyEmailVerification = async (code: string) => {
    const res = await fetch('/api/auth/email-verification/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید ایمیل نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
  };

  // CHANGE / BIND ACCOUNT EMAIL (Authenticated)
  const requestEmailChange = async (newEmail: string, currentPassword?: string) => {
    const res = await fetch('/api/auth/email-change/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newEmail,
        ...(currentPassword !== undefined ? { currentPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید ایمیل جدید.');
    }
    return {
      email: String(data.email || newEmail).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || newEmail),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyEmailChange = async (newEmail: string, code: string) => {
    const res = await fetch('/api/auth/email-change/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newEmail, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید تغییر ایمیل نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
  };

  // CHANGE PASSWORD (Authenticated 2-Step Email Code Verification)
  const requestPasswordChangeCode = async (currentPassword?: string) => {
    if (!localAuthMode) {
      throw new Error('تغییر رمز عبور در حالت پیش‌نمایش فعال نیست.');
    }
    const res = await fetch('/api/auth/password-change/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(currentPassword !== undefined ? { currentPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد تایید تغییر رمز عبور.');
    }
    return {
      email: String(data.email || '').trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || ''),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyPasswordChangeCode = async (
    code: string,
    currentPassword: string | undefined,
    newPassword: string
  ) => {
    if (!localAuthMode) {
      throw new Error('تغییر رمز عبور در حالت پیش‌نمایش فعال نیست.');
    }
    const res = await fetch('/api/auth/password-change/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        ...(currentPassword !== undefined ? { currentPassword } : {}),
        newPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد تایید یا رمز عبور جدید نامعتبر است.');
    }
    if (data.user) {
      setUser(mapDbToUserProfile(data.user));
    }
    setHasPassword(true);
  };

  // EMAIL PASSWORD RECOVERY
  const requestPasswordRecovery = async (targetEmail: string) => {
    const res = await fetch('/api/auth/password-recovery/request', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'خطا در ارسال کد بازیابی رمز عبور.');
    }
    return {
      email: String(data.email || targetEmail).trim().toLowerCase(),
      maskedEmail: String(data.maskedEmail || targetEmail),
      cooldownSeconds: Number(data.cooldownSeconds || 60),
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      devCodeHint: typeof data.devCodeHint === 'string' ? data.devCodeHint : undefined,
    };
  };

  const verifyPasswordRecovery = async (targetEmail: string, code: string, newPassword: string) => {
    const res = await fetch('/api/auth/password-recovery/verify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: targetEmail, code, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'کد بازیابی یا رمز عبور جدید نامعتبر است.');
    }
    if (!data.user) {
      throw new Error('اطلاعات حساب کاربری از سرور دریافت نشد.');
    }
    const profile = mapDbToUserProfile(data.user);
    if (isUserBlockedFromSession(profile)) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      throw new Error(formatBanErrorMessage(profile));
    }
    setUser(profile);
    setHasPassword(true);
    await refreshProductsForProfile(profile, true).catch(() => {});
    await loadAllUserProfiles(false).catch(() => {});
  };

  // FETCH USERS FOR ROLE MANAGEMENT
  const fetchUsers = useCallback(async (): Promise<UserProfile[]> => {
    if (localAuthMode) {
      const result = await localAuthRequest('users');
      return (result.users || []).map(mapDbToUserProfile);
    }
    return await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
  }, []);

  // UPDATE USER ROLE (Admin exclusive)
  const updateUserRole = async (targetUid: string, newRole: UserRole) => {
    if (localAuthMode) {
      await localAuthRequest(`users/${encodeURIComponent(targetUid)}/role`, { role: newRole });
      await loadAllUserProfiles(false);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const targetUser = previewUsers.find(u => u.uid === targetUid);
    const adminCount = previewUsers.filter(u => u.role === 'admin').length;
    if (user && user.uid === targetUid && newRole !== 'admin') {
      throw new Error('نمی‌توانید نقش مدیر کل حساب جاری خودتان را تغییر دهید.');
    }
    if (targetUser?.role === 'admin' && newRole !== 'admin' && adminCount <= 1) {
      throw new Error('حداقل یک مدیر کل باید در سیستم باقی بماند.');
    }
    if (newRole === 'seller' && targetUser) {
      const fa = (targetUser.displayName || '').trim().toLowerCase();
      const en = (targetUser.displayNameEn || '').trim().toLowerCase();
      const dup = previewUsers.some(u => u.uid !== targetUid && (u.role === 'seller' || u.role === 'admin') && (
        (fa && ((u.displayName || '').trim().toLowerCase() === fa || (u.displayNameEn || '').trim().toLowerCase() === fa)) ||
        (en && ((u.displayName || '').trim().toLowerCase() === en || (u.displayNameEn || '').trim().toLowerCase() === en))
      ));
      if (dup) {
        throw new Error('این نام هنرمند یا نگارخانه قبلاً ثبت شده است؛ ابتدا نام کاربر را به یک نام یکتا تغییر دهید.');
      }
    }

    const updatedList = previewUsers.map(u => {
      if (u.uid === targetUid) {
        return {
          ...u,
          role: newRole,
          ...(newRole === 'seller' && u.role !== 'seller'
            ? {
                ...(!u.membershipExpiresAt ? { membershipExpiresAt: Date.now() + 30 * 86400000 } : {}),
                ...(u.uploadLimit == null ? { uploadLimit: 10 } : {}),
              }
            : {}),
        };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);

    if (user && user.uid === targetUid) {
      const updatedUser = { ...user, role: newRole };
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    }
  };

  // UPDATE USER PROFILE FIELDS (Admin exclusive)
  const updateUserProfileAdmin = async (targetUid: string, updates: Partial<UserProfile>) => {
    const cleanUpdates: Partial<UserProfile> = { ...updates };
    if (typeof cleanUpdates.displayName === 'string') {
      cleanUpdates.displayName = cleanUpdates.displayName.trim();
    }
    if (typeof cleanUpdates.displayNameEn === 'string') {
      cleanUpdates.displayNameEn = cleanUpdates.displayNameEn.trim();
    }
    if (cleanUpdates.companyLogo && (cleanUpdates.companyLogo.startsWith('data:') || cleanUpdates.companyLogo.startsWith('blob:'))) {
      throw new Error('ذخیره‌سازی تصویر به صورت Base64 یا لینک موقت مجاز نیست؛ لطفاً تصویر را مستقیماً در استوریج آپلود کنید.');
    }

    if (localAuthMode) {
      const mapped = mapUserProfileToDb(cleanUpdates);
      delete mapped.role;
      const result = await localAuthRequest(`users/${encodeURIComponent(targetUid)}/profile`, mapped);
      const updatedProfile = mapDbToUserProfile(result.user);
      if (user?.uid === targetUid) setUser(updatedProfile);
      setAllUserProfiles(prev => prev.map(u => (u.uid === targetUid ? { ...u, ...updatedProfile } : u)));
      if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) {
        setRawProducts(prev =>
          prev.map(p =>
            p.sellerId === targetUid
              ? { ...p, sellerName: updatedProfile.displayName, sellerNameEn: updatedProfile.displayNameEn || '' }
              : p
          )
        );
      }
      await loadAllUserProfiles(false);
      if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) await refreshProductsForProfile(user, true);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const targetExisting = previewUsers.find(u => u.uid === targetUid);
    if ((cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) && (targetExisting?.role === 'seller' || targetExisting?.role === 'admin')) {
      const nextFa = (cleanUpdates.displayName ?? targetExisting?.displayName ?? '').trim().toLowerCase();
      const nextEn = (cleanUpdates.displayNameEn ?? targetExisting?.displayNameEn ?? '').trim().toLowerCase();
      const dup = previewUsers.some(u => u.uid !== targetUid && (u.role === 'seller' || u.role === 'admin') && (
        (nextFa && ((u.displayName || '').trim().toLowerCase() === nextFa || (u.displayNameEn || '').trim().toLowerCase() === nextFa)) ||
        (nextEn && ((u.displayName || '').trim().toLowerCase() === nextEn || (u.displayNameEn || '').trim().toLowerCase() === nextEn))
      ));
      if (dup) {
        throw new Error('این نام هنرمند یا نگارخانه قبلاً ثبت شده است؛ لطفاً نام یکتایی انتخاب کنید.');
      }
    }
    const updatedList = previewUsers.map(u => {
      if (u.uid === targetUid) {
        if (user && user.uid === targetUid) {
          const { role, isSuspended, ...rest } = cleanUpdates;
          return { ...u, ...rest };
        }
        return { ...u, ...cleanUpdates };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);
    syncChatPoliciesToServer(updatedList);

    if (user && user.uid === targetUid) {
      const updatedUser = { ...user, ...cleanUpdates };
      setUser(updatedUser);
      await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    }

    if (cleanUpdates.displayName !== undefined || cleanUpdates.displayNameEn !== undefined) {
      const savedProducts = localStorage.getItem('npv_demo_products');
      const sourceProducts = savedProducts ? (JSON.parse(savedProducts) as ProductItem[]) : rawProductsRef.current;
      const updatedProducts = sourceProducts.map(p =>
        p.sellerId === targetUid
          ? {
              ...p,
              sellerName: cleanUpdates.displayName || p.sellerName,
              sellerNameEn: cleanUpdates.displayNameEn !== undefined ? cleanUpdates.displayNameEn : p.sellerNameEn
            }
          : p
      );
      localStorage.setItem('npv_demo_products', JSON.stringify(updatedProducts));
      setRawProducts(updatedProducts);
    }
  };

  // UPDATE SELLER PROFILE FIELDS (Store display name locked for sellers — only Admin may rename)
  const updateSellerProfile = async (updates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string }) => {
    if (!user) throw new Error("شما وارد سیستم نشده‌اید!");
    
    const processedUpdates: { companyLogo?: string; companySlogan?: string; companyDescription?: string; displayName?: string; displayNameEn?: string } = {
      companyLogo: updates.companyLogo,
      companySlogan: updates.companySlogan,
      companyDescription: updates.companyDescription,
    };

    // Only admin can modify brand store names after account creation
    if (user.role === 'admin') {
      if (updates.displayName !== undefined) processedUpdates.displayName = updates.displayName;
      if (updates.displayNameEn !== undefined) processedUpdates.displayNameEn = updates.displayNameEn;
    }

    if (processedUpdates.companyLogo && (processedUpdates.companyLogo.startsWith('data:') || processedUpdates.companyLogo.startsWith('blob:'))) {
      throw new Error('ذخیره‌سازی لوگوی Base64 در پایگاه‌داده مجاز نیست. لطفاً فایل لوگو را مجدداً انتخاب و آپلود کنید.');
    }

    if (localAuthMode) {
      const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, mapUserProfileToDb(processedUpdates));
      setUser(mapDbToUserProfile(result.user));
      await loadAllUserProfiles(false);
      return;
    }

    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const updatedList = previewUsers.map(u => {
      if (u.uid === user.uid) {
        return { ...u, ...processedUpdates };
      }
      return u;
    });
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');
    setAllUserProfiles(updatedList);

    const updatedUser = { ...user, ...processedUpdates };
    setUser(updatedUser);
    await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    
    if (user.role === 'admin' && (processedUpdates.displayName || processedUpdates.displayNameEn)) {
      const savedProducts = localStorage.getItem('npv_demo_products');
      if (savedProducts) {
        const productsArray = JSON.parse(savedProducts) as ProductItem[];
        const updatedProducts = productsArray.map(p => 
          p.sellerId === user.uid ? { 
            ...p, 
            sellerName: processedUpdates.displayName || p.sellerName,
            sellerNameEn: processedUpdates.displayNameEn !== undefined ? processedUpdates.displayNameEn : p.sellerNameEn
          } : p
        );
        localStorage.setItem('npv_demo_products', JSON.stringify(updatedProducts));
        setRawProducts(updatedProducts);
      }
    }
  };

  // SIGN OUT
  const signOut = async () => {
    if (localAuthMode) {
      await localAuthRequest('logout', {}).catch(() => {});
      setUser(null);
      setHasPassword(false);
      setInteractions([]);
      interactionsLoadedRef.current = false;
      interactionsOwnerRef.current = null;
      setRawProducts([]);
      await refreshProductsForProfile(null, true).catch(() => {});
      purgeSensitiveClientStorage({ preserveDemoUsersList: false });
      return;
    }
    setUser(null);
    setHasPassword(false);
    purgeSensitiveClientStorage({ preserveDemoUsersList: true });
  };

  // TOGGLE FAVORITE
  const toggleFavorite = async (productId: string) => {
    if (!user) {
      openAuthModal('برای استفاده از این ویژگی و افزودن اثر به فهرست علاقه‌مندی‌ها، لطفاً وارد حساب کاربری خود شوید یا ثبت‌نام کنید.');
      return;
    }

    const isFav = favorites.includes(productId);
    const updatedFavs = isFav 
      ? user.favorites.filter(id => id !== productId)
      : [...user.favorites, productId];

    if (localAuthMode) {
      const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, { favorites: updatedFavs });
      setUser(mapDbToUserProfile(result.user));
      await trackInteraction(productId, 'favorite');
      return;
    }
    const updatedUser = { ...user, favorites: updatedFavs };
    setUser(updatedUser);

    await secureSetItem('npv_demo_user', updatedUser, 'persistent');
    const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
    const updatedList = previewUsers.map(u => u.uid === user.uid ? updatedUser : u);
    await secureSetItem('npv_demo_users_list', updatedList, 'persistent');

    const previewFavsKey = `npv_demo_user_favorites_${user.uid}`;
    let previewFavs = await secureGetItem<ProductItem[]>(previewFavsKey, []);
    if (isFav) {
      previewFavs = previewFavs.filter(p => p.id !== productId);
    } else {
      const productItem = rawProducts.find(p => p.id === productId);
      if (productItem) previewFavs.push(productItem);
    }
    await secureSetItem(previewFavsKey, previewFavs, 'persistent');

    await trackInteraction(productId, 'favorite');
  };

  // DYNAMIC CATEGORIES CRUD (Admin only)
  const createCategory = async (input: Omit<CategoryDefinition, 'id' | 'createdAt'> & { id?: string }): Promise<CategoryDefinition> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ایجاد دسته‌بندی است.');
    }
    const cleanSlug = createSlug(input.slug || input.nameEn || input.nameFa) || `cat-${Date.now().toString(36)}`;
    if (categories.some(c => c.slug.toLowerCase() === cleanSlug.toLowerCase())) {
      throw new Error(`شناسه/اسلاگ «${cleanSlug}» قبلاً استفاده شده است. اسلاگ یکتا انتخاب کنید.`);
    }
    const nextCat: CategoryDefinition = {
      id: input.id || cleanSlug,
      slug: cleanSlug,
      nameFa: input.nameFa.trim(),
      nameEn: (input.nameEn || cleanSlug).trim(),
      descriptionFa: input.descriptionFa?.trim() || '',
      descriptionEn: input.descriptionEn?.trim() || '',
      baseType: resolveBaseType(input.baseType, categories),
      filtersConfig: input.filtersConfig ?? DEFAULT_CATEGORY_FILTERS,
      hashtags: Array.isArray(input.hashtags) ? input.hashtags : [],
      materialsConfig: Array.isArray(input.materialsConfig) ? input.materialsConfig : [],
      coverImage: input.coverImage || '',
      sortOrder: Number.isFinite(input.sortOrder) ? input.sortOrder : categories.length + 1,
      isActive: input.isActive !== false,
      priceInquiryOnly: Boolean(input.priceInquiryOnly),
      showLastPriceOnInquiry: Boolean(input.priceInquiryOnly && input.showLastPriceOnInquiry),
      unitLabelFa: input.unitLabelFa?.trim() || undefined,
      unitLabelEn: input.unitLabelEn?.trim() || undefined,
      maxOrderQty: input.maxOrderQty != null && Number.isFinite(Number(input.maxOrderQty)) ? Math.max(1, Math.floor(Number(input.maxOrderQty))) : null,
      hasSizeVariants: Boolean(input.hasSizeVariants),
      createdAt: Date.now(),
    };

    if (localAuthMode) {
      await localCategoryRequest(nextCat.id, nextCat);
    }

    const updated = [...categories, nextCat].sort((a, b) => a.sortOrder - b.sortOrder);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'CATEGORY_CREATED',
      message: `ایجاد دسته‌بندی جدید «${nextCat.nameFa}» (${nextCat.slug} ← موتور ${nextCat.baseType})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: nextCat.id,
      targetType: 'category',
      metadata: { slug: nextCat.slug, baseType: nextCat.baseType },
    });
    return nextCat;
  };

  const updateCategory = async (id: string, updates: Partial<CategoryDefinition>): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ویرایش دسته‌بندی است.');
    }
    const existing = categories.find(c => c.id === id);
    if (!existing) throw new Error('دسته‌بندی مورد نظر یافت نشد.');

    const cleanUpdates: Partial<CategoryDefinition> = { ...updates };
    if (CORE_BASE_TYPES.includes(existing.id as any) && cleanUpdates.baseType && cleanUpdates.baseType !== existing.baseType) {
      cleanUpdates.baseType = existing.baseType;
    }
    if (cleanUpdates.slug !== undefined) {
      const nextSlug = createSlug(cleanUpdates.slug) || existing.slug;
      if (nextSlug !== existing.slug && categories.some(c => c.id !== id && c.slug.toLowerCase() === nextSlug.toLowerCase())) {
        throw new Error(`اسلاگ «${nextSlug}» قبلاً استفاده شده است.`);
      }
      cleanUpdates.slug = nextSlug;
    }

    if (localAuthMode) {
      await localCategoryRequest(id, { ...existing, ...cleanUpdates });
    }

    const updated = categories
      .map(c => (c.id === id ? { ...c, ...cleanUpdates } : c))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    if (cleanUpdates.slug && cleanUpdates.slug !== existing.slug) {
      const oldSlug = existing.slug;
      const newSlug = cleanUpdates.slug;
      const cascadedProducts = rawProductsRef.current.map(p =>
        (p.categorySlug || p.category) === oldSlug ? { ...p, categorySlug: newSlug } : p
      );
      setRawProducts(cascadedProducts);
      if (!localAuthMode) {
        safeLocalStorageSet('npv_demo_products', JSON.stringify(cascadedProducts));
      }
      const patchUserSlug = (u: UserProfile): UserProfile => {
        const nextAllowed = Array.isArray(u.allowedCategories)
          ? u.allowedCategories.map(s => (s === oldSlug ? newSlug : s))
          : u.allowedCategories;
        const nextMenuAccess = Array.isArray(u.customMenuConfig?.productCategoryAccess)
          ? u.customMenuConfig!.productCategoryAccess!.map(s => (s === oldSlug ? newSlug : s))
          : u.customMenuConfig?.productCategoryAccess;
        return {
          ...u,
          ...(nextAllowed !== undefined ? { allowedCategories: nextAllowed } : {}),
          ...(nextMenuAccess !== undefined
            ? { customMenuConfig: { ...u.customMenuConfig, productCategoryAccess: nextMenuAccess } }
            : {}),
        };
      };
      setAllUserProfiles(prev => prev.map(patchUserSlug));
      if (user) {
        setUser(patchUserSlug(user));
      }
      if (!localAuthMode) {
        const previewUsers = await secureGetItem<UserProfile[]>('npv_demo_users_list', []);
        await secureSetItem('npv_demo_users_list', previewUsers.map(patchUserSlug), 'persistent');
        if (user) await secureSetItem('npv_demo_user', patchUserSlug(user), 'persistent');
      }
    }

    logServerEvent({
      category: 'admin',
      action: 'CATEGORY_UPDATED',
      message: `به‌روزرسانی دسته‌بندی «${cleanUpdates.nameFa || existing.nameFa}» (${cleanUpdates.slug || existing.slug})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'category',
      metadata: { updatedFields: Object.keys(cleanUpdates) },
    });
  };

  const deleteCategory = async (id: string): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به حذف دسته‌بندی است.');
    }
    const existing = categories.find(c => c.id === id);
    if (!existing) return;
    if (CORE_BASE_TYPES.includes(existing.id as any)) {
      throw new Error('۳ دسته‌بندی اصلی سیستم قابل حذف نیستند؛ می‌توانید نام، آدرس URL یا وضعیت نمایش آن‌ها را ویرایش کنید.');
    }
    const usedCount = rawProducts.filter(
      p => (p.categorySlug || p.category) === existing.slug
    ).length;
    if (usedCount > 0) {
      throw new Error(`این دسته‌بندی دارای ${usedCount} اثر هنری است و ابتدا باید آثار آن منتقل یا حذف شوند یا دسته را غیرفعال کنید.`);
    }

    if (localAuthMode) {
      await localCategoryRequest(id);
    }

    const updated = categories.filter(c => c.id !== id);
    setCategories(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_categories', JSON.stringify(updated));
    }

    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'CATEGORY_DELETED',
      message: `حذف دسته‌بندی «${existing.nameFa}» (${existing.slug})`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'category',
    });
  };

  // STORE COLLECTIONS CRUD (Default max 5 per seller)
  const createStoreCollection = async (input: {
    nameFa: string;
    nameEn?: string;
    description?: string;
    sellerId?: string;
    discountPercent?: number | null;
    discountStartsAt?: number | null;
    discountEndsAt?: number | null;
  }): Promise<StoreCollection> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const targetSellerId = (user.role === 'admin' && input.sellerId) ? input.sellerId : user.uid;
    const ownerProfile = allUserProfiles.find(u => u.uid === targetSellerId) || (user.uid === targetSellerId ? user : undefined);
    const maxLimit = ownerProfile?.maxCollections ?? 5;
    const existingForSeller = storeCollections.filter(c => c.sellerId === targetSellerId);

    if (user.role !== 'admin' && existingForSeller.length >= maxLimit) {
      throw new Error(`شما به سقف مجاز ساخت کالکشن (${maxLimit} کالکشن) رسیده‌اید. برای افزایش سقف با مدیریت تماس بگیرید.`);
    }

    const cleanFa = input.nameFa.trim();
    if (!cleanFa) throw new Error('نام فارسی کالکشن الزامی است.');

    const baseSlug = createSlug(input.nameEn || cleanFa) || `col-${Date.now().toString(36)}`;
    let uniqueSlug = baseSlug;
    let counter = 2;
    while (existingForSeller.some(c => c.slug.toLowerCase() === uniqueSlug.toLowerCase())) {
      uniqueSlug = `${baseSlug}-${counter++}`;
    }

    const pct = input.discountPercent && input.discountPercent > 0 ? Math.min(99, Math.round(input.discountPercent)) : null;
    const nowTs = Date.now();
    const nextCol: StoreCollection = {
      id: `col-${nowTs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sellerId: targetSellerId,
      nameFa: cleanFa,
      nameEn: input.nameEn?.trim() || '',
      slug: uniqueSlug,
      description: input.description?.trim() || '',
      sortOrder: existingForSeller.length + 1,
      discountPercent: pct,
      discountStartsAt: pct ? (input.discountStartsAt ?? null) : null,
      discountEndsAt: pct ? (input.discountEndsAt ?? null) : null,
      discountUpdatedAt: pct ? nowTs : null,
      createdAt: nowTs,
    };

    if (localAuthMode) {
      const result = await localCatalogRequest('collections', 'POST', {
        sellerId: targetSellerId,
        name_fa: nextCol.nameFa,
        name_en: nextCol.nameEn,
        slug: nextCol.slug,
        description: nextCol.description,
        sort_order: nextCol.sortOrder,
        ...(pct ? {
          discount_percent: nextCol.discountPercent,
          discount_starts_at: nextCol.discountStartsAt,
          discount_ends_at: nextCol.discountEndsAt,
          discount_updated_at: nextCol.discountUpdatedAt,
        } : {}),
      });
      Object.assign(nextCol, mapDbToStoreCollection(result.collection));
    }

    const updated = [...storeCollections, nextCol].sort((a, b) => a.sortOrder - b.sortOrder);
    setStoreCollections(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'catalog',
      action: 'STORE_COLLECTION_CREATED',
      message: `ایجاد کالکشن نگارخانه «${nextCol.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: nextCol.id,
      targetType: 'store_collection',
      metadata: { sellerId: targetSellerId, slug: nextCol.slug, discountPercent: nextCol.discountPercent },
    });
    return nextCol;
  };

  const updateStoreCollection = async (id: string, updates: Partial<StoreCollection>): Promise<void> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const existing = storeCollections.find(c => c.id === id);
    if (!existing) throw new Error('کالکشن یافت نشد.');
    if (user.role !== 'admin' && existing.sellerId !== user.uid) {
      throw new Error('شما مجاز به ویرایش کالکشن نگارخانه دیگران نیستید.');
    }

    const cleanUpdates: Partial<StoreCollection> = {};
    if (updates.nameFa !== undefined) cleanUpdates.nameFa = updates.nameFa.trim();
    if (updates.nameEn !== undefined) cleanUpdates.nameEn = updates.nameEn.trim();
    if (updates.description !== undefined) cleanUpdates.description = updates.description.trim();
    if (updates.sortOrder !== undefined) cleanUpdates.sortOrder = updates.sortOrder;

    const touchedDiscount =
      Object.prototype.hasOwnProperty.call(updates, 'discountPercent') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountStartsAt') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountEndsAt');
    if (touchedDiscount) {
      const nextPct = updates.discountPercent !== undefined
        ? (updates.discountPercent && updates.discountPercent > 0 ? Math.min(99, Math.round(updates.discountPercent)) : null)
        : (existing.discountPercent ?? null);
      if (!nextPct) {
        cleanUpdates.discountPercent = null;
        cleanUpdates.discountStartsAt = null;
        cleanUpdates.discountEndsAt = null;
        cleanUpdates.discountUpdatedAt = null;
      } else {
        cleanUpdates.discountPercent = nextPct;
        cleanUpdates.discountStartsAt = updates.discountStartsAt !== undefined ? (updates.discountStartsAt ?? null) : (existing.discountStartsAt ?? null);
        cleanUpdates.discountEndsAt = updates.discountEndsAt !== undefined ? (updates.discountEndsAt ?? null) : (existing.discountEndsAt ?? null);
        cleanUpdates.discountUpdatedAt = updates.discountUpdatedAt ?? Date.now();
      }
    }

    let mergedCollection: StoreCollection = { ...existing, ...cleanUpdates };
    if (localAuthMode) {
      const result = await localCatalogRequest(`collections/${encodeURIComponent(id)}`, 'PUT', mapStoreCollectionToDb(cleanUpdates));
      if (result?.collection) {
        mergedCollection = mapDbToStoreCollection(result.collection);
      }
    }

    const updated = storeCollections.map(c => (c.id === id ? mergedCollection : c));
    setStoreCollections(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'catalog',
      action: 'STORE_COLLECTION_UPDATED',
      message: `ویرایش کالکشن «${cleanUpdates.nameFa || existing.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'store_collection',
    });
  };

  const deleteStoreCollection = async (id: string): Promise<void> => {
    if (!user) throw new Error('لطفاً ابتدا وارد حساب کاربری شوید.');
    const existing = storeCollections.find(c => c.id === id);
    if (!existing) return;
    if (user.role !== 'admin' && existing.sellerId !== user.uid) {
      throw new Error('شما مجاز به حذف کالکشن نگارخانه دیگران نیستید.');
    }

    if (localAuthMode) {
      await localCatalogRequest(`collections/${encodeURIComponent(id)}`, 'DELETE');
    }

    const updatedCols = storeCollections.filter(c => c.id !== id);
    setStoreCollections(updatedCols);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_collections', JSON.stringify(updatedCols));
    }

    const updatedProducts = rawProducts.map(p => (p.collectionId === id ? { ...p, collectionId: null } : p));
    setRawProducts(updatedProducts);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updatedProducts));
    }

    logServerEvent({
      level: 'warn',
      category: 'catalog',
      action: 'STORE_COLLECTION_DELETED',
      message: `حذف کالکشن نگارخانه «${existing.nameFa}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'store_collection',
    });
  };

  // ADD NEW PRODUCT
  const addProduct = async (productData: Omit<ProductItem, 'id' | 'createdAt'> & { sellerId?: string; sellerName?: string; sellerNameEn?: string }) => {
    const requestedSlug = (productData.categorySlug || productData.category || 'rug').toLowerCase().trim();
    const resolvedDef = resolveCategoryDef(requestedSlug, categories);
    const normalizedSlug = resolvedDef?.slug || requestedSlug;
    const normalizedBaseCategory = resolveBaseType(normalizedSlug, categories);

    if (user && user.role === 'seller') {
      if (!allowedProductCategories(user, categories).includes(normalizedSlug)) {
        throw new Error('دسترسی ثبت اثر در این دسته برای شما فعال نیست.');
      }
      if (user.isSuspended) {
        throw new Error('حساب کاربری هنرمند/نگارخانه شما مسدود یا منقضی شده است. لطفاً با مدیریت تماس بگیرید.');
      }
      if (user.membershipExpiresAt && user.membershipExpiresAt < Date.now()) {
        throw new Error('زمان عضویت ویژه شما به اتمام رسیده و حساب کاربری مسدود شده است.');
      }

      if (normalizedBaseCategory === 'sculpture') {
        const sculptureLimit = Number(user.sculptureArLimit ?? 0);
        if (!user.sculptureArEnabled || sculptureLimit <= 0) {
          throw new Error('مجوز بارگذاری مجسمه سه‌بعدی (AR) هنوز توسط مدیرکل برای حساب شما فعال نشده است.');
        }
        const usedSculptures = rawProducts.filter(
          (p) => p.sellerId === user.uid && resolveBaseType(p.categorySlug || p.category, categories) === 'sculpture'
        ).length;
        if (usedSculptures >= sculptureLimit) {
          throw new Error(`سقف مجاز ثبت مجسمه سه‌بعدی شما (${sculptureLimit} اثر) تکمیل شده است.`);
        }
      } else {
        const currentRegularUploadCount = rawProducts.filter(
          (p) => p.sellerId === user.uid && resolveBaseType(p.categorySlug || p.category, categories) !== 'sculpture'
        ).length;
        const allowedLimit = user.uploadLimit ?? 10;
        if (currentRegularUploadCount >= allowedLimit) {
          throw new Error(`شما به سقف مجاز ثبت آثار (${allowedLimit} اثر) رسیده‌اید. جهت افزایش سقف با مدیریت هماهنگ کنید.`);
        }
      }
    }

    const sellerId = productData.sellerId || user?.uid || 'anonymous-seller';
    const sellerName = productData.sellerName || user?.displayName || 'هنرمند همکار';
    const sellerNameEn = productData.sellerNameEn || user?.displayNameEn || '';
    const trimmedTitleFa = (productData.titleFa || '').trim();
    const trimmedTitleEn = (productData.titleEn || '').trim();

    const dupAdd = findDuplicateProductInStore(rawProducts, sellerId, trimmedTitleFa, trimmedTitleEn);
    if (dupAdd) {
      throw new Error(
        dupAdd.field === 'titleFa'
          ? `اثری با نام فارسی «${trimmedTitleFa}» قبلاً در این نگارخانه ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
          : `اثری با نام انگلیسی «${trimmedTitleEn}» قبلاً در این نگارخانه ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
      );
    }
    
    const isApproved = productData.approved !== undefined 
      ? productData.approved 
      : (user?.role === 'admin' ? true : false);

    const finalImageUrl = productData.imageUrl;
    if (!finalImageUrl || finalImageUrl.startsWith('data:') || finalImageUrl.startsWith('blob:')) {
      throw new Error('ذخیره تصویر به صورت Base64 یا لینک موقت مجاز نیست. تصویر باید مستقیماً در فضای ذخیره‌سازی سرور آپلود شده باشد.');
    }

    const finalGlbFileUrl = productData.glbFileUrl?.trim() || undefined;
    if (normalizedBaseCategory === 'sculpture' && (!finalGlbFileUrl || finalGlbFileUrl.startsWith('data:') || finalGlbFileUrl.startsWith('blob:'))) {
      throw new Error('برای ثبت مجسمه سه‌بعدی، آپلود فایل استاندارد .glb الزامی است.');
    }

    const newProduct: ProductItem = {
      ...productData,
      titleFa: trimmedTitleFa,
      titleEn: trimmedTitleEn,
      category: normalizedBaseCategory,
      categorySlug: normalizedSlug,
      collectionId: productData.collectionId ?? null,
      imageUrl: finalImageUrl,
      glbFileUrl: normalizedBaseCategory === 'sculpture' ? finalGlbFileUrl : undefined,
      glbFileSizeBytes: normalizedBaseCategory === 'sculpture' ? (productData.glbFileSizeBytes ?? undefined) : undefined,
      id: 'prod-' + Math.random().toString(36).substr(2, 9),
      sellerId,
      sellerName,
      sellerNameEn,
      tags: [...new Set(productData.tags || [])],
      createdAt: Date.now(),
      approved: isApproved,
      hasNudity: productData.hasNudity || false,
      stockStatus: productData.stockStatus || 'in_stock',
      outOfStockAt: productData.outOfStockAt ?? null,
      renewalDeadlineAt: productData.renewalDeadlineAt ?? null,
      sizeVariants: Array.isArray(productData.sizeVariants) ? productData.sizeVariants : [],
    };

    if (localAuthMode) {
      const mapped = mapProductItemToDb(newProduct);
      for (const key of ['id', 'seller_id', 'seller_name', 'seller_name_en', 'created_at', 'approved']) delete mapped[key];
      const result = await localCatalogRequest('products', 'POST', { ...mapped, sellerId });
      Object.assign(newProduct, mapDbToProductItem(result.product));
    }
    const updatedProducts = [newProduct, ...rawProducts];
    setRawProducts(updatedProducts);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updatedProducts));
    }
    logServerEvent({
      category: 'catalog',
      action: 'PRODUCT_CREATED',
      message: `ثبت اثر هنری جدید «${newProduct.titleFa || newProduct.titleEn}» (${newProduct.categorySlug || newProduct.category})`,
      actorId: user?.uid || sellerId,
      actorName: user?.displayName || sellerName,
      actorRole: user?.role || 'seller',
      targetId: newProduct.id,
      targetType: 'product',
      metadata: { approved: isApproved, category: newProduct.category, categorySlug: newProduct.categorySlug, collectionId: newProduct.collectionId || null },
    });
  };

  // APPROVE PENDING PRODUCT
  const approveProduct = async (productId: string) => {
    if (localAuthMode) {
      await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'PUT', { approved: true });
    }
    const targetProd = rawProducts.find(p => p.id === productId);
    const updated = rawProducts.map(p => p.id === productId ? { ...p, approved: true } : p);
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }
    logServerEvent({
      category: 'admin',
      action: 'PRODUCT_APPROVED',
      message: `تایید و انتشار اثر «${targetProd?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // DELETE/REJECT PRODUCT
  const deleteProduct = async (productId: string) => {
    if (localAuthMode) await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'DELETE');
    const productToDelete = rawProducts.find(p => p.id === productId || p.pId === productId);
    const targetImageUrl = productToDelete?.imageUrl;
    const targetGlbUrl = productToDelete?.glbFileUrl;

    const updated = rawProducts.filter(p => p.id !== productId && p.pId !== productId);
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }

    if (user && user.favorites && user.favorites.includes(productId)) {
      const updatedFavs = user.favorites.filter(id => id !== productId);
      setUser({ ...user, favorites: updatedFavs });
      if (localAuthMode) {
        const result = await localAuthRequest(`users/${encodeURIComponent(user.uid)}/profile`, { favorites: updatedFavs });
        setUser(mapDbToUserProfile(result.user));
      } else {
        safeLocalStorageSet('npv_user', JSON.stringify({ ...user, favorites: updatedFavs }));
      }
    }

    try {
      const savedGuestFavs = localStorage.getItem('npv_favorites');
      if (savedGuestFavs) {
        const guestFavsArr: string[] = JSON.parse(savedGuestFavs);
        if (guestFavsArr.includes(productId)) {
          const nextGuestFavs = guestFavsArr.filter(id => id !== productId);
          safeLocalStorageSet('npv_favorites', JSON.stringify(nextGuestFavs));
          setGuestFavorites(nextGuestFavs);
        }
      }
    } catch {
      // guest favorites cleanup ignored
    }

    // Attempt removing stored media asset from local server storage if URL exists
    if (targetImageUrl && !targetImageUrl.startsWith('data:') && targetImageUrl.length > 5) {
      try {
        await deleteImageFromStorage(targetImageUrl);
      } catch {
        // storage delete ignored
      }
    }
    if (targetGlbUrl && !targetGlbUrl.startsWith('data:') && targetGlbUrl.length > 5) {
      try {
        await deleteImageFromStorage(targetGlbUrl);
      } catch {
        // glb storage delete ignored
      }
    }

    logServerEvent({
      level: 'warn',
      category: 'catalog',
      action: 'PRODUCT_DELETED',
      message: `حذف اثر «${productToDelete?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
    });
  };

  // UPDATE EXISTING PRODUCT
  const updateProduct = async (productId: string, updates: Partial<ProductItem>) => {
    let finalUpdates = { ...updates };
    const existingProduct = rawProducts.find(p => p.id === productId || p.pId === productId);
    if (finalUpdates.titleFa !== undefined) finalUpdates.titleFa = finalUpdates.titleFa.trim();
    if (finalUpdates.titleEn !== undefined) finalUpdates.titleEn = finalUpdates.titleEn.trim();
    if (existingProduct && (finalUpdates.titleFa !== undefined || finalUpdates.titleEn !== undefined)) {
      const nextFa = finalUpdates.titleFa ?? existingProduct.titleFa;
      const nextEn = finalUpdates.titleEn ?? existingProduct.titleEn;
      const dupUpdate = findDuplicateProductInStore(
        rawProducts,
        existingProduct.sellerId,
        nextFa,
        nextEn,
        existingProduct.id
      );
      if (dupUpdate) {
        throw new Error(
          dupUpdate.field === 'titleFa'
            ? `اثر دیگری با نام فارسی «${nextFa}» در این نگارخانه وجود دارد. لطفاً نام دیگری انتخاب کنید.`
            : `اثر دیگری با نام انگلیسی «${nextEn}» در این نگارخانه وجود دارد. لطفاً نام دیگری انتخاب کنید.`
        );
      }
    }
    if (updates.categorySlug !== undefined || updates.category !== undefined) {
      const nextSlug = (updates.categorySlug || updates.category || existingProduct?.categorySlug || existingProduct?.category || 'rug').toLowerCase().trim();
      const resolvedDef = resolveCategoryDef(nextSlug, categories);
      const effectiveSlug = resolvedDef?.slug || nextSlug;
      const existingEffectiveSlug = existingProduct?.categorySlug || existingProduct?.category;
      const nextBase = resolveBaseType(effectiveSlug, categories);
      if (user?.role === 'seller' && effectiveSlug !== existingEffectiveSlug && !allowedProductCategories(user, categories).includes(effectiveSlug)) {
        throw new Error('دسترسی ثبت اثر در این دسته برای شما فعال نیست.');
      }
      if (
        user?.role === 'seller' &&
        nextBase === 'sculpture' &&
        resolveBaseType(existingEffectiveSlug, categories) !== 'sculpture'
      ) {
        const sculptureLimit = Number(user.sculptureArLimit ?? 0);
        if (!user.sculptureArEnabled || sculptureLimit <= 0) {
          throw new Error('مجوز ثبت مجسمه سه‌بعدی (AR) برای حساب شما فعال نیست.');
        }
        const usedSculptures = rawProducts.filter(
          (p) => p.id !== productId && p.sellerId === user.uid && resolveBaseType(p.categorySlug || p.category, categories) === 'sculpture'
        ).length;
        if (usedSculptures >= sculptureLimit) {
          throw new Error(`سقف مجاز ثبت مجسمه سه‌بعدی شما (${sculptureLimit} اثر) تکمیل شده است.`);
        }
      } else if (
        user?.role === 'seller' &&
        nextBase !== 'sculpture' &&
        resolveBaseType(existingEffectiveSlug, categories) === 'sculpture'
      ) {
        const allowedLimit = user.uploadLimit ?? 10;
        const usedRegular = rawProducts.filter(
          (p) => p.id !== productId && p.sellerId === user.uid && resolveBaseType(p.categorySlug || p.category, categories) !== 'sculpture'
        ).length;
        if (usedRegular >= allowedLimit) {
          throw new Error(`سقف مجاز ثبت آثار عادی شما (${allowedLimit} اثر) تکمیل شده است.`);
        }
      }
      finalUpdates.categorySlug = effectiveSlug;
      finalUpdates.category = nextBase;
    }

    const resultingBase =
      finalUpdates.category ||
      resolveBaseType(existingProduct?.categorySlug || existingProduct?.category, categories);
    const resultingGlb = finalUpdates.glbFileUrl !== undefined ? finalUpdates.glbFileUrl : existingProduct?.glbFileUrl;
    if (resultingBase === 'sculpture' && (!resultingGlb || resultingGlb.startsWith('data:') || resultingGlb.startsWith('blob:'))) {
      throw new Error('برای مجسمه سه‌بعدی، وجود فایل معتبر .glb الزامی است.');
    }

    if (
      user?.role === 'seller' &&
      existingProduct &&
      existingProduct.approved !== false &&
      finalUpdates.imageUrl !== undefined &&
      finalUpdates.imageUrl !== existingProduct.imageUrl
    ) {
      throw new Error('پس از تایید اثر توسط مدیرکل، تغییر تصویر اثر توسط هنرمند مجاز نیست.');
    }

    if (finalUpdates.imageUrl !== undefined && (!finalUpdates.imageUrl || finalUpdates.imageUrl.startsWith('data:') || finalUpdates.imageUrl.startsWith('blob:'))) {
      throw new Error('ذخیره تصویر به صورت Base64 یا لینک موقت مجاز نیست. بروزرسانی لغو شد.');
    }

    if (finalUpdates.price !== undefined && finalUpdates.price !== null) {
      const numericPrice = Number(finalUpdates.price);
      if (!Number.isSafeInteger(numericPrice) || numericPrice < 0) {
        throw new Error('مبلغ قیمت باید یک عدد صحیح غیرمنفی به تومان باشد.');
      }
      finalUpdates.price = numericPrice;
    }

    const touchedDiscount =
      Object.prototype.hasOwnProperty.call(updates, 'discountPercent') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountStartsAt') ||
      Object.prototype.hasOwnProperty.call(updates, 'discountEndsAt');
    if (touchedDiscount) {
      const nextPct = updates.discountPercent !== undefined
        ? (updates.discountPercent && updates.discountPercent > 0 ? Math.min(99, Math.round(updates.discountPercent)) : null)
        : (existingProduct?.discountPercent ?? null);
      if (!nextPct) {
        finalUpdates.discountPercent = null;
        finalUpdates.discountStartsAt = null;
        finalUpdates.discountEndsAt = null;
        finalUpdates.discountUpdatedAt = null;
      } else {
        finalUpdates.discountPercent = nextPct;
        finalUpdates.discountStartsAt = updates.discountStartsAt !== undefined ? (updates.discountStartsAt ?? null) : (existingProduct?.discountStartsAt ?? null);
        finalUpdates.discountEndsAt = updates.discountEndsAt !== undefined ? (updates.discountEndsAt ?? null) : (existingProduct?.discountEndsAt ?? null);
        finalUpdates.discountUpdatedAt = updates.discountUpdatedAt ?? Date.now();
      }
    }

    // Stock lifecycle rules
    const prevStockStatus = getEffectiveStockStatus(existingProduct);
    if (updates.stockStatus !== undefined) {
      const nextStockStatus = getEffectiveStockStatus({ stockStatus: updates.stockStatus });
      finalUpdates.stockStatus = nextStockStatus;

      if (prevStockStatus !== 'in_stock' && nextStockStatus === 'in_stock') {
        const confirmedPrice = finalUpdates.price;
        if (
          confirmedPrice === undefined ||
          confirmedPrice === null ||
          !Number.isSafeInteger(Number(confirmedPrice)) ||
          Number(confirmedPrice) < 0
        ) {
          throw new Error(
            'برای بازگرداندن اثر ناموجود به حالت «موجود در گالری»، وارد کردن و تایید قیمت جدید معتبر الزامی است.'
          );
        }
        finalUpdates.outOfStockAt = null;
        finalUpdates.renewalDeadlineAt = null;
      } else if (nextStockStatus === 'out_of_stock_renewable') {
        const nowTs = Date.now();
        const oosTs = updates.outOfStockAt ?? existingProduct?.outOfStockAt ?? nowTs;
        finalUpdates.outOfStockAt = oosTs;
        finalUpdates.renewalDeadlineAt =
          updates.renewalDeadlineAt ?? nowTs + RENEWAL_WINDOW_MS;
      } else if (nextStockStatus === 'out_of_stock_permanent') {
        finalUpdates.outOfStockAt = updates.outOfStockAt ?? Date.now();
        finalUpdates.renewalDeadlineAt = null;
      } else {
        finalUpdates.outOfStockAt = null;
        finalUpdates.renewalDeadlineAt = null;
      }
    }

    let syncedProduct: ProductItem | null = null;
    if (localAuthMode) {
      const mapped = mapProductItemToDb(finalUpdates);
      for (const key of ['id', 'seller_id', 'seller_name', 'seller_name_en', 'created_at']) delete mapped[key];
      const result = await localCatalogRequest(`products/${encodeURIComponent(productId)}`, 'PUT', mapped);
      if (result?.product) {
        syncedProduct = mapDbToProductItem(result.product);
      }
    }

    // Clean up old media files from local storage if URL changed
    if (
      existingProduct?.imageUrl &&
      finalUpdates.imageUrl &&
      existingProduct.imageUrl !== finalUpdates.imageUrl &&
      !existingProduct.imageUrl.startsWith('data:')
    ) {
      deleteImageFromStorage(existingProduct.imageUrl).catch(() => {});
    }
    if (
      existingProduct?.glbFileUrl &&
      finalUpdates.glbFileUrl !== undefined &&
      existingProduct.glbFileUrl !== finalUpdates.glbFileUrl &&
      !existingProduct.glbFileUrl.startsWith('data:')
    ) {
      deleteImageFromStorage(existingProduct.glbFileUrl).catch(() => {});
    }

    const updated = rawProducts.map(p => (p.pId === productId || p.id === productId ? (syncedProduct || { ...p, ...finalUpdates }) : p));
    setRawProducts(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_products', JSON.stringify(updated));
    }

    const isStockChange = updates.stockStatus !== undefined;
    const isPriceOnlyChange = !isStockChange && Object.keys(updates).length === 1 && updates.price !== undefined;

    logServerEvent({
      category: 'catalog',
      action: isStockChange
        ? 'PRODUCT_STOCK_UPDATED'
        : isPriceOnlyChange
        ? 'PRODUCT_PRICE_UPDATED'
        : 'PRODUCT_UPDATED',
      message: isStockChange
        ? `تغییر وضعیت موجودی اثر «${finalUpdates.titleFa || existingProduct?.titleFa || productId}» به ${finalUpdates.stockStatus}`
        : isPriceOnlyChange
        ? `ویرایش سریع قیمت اثر «${existingProduct?.titleFa || productId}» به ${finalUpdates.price ?? 'استعلامی'}`
        : `ویرایش مشخصات اثر «${finalUpdates.titleFa || existingProduct?.titleFa || productId}»`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: productId,
      targetType: 'product',
      metadata: {
        updatedFields: Object.keys(finalUpdates),
        ...(isStockChange ? { stockStatus: finalUpdates.stockStatus, renewalDeadlineAt: finalUpdates.renewalDeadlineAt } : {}),
        ...(finalUpdates.price !== undefined ? { price: finalUpdates.price } : {}),
      },
    });
  };

  // DYNAMIC HERO SLIDES CRUD (Admin only)
  const createHeroSlide = async (
    input: Omit<HeroSlide, 'id' | 'createdAt'> & { id?: string }
  ): Promise<HeroSlide> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به مدیریت بنرها و اسلایدرها است.');
    }
    if (!input.title.trim()) {
      throw new Error('عنوان اسلاید الزامی است.');
    }
    if (!input.imageUrl || input.imageUrl.startsWith('data:') || input.imageUrl.startsWith('blob:')) {
      throw new Error('تصویر بنر باید در فضای ذخیره‌سازی یا از پیش‌فرض معتبر ذخیره شود (بدون Base64).');
    }

    const nextSlide: HeroSlide = {
      id: input.id || `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      label: input.label?.trim() || '',
      title: input.title.trim(),
      description: input.description?.trim() || '',
      actionLabel: input.actionLabel?.trim() || 'مشاهده',
      targetType: input.targetType || 'category',
      targetValue: input.targetValue?.trim() || 'categories',
      imageUrl: input.imageUrl.trim(),
      overlayEnabled: input.overlayEnabled !== false,
      overlayColor: input.overlayColor?.trim() || '#1C1B18',
      sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : heroSlides.length + 1,
      isActive: input.isActive !== false,
      createdAt: Date.now(),
    };

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(nextSlide.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapHeroSlideToDb(nextSlide)) });
      if (!response.ok) throw new Error('ذخیره اسلاید ناموفق بود.');
    }

    const updated = [...heroSlides, nextSlide].sort((a, b) => a.sortOrder - b.sortOrder);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'HERO_SLIDE_CREATED',
      message: `ایجاد اسلاید جدید «${nextSlide.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: nextSlide.id,
      targetType: 'hero_slide',
    });
    return nextSlide;
  };

  const updateHeroSlide = async (id: string, updates: Partial<HeroSlide>): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به ویرایش اسلایدرها است.');
    }
    const existing = heroSlides.find(s => s.id === id);
    if (!existing) throw new Error('اسلاید مورد نظر یافت نشد.');

    if (updates.imageUrl !== undefined && (!updates.imageUrl || updates.imageUrl.startsWith('data:') || updates.imageUrl.startsWith('blob:'))) {
      throw new Error('ذخیره تصویر بنر به صورت Base64 یا لینک موقت مجاز نیست.');
    }

    const mergedSlide: HeroSlide = {
      ...existing,
      ...updates,
      label: updates.label !== undefined ? updates.label.trim() : existing.label,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      description: updates.description !== undefined ? updates.description.trim() : existing.description,
      actionLabel: updates.actionLabel !== undefined ? updates.actionLabel.trim() : existing.actionLabel,
      targetValue: updates.targetValue !== undefined ? updates.targetValue.trim() : existing.targetValue,
    };

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mapHeroSlideToDb(mergedSlide)) });
      if (!response.ok) throw new Error('ویرایش اسلاید ناموفق بود.');
    }

    const updated = heroSlides
      .map(s => (s.id === id ? mergedSlide : s))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      category: 'admin',
      action: 'HERO_SLIDE_UPDATED',
      message: `ویرایش اسلاید «${mergedSlide.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'hero_slide',
      metadata: { updatedFields: Object.keys(updates) },
    });
  };

  const deleteHeroSlide = async (id: string): Promise<void> => {
    if (user?.role !== 'admin') {
      throw new Error('فقط مدیر کل مجاز به حذف اسلایدرها است.');
    }
    const existing = heroSlides.find(s => s.id === id);
    if (!existing) return;

    if (localAuthMode) {
      const response = await fetch(`/api/local-hero/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('حذف اسلاید ناموفق بود.');
    }

    if (existing.imageUrl && (existing.imageUrl.startsWith('http') || existing.imageUrl.startsWith('/media/'))) {
      deleteImageFromStorage(existing.imageUrl).catch(() => {});
    }

    const updated = heroSlides.filter(s => s.id !== id);
    setHeroSlides(updated);
    if (!localAuthMode) {
      safeLocalStorageSet('npv_demo_hero_slides', JSON.stringify(updated));
    }

    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'HERO_SLIDE_DELETED',
      message: `حذف اسلاید «${existing.title}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: id,
      targetType: 'hero_slide',
    });
  };

  // TRACK USER INTERESTS
  const trackInteraction = async (productId: string, action: 'click' | 'favorite' | 'simulate') => {
    const targetProduct = products.find(p => p.id === productId);
    if (!targetProduct) return;

    const interaction: UserInteraction = {
      id: 'int-' + Math.random().toString(36).substr(2, 9),
      userId: user?.uid || null,
      productId,
      productTitle: targetProduct.titleFa,
      category: targetProduct.category,
      tags: targetProduct.tags,
      action,
      timestamp: Date.now()
    };

    const updatedInteractions = [interaction, ...interactions];
    setInteractions(updatedInteractions);
    if (!localAuthMode) {
      void secureSetItem('npv_demo_interactions', updatedInteractions, 'persistent');
    }

    if (localAuthMode) {
      await fetch('/api/local-interactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, action }) }).catch(() => {});
    }
  };

  // AI RECOMMENDATION ENGINE
  const getRecommendations = useCallback(() => {
    if (products.length === 0) return [];

    const tagWeights: { [tag: string]: number } = {};
    const categoryWeights: { [cat: string]: number } = {};

    const userInteractions = interactions.filter(i => !user || i.userId === user.uid);

    userInteractions.forEach(inter => {
      let weight = 1;
      if (inter.action === 'favorite') weight = 5;
      if (inter.action === 'simulate') weight = 3;
      if (inter.action === 'click') weight = 1.5;

      inter.tags.forEach(tag => {
        tagWeights[tag] = (tagWeights[tag] || 0) + weight;
      });

      categoryWeights[inter.category] = (categoryWeights[inter.category] || 0) + weight * 2;
    });

    if (user && user.favorites.length > 0) {
      user.favorites.forEach(favId => {
        const favProd = products.find(p => p.id === favId);
        if (favProd) {
          favProd.tags.forEach(tag => {
            tagWeights[tag] = (tagWeights[tag] || 0) + 10;
          });
          categoryWeights[favProd.category] = (categoryWeights[favProd.category] || 0) + 15;
        }
      });
    }

    const scoredProducts = products.map(product => {
      let score = 0;

      product.tags.forEach(tag => {
        if (tagWeights[tag]) {
          score += tagWeights[tag];
        }
      });

      if (categoryWeights[product.category]) {
        score += categoryWeights[product.category];
      }

      const ageInDays = (Date.now() - product.createdAt) / (1000 * 60 * 60 * 24);
      const recencyBonus = Math.max(0, 10 - ageInDays) * 0.5;
      score += recencyBonus;

      if (user && user.favorites.includes(product.id)) {
        score -= 20;
      }

      return { product, score };
    });

    return scoredProducts
      .sort((a, b) => b.score - a.score)
      .map(item => item.product)
      .slice(0, 6);
  }, [products, interactions, user]);

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      isPreviewMode,
      serverStatus,
      serverLatency,
      checkServerConnection,
      products,
      allProducts: rawProducts,
      interactions,
      categories,
      activeCategories,
      createCategory,
      updateCategory,
      deleteCategory,
      storeCollections,
      createStoreCollection,
      updateStoreCollection,
      deleteStoreCollection,
      heroSlides,
      activeHeroSlides,
      createHeroSlide,
      updateHeroSlide,
      deleteHeroSlide,
      brandFilter,
      clearBrandFilter,
      selectBrand,
      allUserProfiles,
      updateSellerProfile,
      signIn,
      signUp,
      verifyEmailActivation,
      resendEmailActivation,
      requestMobileOtp,
      verifyMobileOtp,
      requestEmailVerification,
      verifyEmailVerification,
      requestEmailChange,
      verifyEmailChange,
      hasPassword,
      adminEmailLocked,
      requestPasswordChangeCode,
      verifyPasswordChangeCode,
      requestPasswordRecovery,
      verifyPasswordRecovery,
      signOut,
      isAuthModalOpen,
      authModalNotice,
      openAuthModal,
      closeAuthModal,
      favorites,
      toggleFavorite,
      addProduct,
      approveProduct,
      deleteProduct,
      updateProduct,
      trackInteraction,
      getRecommendations,
      fetchUsers,
      updateUserRole,
      updateUserProfileAdmin,
      loadInteractions,
      refreshProducts,
      refreshCurrentUser,
      refreshMagazineArticles,
      magazineArticles,
      addMagazineArticle,
      deleteMagazineArticle,
      generateAiArticle
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
