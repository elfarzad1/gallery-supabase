import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  ALL_CATEGORY_FILTERS,
  BASE_TYPE_LABELS,
  CORE_BASE_TYPES,
  DEFAULT_CATEGORY_FILTERS,
  allowedProductCategories,
  getBaseTypeDefaultUnit,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import { getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import {
  BaseProductType,
  CategoryDefinition,
  CategoryFilterKey,
  CategoryHashtagOption,
  CategoryMaterialOption,
  ProductType,
  ProductItem,
  ProductSizeVariant,
  UserInteraction,
  UserRole,
  UserProfile,
  HeroSlide,
  HeroSlideTargetType,
} from '../../types/database';
import {
  deleteImageFromStorage,
  formatGlbSizeMb,
  MAX_GLB_FILE_BYTES,
  uploadGlbWithDetails,
  uploadImageToStorage,
  uploadImageWithDetails,
} from '../../utils/storageUploader';
import {
  GLB_INPUT_ACCEPT,
  isValidGlbFilename,
} from '../../utils/sculptureHelpers';
import { findDuplicateProductInStore } from '../../utils/productTitleUniqueness';
import {
  HERO_PRESET_IMAGES,
  resolveHeroSlideImage,
  buildHeroGradientOverlay,
} from '../../utils/heroSlides';
import {
  RENEWAL_WINDOW_MS,
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import {
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
} from '../../utils/discount';
import { fetchServerLogs, clearServerLogs, ServerLogEntry } from '../../utils/serverLogger';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import EditProductModal from './EditProductModal';
import AdminSeoPanel from './AdminSeoPanel';
import ContactMessagesPanel from '../ContactMessagesPanel';
import ReviewManagementPanel from '../ReviewManagementPanel';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import { useContactMessages } from '../../contexts/ContactMessagesContext';

import { LocalOrdersPanel } from './LocalOrdersPanel';
import CouponManagementPanel from './CouponManagementPanel';
import QuestionsManagementPanel from './QuestionsManagementPanel';
import { secureGetItem } from '../../utils/secureStorage';
import { localAuthMode } from '../../lib/localAuth';
import type { ProductQuestion } from '../../types/database';
import {
  TrendingUp,
  Search,
  Settings,
  Sliders,
  Layers,
  Shield,
  Upload,
  HardDrive,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Eye,
  UserCheck,
  User,
  Users,
  Phone,
  MapPin,
  ShoppingBag,
  Send,
  Unlock,
  Ban,
  Clock,
  ChevronUp,
  ChevronDown,
  Edit,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Terminal,
  MessageSquare,
  Store,
  Mail,
  FolderKanban,
  Plus,
  X,
  Package,
  Sparkles,
  Download,
  FileArchive,
  Database,
  BarChart3,
  FileSpreadsheet,
  Percent,
  Globe,
  TicketPercent,
  HelpCircle,
  Box,
} from 'lucide-react';

export type AdminManagementSection = 'operations' | 'catalog';

interface AdminPanelProps {
  isFa: boolean;
  products: ProductItem[];
  interactions: UserInteraction[];
  onLaunch: (category: ProductType, presetId: string) => void;
  onOpenProduct?: (product: ProductItem) => void;
  fetchUsers?: () => Promise<UserProfile[]>;
  updateUserRole?: (targetUid: string, newRole: UserRole) => Promise<void>;
  updateUserProfileAdmin?: (targetUid: string, updates: Partial<UserProfile>) => Promise<void>;
  section?: AdminManagementSection;
  onSectionChange?: (section: AdminManagementSection) => void;
}

export default function AdminPanel({
  isFa,
  products,
  interactions,
  onLaunch,
  onOpenProduct,
  fetchUsers,
  updateUserRole,
  updateUserProfileAdmin,
  section,
  onSectionChange,
}: AdminPanelProps) {
  const {
    user: currentAdmin,
    categories,
    createCategory,
    updateCategory,
    deleteCategory,
    storeCollections,
    heroSlides,
    createHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    approveProduct,
    deleteProduct,
    addProduct,
    updateProduct,
    loadInteractions,
    generateAiArticle,
  } = useAuth();
  const { unreadCount, unreadAdminChatCount, sendAdminDirectMessage } = useContactMessages();

  const [internalSection, setInternalSection] = useState<AdminManagementSection>('operations');
  const activeSection = section ?? internalSection;
  const setActiveSection = (next: AdminManagementSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Sub-tabs per section
  const [opsSubTab, setOpsSubTab] = useState<
    'users' | 'sellers' | 'customers' | 'messages' | 'reviews' | 'orders' | 'coupons' | 'questions'
  >('sellers');
  const [pendingQuestionsCount, setPendingQuestionsCount] = useState(0);
  const [selectedAdminChatThreadId, setSelectedAdminChatThreadId] = useState<string | null>(null);
  const [catalogSubTab, setCatalogSubTab] = useState<
    'oversight' | 'analytics' | 'moderation' | 'catalog' | 'stock' | 'categories' | 'banners' | 'upload' | 'seo' | 'maintenance' | 'logs'
  >('moderation');
  const [oversightStoreQuery, setOversightStoreQuery] = useState('');

  // Server Audit Logs state
  const [serverLogs, setServerLogs] = useState<ServerLogEntry[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>('all');
  const [logLevelFilter, setLogLevelFilter] = useState<string>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [readinessData, setReadinessData] = useState<any | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // Seller editing & menu customization states
  const [companySearchQuery, setCompanySearchQuery] = useState('');
  const [expandedSellerUid, setExpandedSellerUid] = useState<string | null>(null);
  const [sellerNameDrafts, setSellerNameDrafts] = useState<
    Record<string, { displayName: string; displayNameEn: string }>
  >({});
  const [savingSellerNameUid, setSavingSellerNameUid] = useState<string | null>(null);
  const [sellerCategoryAccess, setSellerCategoryAccess] = useState<Record<string, ProductType[]>>({});
  const [savingMenuUid, setSavingMenuUid] = useState<string | null>(null);

  // Catalog & moderation states
  const [adminEditingProduct, setAdminEditingProduct] = useState<ProductItem | null>(null);
  const [adminDeletingProductConfirm, setAdminDeletingProductConfirm] = useState<ProductItem | null>(null);
  const [isAdminDeletingProduct, setIsAdminDeletingProduct] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'visitor' | 'seller' | 'suspended'>('all');
  const [roleUpdatingUid, setRoleUpdatingUid] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [ordersByUserId, setOrdersByUserId] = useState<Record<string, { count: number; totalAmount: number }>>({});
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [banTargetCustomer, setBanTargetCustomer] = useState<UserProfile | null>(null);
  const [banReasonDraft, setBanReasonDraft] = useState('');
  const [banSaving, setBanSaving] = useState(false);
  const [directMsgCustomer, setDirectMsgCustomer] = useState<UserProfile | null>(null);
  const [directMsgDraft, setDirectMsgDraft] = useState('');
  const [sendingDirectMsg, setSendingDirectMsg] = useState(false);

  const [productSearch, setProductSearch] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);

  // Dynamic Category CRUD states
  const [catEditorMode, setCatEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catSlug, setCatSlug] = useState('');
  const [catNameFa, setCatNameFa] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catDescFa, setCatDescFa] = useState('');
  const [catDescEn, setCatDescEn] = useState('');
  const [catBaseType, setCatBaseType] = useState<BaseProductType>('rug');
  const [catFilters, setCatFilters] = useState<CategoryFilterKey[]>(DEFAULT_CATEGORY_FILTERS);
  const [catMaterials, setCatMaterials] = useState<CategoryMaterialOption[]>([]);
  const [catHashtags, setCatHashtags] = useState<CategoryHashtagOption[]>([]);
  const [catSortOrder, setCatSortOrder] = useState<number>(10);
  const [catIsActive, setCatIsActive] = useState<boolean>(true);
  const [catPriceInquiryOnly, setCatPriceInquiryOnly] = useState<boolean>(false);
  const [catShowLastPriceOnInquiry, setCatShowLastPriceOnInquiry] = useState<boolean>(false);
  const [catUnitLabelFa, setCatUnitLabelFa] = useState<string>('تخته');
  const [catUnitLabelEn, setCatUnitLabelEn] = useState<string>('Piece');
  const [catMaxOrderQty, setCatMaxOrderQty] = useState<string>('');
  const [catHasSizeVariants, setCatHasSizeVariants] = useState<boolean>(false);
  const [catSaving, setCatSaving] = useState<boolean>(false);
  const [newMatValue, setNewMatValue] = useState('');
  const [newMatFa, setNewMatFa] = useState('');
  const [newMatEn, setNewMatEn] = useState('');
  const [newTagFa, setNewTagFa] = useState('');
  const [newTagEn, setNewTagEn] = useState('');

  // Phase 4: Stock review & expired renewable queue states
  const [stockFilter, setStockFilter] = useState<'all' | 'expired' | 'renewable' | 'permanent'>('all');
  const [stockActionId, setStockActionId] = useState<string | null>(null);
  const [adminRestockTarget, setAdminRestockTarget] = useState<ProductItem | null>(null);
  const [adminRestockPrice, setAdminRestockPrice] = useState('');
  const [adminRestockSubmitting, setAdminRestockSubmitting] = useState(false);

  // Phase 4: Dynamic Hero Slides & Per-Banner Gradient Manager states
  const [bannerEditorMode, setBannerEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerLabel, setBannerLabel] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerDescription, setBannerDescription] = useState('');
  const [bannerActionLabel, setBannerActionLabel] = useState('دیدن دسته‌بندی‌ها');
  const [bannerTargetType, setBannerTargetType] = useState<HeroSlideTargetType>('category');
  const [bannerTargetValue, setBannerTargetValue] = useState('categories');
  const [bannerImageUrl, setBannerImageUrl] = useState('preset:beige');
  const [bannerSelectedFile, setBannerSelectedFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [bannerOverlayEnabled, setBannerOverlayEnabled] = useState(true);
  const [bannerOverlayColor, setBannerOverlayColor] = useState('#1C1B18');
  const [bannerSortOrder, setBannerSortOrder] = useState<number>(1);
  const [bannerIsActive, setBannerIsActive] = useState(true);
  const [bannerSaving, setBannerSaving] = useState(false);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  // Admin Direct Upload states
  const [adminTitleFa, setAdminTitleFa] = useState('');
  const [adminPrice, setAdminPrice] = useState('');
  const [adminTitleEn, setAdminTitleEn] = useState('');
  const [adminDescFa, setAdminDescFa] = useState('');
  const [adminDescEn, setAdminDescEn] = useState('');
  const initialAdminCat = (categories[0]?.slug || 'rug') as ProductType;
  const [adminCategory, setAdminCategory] = useState<ProductType>(initialAdminCat);
  const [adminCollectionId, setAdminCollectionId] = useState<string>('');
  const [adminMaterial, setAdminMaterial] = useState(
    () => getMaterialsForCategory(initialAdminCat, categories)[0]?.value || 'carpet'
  );
  const [adminUnitLabelFa, setAdminUnitLabelFa] = useState('');
  const [adminUnitLabelEn, setAdminUnitLabelEn] = useState('');
  const [adminMaxOrderQty, setAdminMaxOrderQty] = useState('');
  const [adminSizeVariants, setAdminSizeVariants] = useState<ProductSizeVariant[]>([]);
  const [adminColor, setAdminColor] = useState('#880d1e');
  const [adminSellerId, setAdminSellerId] = useState('system-preset');
  const [adminImageUrl, setAdminImageUrl] = useState('');
  const [adminUploadedImage, setAdminUploadedImage] = useState<string | null>(null);
  const resolveAdminTagLabel = (tag: { en: string; fa: string }) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';
  const [adminSelectedTags, setAdminSelectedTags] = useState<string[]>([]);
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminSelectedFile, setAdminSelectedFile] = useState<File | null>(null);
  const adminFileInputRef = useRef<HTMLInputElement>(null);
  const [adminGlbSelectedFile, setAdminGlbSelectedFile] = useState<File | null>(null);
  const [adminGlbPreviewUrl, setAdminGlbPreviewUrl] = useState<string | null>(null);
  const adminGlbPreviewRef = useRef<string | null>(null);
  const adminGlbFileInputRef = useRef<HTMLInputElement>(null);
  const adminIsSculpture = resolveBaseType(adminCategory, categories) === 'sculpture';

  const setAdminGlbObjectUrl = (nextUrl: string | null) => {
    if (adminGlbPreviewRef.current && adminGlbPreviewRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(adminGlbPreviewRef.current);
    }
    adminGlbPreviewRef.current = nextUrl;
    setAdminGlbPreviewUrl(nextUrl);
  };

  useEffect(() => {
    if (adminIsSculpture) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [adminIsSculpture]);

  useEffect(() => {
    return () => {
      if (adminGlbPreviewRef.current && adminGlbPreviewRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(adminGlbPreviewRef.current);
      }
    };
  }, []);

  // Full Server ZIP Backup state
  const [backupExporting, setBackupExporting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPendingQuestionsCount = async () => {
      try {
        if (localAuthMode) {
          const res = await fetch('/api/local-questions/manage', { credentials: 'include' });
          if (!res.ok) return;
          const data = await res.json();
          const list = Array.isArray(data.questions) ? data.questions : [];
          if (active) {
            setPendingQuestionsCount(
              list.filter((q: ProductQuestion) => (q.moderationStatus || 'pending') === 'pending').length
            );
          }
        } else {
          const list = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
          if (active) {
            const safeList = Array.isArray(list) ? list : [];
            setPendingQuestionsCount(
              safeList.filter((q) => (q.moderationStatus || 'pending') === 'pending').length
            );
          }
        }
      } catch {
        // Non-blocking badge count fetch
      }
    };

    void loadPendingQuestionsCount();
    const onQuestionsUpdated = () => {
      void loadPendingQuestionsCount();
    };
    window.addEventListener('npv-questions-updated', onQuestionsUpdated);
    return () => {
      active = false;
      window.removeEventListener('npv-questions-updated', onQuestionsUpdated);
    };
  }, [opsSubTab]);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
    };
  }, [bannerPreviewUrl]);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.slug === adminCategory)) {
      setAdminCategory(categories[0].slug as ProductType);
    }
  }, [categories, adminCategory]);

  const adminMaterials = getMaterialsForCategory(adminCategory, categories);
  const artworkCategoryLabel = (product: ProductItem) => {
    const category = resolveCategoryDef(getEffectiveProductCategorySlug(product, categories), categories);
    return category ? (isFa ? category.nameFa : category.nameEn) : product.category;
  };
  const artworkMaterialLabel = (product: ProductItem) => {
    const material = getMaterialsForCategory(getEffectiveProductCategorySlug(product, categories), categories)
      .find((option) => option.value === product.material);
    return material ? (isFa ? material.labelFa : material.labelEn) : product.material;
  };
  const activeAdminMaterial = adminMaterials.some((m) => m.value === adminMaterial)
    ? adminMaterial
    : (adminMaterials[0]?.value || adminMaterial);
  const predefinedTags = getPredefinedTags(adminCategory, activeAdminMaterial, categories);
  const adminTagSyncKey = `${adminCategory}::${activeAdminMaterial}::${isFa}::${predefinedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastAdminTagSyncKeyRef = useRef<string>('');
  const selectedAdminSellerCollections = storeCollections
    .filter((c) => c.sellerId === adminSellerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  useEffect(() => {
    if (activeAdminMaterial !== adminMaterial) {
      setAdminMaterial(activeAdminMaterial);
    }
    if (lastAdminTagSyncKeyRef.current !== adminTagSyncKey) {
      lastAdminTagSyncKeyRef.current = adminTagSyncKey;
      setAdminSelectedTags(
        predefinedTags
          .slice(0, 4)
          .map(resolveAdminTagLabel)
          .filter(Boolean)
      );
    }
  }, [activeAdminMaterial, adminMaterial, adminTagSyncKey, predefinedTags, isFa]);

  const triggerFeedback = (msg: string, isError = false) => {
    showAppToast({
      type: isError ? 'error' : 'success',
      title: msg,
    });
  };

  const loadUsersData = async () => {
    if (!fetchUsers) return;
    setUsersLoading(true);
    try {
      const list = await fetchUsers();
      setUsersList(list);
    } catch {
      // handled silently
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    loadUsersData();
    loadInteractions();
  }, [fetchUsers, loadInteractions]);

  const loadCustomerOrders = async () => {
    setOrdersLoading(true);
    try {
      const seenOrderIds = new Set<string>();
      const statsMap: Record<string, { count: number; totalAmount: number }> = {};

      const accumulateOrder = (order: { id?: string; user_id?: string | null; total_amount?: number | string | null }) => {
        if (!order.user_id) return;
        if (order.id) {
          if (seenOrderIds.has(order.id)) return;
          seenOrderIds.add(order.id);
        }
        const uid = String(order.user_id);
        const amount = Number(order.total_amount) || 0;
        if (!statsMap[uid]) {
          statsMap[uid] = { count: 0, totalAmount: 0 };
        }
        statsMap[uid].count += 1;
        statsMap[uid].totalAmount += amount;
      };

      if (import.meta.env.VITE_LOCAL_AUTH === 'true') {
        const response = await fetch('/api/local-orders/customer-stats');
        if (!response.ok) throw new Error('دریافت آمار سفارش‌ها ناموفق بود.');
        const result = await response.json();
        for (const row of result.stats) statsMap[row.user_id] = { count: Number(row.count), totalAmount: Number(row.total_amount) };
      } else {
        const localOrders = await secureGetItem<any[]>('npv_orders', []);
        if (Array.isArray(localOrders)) {
          localOrders.forEach(accumulateOrder);
        }
      }

      setOrdersByUserId(statsMap);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'operations' && opsSubTab === 'customers') {
      loadCustomerOrders();
    }
  }, [activeSection, opsSubTab]);

  const handleCheckSecurityReadiness = async () => {
    setReadinessLoading(true);
    try {
      const res = await fetch('/api/admin/security-readiness', {
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'خطا در بررسی وضعیت امنیتی');
      setReadinessData(data);
    } catch (err: any) {
      triggerFeedback(err?.message || 'خطا در بررسی آمادگی امنیت و مهاجرت.', true);
    } finally {
      setReadinessLoading(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setBackupExporting(true);
    try {
      const res = await fetch('/api/admin/backup/export', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Server returned ${res.status}`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const filename =
        filenameMatch?.[1] || `dotvisionx-postgres-snapshot-${new Date().toISOString().slice(0, 10)}.zip`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      triggerFeedback(
        isFa
          ? 'فایل اسنپ‌شات ZIP (دیتابیس PostgreSQL + فایل‌های /media) با موفقیت دانلود شد.'
          : 'Full PostgreSQL & media ZIP snapshot downloaded successfully.'
      );
    } catch (err: any) {
      triggerFeedback(
        err?.message || (isFa ? 'خطا در تهیه بکاپ کامل سرور.' : 'Backup export failed.'),
        true
      );
    } finally {
      setBackupExporting(false);
    }
  };

  const loadServerLogsData = async () => {
    setLogsLoading(true);
    try {
      const res = await fetchServerLogs({
        category: logCategoryFilter,
        level: logLevelFilter,
        search: logSearchQuery.trim(),
        limit: 200,
      });
      setServerLogs(res.logs);
      setLogsTotal(res.total);
    } catch {
      // handled silently
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'catalog' && catalogSubTab === 'logs') {
      loadServerLogsData();
    }
  }, [activeSection, catalogSubTab, logCategoryFilter, logLevelFilter]);

  const handleSaveSellerStoreName = async (seller: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const draft = sellerNameDrafts[seller.uid] || {
      displayName: seller.displayName || '',
      displayNameEn: seller.displayNameEn || '',
    };

    if (!draft.displayName.trim()) {
      triggerFeedback(isFa ? 'نام فارسی گالری نمی‌تواند خالی باشد.' : 'Gallery name cannot be empty.', true);
      return;
    }
    if (draft.displayNameEn.trim() && !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(draft.displayNameEn.trim())) {
      triggerFeedback(
        isFa ? 'نام انگلیسی گالری باید با حروف لاتین وارد شود.' : 'English gallery name must use Latin characters.',
        true
      );
      return;
    }

    const nextFa = draft.displayName.trim();
    const nextEn = draft.displayNameEn.trim();
    setSavingSellerNameUid(seller.uid);
    try {
      await updateUserProfileAdmin(seller.uid, {
        displayName: nextFa,
        displayNameEn: nextEn,
      });
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === seller.uid ? { ...u, displayName: nextFa, displayNameEn: nextEn } : u
        )
      );
      setSellerNameDrafts((prev) => {
        const next = { ...prev };
        delete next[seller.uid];
        return next;
      });
      triggerFeedback(
        isFa
          ? `نام گالری «${nextFa}» به‌روزرسانی و روی تمام آثار این گالری اعمال شد.`
          : `Gallery name "${nextFa}" updated and propagated to artworks.`
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در ویرایش نام گالری' : 'Failed to update gallery name'), true);
    } finally {
      setSavingSellerNameUid(null);
    }
  };

  const handleSaveSellerCategories = async (seller: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const categoriesToSave = sellerCategoryAccess[seller.uid] ?? allowedProductCategories(seller, categories);
    const hasSculptureCat = categoriesToSave.some(
      (slug) => resolveBaseType(slug, categories) === 'sculpture'
    );
    const sculpturePatch: Partial<UserProfile> =
      hasSculptureCat && !seller.sculptureArEnabled
        ? { sculptureArEnabled: true, sculptureArLimit: Math.max(1, Number(seller.sculptureArLimit ?? 0) || 5) }
        : !hasSculptureCat && seller.sculptureArEnabled
        ? { sculptureArEnabled: false }
        : {};
    setSavingMenuUid(seller.uid);
    try {
      await updateUserProfileAdmin(seller.uid, {
        allowedCategories: categoriesToSave,
        ...sculpturePatch,
      });
      triggerFeedback(
        isFa
          ? `دسترسی دسته‌بندی‌های گالری «${seller.displayName || seller.email}» ذخیره شد.`
          : `Category access saved for "${seller.displayName || seller.email}".`
      );
      await loadUsersData();
      setSellerCategoryAccess((prev) => {
        const next = { ...prev };
        delete next[seller.uid];
        return next;
      });
    } catch (err: any) {
      triggerFeedback(err.message || 'Error saving store category access', true);
    } finally {
      setSavingMenuUid(null);
    }
  };

  const handleToggleAdminTag = (tag: string) => {
    setAdminSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const setAdminPreviewObjectUrl = (file: File) => {
    setAdminUploadedImage((prev) => {
      if (prev && prev.startsWith('blob:')) {
        URL.revokeObjectURL(prev);
      }
      return URL.createObjectURL(file);
    });
  };

  useEffect(() => {
    return () => {
      if (adminUploadedImage && adminUploadedImage.startsWith('blob:')) {
        URL.revokeObjectURL(adminUploadedImage);
      }
    };
  }, [adminUploadedImage]);

  const handleAdminFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdminSelectedFile(file);
    setAdminPreviewObjectUrl(file);
    triggerFeedback(isFa ? 'پیش‌نمایش تصویر ایجاد شد.' : 'Image preview created.');
  };

  const handleAdminDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setAdminSelectedFile(file);
    setAdminPreviewObjectUrl(file);
    triggerFeedback(isFa ? 'پیش‌نمایش تصویر ایجاد شد.' : 'Image preview created.');
  };

  const handleAdminGlbSelect = async (file: File | null | undefined) => {
    if (!file) return;
    if (!isValidGlbFilename(file.name)) {
      triggerFeedback(isFa ? 'فقط فایل سه‌بعدی استاندارد با پسوند .glb مجاز است.' : 'Only binary .glb files are supported.', true);
      return;
    }
    if (file.size > MAX_GLB_FILE_BYTES) {
      triggerFeedback(
        isFa
          ? `حجم فایل GLB (${formatGlbSizeMb(file.size)}) از سقف ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} مگابایت بیشتر است.`
          : `GLB file exceeds ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} MB maximum.`,
        true
      );
      return;
    }
    try {
      const headerSlice = new Uint8Array(await file.slice(0, 20).arrayBuffer());
      const view = new DataView(headerSlice.buffer);
      if (headerSlice.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
        triggerFeedback(isFa ? 'ساختار فایل با استاندارد glTF 2.0 (.glb) مطابقت ندارد.' : 'Invalid glTF 2.0 binary header.', true);
        return;
      }
      const declaredLen = view.getUint32(8, true);
      if (declaredLen < 20 || declaredLen > file.size) {
        triggerFeedback(isFa ? 'فایل GLB آسیب دیده یا بریده شده است.' : 'GLB binary appears truncated.', true);
        return;
      }
    } catch {
      triggerFeedback(isFa ? 'خطا در خواندن فایل GLB.' : 'Could not read GLB file.', true);
      return;
    }
    setAdminGlbSelectedFile(file);
    setAdminGlbObjectUrl(URL.createObjectURL(file));
    triggerFeedback(
      isFa
        ? `فایل GLB آماده ثبت شد (${formatGlbSizeMb(file.size)}).`
        : `GLB model ready (${formatGlbSizeMb(file.size)}).`
    );
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFa = adminTitleFa.trim();
    const trimmedEn = adminTitleEn.trim();
    if (!trimmedFa || !trimmedEn || (!adminImageUrl && !adminSelectedFile)) {
      triggerFeedback(isFa ? 'لطفاً عناوین فارسی و انگلیسی و تصویر را وارد کنید.' : 'Please provide titles and image.', true);
      return;
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
      triggerFeedback(isFa ? 'نام انگلیسی اثر باید با حروف لاتین وارد شود.' : 'English title must use Latin characters.', true);
      return;
    }
    if (adminIsSculpture && !adminGlbSelectedFile) {
      triggerFeedback(
        isFa ? 'برای دسته مجسمه، انتخاب فایل سه‌بعدی باینری .glb الزامی است.' : 'Please attach a .glb 3D file for sculpture artworks.',
        true
      );
      return;
    }

    const parsedMaxOrderQty =
      adminMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(adminMaxOrderQty)) && Number(adminMaxOrderQty) >= 1
        ? Number(adminMaxOrderQty)
        : undefined;
    if (parsedMaxOrderQty === undefined) {
      triggerFeedback(
        isFa ? 'سقف سفارش اختصاصی باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive integer.',
        true
      );
      return;
    }

    const cleanedAdminVariants: ProductSizeVariant[] = [];
    for (let idx = 0; idx < adminSizeVariants.length; idx++) {
      const v = adminSizeVariants[idx];
      const lbl = (v.label || '').trim();
      const wCm = Number(v.widthCm);
      const hCm = Number(v.heightCm);
      const vPrice = Number(v.price);
      if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
      if (!lbl || !Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
        triggerFeedback(
          isFa ? `مشخصات ردیف سایز ${idx + 1} را کامل وارد کنید.` : `Complete size row ${idx + 1}.`,
          true
        );
        return;
      }
      cleanedAdminVariants.push({
        id: v.id || `var-${Date.now()}-${idx}`,
        label: lbl,
        widthCm: wCm,
        heightCm: hCm,
        price: Number.isFinite(vPrice) && vPrice >= 0 ? Math.round(vPrice) : 0,
      });
    }

    const dupAdmin = findDuplicateProductInStore(products, adminSellerId, trimmedFa, trimmedEn);
    if (dupAdmin) {
      triggerFeedback(
        dupAdmin.field === 'titleFa'
          ? isFa
            ? `اثری با نام فارسی «${trimmedFa}» قبلاً در این نگارخانه ثبت شده است.`
            : `Artwork named "${trimmedFa}" already exists in this gallery.`
          : isFa
          ? `اثری با نام انگلیسی «${trimmedEn}» قبلاً در این نگارخانه ثبت شده است.`
          : `Artwork named "${trimmedEn}" already exists in this gallery.`,
        true
      );
      return;
    }

    setAdminSubmitting(true);
    let uploadedImageForRollback: string | null = null;
    let uploadedGlbForRollback: string | null = null;
    try {
      let finalUrl = adminImageUrl;
      if (adminSelectedFile) {
        finalUrl = await uploadImageToStorage(adminSelectedFile, trimmedEn || trimmedFa || 'admin-product');
        uploadedImageForRollback = finalUrl;
      }
      let adminGlbUrl: string | null = null;
      let adminGlbBytes: number | null = null;
      if (adminIsSculpture && adminGlbSelectedFile) {
        const glbRes = await uploadGlbWithDetails(adminGlbSelectedFile);
        adminGlbUrl = glbRes.url;
        adminGlbBytes = glbRes.sizeBytes;
        uploadedGlbForRollback = glbRes.url;
      }

      let sellerName = 'dotVisionX Prime';
      let sellerNameEn = 'dotVisionX Prime';
      if (adminSellerId !== 'system-preset') {
        const found = usersList.find((u) => u.uid === adminSellerId);
        if (found) {
          sellerName = found.displayName || found.email || 'Seller Account';
          sellerNameEn = found.displayNameEn || found.displayName || 'Seller';
        }
      }

      const derivedAdminPrice =
        adminPrice !== ''
          ? Number(adminPrice)
          : cleanedAdminVariants.length > 0
          ? cleanedAdminVariants[0].price
          : null;

      await addProduct({
        titleFa: trimmedFa,
        price: derivedAdminPrice,
        titleEn: trimmedEn,
        descriptionFa: adminDescFa,
        descriptionEn: adminDescEn,
        imageUrl: finalUrl,
        category: resolveBaseType(adminCategory, categories) as ProductType,
        categorySlug: adminCategory,
        collectionId: adminCollectionId || null,
        material: adminMaterial,
        color: adminColor,
        tags: adminSelectedTags,
        unitLabelFa: adminUnitLabelFa.trim() || null,
        unitLabelEn: adminUnitLabelEn.trim() || null,
        maxOrderQty: parsedMaxOrderQty,
        sizeVariants: cleanedAdminVariants,
        ...(adminGlbUrl ? { glbFileUrl: adminGlbUrl, glbFileSizeBytes: adminGlbBytes } : {}),
        sellerId: adminSellerId,
        sellerName,
        sellerNameEn,
        approved: true,
        hasNudity: false,
      });

      setAdminTitleFa('');
      setAdminPrice('');
      setAdminTitleEn('');
      setAdminDescFa('');
      setAdminDescEn('');
      setAdminCollectionId('');
      setAdminImageUrl('');
      setAdminUploadedImage(null);
      setAdminSelectedFile(null);
      setAdminGlbSelectedFile(null);
      setAdminGlbObjectUrl(null);
      setAdminSelectedTags([]);
      setAdminUnitLabelFa('');
      setAdminUnitLabelEn('');
      setAdminMaxOrderQty('');
      setAdminSizeVariants([]);
      triggerFeedback(isFa ? 'اثر با موفقیت منتشر شد.' : 'Artwork published successfully.');
    } catch (err: any) {
      if (uploadedImageForRollback) {
        deleteImageFromStorage(uploadedImageForRollback).catch(() => {});
      }
      if (uploadedGlbForRollback) {
        deleteImageFromStorage(uploadedGlbForRollback).catch(() => {});
      }
      triggerFeedback(err.message || 'Error uploading product', true);
    } finally {
      setAdminSubmitting(false);
    }
  };

  const openCreateCategoryForm = () => {
    const baseMats = getMaterialsForCategory('rug');
    const baseTags = getPredefinedTags('rug', baseMats[0]?.value || 'carpet').slice(0, 6);
    const defaultUnit = getBaseTypeDefaultUnit('rug');
    setEditingCatId(null);
    setCatSlug('');
    setCatNameFa('');
    setCatNameEn('');
    setCatDescFa('');
    setCatDescEn('');
    setCatBaseType('rug');
    setCatFilters([...DEFAULT_CATEGORY_FILTERS]);
    setCatMaterials(baseMats);
    setCatHashtags(baseTags);
    setCatSortOrder(categories.length + 1);
    setCatIsActive(true);
    setCatPriceInquiryOnly(false);
    setCatShowLastPriceOnInquiry(false);
    setCatUnitLabelFa(defaultUnit.unitFa);
    setCatUnitLabelEn(defaultUnit.unitEn);
    setCatMaxOrderQty(defaultUnit.defaultMaxQty != null ? String(defaultUnit.defaultMaxQty) : '');
    setCatHasSizeVariants(false);
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('create');
  };

  const openEditCategoryForm = (cat: CategoryDefinition) => {
    const defaultUnit = getBaseTypeDefaultUnit(cat.baseType);
    setEditingCatId(cat.id);
    setCatSlug(cat.slug);
    setCatNameFa(cat.nameFa);
    setCatNameEn(cat.nameEn);
    setCatDescFa(cat.descriptionFa || '');
    setCatDescEn(cat.descriptionEn || '');
    setCatBaseType(cat.baseType);
    setCatFilters([...(cat.filtersConfig || DEFAULT_CATEGORY_FILTERS)]);
    setCatMaterials([...(cat.materialsConfig || [])]);
    setCatHashtags([...(cat.hashtags || [])]);
    setCatSortOrder(cat.sortOrder ?? 1);
    setCatIsActive(cat.isActive);
    setCatPriceInquiryOnly(Boolean(cat.priceInquiryOnly));
    setCatShowLastPriceOnInquiry(Boolean(cat.priceInquiryOnly && cat.showLastPriceOnInquiry));
    setCatUnitLabelFa(cat.unitLabelFa || defaultUnit.unitFa);
    setCatUnitLabelEn(cat.unitLabelEn || defaultUnit.unitEn);
    setCatMaxOrderQty(cat.maxOrderQty != null ? String(cat.maxOrderQty) : '');
    setCatHasSizeVariants(Boolean(cat.hasSizeVariants));
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('edit');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSlug = (catSlug || catNameEn)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!catNameFa.trim() || !catNameEn.trim() || !cleanedSlug) {
      triggerFeedback(
        isFa ? 'عنوان فارسی، انگلیسی و شناسه URL دسته الزامی است.' : 'Persian/English names and slug are required.',
        true
      );
      return;
    }
    const parsedMaxQty =
      catMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(catMaxOrderQty)) && Number(catMaxOrderQty) >= 1
        ? Number(catMaxOrderQty)
        : undefined;
    if (parsedMaxQty === undefined) {
      triggerFeedback(
        isFa ? 'سقف تعداد سفارش باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive.',
        true
      );
      return;
    }

    setCatSaving(true);
    try {
      const unitFa = catUnitLabelFa.trim() || getBaseTypeDefaultUnit(catBaseType).unitFa;
      const unitEn = catUnitLabelEn.trim() || getBaseTypeDefaultUnit(catBaseType).unitEn;
      const showLastPrice = catPriceInquiryOnly ? catShowLastPriceOnInquiry : false;

      if (catEditorMode === 'create') {
        await createCategory({
          slug: cleanedSlug,
          nameFa: catNameFa.trim(),
          nameEn: catNameEn.trim(),
          descriptionFa: catDescFa.trim() || undefined,
          descriptionEn: catDescEn.trim() || undefined,
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials.length > 0 ? catMaterials : getMaterialsForCategory(catBaseType),
          sortOrder: Number(catSortOrder) || categories.length + 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        triggerFeedback(isFa ? `دسته «${catNameFa.trim()}» ایجاد شد.` : `Category "${catNameEn.trim()}" created.`);
      } else if (catEditorMode === 'edit' && editingCatId) {
        await updateCategory(editingCatId, {
          slug: cleanedSlug,
          nameFa: catNameFa.trim(),
          nameEn: catNameEn.trim(),
          descriptionFa: catDescFa.trim(),
          descriptionEn: catDescEn.trim(),
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials,
          sortOrder: Number(catSortOrder) || 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        triggerFeedback(isFa ? `تنظیمات دسته «${catNameFa.trim()}» ذخیره شد.` : `Category "${catNameEn.trim()}" updated.`);
      }
      setCatEditorMode('closed');
      setEditingCatId(null);
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در ذخیره دسته‌بندی' : 'Failed to save category'), true);
    } finally {
      setCatSaving(false);
    }
  };

  const handleCopy = (envVar: string) => {
    navigator.clipboard.writeText(envVar);
    setCopiedId(envVar);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRoleChange = async (targetUid: string, newRole: UserRole) => {
    if (!updateUserRole) return;
    if (newRole !== 'visitor' && newRole !== 'seller') return;
    const targetUser = usersList.find((item) => item.uid === targetUid);
    if (targetUser && targetUser.role === newRole) return;
    if (targetUser && targetUser.role === 'seller' && newRole === 'visitor') {
      const confirmed = await requestAppConfirm({
        title: isFa ? 'تغییر نقش هنرمند به کاربر عادی' : 'Demote Artist to Regular User',
        message: isFa
          ? `آیا مطمئن هستید نقش «${targetUser.displayName || targetUser.email}» از هنرمند به کاربر عادی تغییر یابد؟`
          : `Demote "${targetUser.displayName || targetUser.email}" from artist to regular visitor?`,
        confirmLabel: isFa ? 'تایید تغییر نقش' : 'Confirm Demotion',
        cancelLabel: isFa ? 'انصراف' : 'Cancel',
        isDanger: true,
        isFa,
      });
      if (!confirmed) return;
    }
    setRoleUpdatingUid(targetUid);
    try {
      await updateUserRole(targetUid, newRole);
      triggerFeedback(
        isFa
          ? newRole === 'seller'
            ? 'حساب با موفقیت به هنرمند ارتقا یافت.'
            : 'نقش کاربر به کاربر عادی تغییر یافت.'
          : 'User role updated.'
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در تغییر نقش کاربر' : 'Error changing role'), true);
    } finally {
      setRoleUpdatingUid(null);
    }
  };

  const handleUpdateSellerConfig = async (targetUid: string, updates: Partial<UserProfile>) => {
    if (!updateUserProfileAdmin) return;
    try {
      await updateUserProfileAdmin(targetUid, updates);
      triggerFeedback(isFa ? 'تنظیمات هنرمند ذخیره شد.' : 'Artist settings updated.');
      loadUsersData();
    } catch (err: any) {
      triggerFeedback(err.message || (isFa ? 'خطا در ثبت تغییرات' : 'Error updating settings'), true);
    }
  };

  const handleConfirmBanCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateUserProfileAdmin || !banTargetCustomer) return;
    setBanSaving(true);
    try {
      await updateUserProfileAdmin(banTargetCustomer.uid, {
        isSuspended: true,
        banReason: banReasonDraft.trim(),
      });
      triggerFeedback(
        isFa
          ? `حساب مجموعه‌دار «${banTargetCustomer.displayName || banTargetCustomer.email}» مسدود شد.`
          : `Collector "${banTargetCustomer.displayName || banTargetCustomer.email}" banned.`
      );
      setBanTargetCustomer(null);
      setBanReasonDraft('');
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در مسدودسازی مجموعه‌دار' : 'Failed to ban collector'), true);
    } finally {
      setBanSaving(false);
    }
  };

  const handleUnbanCustomer = async (customer: UserProfile) => {
    if (!updateUserProfileAdmin) return;
    const confirmed = await requestAppConfirm({
      title: isFa ? 'رفع مسدودیت حساب مجموعه‌دار' : 'Unban Collector Account',
      message: isFa
        ? `آیا مطمئن هستید مسدودیت حساب «${customer.displayName || customer.email}» برداشته شود؟`
        : `Restore access for "${customer.displayName || customer.email}"?`,
      confirmLabel: isFa ? 'تایید و رفع مسدودیت' : 'Unban Account',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isFa,
    });
    if (!confirmed) return;

    try {
      await updateUserProfileAdmin(customer.uid, {
        isSuspended: false,
        banReason: '',
      });
      triggerFeedback(
        isFa
          ? `مسدودیت «${customer.displayName || customer.email}» با موفقیت رفع شد.`
          : `Account "${customer.displayName || customer.email}" unbanned.`
      );
      await loadUsersData();
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در رفع مسدودیت' : 'Failed to unban customer'), true);
    }
  };

  const handleSendDirectMessageToCustomer = async (e: React.FormEvent, openThreadAfter = false) => {
    e.preventDefault();
    if (!directMsgCustomer || !directMsgDraft.trim()) return;
    setSendingDirectMsg(true);
    try {
      const targetUid = directMsgCustomer.uid;
      const ok = await sendAdminDirectMessage({
        targetUserId: targetUid,
        targetUserName: directMsgCustomer.displayName || directMsgCustomer.email,
        targetUserEmail: directMsgCustomer.email,
        text: directMsgDraft.trim(),
      });
      if (ok) {
        triggerFeedback(
          isFa
            ? `پیام مستقیم برای «${directMsgCustomer.displayName || directMsgCustomer.email}» ارسال شد.`
            : 'Direct message sent to customer.'
        );
        setDirectMsgCustomer(null);
        setDirectMsgDraft('');
        if (openThreadAfter) {
          setSelectedAdminChatThreadId(targetUid);
          setOpsSubTab('messages');
        }
      } else {
        triggerFeedback(isFa ? 'ارسال پیام انجام نشد.' : 'Failed to send direct message.', true);
      }
    } finally {
      setSendingDirectMsg(false);
    }
  };

  const getRemainingDays = (timestamp: number | undefined) => {
    if (!timestamp) return null;
    const diff = timestamp - Date.now();
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const formatDate = (timestamp: number | undefined) => {
    if (!timestamp) return isFa ? 'نامحدود (دائمی)' : 'Lifetime';
    const date = new Date(timestamp);
    return isFa ? date.toLocaleDateString('fa-IR') : date.toLocaleDateString();
  };

  const totalInteractions = interactions.length;
  const sellersList = usersList
    .filter((u) => u.role === 'seller')
    .sort((a, b) => (a.storeSortOrder ?? 1000) - (b.storeSortOrder ?? 1000));
  const customersList = usersList.filter((u) => u.role === 'visitor');
  const pendingProducts = products.filter((p) => p.approved === false);

  const outOfStockProducts = products
    .filter((p) => getEffectiveStockStatus(p) !== 'in_stock')
    .sort((a, b) => {
      const aExp = isRenewableExpired(a) ? 0 : getEffectiveStockStatus(a) === 'out_of_stock_renewable' ? 1 : 2;
      const bExp = isRenewableExpired(b) ? 0 : getEffectiveStockStatus(b) === 'out_of_stock_renewable' ? 1 : 2;
      if (aExp !== bExp) return aExp - bExp;
      return (b.outOfStockAt || b.createdAt) - (a.outOfStockAt || a.createdAt);
    });
  const expiredRenewableProducts = outOfStockProducts.filter((p) => isRenewableExpired(p));
  const filteredOutOfStockProducts = outOfStockProducts.filter((p) => {
    const status = getEffectiveStockStatus(p);
    if (stockFilter === 'expired') return isRenewableExpired(p);
    if (stockFilter === 'renewable') return status === 'out_of_stock_renewable' && !isRenewableExpired(p);
    if (stockFilter === 'permanent') return status === 'out_of_stock_permanent';
    return true;
  });

  const handleAdminExtendRenewal = async (prod: ProductItem) => {
    setStockActionId(prod.id);
    try {
      await updateProduct(prod.id, {
        stockStatus: 'out_of_stock_renewable',
        renewalDeadlineAt: Date.now() + RENEWAL_WINDOW_MS,
      });
      triggerFeedback(
        isFa
          ? `مهلت ۳۰ روزه «${prod.titleFa}» مجدداً تمدید شد.`
          : `30-day renewal window extended for "${prod.titleEn}".`
      );
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در تمدید مهلت' : 'Failed to extend renewal'), true);
    } finally {
      setStockActionId(null);
    }
  };

  const handleAdminConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminRestockTarget) return;
    const isInquiryRestock = resolveProductOrderingRules(adminRestockTarget, categories).priceInquiryOnly;
    const trimmed = adminRestockPrice.trim();
    if (!isInquiryRestock && (!trimmed || !/^\d+$/.test(trimmed))) {
      triggerFeedback(
        isFa
          ? 'برای بازگرداندن اثر به حالت موجود، ثبت قیمت عددی معتبر (تومان) الزامی است.'
          : 'A valid non-negative integer price is required to restock.',
        true
      );
      return;
    }
    let nextPrice: number | null = null;
    if (trimmed) {
      if (!/^\d+$/.test(trimmed)) {
        triggerFeedback(isFa ? 'مبلغ قیمت باید عدد صحیح باشد.' : 'Invalid price.', true);
        return;
      }
      nextPrice = Number(trimmed);
      if (!Number.isSafeInteger(nextPrice) || nextPrice < 0) {
        triggerFeedback(isFa ? 'مبلغ قیمت معتبر نیست.' : 'Invalid price.', true);
        return;
      }
    }

    setAdminRestockSubmitting(true);
    try {
      await updateProduct(adminRestockTarget.id, {
        stockStatus: 'in_stock',
        ...(nextPrice !== null ? { price: nextPrice } : isInquiryRestock ? { price: null } : {}),
      });
      triggerFeedback(
        nextPrice !== null
          ? isFa
            ? `اثر «${adminRestockTarget.titleFa}» با قیمت جدید ${nextPrice.toLocaleString('fa-IR')} تومان موجود شد.`
            : `"${adminRestockTarget.titleEn}" restocked at ${nextPrice.toLocaleString('en-US')} Tomans.`
          : isFa
          ? `اثر «${adminRestockTarget.titleFa}» در حالت استعلام قیمت موجود شد.`
          : `"${adminRestockTarget.titleEn}" restocked (Price Inquiry mode).`
      );
      setAdminRestockTarget(null);
      setAdminRestockPrice('');
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در موجود کردن اثر' : 'Failed to restock'), true);
    } finally {
      setAdminRestockSubmitting(false);
    }
  };

  const openCreateBannerForm = () => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(null);
    setBannerLabel('گالری هنر dotVisionX');
    setBannerTitle('');
    setBannerDescription('');
    setBannerActionLabel('مشاهده');
    setBannerTargetType('category');
    setBannerTargetValue('categories');
    setBannerImageUrl('preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(true);
    setBannerOverlayColor('#1C1B18');
    setBannerSortOrder(heroSlides.length + 1);
    setBannerIsActive(true);
    setBannerEditorMode('create');
  };

  const openEditBannerForm = (slide: HeroSlide) => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(slide.id);
    setBannerLabel(slide.label || '');
    setBannerTitle(slide.title);
    setBannerDescription(slide.description || '');
    setBannerActionLabel(slide.actionLabel || 'مشاهده');
    setBannerTargetType(slide.targetType || 'category');
    setBannerTargetValue(slide.targetValue || 'categories');
    setBannerImageUrl(slide.imageUrl || 'preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(slide.overlayEnabled !== false);
    setBannerOverlayColor(slide.overlayColor || '#1C1B18');
    setBannerSortOrder(slide.sortOrder ?? 1);
    setBannerIsActive(slide.isActive !== false);
    setBannerEditorMode('edit');
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setBannerSelectedFile(file);
    setBannerPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) {
      triggerFeedback(isFa ? 'عنوان بنر نمی‌تواند خالی باشد.' : 'Banner title is required.', true);
      return;
    }

    setBannerSaving(true);
    try {
      let finalImage = bannerImageUrl.trim();
      if (bannerSelectedFile) {
        const uploadRes = await uploadImageWithDetails(
          bannerSelectedFile,
          `hero-banner-${bannerSortOrder || 1}`
        );
        finalImage = uploadRes.url;
      }

      if (!finalImage || finalImage.startsWith('data:') || finalImage.startsWith('blob:')) {
        triggerFeedback(
          isFa ? 'لطفاً تصویر بنر را آپلود کنید یا از گالری پیش‌فرض انتخاب نمایید.' : 'Please select or upload a banner image.',
          true
        );
        return;
      }

      const payload = {
        label: bannerLabel.trim(),
        title: bannerTitle.trim(),
        description: bannerDescription.trim(),
        actionLabel: bannerActionLabel.trim() || 'مشاهده',
        targetType: bannerTargetType,
        targetValue:
          bannerTargetType === 'studio'
            ? 'studio'
            : bannerTargetType === 'premade-decor'
            ? 'premade-decor'
            : bannerTargetValue.trim() || 'categories',
        imageUrl: finalImage,
        overlayEnabled: bannerOverlayEnabled,
        overlayColor: bannerOverlayColor || '#1C1B18',
        sortOrder: Number(bannerSortOrder) || 1,
        isActive: bannerIsActive,
      };

      if (bannerEditorMode === 'create') {
        await createHeroSlide(payload);
        triggerFeedback(isFa ? 'اسلاید جدید بنر با موفقیت ثبت شد.' : 'Hero slide created.');
      } else if (bannerEditorMode === 'edit' && editingBannerId) {
        await updateHeroSlide(editingBannerId, payload);
        triggerFeedback(isFa ? 'اسلاید بنر بروزرسانی شد.' : 'Hero slide updated.');
      }

      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
      setBannerSelectedFile(null);
      setBannerPreviewUrl(null);
      setBannerEditorMode('closed');
      setEditingBannerId(null);
    } catch (err: any) {
      triggerFeedback(err?.message || (isFa ? 'خطا در ذخیره اسلاید بنر' : 'Failed to save hero slide'), true);
    } finally {
      setBannerSaving(false);
    }
  };

  const tagCounts: Record<string, number> = {};
  interactions.forEach((inter) => {
    (inter.tags || []).forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
  });
  const sortedTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const productVisits: Record<string, { total: number; click: number; simulate: number; favorite: number }> = {};
  interactions.forEach((inter) => {
    if (!productVisits[inter.productId]) {
      productVisits[inter.productId] = { total: 0, click: 0, simulate: 0, favorite: 0 };
    }
    productVisits[inter.productId].total++;
    if (inter.action === 'click') productVisits[inter.productId].click++;
    if (inter.action === 'simulate') productVisits[inter.productId].simulate++;
    if (inter.action === 'favorite') productVisits[inter.productId].favorite++;
  });

  const filteredUsers = usersList.filter((u) => {
    if (userRoleFilter === 'suspended' && !u.isSuspended) return false;
    if (userRoleFilter === 'visitor' && u.role !== 'visitor') return false;
    if (userRoleFilter === 'seller' && u.role !== 'seller') return false;
    const term = userSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      (u.displayName || '').toLowerCase().includes(term) ||
      (u.displayNameEn || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.phoneNumber || '').toLowerCase().includes(term) ||
      (u.location || '').toLowerCase().includes(term) ||
      (u.uid || '').toLowerCase().includes(term) ||
      (u.role || '').toLowerCase().includes(term)
    );
  });

  const filteredProducts = products.filter((p) => {
    const term = productSearch.toLowerCase();
    return (
      (p.titleFa || '').toLowerCase().includes(term) ||
      (p.titleEn || '').toLowerCase().includes(term) ||
      (p.material || '').toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term) ||
      (p.sellerName || '').toLowerCase().includes(term)
    );
  });
  const catalogPageCount = Math.max(1, Math.ceil(filteredProducts.length / 20));
  const currentCatalogPage = Math.min(catalogPage, catalogPageCount);

  return (
    <div className="space-y-5 text-[#1C1B18]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Standalone 2-Section Selector when rendered directly without parent shell */}
      {!section && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSection('operations')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'operations'
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۱: کاربران، گالری‌ها و نظارت ارتباطات' : 'Section 1: Galleries, Users & Comms Oversight'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'operations' ? 'text-white/80' : 'text-[#6E675F]'}`}>
                {isFa
                  ? 'ویرایش نام و تنظیمات گالری‌ها، نقش کاربران، چت‌ها و نظرات'
                  : 'Gallery settings & names, user roles, chat control & reviews'}
              </div>
            </div>
            <Store className="w-5 h-5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('catalog')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'catalog'
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۲: کاتالوگ، تایید محتوا و تحلیل سامانه' : 'Section 2: Catalog, Moderation & Analytics'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'catalog' ? 'text-white/80' : 'text-[#6E675F]'}`}>
                {isFa
                  ? `آمار سامانه، صف تایید (${pendingProducts.length})، مدیریت اثر و پایگاه‌داده`
                  : `KPIs, approval queue (${pendingProducts.length}), catalog & DB tools`}
              </div>
            </div>
            <Layers className="w-5 h-5 shrink-0" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 1: USERS, STORES, CHAT OVERSIGHT & REVIEWS                */}
      {/* ================================================================= */}
      {activeSection === 'operations' && (
        <div className="space-y-5">
          {/* Segmented Sub-navigation */}
          <nav
            aria-label={isFa ? 'زیربخش‌های عملیات و ارتباطات' : 'Operations sub-navigation'}
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E2DBD0] bg-white p-2"
          >
            <button
              type="button"
              onClick={() => setOpsSubTab('orders')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'orders' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <span>{isFa ? 'سفارش‌ها و مرجوعی' : 'Orders & Returns'}</span>
            </button>
            <button
              type="button"
              onClick={() => setOpsSubTab('sellers')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'sellers' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>{isFa ? `هنرمندان و گالری‌ها (${sellersList.length})` : `Partner Galleries (${sellersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('customers')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'customers' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{isFa ? `مجموعه‌داران و مخاطبان (${customersList.length})` : `Collectors (${customersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('users')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'users' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>{isFa ? `کاربران و نقش‌ها (${usersList.length})` : `Users & Roles (${usersList.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('messages')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'messages' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>
                {isFa ? 'چت‌ها، پیام‌ها و کنترل ارتباطات' : 'Chats & Routing Control'}
                {unreadCount + unreadAdminChatCount > 0 && ` (${unreadCount + unreadAdminChatCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('reviews')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'reviews' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>{isFa ? 'مدیریت و پالایش نظرات' : 'Reviews Moderation'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('coupons')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                opsSubTab === 'coupons' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <TicketPercent className="w-4 h-4" />
              <span>{isFa ? 'کدهای تخفیف و کوپن' : 'Coupons'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpsSubTab('questions')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                opsSubTab === 'questions' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE] hover:text-[#1C1B18]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>
                {isFa ? 'پرسش و پاسخ مجموعه‌داران' : 'Artwork Q&A'}
                {pendingQuestionsCount > 0 && (
                  isFa
                    ? ` (${pendingQuestionsCount.toLocaleString('fa-IR')} جدید)`
                    : ` (${pendingQuestionsCount} new)`
                )}
              </span>
            </button>
          </nav>

          {opsSubTab === 'orders' && <LocalOrdersPanel isFa={isFa} canManage />}
          {opsSubTab === 'coupons' && <CouponManagementPanel isFa={isFa} />}
          {opsSubTab === 'questions' && (
            <QuestionsManagementPanel
              isFa={isFa}
              onPendingCountChange={setPendingQuestionsCount}
              onOpenChatThread={(uid) => {
                setSelectedAdminChatThreadId(uid);
                setOpsSubTab('messages');
              }}
            />
          )}

          {/* SUB-TAB 1A: SELLERS HUB (STORE RENAMING + LIMITS + MENU CUSTOMIZATION) */}
          {opsSubTab === 'sellers' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[#9C7A54]" />
                    <span>
                      {isFa
                        ? 'مدیریت نام گالری‌ها، اشتراک، سقف آپلود و دسترسی گالری‌ها'
                        : 'Gallery Names, Memberships, Quotas & Access'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {isFa
                      ? 'ویرایش نام فارسی و انگلیسی هر گالری فقط در این بخش برای مدیر کل فعال است و خودکار روی آثار گالری اعمال می‌شود.'
                      : 'Only Admin can rename partner galleries here; changes automatically sync to their artworks.'}
                  </p>
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={isFa ? 'جستجوی نام گالری یا ایمیل...' : 'Search gallery or email...'}
                    value={companySearchQuery}
                    onChange={(e) => setCompanySearchQuery(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 py-2 text-xs text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#2B2623]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {(() => {
                  const filteredSellers = sellersList.filter((s) => {
                    const q = companySearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (s.displayName || '').toLowerCase().includes(q) ||
                      (s.displayNameEn || '').toLowerCase().includes(q) ||
                      (s.email || '').toLowerCase().includes(q)
                    );
                  });

                  if (filteredSellers.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                        {isFa ? 'هنرمندی با این مشخصات یافت نشد.' : 'No matching artists found.'}
                      </div>
                    );
                  }

                  return filteredSellers.map((sel) => {
                    const sellerProducts = products.filter((p) => p.sellerId === sel.uid);
                    const currentUploadLimit = sel.uploadLimit ?? 10;
                    const remainingDays = getRemainingDays(sel.membershipExpiresAt);
                    const isExpired = sel.membershipExpiresAt ? sel.membershipExpiresAt < Date.now() : false;
                    const isExpanded = expandedSellerUid === sel.uid;
                    const nameDraft = sellerNameDrafts[sel.uid] || {
                      displayName: sel.displayName || '',
                      displayNameEn: sel.displayNameEn || '',
                    };

                    return (
                      <div
                        key={sel.uid}
                        className={`rounded-2xl border p-4 space-y-4 transition-colors ${
                          isExpired || sel.isSuspended
                            ? 'border-[#9E3333]/30 bg-[#FAEAEA]/55'
                            : 'border-[#E2DBD0] bg-[#FAF8F4]'
                        }`}
                      >
                        {/* Header Info */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 min-w-[40px] max-w-[100px] px-2 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] text-[#9C7A54] flex items-center justify-center font-black text-sm shrink-0 overflow-hidden">
                              {sel.companyLogo &&
                              (sel.companyLogo.startsWith('http') || sel.companyLogo.startsWith('data:')) ? (
                                <img src={sel.companyLogo} alt="" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                              ) : (
                                <span>{sel.displayName ? sel.displayName.charAt(0).toUpperCase() : 'S'}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-black text-[#1C1B18]">{sel.displayName || sel.email}</span>
                                {isExpired && (
                                  <span className="text-[11px] font-bold text-[#9E3333]">
                                    · {isFa ? 'عضویت منقضی' : 'Expired'}
                                  </span>
                                )}
                                {sel.isSuspended && (
                                  <span className="text-[11px] font-bold text-[#9E3333]">
                                    · {isFa ? 'مسدود' : 'Suspended'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6E675F] font-mono mt-0.5 truncate">
                                {sel.email} · {sellerProducts.length} {isFa ? 'اثر' : 'items'}
                                {(() => {
                                  const sellerSculptures = sellerProducts.filter(
                                    (p) => resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories) === 'sculpture'
                                  );
                                  const totalGlbBytes = sellerSculptures.reduce(
                                    (sum, p) => sum + (Number(p.glbFileSizeBytes) || 0),
                                    0
                                  );
                                  if (!sel.sculptureArEnabled && sellerSculptures.length === 0) return null;
                                  return (
                                    <span className="text-[#7D5F3E] font-bold">
                                      {' · '}
                                      {isFa
                                        ? `مجسمه AR: ${sellerSculptures.length}/${sel.sculptureArLimit ?? 0} (${formatGlbSizeMb(totalGlbBytes)})`
                                        : `Sculpture AR: ${sellerSculptures.length}/${sel.sculptureArLimit ?? 0} (${formatGlbSizeMb(totalGlbBytes)})`}
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateSellerConfig(sel.uid, { isSuspended: !sel.isSuspended })}
                              className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                                sel.isSuspended
                                  ? 'border-[#E2DBD0] bg-[#EFE5D8] text-[#2F684E]'
                                  : 'border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15'
                              }`}
                            >
                              {sel.isSuspended ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                              <span>
                                {sel.isSuspended
                                  ? isFa
                                    ? 'رفع مسدودیت'
                                    : 'Unsuspend'
                                  : isFa
                                  ? 'مسدودسازی گالری'
                                  : 'Suspend'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setExpandedSellerUid(isExpanded ? null : sel.uid)}
                              className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sliders className="w-3.5 h-3.5 text-[#9C7A54]" />
                              <span>{isFa ? 'نام و دسته‌بندی گالری' : 'Gallery Name & Access'}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>

                        {/* Upload Limits, Collection Quota, Image Cap & Subscription Expiration */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#6E675F]">{isFa ? 'سقف ثبت اثر' : 'Artwork Quota'}</span>
                              <span className="font-black text-[#9C7A54] tabular-nums">
                                {sellerProducts.length} / {currentUploadLimit}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSellerConfig(sel.uid, { uploadLimit: Math.max(1, currentUploadLimit - 1) })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs font-bold hover:border-[#9C7A54] cursor-pointer tabular-nums"
                              >
                                -1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: currentUploadLimit + 1 })}
                                className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs font-bold hover:border-[#9C7A54] cursor-pointer tabular-nums"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: currentUploadLimit + 5 })}
                                className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs font-bold hover:border-[#9C7A54] cursor-pointer tabular-nums"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { uploadLimit: 10 })}
                                className="px-2.5 py-1 rounded-lg bg-[#EFEAE0] border border-[#E2DBD0] text-xs font-bold text-[#9C7A54] ms-auto cursor-pointer tabular-nums"
                              >
                                {isFa ? 'پیش‌فرض ۱۰' : 'Default 10'}
                              </button>
                            </div>
                          </div>

                          {(() => {
                            const sellerColCount = storeCollections.filter((c) => c.sellerId === sel.uid).length;
                            const currentMaxCols = sel.maxCollections ?? 5;
                            return (
                              <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-[#6E675F]">{isFa ? 'سقف ساخت کالکشن' : 'Collection Quota'}</span>
                                  <span className="font-black text-[#9C7A54] tabular-nums">
                                    {sellerColCount} / {currentMaxCols}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSellerConfig(sel.uid, { maxCollections: Math.max(1, currentMaxCols - 1) })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs font-bold hover:border-[#9C7A54] cursor-pointer tabular-nums"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSellerConfig(sel.uid, { maxCollections: currentMaxCols + 1 })}
                                    className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs font-bold hover:border-[#9C7A54] cursor-pointer tabular-nums"
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSellerConfig(sel.uid, { maxCollections: 5 })}
                                    className="px-2.5 py-1 rounded-lg bg-[#EFEAE0] border border-[#E2DBD0] text-xs font-bold text-[#9C7A54] ms-auto cursor-pointer tabular-nums"
                                  >
                                    {isFa ? 'پیش‌فرض ۵' : 'Default 5'}
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          <label className="p-3 rounded-xl bg-white border border-[#E2DBD0] block space-y-1.5">
                            <span className="text-xs font-bold text-[#6E675F] block">
                              {isFa ? 'حداکثر حجم هر تصویر (مگابایت)' : 'Max Image Size (MB)'}
                            </span>
                            <input
                              key={`${sel.uid}-${sel.maxImageSizeMb ?? 2.5}`}
                              type="number"
                              min="0.1"
                              step="0.1"
                              defaultValue={sel.maxImageSizeMb ?? 2.5}
                              className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18] tabular-nums"
                              onBlur={(event) => {
                                const value = Number(event.target.value);
                                if (Number.isFinite(value) && value > 0 && value !== (sel.maxImageSizeMb ?? 2.5)) {
                                  handleUpdateSellerConfig(sel.uid, {
                                    maxImageSizeMb: value,
                                  });
                                }
                              }}
                            />
                          </label>

                          <label className="p-3 rounded-xl bg-white border border-[#E2DBD0] block space-y-1.5">
                            <span className="text-xs font-bold text-[#6E675F] block">
                              {isFa ? 'اولویت ترتیب نمایش گالری' : 'Artist Gallery Display Order'}
                            </span>
                            <input
                              key={`${sel.uid}-sort-${sel.storeSortOrder ?? 1000}`}
                              type="number"
                              min="1"
                              step="1"
                              defaultValue={sel.storeSortOrder ?? 1000}
                              className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18] tabular-nums"
                              onBlur={(event) => {
                                const value = Math.round(Number(event.target.value));
                                if (Number.isFinite(value) && value >= 1 && value !== (sel.storeSortOrder ?? 1000)) {
                                  handleUpdateSellerConfig(sel.uid, {
                                    storeSortOrder: value,
                                  });
                                }
                              }}
                            />
                            <span className="text-[10px] text-[#6E675F] block">
                              {isFa ? 'عدد کوچک‌تر = نمایش بالاتر در صفحه اول' : 'Lower number renders first'}
                            </span>
                          </label>

                          <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#6E675F] flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-[#9C7A54]" />
                                <span>{isFa ? 'اعتبار عضویت' : 'Membership'}</span>
                              </span>
                              <span className="font-bold text-[#1C1B18] tabular-nums">
                                {sel.membershipExpiresAt
                                  ? remainingDays === 0
                                    ? isFa
                                      ? 'منقضی'
                                      : 'Expired'
                                    : `${remainingDays} ${isFa ? 'روز' : 'd'} (${formatDate(sel.membershipExpiresAt)})`
                                  : isFa
                                  ? 'دائمی'
                                  : 'Lifetime'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {[
                                { label: isFa ? '+۱ هفته' : '+1W', ms: 7 * 24 * 60 * 60 * 1000 },
                                { label: isFa ? '+۱ ماه' : '+1M', ms: 30 * 24 * 60 * 60 * 1000 },
                                { label: isFa ? '+۱ سال' : '+1Y', ms: 365 * 24 * 60 * 60 * 1000 },
                              ].map((ext) => (
                                <button
                                  key={ext.label}
                                  type="button"
                                  onClick={() => {
                                    const base = Math.max(Date.now(), sel.membershipExpiresAt || Date.now());
                                    handleUpdateSellerConfig(sel.uid, { membershipExpiresAt: base + ext.ms });
                                  }}
                                  className="px-2 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-[11px] font-bold hover:border-[#9C7A54] cursor-pointer"
                                >
                                  {ext.label}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => handleUpdateSellerConfig(sel.uid, { membershipExpiresAt: undefined })}
                                className="px-2 py-1 rounded-lg bg-[#EFEAE0] border border-[#E2DBD0] text-[11px] font-bold text-[#9C7A54] ms-auto cursor-pointer"
                              >
                                {isFa ? 'دائمی' : 'Lifetime'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Per-Seller Direct Customer Chat Toggle */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#E2DBD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <MessageSquare className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                            <div>
                              <div className="text-xs font-black text-[#1C1B18]">
                                {isFa
                                  ? 'اجازه گفتگوی مستقیم مجموعه‌دار با این هنرمند'
                                  : 'Allow Direct Collector Chat with This Artist'}
                              </div>
                              <p className="text-[11px] text-[#6E675F] mt-0.5">
                                {Boolean(sel.allowDirectChat)
                                  ? isFa
                                    ? 'فعال: مجموعه‌داران می‌توانند مستقیماً با این گالری گفتگو و استعلام ثبت کنند (با نظارت کامل ادمین).'
                                    : 'Enabled: Collectors can message this gallery directly (under Admin oversight).'
                                  : isFa
                                  ? 'غیرفعال: تمام پیام‌ها و استعلام‌های این گالری به‌صورت خودکار به پشتیبانی ادمین هدایت می‌شوند.'
                                  : 'Disabled: Inquiries and chats for this gallery route to central Admin support.'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(sel.allowDirectChat)}
                            onClick={() =>
                              handleUpdateSellerConfig(sel.uid, {
                                allowDirectChat: !Boolean(sel.allowDirectChat),
                              })
                            }
                            className={`min-h-9 px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
                              Boolean(sel.allowDirectChat)
                                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                                : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F] hover:border-[#9C7A54]'
                            }`}
                          >
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${
                                Boolean(sel.allowDirectChat) ? 'bg-[#2F684E]' : 'bg-[#8A8177]'
                              }`}
                            />
                            <span>
                              {Boolean(sel.allowDirectChat)
                                ? isFa
                                  ? 'چت مستقیم فعال'
                                  : 'Direct Chat On'
                                : isFa
                                ? 'چت مستقیم غیرفعال'
                                : 'Direct Chat Off'}
                            </span>
                          </button>
                        </div>

                        {/* Per-Artist Sculpture AR (GLB) Feature Permission & Count Quota */}
                        {(() => {
                          const sellerSculptures = sellerProducts.filter(
                            (p) => resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories) === 'sculpture'
                          );
                          const totalGlbBytes = sellerSculptures.reduce(
                            (sum, p) => sum + (Number(p.glbFileSizeBytes) || 0),
                            0
                          );
                          const currentSculptureLimit = Math.max(0, Number(sel.sculptureArLimit ?? 0));
                          const isSculptureArOn = Boolean(sel.sculptureArEnabled);

                          return (
                            <div className="p-3.5 rounded-xl bg-white border border-[#9C7A54]/35 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5">
                                <Box className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                                <div>
                                  <div className="text-xs font-black text-[#1C1B18] flex flex-wrap items-center gap-2">
                                    <span>
                                      {isFa
                                        ? 'اجازه استفاده از واقعیت افزوده مجسمه (آپلود GLB) و سقف تعداد'
                                        : 'Sculpture AR Feature Permission (.glb Upload & Quota)'}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-[#EFE5D8] text-[10px] font-bold text-[#7D5F3E] tabular-nums">
                                      {isFa
                                        ? `${sellerSculptures.length} از ${currentSculptureLimit} ثبت‌شده · مجموع ${formatGlbSizeMb(totalGlbBytes)}`
                                        : `${sellerSculptures.length}/${currentSculptureLimit} used · ${formatGlbSizeMb(totalGlbBytes)}`}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#6E675F] mt-0.5">
                                    {isSculptureArOn
                                      ? isFa
                                        ? `فعال: هنرمند می‌تواند تا ${currentSculptureLimit} مجسمه با فایل .glb در ویترین سه‌بعدی آپلود کند.`
                                        : `Enabled: Artist can upload up to ${currentSculptureLimit} .glb sculptures.`
                                      : isFa
                                      ? 'غیرفعال: گزینه مجسمه سه‌بعدی در پنل این هنرمند پنهان و مسدود است.'
                                      : 'Disabled: Sculpture 3D/AR upload is locked for this artist.'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <label className="flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 py-1 text-[11px] font-bold text-[#6E675F]">
                                  <span>{isFa ? 'سقف مجسمه:' : 'Limit:'}</span>
                                  <input
                                    key={`${sel.uid}-sc-${currentSculptureLimit}`}
                                    type="number"
                                    min="0"
                                    max="500"
                                    defaultValue={currentSculptureLimit}
                                    className="w-14 bg-white border border-[#E2DBD0] rounded-lg px-2 py-0.5 text-center text-xs font-black text-[#1C1B18] tabular-nums"
                                    onBlur={(event) => {
                                      const val = Math.max(0, Math.round(Number(event.target.value) || 0));
                                      if (val !== currentSculptureLimit) {
                                        const enabling = val > 0 && !isSculptureArOn;
                                        const nextAllowed =
                                          val > 0 && Array.isArray(sel.allowedCategories) && !sel.allowedCategories.includes('sculpture')
                                            ? [...sel.allowedCategories, 'sculpture']
                                            : sel.allowedCategories;
                                        handleUpdateSellerConfig(sel.uid, {
                                          sculptureArLimit: val,
                                          ...(enabling ? { sculptureArEnabled: true } : {}),
                                          ...(nextAllowed !== sel.allowedCategories ? { allowedCategories: nextAllowed } : {}),
                                        });
                                      }
                                    }}
                                  />
                                </label>

                                {[3, 5, 10].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => {
                                      const nextAllowed =
                                        Array.isArray(sel.allowedCategories) && !sel.allowedCategories.includes('sculpture')
                                          ? [...sel.allowedCategories, 'sculpture']
                                          : sel.allowedCategories;
                                      handleUpdateSellerConfig(sel.uid, {
                                        sculptureArEnabled: true,
                                        sculptureArLimit: preset,
                                        ...(nextAllowed !== sel.allowedCategories ? { allowedCategories: nextAllowed } : {}),
                                      });
                                    }}
                                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer tabular-nums ${
                                      isSculptureArOn && currentSculptureLimit === preset
                                        ? 'bg-[#9C7A54] text-white border-[#9C7A54]'
                                        : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0] hover:border-[#9C7A54]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}

                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isSculptureArOn}
                                  onClick={() => {
                                    const nextEnabled = !isSculptureArOn;
                                    const nextLimit = nextEnabled ? Math.max(1, currentSculptureLimit || 5) : currentSculptureLimit;
                                    const nextAllowed =
                                      nextEnabled && Array.isArray(sel.allowedCategories) && !sel.allowedCategories.includes('sculpture')
                                        ? [...sel.allowedCategories, 'sculpture']
                                        : sel.allowedCategories;
                                    handleUpdateSellerConfig(sel.uid, {
                                      sculptureArEnabled: nextEnabled,
                                      sculptureArLimit: nextLimit,
                                      ...(nextAllowed !== sel.allowedCategories ? { allowedCategories: nextAllowed } : {}),
                                    });
                                  }}
                                  className={`min-h-9 px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
                                    isSculptureArOn
                                      ? 'border-[#2B2623] bg-[#2B2623] text-white'
                                      : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F] hover:border-[#9C7A54]'
                                  }`}
                                >
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full ${
                                      isSculptureArOn ? 'bg-[#2F684E]' : 'bg-[#8A8177]'
                                    }`}
                                  />
                                  <span>
                                    {isSculptureArOn
                                      ? isFa
                                        ? 'مجوز مجسمه AR فعال'
                                        : 'Sculpture AR On'
                                      : isFa
                                      ? 'مجوز مجسمه AR غیرفعال'
                                      : 'Sculpture AR Off'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Expanded Panel: Rename Store (Admin Exclusive) + Menu Customization + Category Access */}
                        {isExpanded && (
                          <div className="pt-4 border-t border-[#E2DBD0] space-y-5">
                            {/* Admin-Only Store Rename */}
                            <div className="rounded-xl border border-[#E2DBD0] bg-white p-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-black text-[#1C1B18]">
                                  {isFa ? 'ویرایش نام گالری (انحصاری مدیر کل)' : 'Rename Gallery (Admin Only)'}
                                </h4>
                                <span className="text-[11px] text-[#6E675F]">
                                  {isFa ? 'روی آثار این گالری نیز اعمال می‌شود' : 'Syncs across gallery artworks'}
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                                <label className="space-y-1 block">
                                  <span className="text-[11px] font-bold text-[#6E675F]">
                                    {isFa ? 'نام فارسی گالری' : 'Gallery Name (FA)'}
                                  </span>
                                  <input
                                    type="text"
                                    value={nameDraft.displayName}
                                    onChange={(e) =>
                                      setSellerNameDrafts((prev) => ({
                                        ...prev,
                                        [sel.uid]: { ...nameDraft, displayName: e.target.value },
                                      }))
                                    }
                                    className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                                  />
                                </label>
                                <label className="space-y-1 block">
                                  <span className="text-[11px] font-bold text-[#6E675F]">
                                    {isFa ? 'شناسه/نام انگلیسی گالری' : 'Gallery Name (EN)'}
                                  </span>
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={nameDraft.displayNameEn}
                                    onChange={(e) =>
                                      setSellerNameDrafts((prev) => ({
                                        ...prev,
                                        [sel.uid]: { ...nameDraft, displayNameEn: e.target.value },
                                      }))
                                    }
                                    className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-mono text-[#1C1B18]"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={savingSellerNameUid === sel.uid}
                                  onClick={() => handleSaveSellerStoreName(sel)}
                                  className="min-h-9 px-4 py-2 rounded-lg bg-[#2B2623] text-white text-xs font-bold hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
                                >
                                  {savingSellerNameUid === sel.uid
                                    ? isFa
                                      ? 'در حال ثبت...'
                                      : 'Saving...'
                                    : isFa
                                    ? 'ثبت نام جدید گالری'
                                    : 'Save Gallery Name'}
                                </button>
                              </div>
                            </div>

                            {/* Allowed Categories */}
                            <div className="rounded-xl border border-[#E2DBD0] bg-white p-4 space-y-4">
                              <div className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3.5 space-y-2">
                                <p className="text-xs font-bold text-[#1C1B18]">
                                  {isFa ? 'دسته‌های مجاز برای ثبت اثر توسط این گالری:' : 'Allowed upload categories:'}
                                </p>
                                <div className="flex flex-wrap gap-4">
                                  {categories.map((cat) => {
                                    const allowed = sellerCategoryAccess[sel.uid] ?? allowedProductCategories(sel, categories);
                                    return (
                                      <label key={cat.slug} className="flex items-center gap-2 text-xs text-[#1C1B18] cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={allowed.includes(cat.slug)}
                                          onChange={(event) =>
                                            setSellerCategoryAccess((prev) => ({
                                              ...prev,
                                              [sel.uid]: event.target.checked
                                                ? [...new Set([...allowed, cat.slug])]
                                                : allowed.filter((id) => id !== cat.slug),
                                            }))
                                          }
                                        />
                                        <span>
                                          {isFa ? cat.nameFa : cat.nameEn}
                                          {!cat.isActive && ` (${isFa ? 'غیرفعال' : 'inactive'})`}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleSaveSellerCategories(sel)}
                                  disabled={savingMenuUid === sel.uid}
                                  className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                  <span>
                                    {savingMenuUid === sel.uid
                                      ? isFa
                                        ? 'در حال ذخیره...'
                                        : 'Saving...'
                                      : isFa
                                      ? 'ذخیره دسته‌های مجاز گالری'
                                      : 'Save Category Access'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {/* SUB-TAB 1B: USERS & ROLE MANAGEMENT (OVERHAULED) */}
          {opsSubTab === 'users' && (() => {
            const totalUsersCount = usersList.length;
            const regularUsersCount = usersList.filter((u) => u.role === 'visitor').length;
            const activeSellersCount = usersList.filter((u) => u.role === 'seller').length;
            const suspendedUsersCount = usersList.filter((u) => u.isSuspended).length;

            const roleBadgeInfo = (role: UserRole) => {
              if (role === 'admin') {
                return {
                  label: isFa ? 'مدیر کل' : 'Admin',
                  className: 'bg-[#1C1B18] text-white border-[#1C1B18]',
                };
              }
              if (role === 'seller') {
                return {
                  label: isFa ? 'هنرمند' : 'Artist',
                  className: 'bg-[#EAF1F8] text-[#1F4E78] border-[#1F4E78]/25',
                };
              }
              return {
                label: isFa ? 'کاربر عادی' : 'Regular User',
                className: 'bg-[#FAF8F4] text-[#6E675F] border-[#E2DBD0]',
              };
            };

            return (
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-5">
                {/* Header & Summary Strip */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#E2DBD0]">
                  <div>
                    <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-[#9C7A54]" />
                      <span>{isFa ? 'مدیریت یکپارچه کاربران و ارتقای نقش' : 'Unified Users & Role Management'}</span>
                    </h3>
                    <p className="text-xs text-[#6E675F] mt-1">
                      {isFa
                        ? 'ثبت‌نام عمومی فقط با نقش کاربر عادی انجام می‌شود؛ در این بخش می‌توانید حساب‌ها را جستجو، به هنرمند ارتقا، پیام مستقیم ارسال یا مسدود کنید.'
                        : 'Public signups always begin as regular users. Search, promote to artist, message, or suspend accounts here.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => loadUsersData()}
                    disabled={usersLoading}
                    className="min-h-10 px-3.5 py-2 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 self-start lg:self-auto cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                    <span>{isFa ? 'بروزرسانی لیست' : 'Refresh List'}</span>
                  </button>
                </div>

                {/* Compact KPI Filter Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      {
                        key: 'all',
                        label: isFa ? 'کل حساب‌ها' : 'All Users',
                        count: totalUsersCount,
                        accent: 'text-[#1C1B18]',
                      },
                      {
                        key: 'visitor',
                        label: isFa ? 'کاربران عادی' : 'Regular Users',
                        count: regularUsersCount,
                        accent: 'text-[#6E675F]',
                      },
                      {
                        key: 'seller',
                        label: isFa ? 'هنرمندان' : 'Artists',
                        count: activeSellersCount,
                        accent: 'text-[#1F4E78]',
                      },
                      {
                        key: 'suspended',
                        label: isFa ? 'مسدودشده' : 'Suspended',
                        count: suspendedUsersCount,
                        accent: 'text-[#9E3333]',
                      },
                    ] as const
                  ).map((kpi) => {
                    const active = userRoleFilter === kpi.key;
                    return (
                      <button
                        key={kpi.key}
                        type="button"
                        onClick={() => setUserRoleFilter(kpi.key)}
                        className={`rounded-xl border p-3 text-start transition-colors cursor-pointer ${
                          active
                            ? 'border-[#2B2623] bg-[#EFEAE0]'
                            : 'border-[#E2DBD0] bg-[#FAF8F4] hover:border-[#9C7A54]'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-[#6E675F]">{kpi.label}</div>
                        <div className={`mt-1 text-lg font-black tabular-nums ${kpi.accent}`}>{kpi.count}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Search & Filter Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder={
                        isFa ? 'جستجو با نام، ایمیل، موبایل یا شناسه...' : 'Search name, email, phone, or UID...'
                      }
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 py-2 text-xs text-[#1C1B18]"
                    />
                  </div>
                  <span className="text-xs font-bold text-[#6E675F] tabular-nums">
                    {isFa
                      ? `نمایش ${filteredUsers.length} از ${totalUsersCount} حساب`
                      : `Showing ${filteredUsers.length} of ${totalUsersCount}`}
                  </span>
                </div>

                {usersLoading ? (
                  <div className="py-12 text-center text-xs text-[#6E675F]">
                    {isFa ? 'در حال دریافت لیست کاربران...' : 'Loading users...'}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="py-12 rounded-xl border border-dashed border-[#E2DBD0] bg-[#FAF8F4] text-center text-xs text-[#6E675F]">
                    {isFa ? 'هیچ کاربری با فیلتر فعلی یافت نشد.' : 'No users match current filters.'}
                  </div>
                ) : (
                  <>
                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2DBD0]">
                      <table className="w-full text-xs text-start border-collapse">
                        <thead className="bg-[#F7F4EE] border-b border-[#E2DBD0] text-[#6E675F]">
                          <tr>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'کاربر' : 'User'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'اطلاعات تماس' : 'Contact'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'نقش و وضعیت' : 'Role & Status'}</th>
                            <th className="px-4 py-3 font-black text-start">{isFa ? 'تاریخ عضویت' : 'Joined'}</th>
                            <th className="px-4 py-3 font-black text-end">{isFa ? 'عملیات و تغییر نقش' : 'Actions'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2DBD0] bg-white">
                          {filteredUsers.map((u) => {
                            const isSelf = Boolean(currentAdmin && currentAdmin.uid === u.uid);
                            const isAdminUser = u.role === 'admin';
                            const badge = roleBadgeInfo(u.role);
                            const isUpdating = roleUpdatingUid === u.uid;
                            return (
                              <tr key={u.uid} className="hover:bg-[#FAF8F4] transition-colors">
                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] flex items-center justify-center text-[#9C7A54] font-black text-xs shrink-0">
                                      {u.displayName ? (
                                        u.displayName.charAt(0).toUpperCase()
                                      ) : (
                                        <User className="w-4 h-4" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-[#1C1B18] flex items-center gap-1.5">
                                        <span className="truncate max-w-[180px]">{u.displayName || u.email}</span>
                                        {isSelf && (
                                          <span className="text-[10px] font-bold text-[#9C7A54]">
                                            ({isFa ? 'شما' : 'You'})
                                          </span>
                                        )}
                                      </div>
                                      {u.displayNameEn && (
                                        <div className="text-[11px] text-[#6E675F]" dir="ltr">
                                          {u.displayNameEn}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="font-mono text-[11px] text-[#1C1B18]" dir="ltr">
                                    {u.email}
                                  </div>
                                  {u.phoneNumber && (
                                    <div className="text-[11px] text-[#6E675F] mt-0.5 tabular-nums" dir="ltr">
                                      {u.phoneNumber}
                                    </div>
                                  )}
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badge.className}`}
                                    >
                                      {badge.label}
                                    </span>
                                    {u.isSuspended ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAEAEA] border border-[#9E3333]/30 text-[11px] font-bold text-[#9E3333]">
                                        <Ban className="w-3 h-3" />
                                        {isFa ? 'مسدود' : 'Banned'}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2F684E]">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        {isFa ? 'فعال' : 'Active'}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-4 py-3 align-middle text-[11px] text-[#6E675F] tabular-nums">
                                  {u.createdAt ? formatDate(u.createdAt) : '—'}
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                    {isAdminUser || isSelf ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFEAE0] text-[#9C7A54] text-[11px] font-bold">
                                        <Shield className="w-3.5 h-3.5" />
                                        {isFa ? 'حساب مدیریتی محافظت‌شده' : 'Protected Admin'}
                                      </span>
                                    ) : (
                                      <>
                                        {u.role === 'visitor' ? (
                                          <button
                                            type="button"
                                            disabled={isUpdating}
                                            onClick={() => handleRoleChange(u.uid, 'seller')}
                                            className="min-h-8 px-3 py-1.5 rounded-lg bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                          >
                                            {isUpdating
                                              ? '...'
                                              : isFa
                                              ? 'ارتقا به هنرمند'
                                              : 'Promote to Artist'}
                                          </button>
                                        ) : (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setCompanySearchQuery(u.email || u.displayName || '');
                                                setExpandedSellerUid(u.uid);
                                                setOpsSubTab('sellers');
                                              }}
                                              className="min-h-8 px-2.5 py-1.5 rounded-lg border border-[#E2DBD0] bg-[#EFE5D8] hover:bg-[#EFE5D8] text-[#2F684E] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                            >
                                              <Store className="w-3.5 h-3.5" />
                                              <span>{isFa ? 'مدیریت گالری' : 'Gallery Settings'}</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isUpdating}
                                              onClick={() => handleRoleChange(u.uid, 'visitor')}
                                              className="min-h-8 px-2.5 py-1.5 rounded-lg border border-[#E2DBD0] bg-white hover:bg-[#F7F4EE] text-[#6E675F] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                            >
                                              {isUpdating ? '...' : isFa ? 'کاربر عادی' : 'Set Visitor'}
                                            </button>
                                          </>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDirectMsgCustomer(u);
                                            setDirectMsgDraft('');
                                          }}
                                          title={isFa ? 'ارسال پیام مستقیم' : 'Send Direct Message'}
                                          className="min-h-8 p-2 rounded-lg border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-[#9C7A54] cursor-pointer"
                                        >
                                          <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                        </button>

                                        {u.isSuspended ? (
                                          <button
                                            type="button"
                                            onClick={() => handleUnbanCustomer(u)}
                                            title={isFa ? 'رفع مسدودیت' : 'Unban'}
                                            className="min-h-8 p-2 rounded-lg border border-[#2F684E]/30 bg-[#E8F2EC] hover:bg-[#2F684E]/15 text-[#2F684E] cursor-pointer"
                                          >
                                            <Unlock className="w-3.5 h-3.5" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setBanTargetCustomer(u);
                                              setBanReasonDraft(u.banReason || '');
                                            }}
                                            title={isFa ? 'مسدودسازی حساب' : 'Ban Account'}
                                            className="min-h-8 p-2 rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] hover:bg-[#9E3333]/15 text-[#9E3333] cursor-pointer"
                                          >
                                            <Ban className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="md:hidden space-y-2.5 max-h-[60vh] overflow-y-auto">
                      {filteredUsers.map((u) => {
                        const isSelf = Boolean(currentAdmin && currentAdmin.uid === u.uid);
                        const isAdminUser = u.role === 'admin';
                        const badge = roleBadgeInfo(u.role);
                        const isUpdating = roleUpdatingUid === u.uid;
                        return (
                          <div
                            key={u.uid}
                            className="p-3.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] flex items-center justify-center text-[#9C7A54] font-black text-xs shrink-0">
                                  {u.displayName ? u.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-xs text-[#1C1B18] truncate">
                                    {u.displayName || u.email}
                                    {isSelf ? ` (${isFa ? 'شما' : 'You'})` : ''}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#6E675F] truncate" dir="ltr">
                                    {u.email}
                                  </div>
                                  {u.phoneNumber && (
                                    <div className="text-[11px] text-[#6E675F] tabular-nums" dir="ltr">
                                      {u.phoneNumber}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </div>

                            {!isAdminUser && !isSelf && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2DBD0]">
                                {u.role === 'visitor' ? (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleRoleChange(u.uid, 'seller')}
                                    className="flex-1 min-h-9 px-3 rounded-lg bg-[#2B2623] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {isUpdating ? '...' : isFa ? 'ارتقا به هنرمند' : 'Make Artist'}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCompanySearchQuery(u.email || u.displayName || '');
                                        setExpandedSellerUid(u.uid);
                                        setOpsSubTab('sellers');
                                      }}
                                      className="flex-1 min-h-9 px-2.5 rounded-lg border border-[#E2DBD0] bg-[#EFE5D8] text-[#2F684E] text-[11px] font-bold cursor-pointer"
                                    >
                                      {isFa ? 'مدیریت گالری' : 'Gallery'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleRoleChange(u.uid, 'visitor')}
                                      className="min-h-9 px-2.5 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isUpdating ? '...' : isFa ? 'کاربر عادی' : 'Visitor'}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDirectMsgCustomer(u);
                                    setDirectMsgDraft('');
                                  }}
                                  className="min-h-9 px-2.5 rounded-lg border border-[#E2DBD0] bg-white text-[#9C7A54] cursor-pointer"
                                  aria-label={isFa ? 'پیام مستقیم' : 'Direct Message'}
                                >
                                  <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                </button>
                                {u.isSuspended ? (
                                  <button
                                    type="button"
                                    onClick={() => handleUnbanCustomer(u)}
                                    className="min-h-9 px-2.5 rounded-lg border border-[#2F684E]/30 bg-[#E8F2EC] text-[#2F684E] text-[11px] font-bold cursor-pointer"
                                  >
                                    {isFa ? 'رفع مسدودیت' : 'Unban'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanTargetCustomer(u);
                                      setBanReasonDraft(u.banReason || '');
                                    }}
                                    className="min-h-9 px-2.5 rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] cursor-pointer"
                                    aria-label={isFa ? 'مسدودسازی' : 'Ban'}
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* SUB-TAB 1B-2: CUSTOMERS & BUYERS MANAGEMENT */}
          {opsSubTab === 'customers' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#9C7A54]" />
                    <span>
                      {isFa ? 'مدیریت مجموعه‌داران، مخاطبان و مسدودسازی حساب‌ها' : 'Collector Management & Account Bans'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {isFa
                      ? 'مشاهده اطلاعات تماس، آمار سفارش‌ها، ارسال پیام مستقیم و مسدودسازی یا رفع مسدودیت مجموعه‌داران.'
                      : 'View collector contact info, order totals, send direct messages, or ban/unban accounts.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-1">
                    {(
                      [
                        { id: 'all', fa: 'همه', en: 'All' },
                        { id: 'active', fa: 'فعال', en: 'Active' },
                        { id: 'banned', fa: 'مسدودشده', en: 'Banned' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setCustomerStatusFilter(st.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          customerStatusFilter === st.id
                            ? 'bg-[#2B2623] text-white'
                            : 'text-[#6E675F] hover:text-[#1C1B18]'
                        }`}
                      >
                        {isFa ? st.fa : st.en}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder={isFa ? 'جستجوی نام، ایمیل یا تلفن...' : 'Search name, email, phone...'}
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 py-2 text-xs text-[#1C1B18]"
                    />
                  </div>
                </div>
              </div>

              {(() => {
                const filteredCustomers = customersList.filter((c) => {
                  if (customerStatusFilter === 'active' && c.isSuspended) return false;
                  if (customerStatusFilter === 'banned' && !c.isSuspended) return false;
                  const q = customerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (c.displayName || '').toLowerCase().includes(q) ||
                    (c.email || '').toLowerCase().includes(q) ||
                    (c.phoneNumber || '').toLowerCase().includes(q) ||
                    (c.location || '').toLowerCase().includes(q)
                  );
                });

                if (usersLoading || ordersLoading) {
                  return (
                    <div className="py-12 text-center text-xs text-[#6E675F]">
                      {isFa ? 'در حال بارگذاری اطلاعات مجموعه‌داران و سفارش‌ها...' : 'Loading collectors and orders...'}
                    </div>
                  );
                }

                if (filteredCustomers.length === 0) {
                  return (
                    <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                      {isFa ? 'مجموعه‌داری با این مشخصات یافت نشد.' : 'No collectors matched the filter.'}
                    </div>
                  );
                }

                return (
                  <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
                    {filteredCustomers.map((customer) => {
                      const stats = ordersByUserId[customer.uid] || { count: 0, totalAmount: 0 };
                      return (
                        <div
                          key={customer.uid}
                          className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                            customer.isSuspended
                              ? 'border-[#9E3333]/30 bg-[#FAEAEA]/55'
                              : 'border-[#E2DBD0] bg-[#FAF8F4]'
                          }`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] flex items-center justify-center text-[#9C7A54] font-black text-sm shrink-0">
                                {customer.displayName ? (
                                  customer.displayName.charAt(0).toUpperCase()
                                ) : (
                                  <User className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-black text-[#1C1B18]">
                                    {customer.displayName || customer.email}
                                  </span>
                                  {customer.isSuspended ? (
                                    <span className="px-2 py-0.5 rounded-lg bg-[#FAEAEA] text-[#9E3333] text-[11px] font-bold">
                                      {isFa ? 'مسدودشده' : 'Banned'}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-lg bg-[#EFE5D8] text-[#2F684E] text-[11px] font-bold">
                                      {isFa ? 'فعال' : 'Active'}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E675F]">
                                  <span className="font-mono">{customer.email}</span>
                                  <span className="flex items-center gap-1 tabular-nums">
                                    <Phone className="w-3 h-3" />
                                    {customer.phoneNumber || (isFa ? 'تلفن ثبت نشده' : 'No phone')}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {customer.location || (isFa ? 'موقعیت ثبت نشده' : 'No location')}
                                  </span>
                                  <span className="tabular-nums">
                                    {isFa ? 'عضویت:' : 'Joined:'}{' '}
                                    {customer.createdAt
                                      ? new Date(customer.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')
                                      : '—'}
                                  </span>
                                </div>

                                {customer.isSuspended && customer.banReason && (
                                  <div className="text-[11px] font-bold text-[#9E3333] pt-0.5">
                                    {isFa ? `دلیل مسدودیت: ${customer.banReason}` : `Ban reason: ${customer.banReason}`}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <div className="px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-[11px] font-bold text-[#1C1B18] flex items-center gap-1.5 tabular-nums">
                                <ShoppingBag className="w-3.5 h-3.5 text-[#9C7A54]" />
                                <span>
                                  {stats.count} {isFa ? 'سفارش' : 'orders'}
                                </span>
                                <span className="text-[#9C7A54]">·</span>
                                <span className="text-[#9C7A54]">
                                  {stats.totalAmount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                                  {isFa ? 'تومان' : 'Tomans'}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setDirectMsgCustomer(customer);
                                  setDirectMsgDraft('');
                                }}
                                className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#9C7A54] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer"
                              >
                                <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                                <span>{isFa ? 'ارسال پیام' : 'Message'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAdminChatThreadId(customer.uid);
                                  setOpsSubTab('messages');
                                }}
                                title={isFa ? 'مشاهده ترد گفتگو در پنل چت' : 'Open thread in chats'}
                                className="min-h-9 px-2.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] hover:border-[#9C7A54] hover:text-[#1C1B18] flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>

                              {customer.isSuspended ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnbanCustomer(customer)}
                                  className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#EFE5D8] text-xs font-bold text-[#2F684E] hover:bg-[#EFE5D8] flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'رفع مسدودیت' : 'Unban'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBanTargetCustomer(customer);
                                    setBanReasonDraft('');
                                  }}
                                  className="min-h-9 px-3 py-1.5 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-xs font-bold text-[#9E3333] hover:bg-[#9E3333]/15 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'مسدودسازی' : 'Ban'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* SUB-TAB 1C: CHAT ROUTING, SILENT OVERSIGHT & SUPPORT MESSAGES */}
          {opsSubTab === 'messages' && (
            <ContactMessagesPanel
              language={isFa ? 'fa' : 'en'}
              initialThreadId={selectedAdminChatThreadId}
            />
          )}

          {/* SUB-TAB 1D: REVIEWS MODERATION */}
          {opsSubTab === 'reviews' && <ReviewManagementPanel language={isFa ? 'fa' : 'en'} />}
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: CATALOG, MODERATION, ANALYTICS & MAINTENANCE           */}
      {/* ================================================================= */}
      {activeSection === 'catalog' && (
        <div className="space-y-5">
          {/* Segmented Sub-navigation */}
          <nav
            aria-label={isFa ? 'زیربخش‌های کاتالوگ و تحلیل' : 'Catalog sub-navigation'}
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E2DBD0] bg-white p-2"
          >
            <button
              type="button"
              onClick={() => setCatalogSubTab('moderation')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'moderation' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>
                {isFa ? `صف تایید آثار (${pendingProducts.length})` : `Approvals (${pendingProducts.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('catalog')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'catalog' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{isFa ? `مدیریت کل آثار (${products.length})` : `All Artworks (${products.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('stock')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'stock'
                  ? 'bg-[#2B2623] text-white'
                  : expiredRenewableProducts.length > 0
                  ? 'bg-[#FAF1E2] text-[#A66E24] border border-[#A66E24]/30 hover:bg-[#EFE5D8]'
                  : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>
                {isFa
                  ? `ناموجود و منقضی (${outOfStockProducts.length})`
                  : `Out of Stock (${outOfStockProducts.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('categories')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'categories' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <FolderKanban className="w-4 h-4" />
              <span>{isFa ? `دسته‌بندی‌ها و فیلترها (${categories.length})` : `Categories (${categories.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('banners')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'banners' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isFa ? `بنرهای ویترین گالری (${heroSlides.length})` : `Hero Banners (${heroSlides.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('upload')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'upload' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>{isFa ? 'ثبت مستقیم اثر' : 'Direct Upload'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('analytics')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'analytics' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>{isFa ? 'آمار و تعاملات' : 'Analytics'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('oversight')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'oversight' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{isFa ? 'نظارت و گزارش‌دهی' : 'Oversight & Reports'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('maintenance')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'maintenance' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <HardDrive className="w-4 h-4" />
              <span>{isFa ? 'نگهداری پایگاه‌داده' : 'Maintenance'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('seo')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                catalogSubTab === 'seo' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{isFa ? 'سئو و محتوا' : 'SEO & Content'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogSubTab('logs')}
              className={`min-h-10 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                catalogSubTab === 'logs' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:bg-[#F7F4EE]'
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span>{isFa ? 'لاگ‌های سرور' : 'Server Logs'}</span>
            </button>
          </nav>

          {/* SUB-TAB 2A: MODERATION QUEUE */}
          {catalogSubTab === 'moderation' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DBD0]">
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'صف بررسی و تایید آثار جدید هنرمندان' : 'Pending Artwork Moderation Queue'}
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {isFa
                      ? 'آثار ثبت‌شده توسط هنرمندان پس از تایید شما در گالری عمومی نمایش داده می‌شوند.'
                      : 'Approve or reject artist uploads before public listing.'}
                  </p>
                </div>
                <span className="text-xs font-bold text-[#9C7A54] tabular-nums">
                  {isFa ? `${pendingProducts.length} مورد در صف` : `${pendingProducts.length} pending`}
                </span>
              </div>

              <div className="space-y-3">
                {pendingProducts.length > 0 ? (
                  pendingProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        prod.hasNudity ? 'border-[#9E3333]/35 bg-[#FAEAEA]/60' : 'border-[#E2DBD0] bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-[#F7F4EE] border border-[#E2DBD0] flex items-center justify-center">
                          {prod.imageUrl ? (
                            <img src={prod.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-[#8A8177]" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-[#1C1B18] flex flex-wrap items-center gap-2">
                            <span>{isFa ? prod.titleFa : prod.titleEn}</span>
                            {prod.glbFileUrl && (
                              <span
                                className="inline-flex items-center gap-1 rounded-md bg-[#EFE5D8] border border-[#9C7A54]/35 px-2 py-0.5 text-[11px] font-bold text-[#7D5F3E] tabular-nums"
                                dir="ltr"
                              >
                                <Box className="w-3.5 h-3.5" />
                                GLB{prod.glbFileSizeBytes ? ` · ${formatGlbSizeMb(prod.glbFileSizeBytes)}` : ''}
                              </span>
                            )}
                            {prod.hasNudity && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9E3333]">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>{isFa ? 'هشدار محتوای تصویر' : 'Content Flag'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6E675F]">
                            {artworkCategoryLabel(prod)} · {artworkMaterialLabel(prod)} · {isFa ? 'هنرمند:' : 'Artist:'} {prod.sellerName}
                            {prod.glbFileUrl && (
                              <span className="font-bold text-[#2F684E] ms-2 tabular-nums">
                                ·{' '}
                                {isFa
                                  ? `حجم فایل سه‌بعدی GLB: ${prod.glbFileSizeBytes ? formatGlbSizeMb(prod.glbFileSizeBytes) : 'ثبت‌شده'}`
                                  : `Uploaded GLB Size: ${prod.glbFileSizeBytes ? formatGlbSizeMb(prod.glbFileSizeBytes) : 'Attached'}`}
                              </span>
                            )}
                          </div>
                          {prod.tags?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 text-[11px] text-[#6E675F]">
                              {prod.tags.map((t) => (
                                <span key={t}>#{t}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                          className="min-h-9 p-2 rounded-xl border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                          title={isFa ? 'مشاهده صفحه اثر' : 'View Artwork Details'}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminDeletingProductConfirm(prod)}
                          className="min-h-9 px-3 py-1.5 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>{isFa ? 'رد و حذف' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await approveProduct(prod.id);
                              triggerFeedback(isFa ? 'اثر تایید و منتشر شد.' : 'Artwork approved and published.');
                            } catch (err: any) {
                              triggerFeedback(err.message || 'Error approving product', true);
                            }
                          }}
                          className="min-h-9 px-4 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{isFa ? 'تایید انتشار' : 'Approve'}</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                    {isFa ? 'در حال حاضر هیچ اثری در صف انتظار تایید نیست.' : 'No pending artworks in the moderation queue.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2B: ALL PRODUCTS CATALOG HUB */}
          {catalogSubTab === 'catalog' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-black text-[#1C1B18]">
                  {isFa ? 'فهرست جامع آثار پلتفرم' : 'Complete Platform Catalog'}
                </h3>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={isFa ? 'جستجوی عنوان، گالری یا متریال...' : 'Search artworks or gallery...'}
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setCatalogPage(1);
                    }}
                    className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 py-2 text-xs text-[#1C1B18]"
                  />
                </div>
              </div>

              {(() => {
                const uploadedSculptures = products.filter(
                  (p) => resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories) === 'sculpture' || Boolean(p.glbFileUrl)
                );
                if (uploadedSculptures.length === 0) return null;
                const totalGlbBytes = uploadedSculptures.reduce(
                  (sum, p) => sum + (Number(p.glbFileSizeBytes) || 0),
                  0
                );
                return (
                  <div className="rounded-2xl border border-[#9C7A54]/35 bg-[#FAF7F2] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-black text-[#1C1B18]">
                        <Box className="w-4 h-4 text-[#9C7A54]" />
                        <span>
                          {isFa
                            ? 'گزارش فایل‌های سه‌بعدی مجسمه‌ها (GLB) و حجم آپلودشده (مگابایت)'
                            : 'Uploaded Sculpture GLB Models & Storage Audit (MB)'}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#EFE5D8] border border-[#9C7A54]/30 text-[11px] font-black text-[#7D5F3E] tabular-nums">
                        {isFa
                          ? `${uploadedSculptures.length} مجسمه · مجموع حجم: ${formatGlbSizeMb(totalGlbBytes)}`
                          : `${uploadedSculptures.length} sculptures · Total: ${formatGlbSizeMb(totalGlbBytes)}`}
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-[#E2DBD0] bg-white">
                      <table className="w-full text-xs text-start border-collapse">
                        <thead>
                          <tr className="border-b border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F]">
                            <th className="py-2 px-3 font-bold text-start">{isFa ? 'مجسمه / اثر' : 'Sculpture'}</th>
                            <th className="py-2 px-3 font-bold text-start">{isFa ? 'هنرمند / گالری' : 'Artist'}</th>
                            <th className="py-2 px-3 font-bold text-center">{isFa ? 'وضعیت' : 'Status'}</th>
                            <th className="py-2 px-3 font-bold text-center">{isFa ? 'حجم فایل GLB (مگابایت)' : 'GLB Size (MB)'}</th>
                            <th className="py-2 px-3 font-bold text-end">{isFa ? 'اقدام' : 'Action'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2DBD0] tabular-nums">
                          {uploadedSculptures.map((sc) => (
                            <tr key={sc.id} className="hover:bg-[#FAF8F4]">
                              <td className="py-2 px-3 font-bold text-[#1C1B18]">
                                {isFa ? sc.titleFa : sc.titleEn}
                              </td>
                              <td className="py-2 px-3 text-[#6E675F]">
                                {sc.sellerName || 'dotVisionX Prime'}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    sc.approved === false
                                      ? 'bg-[#FAF1E2] text-[#A66E24]'
                                      : 'bg-[#E8F2EC] text-[#2F684E]'
                                  }`}
                                >
                                  {sc.approved === false
                                    ? isFa
                                      ? 'در انتظار تایید'
                                      : 'Pending'
                                    : isFa
                                    ? 'منتشرشده'
                                    : 'Published'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-black text-[#7D5F3E]" dir="ltr">
                                {sc.glbFileSizeBytes != null && sc.glbFileSizeBytes > 0
                                  ? formatGlbSizeMb(sc.glbFileSizeBytes)
                                  : sc.glbFileUrl
                                  ? isFa
                                    ? 'متصل (نامشخص)'
                                    : 'Linked'
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-end">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => (onOpenProduct ? onOpenProduct(sc) : onLaunch(sc.category, sc.id))}
                                    className="p-1.5 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                                    title={isFa ? 'مشاهده ۳بعدی و مشخصات' : 'Inspect 3D'}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAdminEditingProduct(sc)}
                                    className="p-1.5 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                                    title={isFa ? 'ویرایش' : 'Edit'}
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                {filteredProducts.slice((currentCatalogPage - 1) * 20, currentCatalogPage * 20).map((prod) => (
                  <div
                    key={prod.id}
                    className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center bg-[#F7F4EE] border border-[#E2DBD0]">
                        {prod.imageUrl ? (
                          <img src={prod.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#8A8177]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1C1B18] flex flex-wrap items-center gap-2">
                          <span className="truncate">{isFa ? prod.titleFa : prod.titleEn}</span>
                          {prod.glbFileUrl && (
                            <span
                              className="inline-flex items-center gap-1 rounded bg-[#EFE5D8] border border-[#9C7A54]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#7D5F3E] tabular-nums"
                              dir="ltr"
                            >
                              <Box className="w-3 h-3" />
                              GLB{prod.glbFileSizeBytes ? ` · ${formatGlbSizeMb(prod.glbFileSizeBytes)}` : ''}
                            </span>
                          )}
                          {prod.imageUrl && (prod.imageUrl.startsWith('data:') || prod.imageUrl.length > 500) && (
                            <span className="text-[10px] font-mono font-bold text-[#9E3333]">· Base64</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6E675F] mt-0.5">
                          {artworkCategoryLabel(prod)} · {artworkMaterialLabel(prod)} · {isFa ? 'هنرمند:' : 'Artist:'}{' '}
                          {prod.sellerName || 'dotVisionX Prime'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                        className="p-2 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                        title={isFa ? 'مشاهده صفحه اثر' : 'View Artwork Details'}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminEditingProduct(prod)}
                        className="p-2 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                        title={isFa ? 'ویرایش' : 'Edit'}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminDeletingProductConfirm(prod)}
                        className="p-2 rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                        title={isFa ? 'حذف' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {filteredProducts.length === 0 && (
                  <div className="py-8 text-center text-xs text-[#6E675F]">
                    {isFa ? 'اثری یافت نشد.' : 'No artworks found.'}
                  </div>
                )}
              </div>

              {catalogPageCount > 1 && (
                <div className="flex items-center justify-center gap-4 text-xs tabular-nums pt-2">
                  <button
                    type="button"
                    disabled={currentCatalogPage === 1}
                    onClick={() => setCatalogPage(currentCatalogPage - 1)}
                    className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-4 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {isFa ? 'قبلی' : 'Previous'}
                  </button>
                  <span>
                    {currentCatalogPage} / {catalogPageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentCatalogPage === catalogPageCount}
                    onClick={() => setCatalogPage(currentCatalogPage + 1)}
                    className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-4 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {isFa ? 'بعدی' : 'Next'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2B-STOCK: OUT-OF-STOCK & 30-DAY EXPIRED PRODUCTS REVIEW */}
          {catalogSubTab === 'stock' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#9C7A54]" />
                    <span>
                      {isFa
                        ? 'بررسی آثار ناموجود و منقضی‌شده (بیش از ۱ ماه)'
                        : 'Out-of-Stock & Expired Renewable Artworks'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {isFa
                      ? 'آثار ناموجود قابل تمدید پس از انقضای مهلت ۳۰ روزه و آثار ناموجود دائمی از دید مجموعه‌داران مخفی هستند و در این بخش مدیریت می‌شوند.'
                      : 'Expired 30-day renewable artworks and permanently out-of-stock items are hidden from collectors and reviewed here.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', fa: `همه (${outOfStockProducts.length})`, en: `All (${outOfStockProducts.length})` },
                      {
                        id: 'expired',
                        fa: `منقضی‌شده (${expiredRenewableProducts.length})`,
                        en: `Expired (${expiredRenewableProducts.length})`,
                      },
                      {
                        id: 'renewable',
                        fa: 'در مهلت ۳۰ روزه',
                        en: 'Within 30d Window',
                      },
                      {
                        id: 'permanent',
                        fa: 'ناموجود دائمی',
                        en: 'Permanent OOS',
                      },
                    ] as const
                  ).map((flt) => (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => setStockFilter(flt.id)}
                      className={`min-h-8 px-3 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer tabular-nums ${
                        stockFilter === flt.id
                          ? 'bg-[#2B2623] text-white border-[#2B2623]'
                          : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0] hover:border-[#9C7A54]'
                      }`}
                    >
                      {isFa ? flt.fa : flt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredOutOfStockProducts.length > 0 ? (
                  filteredOutOfStockProducts.map((prod) => {
                    const status = getEffectiveStockStatus(prod);
                    const remainingDays = getRenewalRemainingDays(prod);
                    const expired = isRenewableExpired(prod);
                    return (
                      <div
                        key={prod.id}
                        className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                          expired || status === 'out_of_stock_permanent'
                            ? 'border-[#9E3333]/30 bg-[#FAEAEA]/55'
                            : 'border-[#A66E24]/30 bg-[#FAF1E2]/60'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-[#F7F4EE] border border-[#E2DBD0] flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img src={prod.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            ) : (
                              <ImageIcon className="w-5 h-5 text-[#8A8177]" />
                            )}
                          </div>
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-[#1C1B18]">
                                {isFa ? prod.titleFa : prod.titleEn}
                              </span>
                              {status === 'out_of_stock_permanent' ? (
                                <span className="text-[11px] font-bold text-[#9E3333]">
                                  · {isFa ? 'ناموجود غیرقابل تمدید (دائمی)' : 'Permanent Out of Stock'}
                                </span>
                              ) : expired ? (
                                <span className="text-[11px] font-bold text-[#9E3333] flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>
                                    {isFa
                                      ? 'مهلت ۱ ماهه منقضی شده — مخفی از ویترین'
                                      : '30-Day Window Expired — Hidden'}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[11px] font-bold text-[#A66E24] flex items-center gap-1 tabular-nums">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>
                                    {isFa
                                      ? `ناموجود قابل تمدید · ${remainingDays ?? 30} روز باقی‌مانده`
                                      : `Renewable OOS · ${remainingDays ?? 30}d remaining`}
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-[#6E675F] flex flex-wrap items-center gap-3 tabular-nums">
                              <span>
                                {isFa ? 'گالری:' : 'Gallery:'} <strong>{prod.sellerName || 'dotVisionX Prime'}</strong>
                              </span>
                              <span>
                                {isFa ? 'دسته:' : 'Category:'} {artworkCategoryLabel(prod)}
                              </span>
                              <span>
                                {isFa ? 'آخرین قیمت:' : 'Last Price:'}{' '}
                                <strong>
                                  {prod.price != null
                                    ? `${prod.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                                    : isFa
                                    ? 'ثبت نشده'
                                    : 'Unset'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
                          {status === 'out_of_stock_renewable' && (
                            <button
                              type="button"
                              disabled={stockActionId === prod.id}
                              onClick={() => handleAdminExtendRenewal(prod)}
                              className="min-h-9 px-3 py-1.5 rounded-xl border border-[#A66E24]/35 bg-white text-[#7A4E16] hover:bg-[#FAF1E2] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{isFa ? 'تمدید +۳۰ روز' : 'Extend +30d'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setAdminRestockTarget(prod);
                              setAdminRestockPrice(prod.price != null ? String(prod.price) : '');
                            }}
                            className="min-h-9 px-3 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isFa ? 'موجود کردن + قیمت جدید' : 'Restock + New Price'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                            className="p-2 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                            title={isFa ? 'مشاهده صفحه اثر' : 'View'}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminEditingProduct(prod)}
                            className="p-2 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                            title={isFa ? 'ویرایش کامل' : 'Edit'}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminDeletingProductConfirm(prod)}
                            className="p-2 rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                            title={isFa ? 'حذف اثر' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                    {isFa
                      ? 'هیچ اثر ناموجود یا منقضی‌شده‌ای مطابق فیلتر انتخابی وجود ندارد.'
                      : 'No out-of-stock or expired artworks match this filter.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2B-2: DYNAMIC CATEGORIES, FILTERS & AR ENGINE BINDING */}
          {catalogSubTab === 'categories' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                  <div>
                    <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#9C7A54]" />
                      <span>
                        {isFa
                          ? 'مدیریت دسته‌بندی‌های مستقل، فیلترها، هشتگ‌ها و اتصال موتور AR'
                          : 'Dynamic Categories, Filters, Hashtags & AR Engine Binding'}
                      </span>
                    </h3>
                    <p className="text-xs text-[#6E675F] mt-0.5">
                      {isFa
                        ? 'هر دسته‌بندی آدرس URL اختصاصی (/dotgallery/dotvisionx/:slug)، فیلترها و هشتگ‌های مجاز خود را دارد و به یکی از ۳ موتور سه‌بعدی و AR متصل می‌شود.'
                        : 'Each category gets its own URL (/dotgallery/dotvisionx/:slug), custom filters, curated hashtags, and binds to one of the 3 3D/AR engines.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateCategoryForm}
                    className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFa ? 'ساخت دسته‌بندی جدید' : 'Create Category'}</span>
                  </button>
                </div>

                {catEditorMode !== 'closed' && (
                  <form
                    onSubmit={handleSaveCategory}
                    className="rounded-2xl border border-[#E2DBD0] bg-[#F7F4EE] p-4 sm:p-5 space-y-5"
                  >
                    <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-3">
                      <h4 className="text-xs font-black text-[#1C1B18]">
                        {catEditorMode === 'create'
                          ? isFa
                            ? 'ایجاد دسته‌بندی جدید'
                            : 'Create New Category'
                          : isFa
                          ? `ویرایش دسته‌بندی «${catNameFa}»`
                          : `Edit Category "${catNameEn}"`}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditorMode('closed');
                          setEditingCatId(null);
                        }}
                        className="p-1.5 rounded-lg text-[#6E675F] hover:bg-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'نام فارسی دسته *' : 'Persian Name *'}
                        </span>
                        <input
                          type="text"
                          required
                          value={catNameFa}
                          onChange={(e) => setCatNameFa(e.target.value)}
                          placeholder={isFa ? 'مثال: نقاشی و آثار دیواری' : 'e.g. Painting and Wall Art'}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'نام انگلیسی دسته *' : 'English Name *'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={catNameEn}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCatNameEn(val);
                            if (catEditorMode === 'create') {
                              setCatSlug(
                                val
                                  .toLowerCase()
                                  .trim()
                                  .replace(/[^a-z0-9-]+/g, '-')
                                  .replace(/^-+|-+$/g, '')
                              );
                            }
                          }}
                          placeholder="e.g. Hardwood Parquet"
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'شناسه آدرس URL (Slug) *' : 'URL Slug *'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={catSlug}
                          onChange={(e) =>
                            setCatSlug(
                              e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                            )
                          }
                          placeholder="parquet-laminate"
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-mono text-[#1C1B18]"
                        />
                        {catEditorMode === 'edit' && editingCatId && CORE_BASE_TYPES.includes(editingCatId as BaseProductType) && (
                          <span className="text-[10px] text-[#9C7A54] block leading-relaxed">
                            {isFa
                              ? 'تغییر Slug به صورت خودکار به مسیر /dotgallery/dotvisionx/... و تمام آثار این دسته منتقل می‌شود (موتور ۳بعدی محفوظ است).'
                              : 'Changing slug cascades to /dotgallery/dotvisionx/... and existing artworks automatically while preserving 3D engine.'}
                          </span>
                        )}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'ترتیب' : 'Order'}</span>
                          <input
                            type="number"
                            min="1"
                            value={catSortOrder}
                            onChange={(e) => setCatSortOrder(Number(e.target.value) || 1)}
                            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18] tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-2 pt-6 text-xs font-bold text-[#1C1B18] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={catIsActive}
                            onChange={(e) => setCatIsActive(e.target.checked)}
                          />
                          <span>{isFa ? 'فعال' : 'Active'}</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'توضیحات فارسی دسته' : 'Description (FA)'}
                        </span>
                        <input
                          type="text"
                          value={catDescFa}
                          onChange={(e) => setCatDescFa(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'توضیحات انگلیسی دسته' : 'Description (EN)'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          value={catDescEn}
                          onChange={(e) => setCatDescEn(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>
                    </div>

                    {/* AR & 3D Base Engine Selector */}
                    <div className="space-y-2">
                      <span className="text-xs font-black text-[#1C1B18] block">
                        {isFa
                          ? 'اتصال به موتور پردازش سه‌بعدی، انتخاب نهایی و AR (الزامی):'
                          : 'Bind to 3D / Final Selection / AR Engine (Required):'}
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {BASE_TYPE_LABELS.map((bt) => {
                          const selected = catBaseType === bt.id;
                          const isLockedCoreEngine =
                            catEditorMode === 'edit' &&
                            Boolean(editingCatId && CORE_BASE_TYPES.includes(editingCatId as BaseProductType));
                          return (
                            <button
                              key={bt.id}
                              type="button"
                              disabled={isLockedCoreEngine}
                              onClick={() => {
                                if (isLockedCoreEngine) return;
                                setCatBaseType(bt.id);
                                if (catEditorMode === 'create') {
                                  const defU = getBaseTypeDefaultUnit(bt.id);
                                  setCatUnitLabelFa(defU.unitFa);
                                  setCatUnitLabelEn(defU.unitEn);
                                  setCatMaxOrderQty(defU.defaultMaxQty != null ? String(defU.defaultMaxQty) : '');
                                }
                              }}
                              className={`p-3 rounded-xl border text-start transition-colors ${
                                isLockedCoreEngine ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              } ${
                                selected
                                  ? 'border-[#2B2623] bg-[#EFE5D8] text-[#1C1B18]'
                                  : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-black text-[#1C1B18]">
                                <span>{isFa ? bt.fa : bt.en}</span>
                                <span className="font-mono text-[10px] text-[#9C7A54]">{bt.id}</span>
                              </div>
                              <p className="text-[11px] text-[#6E675F] mt-1">
                                {isFa ? bt.engineFa : bt.engineEn}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Filters Config */}
                    <div className="space-y-2 rounded-xl border border-[#E2DBD0] bg-white p-3.5">
                      <span className="text-xs font-black text-[#1C1B18] block">
                        {isFa ? 'فیلترهای فعال در صفحه این دسته‌بندی:' : 'Active Artist Gallery Filters:'}
                      </span>
                      <div className="flex flex-wrap gap-3">
                        {ALL_CATEGORY_FILTERS.map((flt) => {
                          const checked = catFilters.includes(flt.key);
                          return (
                            <label
                              key={flt.key}
                              className="flex items-center gap-2 text-xs text-[#1C1B18] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setCatFilters((prev) =>
                                    e.target.checked
                                      ? [...new Set([...prev, flt.key])]
                                      : prev.filter((k) => k !== flt.key)
                                  );
                                }}
                              />
                              <span>{isFa ? flt.fa : flt.en}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pricing Inquiry Layer + Category Units & Max Qty Config */}
                    <div className="rounded-xl border border-[#E2DBD0] bg-white p-4 space-y-4">
                      <div className="space-y-2.5">
                        <span className="text-xs font-black text-[#1C1B18] block">
                          {isFa
                            ? 'لایه قیمت‌گذاری و استعلام قیمت دسته:'
                            : 'Category Pricing & Inquiry Mode:'}
                        </span>
                        <label className="flex items-start gap-2.5 text-xs text-[#1C1B18] cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={catPriceInquiryOnly}
                            onChange={(e) => {
                              setCatPriceInquiryOnly(e.target.checked);
                              if (!e.target.checked) setCatShowLastPriceOnInquiry(false);
                            }}
                          />
                          <span>
                            <strong className="block">
                              {isFa
                                ? 'فعال‌سازی دکمه استعلام قیمت (تبدیل قیمت همه آثار این دسته به استعلام)'
                                : 'Convert all artwork prices in this category to "Price Inquiry" CTA'}
                            </strong>
                            <span className="text-[11px] text-[#6E675F]">
                              {isFa
                                ? 'امکان خرید آنلاین غیرفعال می‌شود و درخواست مجموعه‌دار به چت مستقیم هنرمند (در صورت داشتن مجوز) یا پنل مدیر کل ارسال خواهد شد.'
                                : 'Disables direct cart checkout and routes collector requests to Artist chat (if permitted) or Admin.'}
                            </span>
                          </span>
                        </label>

                        {catPriceInquiryOnly && (
                          <label className="ms-6 flex items-start gap-2.5 rounded-xl border border-[#A66E24]/30 bg-[#FAF1E2]/70 p-3 text-xs text-[#7A4E16] cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={catShowLastPriceOnInquiry}
                              onChange={(e) => setCatShowLastPriceOnInquiry(e.target.checked)}
                            />
                            <span>
                              <strong className="block">
                                {isFa
                                  ? 'نمایش آخرین قیمت ثبت‌شده در کنار پیام استعلام'
                                  : 'Show last recorded price alongside inquiry notice'}
                              </strong>
                              <span className="text-[11px] text-[#A66E24]">
                                {isFa
                                  ? 'به مجموعه‌دار نمایش داده می‌شود که آخرین قیمت ثبت‌شده چقدر بوده و برای دریافت قیمت روز روی دکمه استعلام کلیک کند.'
                                  : 'Displays a notice showing the previously recorded price before asking user to click inquiry.'}
                              </span>
                            </span>
                          </label>
                        )}
                      </div>

                      <div className="border-t border-[#E2DBD0] pt-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#1C1B18]">
                            {isFa ? 'واحد شمارش اثر و سقف تعداد سفارش:' : 'Ordering Unit & Quantity Cap:'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('1')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === '1'
                                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                  : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0]'
                              }`}
                            >
                              {isFa ? 'تک‌عددی (سقف ۱)' : 'Unique (Max 1)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('2')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === '2'
                                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                  : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0]'
                              }`}
                            >
                              {isFa ? 'جفتی (سقف ۲)' : 'Pair (Max 2)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatMaxOrderQty('')}
                              className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                                catMaxOrderQty === ''
                                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                  : 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0]'
                              }`}
                            >
                              {isFa ? 'نامحدود' : 'Unlimited'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa ? 'واحد شمارش فارسی (مثلاً تخته، رول، مترمربع)' : 'Persian Unit Label'}
                            </span>
                            <input
                              type="text"
                              value={catUnitLabelFa}
                              onChange={(e) => setCatUnitLabelFa(e.target.value)}
                              placeholder="تخته / رول / متر مربع"
                              className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa ? 'واحد انگلیسی' : 'English Unit Label'}
                            </span>
                            <input
                              type="text"
                              dir="ltr"
                              value={catUnitLabelEn}
                              onChange={(e) => setCatUnitLabelEn(e.target.value)}
                              placeholder="Piece / Roll / Sq.m"
                              className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa ? 'سقف مجاز در هر سفارش (خالی = نامحدود)' : 'Max Order Qty (empty = unlimited)'}
                            </span>
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              value={catMaxOrderQty}
                              onChange={(e) => setCatMaxOrderQty(e.target.value)}
                              placeholder={isFa ? 'مثلاً ۱ برای دستباف یا خالی' : 'Unlimited'}
                              className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18] tabular-nums"
                            />
                          </label>
                        </div>

                        <div className="border-t border-[#E2DBD0] pt-3">
                          <label className="flex items-start gap-2.5 text-xs text-[#1C1B18] cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={catHasSizeVariants}
                              onChange={(e) => setCatHasSizeVariants(e.target.checked)}
                            />
                            <span>
                              <strong className="block">
                                {isFa
                                  ? 'آیا این اثر ممکن است اندازه‌های متفاوت و قیمت متفاوت داشته باشد؟'
                                  : 'Can artworks in this category have multiple sizes with different prices?'}
                              </strong>
                              <span className="text-[11px] text-[#6E675F]">
                                {isFa
                                  ? 'با فعال شدن این گزینه، هنرمندان و مدیر کل می‌توانند هنگام ثبت یا ویرایش اثر، اندازه‌ها و قیمت‌های مختلف تعریف کنند.'
                                  : 'Enables dynamic multi-size and multi-price variant rows in artwork create/edit forms.'}
                              </span>
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Materials & Hashtags Config */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Materials */}
                      <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-3">
                        <span className="text-xs font-black text-[#1C1B18] block">
                          {isFa ? 'متریال‌های مجاز این دسته:' : 'Category Materials:'}
                        </span>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {catMaterials.map((mat, idx) => (
                            <div
                              key={`${mat.value}-${idx}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-xs"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-bold text-[#1C1B18]">{mat.labelFa}</span>
                                <span className="text-[#6E675F] mx-1">/</span>
                                <span className="text-[#6E675F]">{mat.labelEn}</span>
                                <span className="text-[10px] font-mono text-[#8A8177] ms-2">({mat.value})</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setCatMaterials((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-[#9E3333] hover:bg-[#FAEAEA] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="key (e.g. wool)"
                            value={newMatValue}
                            onChange={(e) => setNewMatValue(e.target.value)}
                            className="min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder={isFa ? 'عنوان فارسی' : 'Label FA'}
                            value={newMatFa}
                            onChange={(e) => setNewMatFa(e.target.value)}
                            className="min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-[11px]"
                          />
                          <div className="flex gap-1">
                            <input
                              type="text"
                              dir="ltr"
                              placeholder="Label EN"
                              value={newMatEn}
                              onChange={(e) => setNewMatEn(e.target.value)}
                              className="min-h-8 w-full rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const val = newMatValue.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
                                if (!val || !newMatFa.trim()) return;
                                setCatMaterials((prev) => [
                                  ...prev.filter((m) => m.value !== val),
                                  { value: val, labelFa: newMatFa.trim(), labelEn: newMatEn.trim() || val },
                                ]);
                                setNewMatValue('');
                                setNewMatFa('');
                                setNewMatEn('');
                              }}
                              className="px-2.5 rounded-lg bg-[#2B2623] text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Hashtags */}
                      <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-3">
                        <span className="text-xs font-black text-[#1C1B18] block">
                          {isFa ? 'هشتگ‌های انحصاری دسته (انتخاب‌شده توسط ادمین):' : 'Curated Category Hashtags:'}
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {catHashtags.map((tag, idx) => (
                            <span
                              key={`${tag.fa}-${tag.en}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFEAE0] border border-[#E2DBD0] text-xs font-bold text-[#1C1B18]"
                            >
                              <span>#{isFa ? tag.fa : tag.en}</span>
                              <button
                                type="button"
                                onClick={() => setCatHashtags((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-[#9E3333] hover:text-[#7E2626] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder={isFa ? 'هشتگ فارسی (بدون #)' : 'Tag FA'}
                            value={newTagFa}
                            onChange={(e) => setNewTagFa(e.target.value)}
                            className="flex-1 min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px]"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            placeholder="Tag EN"
                            value={newTagEn}
                            onChange={(e) => setNewTagEn(e.target.value)}
                            className="flex-1 min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const fa = newTagFa.trim().replace(/^#/, '');
                              const en = newTagEn.trim().replace(/^#/, '');
                              if (!fa && !en) return;
                              setCatHashtags((prev) => [...prev, { fa: fa || en, en: en || fa }]);
                              setNewTagFa('');
                              setNewTagEn('');
                            }}
                            className="px-3 min-h-8 rounded-lg bg-[#2B2623] text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            {isFa ? 'افزودن' : 'Add'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2DBD0]">
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditorMode('closed');
                          setEditingCatId(null);
                        }}
                        className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={catSaving}
                        className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {catSaving
                            ? isFa
                              ? 'در حال ذخیره...'
                              : 'Saving...'
                            : isFa
                            ? 'ذخیره دسته‌بندی'
                            : 'Save Category'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Categories List */}
                <div className="space-y-2.5">
                  {categories.map((cat) => {
                    const isCore = CORE_BASE_TYPES.includes(cat.id as BaseProductType);
                    const baseInfo = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType);
                    const prodCount = products.filter(
                      (p) => getEffectiveProductCategorySlug(p, categories) === cat.slug
                    ).length;
                    return (
                      <div
                        key={cat.id}
                        className="p-4 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-black text-[#1C1B18]">{isFa ? cat.nameFa : cat.nameEn}</span>
                            <span className="font-mono text-[11px] text-[#6E675F]" dir="ltr">
                              /dotgallery/dotvisionx/{cat.slug}
                            </span>
                            {!cat.isActive && (
                              <span className="text-[11px] font-bold text-[#A66E24]">
                                · {isFa ? 'غیرفعال' : 'Inactive'}
                              </span>
                            )}
                            {isCore && (
                              <span className="text-[11px] font-bold text-[#9C7A54]">
                                · {isFa ? 'هسته سیستم' : 'Core Engine'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6E675F] flex flex-wrap items-center gap-3 tabular-nums">
                            <span>
                              {isFa ? 'موتور AR:' : 'Engine:'} <strong>{isFa ? baseInfo?.fa : baseInfo?.en}</strong>
                            </span>
                            <span>
                              {isFa ? 'آثار:' : 'Artworks:'} <strong>{prodCount}</strong>
                            </span>
                            <span>
                              {isFa ? 'فیلترها:' : 'Filters:'} <strong>{cat.filtersConfig?.length || 0}</strong>
                            </span>
                            <span>
                              {isFa ? 'هشتگ‌ها:' : 'Tags:'} <strong>{cat.hashtags?.length || 0}</strong>
                            </span>
                            <span>
                              {isFa ? 'واحد:' : 'Unit:'} <strong>{cat.unitLabelFa || getBaseTypeDefaultUnit(cat.baseType).unitFa}</strong>
                            </span>
                            {cat.maxOrderQty != null && (
                              <span className="rounded bg-[#EFEAE0] px-1.5 py-0.5 font-bold text-[#9C7A54]">
                                {isFa ? `سقف ${cat.maxOrderQty}` : `Max ${cat.maxOrderQty}`}
                              </span>
                            )}
                            {cat.hasSizeVariants && (
                              <span className="rounded bg-[#EAF1F8] border border-[#1F4E78]/25 px-1.5 py-0.5 font-bold text-[#1F4E78]">
                                {isFa ? 'تنوع سایز/قیمت' : 'Size Variants'}
                              </span>
                            )}
                            {cat.priceInquiryOnly && (
                              <span className="rounded bg-[#FAF1E2] px-1.5 py-0.5 font-bold text-[#A66E24]">
                                {isFa
                                  ? cat.showLastPriceOnInquiry
                                    ? 'استعلام قیمت (+آخرین قیمت)'
                                    : 'فقط استعلام قیمت'
                                  : 'Price Inquiry'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateCategory(cat.id, { isActive: !cat.isActive });
                                triggerFeedback(
                                  isFa
                                    ? `دسته «${cat.nameFa}» ${cat.isActive ? 'غیرفعال' : 'فعال'} شد.`
                                    : `Category ${cat.isActive ? 'disabled' : 'enabled'}.`
                                );
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error updating status', true);
                              }
                            }}
                            className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              cat.isActive
                                ? 'border-[#E2DBD0] bg-[#EFE5D8] text-[#2F684E]'
                                : 'border-[#E2DBD0] bg-white text-[#6E675F]'
                            }`}
                          >
                            {cat.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Inactive'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditCategoryForm(cat)}
                            className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{isFa ? 'ویرایش و فیلترها' : 'Edit'}</span>
                          </button>

                          {!isCore && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (prodCount > 0) {
                                  triggerFeedback(
                                    isFa
                                      ? `این دسته دارای ${prodCount} اثر است؛ ابتدا آثار را به دسته دیگری منتقل کنید.`
                                      : `Category has ${prodCount} artworks; reassign them first.`,
                                    true
                                  );
                                  return;
                                }
                                const ok = await requestAppConfirm({
                                  title: isFa ? 'حذف دسته‌بندی' : 'Delete Category',
                                  message: isFa
                                    ? `آیا از حذف دسته‌بندی «${cat.nameFa}» اطمینان دارید؟`
                                    : `Delete category "${cat.nameEn}"?`,
                                  confirmLabel: isFa ? 'حذف' : 'Delete',
                                  cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                  isDanger: true,
                                  isFa,
                                });
                                if (!ok) return;
                                try {
                                  await deleteCategory(cat.id);
                                  triggerFeedback(isFa ? 'دسته‌بندی حذف شد.' : 'Category deleted.');
                                } catch (err: any) {
                                  triggerFeedback(err?.message || 'Failed to delete category', true);
                                }
                              }}
                              className="min-h-9 p-2 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                              title={isFa ? 'حذف دسته' : 'Delete Category'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2B-3: DYNAMIC HERO SLIDER & PER-BANNER GRADIENT MANAGER */}
          {catalogSubTab === 'banners' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                  <div>
                    <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#9C7A54]" />
                      <span>
                        {isFa
                          ? 'مدیریت اسلایدر ویترین گالری و گرادیانت بنرها (DecorHero)'
                          : 'Dynamic Gallery Hero Slider & Gradient Manager'}
                      </span>
                    </h3>
                    <p className="text-xs text-[#6E675F] mt-0.5">
                      {isFa
                        ? 'اسلایدهای بنر صفحه دکور، لینک مقصد، آپلود مستقیم تصویر و روشن/خاموش یا رنگ گرادیانت هر بنر را مدیریت کنید.'
                        : 'Manage hero slides, target destinations, local images, and per-banner gradient overlays.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openCreateBannerForm}
                    className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFa ? 'افزودن اسلاید جدید' : 'Add New Slide'}</span>
                  </button>
                </div>

                {bannerEditorMode !== 'closed' && (
                  <form
                    onSubmit={handleSaveBanner}
                    className="rounded-2xl border border-[#E2DBD0] bg-[#F7F4EE] p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[#E2DBD0]">
                      <h4 className="text-xs font-black text-[#1C1B18]">
                        {bannerEditorMode === 'create'
                          ? isFa
                            ? 'ایجاد اسلاید بنر جدید'
                            : 'Create New Hero Slide'
                          : isFa
                          ? `ویرایش اسلاید: ${bannerTitle}`
                          : `Edit Slide: ${bannerTitle}`}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerEditorMode('closed');
                          setEditingBannerId(null);
                        }}
                        className="p-1.5 rounded-lg text-[#6E675F] hover:bg-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Live Hero Preview */}
                    <div className="relative isolate min-h-[210px] overflow-hidden rounded-2xl bg-[#1C1B18] border border-[#E2DBD0]">
                      <img
                        src={bannerPreviewUrl || resolveHeroSlideImage(bannerImageUrl)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      {bannerOverlayEnabled && (
                        <div
                          className="absolute inset-0"
                          style={{ background: buildHeroGradientOverlay(bannerOverlayColor) }}
                        />
                      )}
                      <div className="relative flex min-h-[210px] flex-col justify-center px-6 py-6 text-white">
                        <div className="max-w-lg space-y-2">
                          {bannerLabel && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold backdrop-blur">
                              <Sparkles className="w-3 h-3" />
                              <span>{bannerLabel}</span>
                            </span>
                          )}
                          <div className="text-xl font-black leading-snug">
                            {bannerTitle || (isFa ? 'عنوان پیش‌نمایش بنر' : 'Banner Title Preview')}
                          </div>
                          {bannerDescription && (
                            <p className="text-xs text-white/85 leading-relaxed">{bannerDescription}</p>
                          )}
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold text-[#1C1B18]">
                            {bannerActionLabel || 'مشاهده'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'برچسب بالای بنر (اختیاری)' : 'Badge Label'}
                        </span>
                        <input
                          type="text"
                          value={bannerLabel}
                          onChange={(e) => setBannerLabel(e.target.value)}
                          placeholder={isFa ? 'مثلاً: گالری هنر dotVisionX' : 'e.g. Featured Collection'}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'عنوان اصلی بنر *' : 'Slide Title *'}
                        </span>
                        <input
                          type="text"
                          required
                          value={bannerTitle}
                          onChange={(e) => setBannerTitle(e.target.value)}
                          placeholder={isFa ? 'دنیایی از طرح‌ها، برای فضای زندگی شما' : 'Banner headline'}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'توضیح زیر عنوان (اختیاری)' : 'Description'}
                      </span>
                      <textarea
                        rows={2}
                        value={bannerDescription}
                        onChange={(e) => setBannerDescription(e.target.value)}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-xs text-[#1C1B18] resize-none"
                      />
                    </label>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'متن دکمه CTA *' : 'Action Button Label'}
                        </span>
                        <input
                          type="text"
                          required
                          value={bannerActionLabel}
                          onChange={(e) => setBannerActionLabel(e.target.value)}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                        />
                      </label>

                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'نوع مقصد دکمه' : 'Destination Type'}
                        </span>
                        <select
                          value={bannerTargetType}
                          onChange={(e) => {
                            const nextType = e.target.value as HeroSlideTargetType;
                            setBannerTargetType(nextType);
                            if (nextType === 'studio') setBannerTargetValue('studio');
                            else if (nextType === 'premade-decor') setBannerTargetValue('premade-decor');
                            else if (nextType === 'category') setBannerTargetValue('categories');
                            else setBannerTargetValue('/dotgallery/dotvisionx');
                          }}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18]"
                        >
                          <option value="category">{isFa ? 'دسته‌بندی / ویترین آثار' : 'Category / Catalog'}</option>
                          <option value="premade-decor">{isFa ? 'نمایش آثار در دکور آماده' : 'Artwork in a Room'}</option>
                          <option value="studio">{isFa ? 'آتلیه انتخاب نهایی 3D / AR' : '3D / AR Studio'}</option>
                          <option value="url">{isFa ? 'مسیر یا لینک دلخواه' : 'Custom URL / Path'}</option>
                        </select>
                      </label>

                      {bannerTargetType === 'category' ? (
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#6E675F]">
                            {isFa ? 'مقصد دسته‌بندی' : 'Target Category'}
                          </span>
                          <select
                            value={bannerTargetValue}
                            onChange={(e) => setBannerTargetValue(e.target.value)}
                            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18]"
                          >
                            <option value="categories">
                              {isFa ? 'بخش کل دسته‌بندی‌ها (#categories)' : 'All Categories Section'}
                            </option>
                            {categories.map((cat) => (
                              <option key={cat.slug} value={cat.slug}>
                                {isFa ? cat.nameFa : cat.nameEn}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#6E675F]">
                            {isFa ? 'مقدار مسیر مقصد' : 'Target Value'}
                          </span>
                          <input
                            type="text"
                            dir="ltr"
                            disabled={bannerTargetType === 'studio' || bannerTargetType === 'premade-decor'}
                            value={bannerTargetValue}
                            onChange={(e) => setBannerTargetValue(e.target.value)}
                            placeholder="/dotgallery/dotvisionx/rug"
                            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] disabled:opacity-60"
                          />
                        </label>
                      )}

                      <div className="grid grid-cols-2 gap-2 items-end">
                        <label className="space-y-1 block">
                          <span className="text-xs font-bold text-[#6E675F]">
                            {isFa ? 'ترتیب' : 'Order'}
                          </span>
                          <input
                            type="number"
                            value={bannerSortOrder}
                            onChange={(e) => setBannerSortOrder(Number(e.target.value))}
                            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] tabular-nums"
                          />
                        </label>

                        <label className="flex items-center gap-2 min-h-10 px-3 rounded-xl border border-[#E2DBD0] bg-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bannerIsActive}
                            onChange={(e) => setBannerIsActive(e.target.checked)}
                          />
                          <span className="text-xs font-bold text-[#1C1B18]">{isFa ? 'فعال' : 'Active'}</span>
                        </label>
                      </div>
                    </div>

                    {/* Gradient & Image Controls */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Per-Banner Gradient Control */}
                      <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#1C1B18]">
                            {isFa ? 'تنظیم گرادیانت رنگی روی تصویر این بنر' : 'Per-Banner Gradient Overlay'}
                          </span>
                          <label className="flex items-center gap-2 text-xs font-bold text-[#9C7A54] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bannerOverlayEnabled}
                              onChange={(e) => setBannerOverlayEnabled(e.target.checked)}
                            />
                            <span>{bannerOverlayEnabled ? (isFa ? 'گرادیانت روشن' : 'Enabled') : isFa ? 'بدون گرادیانت' : 'Disabled'}</span>
                          </label>
                        </div>

                        {bannerOverlayEnabled && (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="flex items-center gap-2 min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-2.5">
                              <input
                                type="color"
                                value={bannerOverlayColor}
                                onChange={(e) => setBannerOverlayColor(e.target.value)}
                                className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={bannerOverlayColor}
                                onChange={(e) => setBannerOverlayColor(e.target.value)}
                                className="w-20 bg-transparent text-xs font-mono text-[#1C1B18] focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              {['#1C1B18', '#1e293b', '#3b241d', '#2b1f3a', '#0f172a'].map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setBannerOverlayColor(hex)}
                                  title={hex}
                                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                                    bannerOverlayColor.toLowerCase() === hex ? 'ring-2 ring-[#2B2623] border-white' : 'border-[#E2DBD0]'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Image Upload / Preset Selector */}
                      <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#1C1B18]">
                            {isFa ? 'تصویر پس‌زمینه بنر (آپلود محلی یا پیش‌فرض)' : 'Banner Image (Local Storage or Preset)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => bannerFileInputRef.current?.click()}
                            className="min-h-8 px-3 py-1 rounded-lg bg-[#2B2623] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{isFa ? 'آپلود تصویر از سیستم' : 'Upload File'}</span>
                          </button>
                          <input
                            ref={bannerFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleBannerFileChange}
                            className="hidden"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {Object.keys(HERO_PRESET_IMAGES).map((presetKey) => (
                            <button
                              key={presetKey}
                              type="button"
                              onClick={() => {
                                if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
                                  URL.revokeObjectURL(bannerPreviewUrl);
                                }
                                setBannerSelectedFile(null);
                                setBannerPreviewUrl(null);
                                setBannerImageUrl(presetKey);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                !bannerSelectedFile && bannerImageUrl === presetKey
                                  ? 'border-[#2B2623] bg-[#EFE5D8] text-[#2F684E]'
                                  : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F]'
                              }`}
                            >
                              {presetKey === 'preset:beige'
                                ? isFa
                                  ? 'دکور بژ پیش‌فرض'
                                  : 'Preset Beige'
                                : presetKey === 'preset:ivory'
                                ? isFa
                                  ? 'دکور عاجی پیش‌فرض'
                                  : 'Preset Ivory'
                                : isFa
                                ? 'دکور فیروزه‌ای پیش‌فرض'
                                : 'Preset Teal'}
                            </button>
                          ))}
                        </div>

                        {bannerSelectedFile ? (
                          <div className="text-[11px] font-bold text-[#2F684E]">
                            {isFa
                              ? `فایل آماده آپلود به Storage: ${bannerSelectedFile.name}`
                              : `Ready to upload: ${bannerSelectedFile.name}`}
                          </div>
                        ) : (
                          <input
                            type="text"
                            dir="ltr"
                            value={bannerImageUrl}
                            onChange={(e) => setBannerImageUrl(e.target.value)}
                            placeholder="https://... or preset:beige"
                            className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] font-mono text-[#1C1B18]"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2DBD0]">
                      <button
                        type="button"
                        onClick={() => {
                          setBannerEditorMode('closed');
                          setEditingBannerId(null);
                        }}
                        className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={bannerSaving}
                        className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {bannerSaving
                            ? isFa
                              ? 'در حال ذخیره...'
                              : 'Saving...'
                            : isFa
                            ? 'ذخیره اسلاید بنر'
                            : 'Save Hero Slide'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Slides List */}
                <div className="space-y-2.5">
                  {heroSlides.length > 0 ? (
                    heroSlides.map((slide) => (
                      <div
                        key={slide.id}
                        className="p-3.5 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-24 h-14 rounded-xl overflow-hidden shrink-0 border border-[#E2DBD0] bg-[#1C1B18]">
                            <img
                              src={resolveHeroSlideImage(slide.imageUrl)}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {slide.overlayEnabled !== false && (
                              <div
                                className="absolute inset-0"
                                style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
                              />
                            )}
                          </div>

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-[#9C7A54]">#{slide.sortOrder}</span>
                              <span className="font-black text-[#1C1B18]">{slide.title}</span>
                              {!slide.isActive && (
                                <span className="text-[11px] font-bold text-[#A66E24]">
                                  · {isFa ? 'غیرفعال' : 'Inactive'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#6E675F] flex flex-wrap items-center gap-3">
                              <span>
                                {isFa ? 'دکمه:' : 'CTA:'} <strong>{slide.actionLabel}</strong>
                              </span>
                              <span>
                                {isFa ? 'مقصد:' : 'Target:'} <span className="font-mono">{slide.targetType}:{slide.targetValue}</span>
                              </span>
                              <span>
                                {slide.overlayEnabled !== false
                                  ? isFa
                                    ? `گرادیانت روشن (${slide.overlayColor})`
                                    : `Gradient: ${slide.overlayColor}`
                                  : isFa
                                  ? 'بدون گرادیانت'
                                  : 'No Gradient'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateHeroSlide(slide.id, { isActive: !slide.isActive });
                                triggerFeedback(
                                  isFa
                                    ? `اسلاید «${slide.title}» ${slide.isActive ? 'غیرفعال' : 'فعال'} شد.`
                                    : `Slide ${slide.isActive ? 'hidden' : 'activated'}.`
                                );
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error updating slide', true);
                              }
                            }}
                            className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              slide.isActive
                                ? 'border-[#E2DBD0] bg-[#EFE5D8] text-[#2F684E]'
                                : 'border-[#E2DBD0] bg-white text-[#6E675F]'
                            }`}
                          >
                            {slide.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Hidden'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditBannerForm(slide)}
                            className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await requestAppConfirm({
                                title: isFa ? 'حذف اسلاید بنر' : 'Delete Hero Slide',
                                message: isFa
                                  ? `آیا از حذف اسلاید «${slide.title}» مطمئن هستید؟`
                                  : `Delete slide "${slide.title}"?`,
                                confirmLabel: isFa ? 'حذف' : 'Delete',
                                cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                isDanger: true,
                                isFa,
                              });
                              if (!ok) return;
                              try {
                                await deleteHeroSlide(slide.id);
                                triggerFeedback(isFa ? 'اسلاید بنر حذف شد.' : 'Hero slide deleted.');
                              } catch (err: any) {
                                triggerFeedback(err?.message || 'Error deleting slide', true);
                              }
                            }}
                            className="min-h-9 p-2 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                            title={isFa ? 'حذف اسلاید' : 'Delete Slide'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                      {isFa ? 'هنوز اسلاید سفارشی ثبت نشده است.' : 'No hero slides configured yet.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2C: ADMIN DIRECT UPLOAD */}
          {catalogSubTab === 'upload' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#9C7A54]" />
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'ثبت مستقیم اثر با انتشار فوری' : 'Direct Admin Upload & Publish'}
                  </h3>
                </div>

                <form onSubmit={handleAdminSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? '۱. انتخاب گالری مالک اثر:' : '1. Target Gallery Owner:'}
                      </label>
                      <select
                        value={adminSellerId}
                        onChange={(e) => {
                          setAdminSellerId(e.target.value);
                          setAdminCollectionId('');
                        }}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18]"
                      >
                        <option value="system-preset">
                          {isFa ? 'کالکشن رسمی سامانه (dotVisionX Prime)' : 'System Preset (dotVisionX Prime)'}
                        </option>
                        {sellersList.map((sel) => (
                          <option key={sel.uid} value={sel.uid}>
                            {sel.displayName || sel.email}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? 'کالکشن گالری (اختیاری):' : 'Gallery Collection (optional):'}
                      </label>
                      <select
                        value={adminCollectionId}
                        onChange={(e) => setAdminCollectionId(e.target.value)}
                        disabled={selectedAdminSellerCollections.length === 0}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] disabled:opacity-60"
                      >
                        <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                        {selectedAdminSellerCollections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {isFa ? col.nameFa : col.nameEn || col.nameFa}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(() => {
                    const adminCatRules = resolveProductOrderingRules(
                      { categorySlug: adminCategory, category: resolveBaseType(adminCategory, categories) as ProductType },
                      categories
                    );
                    return (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#6E675F]">
                              {adminCatRules.priceInquiryOnly
                                ? isFa
                                  ? 'قیمت مرجع (اختیاری - دسته استعلامی)'
                                  : 'Reference Price (optional)'
                                : isFa
                                ? 'قیمت (تومان - اختیاری)'
                                : 'Price (optional)'}
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={adminPrice}
                              onChange={(e) => setAdminPrice(e.target.value)}
                              className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18] tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'نام فارسی اثر *' : 'Title (FA) *'}</span>
                            <input
                              type="text"
                              value={adminTitleFa}
                              onChange={(e) => setAdminTitleFa(e.target.value)}
                              required
                              className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'نام انگلیسی اثر *' : 'Title (EN) *'}</span>
                            <input
                              type="text"
                              dir="ltr"
                              value={adminTitleEn}
                              onChange={(e) => setAdminTitleEn(e.target.value)}
                              required
                              className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3">
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa ? `واحد اختصاصی اثر (پیش‌فرض: ${adminCatRules.unitLabelFa})` : 'Unit Override (FA)'}
                            </span>
                            <input
                              type="text"
                              value={adminUnitLabelFa}
                              onChange={(e) => setAdminUnitLabelFa(e.target.value)}
                              placeholder={adminCatRules.unitLabelFa}
                              className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa ? `واحد انگلیسی (پیش‌فرض: ${adminCatRules.unitLabelEn})` : 'Unit Override (EN)'}
                            </span>
                            <input
                              type="text"
                              dir="ltr"
                              value={adminUnitLabelEn}
                              onChange={(e) => setAdminUnitLabelEn(e.target.value)}
                              placeholder={adminCatRules.unitLabelEn}
                              className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-[11px] font-bold text-[#6E675F]">
                              {isFa
                                ? `سقف تعداد سفارش (پیش‌فرض: ${adminCatRules.maxOrderQty ?? 'نامحدود'})`
                                : 'Max Order Qty Override'}
                            </span>
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              value={adminMaxOrderQty}
                              onChange={(e) => setAdminMaxOrderQty(e.target.value)}
                              placeholder={adminCatRules.maxOrderQty != null ? String(adminCatRules.maxOrderQty) : (isFa ? 'نامحدود' : 'Unlimited')}
                              className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] tabular-nums"
                            />
                          </label>
                        </div>

                        {(categories.find((c) => c.slug === adminCategory)?.hasSizeVariants || adminSizeVariants.length > 0) && (
                          <div className="rounded-xl border border-[#E2DBD0] bg-[#EFE5D8]/60 p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-[#9C7A54]" />
                                <span>
                                  {isFa
                                    ? 'سایزها و قیمت‌های متنوع اثر (اختیاری)'
                                    : 'Artwork Size & Price Variants (Optional)'}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setAdminSizeVariants((prev) => [
                                    ...prev,
                                    {
                                      id: `var-${Date.now()}-${prev.length}`,
                                      label: '',
                                      widthCm: 200,
                                      heightCm: 300,
                                      price: Number(adminPrice) || 0,
                                    },
                                  ])
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{isFa ? 'افزودن سایز و قیمت' : 'Add Variant'}</span>
                              </button>
                            </div>

                            {adminSizeVariants.map((variant, idx) => (
                              <div
                                key={variant.id}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[#E2DBD0] bg-white p-2.5"
                              >
                                <label className="sm:col-span-4 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#6E675F]">
                                    {isFa ? 'نام سایز' : 'Size Label'}
                                  </span>
                                  <input
                                    type="text"
                                    value={variant.label}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                                      )
                                    }
                                    placeholder={isFa ? 'مثلاً ۵۰ × ۷۰ سانتی‌متر' : 'e.g. 50 × 70 cm'}
                                    className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-xs text-[#1C1B18]"
                                  />
                                </label>
                                <label className="sm:col-span-2 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#6E675F]">{isFa ? 'عرض' : 'W'}</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={variant.widthCm || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, widthCm: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-xs text-[#1C1B18] tabular-nums"
                                  />
                                </label>
                                <label className="sm:col-span-2 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#6E675F]">{isFa ? 'طول' : 'H'}</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={variant.heightCm || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, heightCm: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-xs text-[#1C1B18] tabular-nums"
                                  />
                                </label>
                                <label className="sm:col-span-3 space-y-1 block">
                                  <span className="text-[10px] font-bold text-[#6E675F]">{isFa ? 'قیمت (تومان)' : 'Price'}</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={variant.price || ''}
                                    onChange={(e) =>
                                      setAdminSizeVariants((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, price: Number(e.target.value) || 0 } : r))
                                      )
                                    }
                                    className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-xs text-[#1C1B18] tabular-nums"
                                  />
                                </label>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setAdminSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                                    className="p-2 rounded-lg bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'توضیحات فارسی' : 'Description (FA)'}</span>
                      <textarea
                        value={adminDescFa}
                        onChange={(e) => setAdminDescFa(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'توضیحات انگلیسی' : 'Description (EN)'}</span>
                      <textarea
                        dir="ltr"
                        value={adminDescEn}
                        onChange={(e) => setAdminDescEn(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'دسته‌بندی' : 'Category'}</span>
                      <select
                        value={adminCategory}
                        onChange={(e) => {
                          const nextCat = e.target.value as ProductType;
                          setAdminCategory(nextCat);
                          const nextMats = getMaterialsForCategory(nextCat, categories);
                          if (nextMats.length && !nextMats.some((m) => m.value === adminMaterial)) {
                            setAdminMaterial(nextMats[0].value);
                          }
                        }}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
                      >
                        {categories.map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {isFa ? cat.nameFa : cat.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'متریال' : 'Material'}</span>
                      <select
                        value={adminMaterial}
                        onChange={(e) => setAdminMaterial(e.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
                      >
                        {adminMaterials.map((mat) => (
                          <option key={mat.value} value={mat.value}>
                            {isFa ? mat.labelFa : mat.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-[#6E675F] block">{isFa ? 'رنگ شاخص' : 'Color'}</span>
                      <div className="flex items-center gap-2 min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-2.5">
                        <input
                          type="color"
                          value={adminColor}
                          onChange={(e) => setAdminColor(e.target.value)}
                          className="w-7 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-[#6E675F] uppercase">{adminColor}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-bold text-[#6E675F] block">
                      {isFa ? '۲. هشتگ‌های استاندارد:' : '2. Predefined Tags:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3">
                      {predefinedTags.map((tag, idx) => {
                        const tagValue = resolveAdminTagLabel(tag);
                        if (!tagValue) return null;
                        const isSelected = adminSelectedTags.includes(tagValue);
                        return (
                          <button
                            key={`${tag.en}-${tag.fa}-${idx}`}
                            type="button"
                            onClick={() => handleToggleAdminTag(tagValue)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              isSelected ? 'bg-[#2B2623] text-white border-[#2B2623]' : 'bg-white text-[#6E675F] border-[#E2DBD0]'
                            }`}
                          >
                            #{tagValue}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={adminSubmitting}
                    className="w-full min-h-11 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {adminSubmitting
                        ? isFa
                          ? 'در حال انتشار...'
                          : 'Publishing...'
                        : isFa
                        ? 'ثبت و انتشار فوری اثر'
                        : 'Publish Artwork Immediately'}
                    </span>
                  </button>
                </form>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
                  <h4 className="text-xs font-black text-[#1C1B18]">{isFa ? 'تصویر اثر' : 'Artwork Image'}</h4>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleAdminDrop}
                    onClick={() => adminFileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#E2DBD0] hover:border-[#9C7A54] rounded-2xl p-6 text-center cursor-pointer bg-[#F7F4EE] relative aspect-[4/3] flex flex-col items-center justify-center overflow-hidden"
                  >
                    {adminUploadedImage ? (
                      <img src={adminUploadedImage} alt="Preview" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <>
                        <Upload className="w-9 h-9 text-[#6E675F]" />
                        <p className="text-xs text-[#6E675F] mt-2">
                          {isFa ? 'تصویر را بکشید یا برای انتخاب کلیک کنید.' : 'Drag & drop image or click to browse.'}
                        </p>
                      </>
                    )}
                    <input
                      type="file"
                      ref={adminFileInputRef}
                      onChange={handleAdminFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                </div>

                {adminIsSculpture && (
                  <div className="rounded-2xl border border-[#9C7A54]/45 bg-[#FAF7F2] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
                        <Box className="w-4 h-4 text-[#9C7A54]" />
                        <span>{isFa ? 'فایل سه‌بعدی مجسمه (.glb) *' : '3D Sculpture Model (.glb) *'}</span>
                      </h4>
                      {adminGlbSelectedFile && (
                        <span className="px-2 py-0.5 rounded-md bg-[#EFE5D8] text-[11px] font-bold text-[#7D5F3E] tabular-nums" dir="ltr">
                          {formatGlbSizeMb(adminGlbSelectedFile.size)}
                        </span>
                      )}
                    </div>
                    <div
                      onClick={() => adminGlbFileInputRef.current?.click()}
                      className="border-2 border-dashed border-[#9C7A54]/40 hover:border-[#2B2623] rounded-2xl p-4 text-center cursor-pointer bg-white space-y-2"
                    >
                      {adminGlbPreviewUrl && adminGlbSelectedFile ? (
                        <div className="space-y-2">
                          <div className="h-44 w-full rounded-xl overflow-hidden border border-[#E2DBD0] bg-[#1C1B18]">
                            {React.createElement('model-viewer', {
                              src: adminGlbPreviewUrl,
                              alt: adminTitleFa || adminTitleEn || 'Sculpture 3D Model',
                              'camera-controls': true,
                              'auto-rotate': true,
                              'shadow-intensity': '1',
                              style: { width: '100%', height: '100%' },
                            })}
                          </div>
                          <div className="text-[11px] font-bold text-[#2F684E] tabular-nums">
                            {adminGlbSelectedFile.name} · {formatGlbSizeMb(adminGlbSelectedFile.size)}
                          </div>
                        </div>
                      ) : (
                        <div className="py-3 space-y-1">
                          <Box className="w-7 h-7 text-[#9C7A54] mx-auto" />
                          <p className="text-xs font-bold text-[#1C1B18]">
                            {isFa ? 'انتخاب فایل .glb مجسمه' : 'Choose .glb 3D file'}
                          </p>
                          <p className="text-[10px] text-[#6E675F]">
                            {isFa ? 'حجم دقیق فایل به مگابایت پس از آپلود ذخیره می‌شود.' : 'Exact MB size will be recorded automatically.'}
                          </p>
                        </div>
                      )}
                      <input
                        type="file"
                        ref={adminGlbFileInputRef}
                        onChange={(e) => {
                          void handleAdminGlbSelect(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        accept={GLB_INPUT_ACCEPT}
                        className="hidden"
                      />
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
                  <h4 className="text-xs font-black text-[#1C1B18]">
                    {isFa ? 'پیش‌نمایش کارت اثر' : 'Card Preview'}
                  </h4>
                  <div className="p-3.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] space-y-2">
                    <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F7F4EE] flex items-center justify-center">
                      {adminUploadedImage ? (
                        <img src={adminUploadedImage} alt="Live preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-[#9C7A54]" />
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#1C1B18]">
                      {isFa ? adminTitleFa || 'عنوان فارسی طرح' : adminTitleEn || 'English Title'}
                    </div>
                    <div className="text-[11px] text-[#6E675F] flex items-center gap-1.5">
                      <span>
                        {(() => {
                          const def = resolveCategoryDef(adminCategory, categories);
                          return def ? (isFa ? def.nameFa : def.nameEn) : adminCategory;
                        })()}
                      </span>
                      <span>·</span>
                      <span>{adminMaterial}</span>
                      <span
                        className="w-3 h-3 rounded-full border border-[#E2DBD0] inline-block"
                        style={{ backgroundColor: adminColor }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2D: ANALYTICS & CLOUD STATUS */}
          {catalogSubTab === 'analytics' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-7 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[#9C7A54]">
                    <TrendingUp className="w-5 h-5" />
                    <h3 className="text-sm font-black text-[#1C1B18]">
                      {isFa ? 'شاخص‌های کلیدی تعامل و بازدید' : 'Platform Engagement KPIs'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-center">
                      <span className="text-[11px] text-[#6E675F] block">{isFa ? 'کل تعاملات' : 'Interactions'}</span>
                      <div className="text-xl font-black text-[#1C1B18] mt-1 tabular-nums">{totalInteractions}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-center">
                      <span className="text-[11px] text-[#6E675F] block">{isFa ? 'تعداد آثار' : 'Artworks'}</span>
                      <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{products.length}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-center">
                      <span className="text-[11px] text-[#6E675F] block">{isFa ? 'گالری‌های فعال' : 'Active Galleries'}</span>
                      <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{sellersList.length}</div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <span className="text-xs font-bold text-[#6E675F] block">
                      {isFa ? 'هشتگ‌های پربازدید کاربران:' : 'Top User Hashtags:'}
                    </span>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {sortedTags.map(([tag, count]) => {
                        const pct = Math.min(100, (count / (totalInteractions || 1)) * 100);
                        return (
                          <div key={tag} className="space-y-1 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#1C1B18]">#{tag}</span>
                              <span className="text-[#6E675F] tabular-nums">
                                {count} {isFa ? 'تعامل' : 'hits'}
                              </span>
                            </div>
                            <div className="w-full bg-[#E2DBD0] h-1.5 rounded-full overflow-hidden">
                              <div className="h-full bg-[#2B2623]" style={{ width: `${Math.max(8, pct)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                      {sortedTags.length === 0 && (
                        <div className="text-xs text-[#6E675F] text-center py-6">
                          {isFa ? 'هنوز تعاملی ثبت نشده است.' : 'No hashtag interactions logged yet.'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Accurate PostgreSQL & Local Storage Status */}
                <div className="md:col-span-5 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[#9C7A54]">
                    <Database className="w-5 h-5" />
                    <h3 className="text-sm font-black text-[#1C1B18]">
                      {isFa ? 'زیرساخت PostgreSQL و فضای فایل محلی' : 'PostgreSQL & Local Media Infrastructure'}
                    </h3>
                  </div>

                  <p className="text-xs text-[#6E675F] leading-relaxed">
                    {isFa
                      ? 'احراز هویت، نشست‌ها، کاتالوگ، سفارش‌ها و کدهای OTP روی PostgreSQL و تصاویر باینری روی دیسک سرور (مسیر /media) نگهداری می‌شوند.'
                      : 'Auth, sessions, catalog, orders, and OTP challenges run on PostgreSQL with binary media stored in /media (APP_DATA_DIR/uploads).'}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <span className="text-[11px] text-[#6E675F] block">{isFa ? 'مسیر ذخیره رسانه:' : 'Media Route:'}</span>
                      <span className="font-bold text-[#1C1B18] font-mono">/media/uploads</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <span className="text-[11px] text-[#6E675F] block">{isFa ? 'تصاویر روی دیسک سرور:' : 'Local Media Items:'}</span>
                      <span className="font-bold text-[#9C7A54] tabular-nums">
                        {products.filter((p) => p.imageUrl && p.imageUrl.startsWith('/media/')).length}{' '}
                        {isFa ? 'تصویر' : 'items'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 font-mono text-[11px]">
                    {['LOCAL_AUTH_MODE', 'VITE_LOCAL_AUTH', 'KAFPOOSH_DB_HOST', 'APP_DATA_DIR'].map((key) => (
                      <div
                        key={key}
                        className="flex items-center justify-between p-2 bg-[#F7F4EE] border border-[#E2DBD0] rounded-xl"
                      >
                        <span className="text-[#1C1B18]">{key}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(key)}
                          className="p-1 rounded hover:bg-white text-[#6E675F] cursor-pointer"
                        >
                          {copiedId === key ? <Check className="w-3.5 h-3.5 text-[#2F684E]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Granular Product Stats */}
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#9C7A54]" />
                    <span>{isFa ? 'آمار بازدید و شبیه‌سازی به تفکیک اثر' : 'Per-Artwork Interaction Metrics'}</span>
                  </h3>
                  <input
                    type="text"
                    placeholder={isFa ? 'جستجوی اثر...' : 'Search artwork...'}
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18] w-full sm:w-64"
                  />
                </div>

                <div className="space-y-2 max-h-[38vh] overflow-y-auto">
                  {filteredProducts.map((prod) => {
                    const stats = productVisits[prod.id] || { total: 0, click: 0, simulate: 0, favorite: 0 };
                    return (
                      <div
                        key={prod.id}
                        className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-[#F7F4EE] border border-[#E2DBD0] flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img src={prod.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-[#8A8177]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1C1B18] truncate">
                              {isFa ? prod.titleFa : prod.titleEn}
                            </div>
                            <span className="text-[11px] text-[#6E675F]">
                              {artworkCategoryLabel(prod)} · {artworkMaterialLabel(prod)}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-2 text-center shrink-0 tabular-nums">
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DBD0]">
                            <span className="text-[10px] text-[#6E675F] block">{isFa ? 'کل' : 'Total'}</span>
                            <span className="text-xs font-black text-[#1C1B18]">{stats.total}</span>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DBD0]">
                            <span className="text-[10px] text-[#6E675F] block">{isFa ? 'کلیک' : 'Clicks'}</span>
                            <span className="text-xs font-black text-[#9C7A54]">{stats.click}</span>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DBD0]">
                            <span className="text-[10px] text-[#6E675F] block">{isFa ? 'شبیه‌سازی' : '3D'}</span>
                            <span className="text-xs font-black text-[#9C7A54]">{stats.simulate}</span>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DBD0]">
                            <span className="text-[10px] text-[#6E675F] block">{isFa ? 'علاقه' : 'Favs'}</span>
                            <span className="text-xs font-black text-[#9C7A54]">{stats.favorite}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2E: POSTGRESQL & MEDIA STORAGE MAINTENANCE + BACKUP TOOLS */}
          {catalogSubTab === 'maintenance' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-5">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-5 h-5 text-[#9C7A54]" />
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa
                      ? 'سلامت پایگاه‌داده PostgreSQL و حافظه رسانه سرور'
                      : 'PostgreSQL & Local Media Storage Health'}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                  <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                    <span className="text-xs text-[#6E675F] block">{isFa ? 'کل آثار:' : 'Total Artworks:'}</span>
                    <span className="text-xl font-black text-[#1C1B18]">{products.length}</span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#EFE5D8] border border-[#E2DBD0]">
                    <span className="text-xs text-[#2F684E] block">{isFa ? 'تصاویر ذخیره شده در /media:' : 'Local /media Hosted:'}</span>
                    <span className="text-xl font-black text-[#2F684E]">
                      {products.filter((p) => p.imageUrl && p.imageUrl.startsWith('/media/')).length}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                    <span className="text-xs text-[#6E675F] block">{isFa ? 'دسته‌ها / کالکشن‌ها:' : 'Categories / Collections:'}</span>
                    <span className="text-xl font-black text-[#1C1B18]">
                      {categories.length} / {storeCollections.length}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1.5">
                  <div className="text-xs font-black text-[#1C1B18] flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#9C7A54]" />
                    <span>
                      {isFa
                        ? 'ذخیره‌سازی استاندارد باینری روی دیسک سرور (بدون Base64)'
                        : 'Direct Local Binary Media Pipeline (No Base64)'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E675F] leading-relaxed">
                    {isFa
                      ? 'تمامی تصاویر آپلودشده با احراز هویت سرور، فشرده‌سازی شده و به‌صورت فایل باینری در مسیر محلی APP_DATA_DIR/uploads (آدرس /media/) ذخیره می‌شوند.'
                      : 'All uploaded media files are compressed into binary files and saved directly in APP_DATA_DIR/uploads under /media/ without Base64 bloat.'}
                  </p>
                </div>

                {/* Live Security & PostgreSQL Readiness Diagnostic */}
                <div className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-[#1C1B18]">
                      <Shield className="w-4 h-4 text-[#9C7A54]" />
                      <span>
                        {isFa
                          ? 'چک‌لیست زنده امنیت و آمادگی سرور Docker / PostgreSQL'
                          : 'Live Security & Docker/PostgreSQL Readiness'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCheckSecurityReadiness}
                      disabled={readinessLoading}
                      className="px-3 py-1.5 rounded-lg bg-[#E2DBD0] hover:bg-[#E2DBD0] text-[#1C1B18] text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${readinessLoading ? 'animate-spin' : ''}`} />
                      <span>{isFa ? 'بررسی وضعیت فعلی' : 'Run Readiness Check'}</span>
                    </button>
                  </div>

                  {readinessData && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                      {[
                        {
                          label: isFa ? 'اتصال به دیتابیس PostgreSQL' : 'PostgreSQL Connection',
                          ok: Boolean(readinessData.dbStatus?.postgresConnected),
                        },
                        {
                          label: isFa ? 'جداول اصلی، نشست، OTP و سفارش' : 'Core, Auth, OTP & Orders Schema',
                          ok: Boolean(
                            readinessData.dbStatus?.coreTablesReady &&
                              readinessData.dbStatus?.authPrivateTablesReady &&
                              readinessData.dbStatus?.otpTableReady &&
                              readinessData.dbStatus?.orderIdempotencyReady
                          ),
                        },
                        {
                          label: isFa ? 'کلیدهای امنیتی (DB / AES / OTP)' : 'Security Secrets (.env)',
                          ok: Boolean(
                            readinessData.env?.hasDbPassword &&
                              readinessData.env?.hasAppEncryptionKey &&
                              readinessData.env?.hasOtpHashSecret
                          ),
                        },
                        {
                          label: isFa ? 'رمزنگاری فایل‌های دیسک (AES-256)' : 'AES-256-GCM Disk Galleries',
                          ok: Boolean(
                            readinessData.diskEncryption?.chatDb?.encrypted &&
                              readinessData.diskEncryption?.chatSettings?.encrypted &&
                              readinessData.diskEncryption?.serverLogs?.encrypted &&
                              readinessData.diskEncryption?.mobileUsers?.encrypted
                          ),
                        },
                        {
                          label: isFa ? 'پوشه ذخیره رسانه (/media)' : 'Media Uploads Folder',
                          ok: Boolean(readinessData.runtime?.mediaUploadsDirExists),
                        },
                        {
                          label: isFa ? 'درگاه پیامک OTP موبایل' : 'SMS OTP Provider',
                          ok: Boolean(readinessData.env?.hasSmsApiKey),
                        },
                        {
                          label: isFa ? 'سرویس ارسال ایمیل (Resend)' : 'Email Service (Resend)',
                          ok: Boolean(readinessData.env?.hasEmailSender ?? readinessData.env?.hasEmailOtpSender),
                        },
                        {
                          label: isFa ? 'محدودیت مبدا درخواست (Origins)' : 'Allowed Origins Set',
                          ok: Boolean(readinessData.env?.hasAllowedOrigins),
                        },
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                            item.ok
                              ? 'bg-[#EFE5D8] border-[#E2DBD0] text-[#2F684E]'
                              : 'bg-[#FAF1E2] border-[#A66E24]/30 text-[#7A4E16]'
                          }`}
                        >
                          <span className="font-bold">{item.label}</span>
                          <span className="font-mono text-[10px]">
                            {item.ok ? (isFa ? 'فعال' : 'OK') : isFa ? 'نیازمند بررسی' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* PostgreSQL ZIP Snapshot Export & CLI Binary Backup/Restore Guide */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Card 1: Download Full PostgreSQL + Media ZIP Snapshot */}
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] text-[#2F684E] flex items-center justify-center shrink-0">
                          <FileArchive className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-[#1C1B18]">
                            {isFa ? 'اسنپ‌شات کامل سرور (ZIP)' : 'PostgreSQL & Media ZIP Snapshot'}
                          </h3>
                          <p className="text-[11px] text-[#6E675F] mt-0.5">
                            {isFa
                              ? 'استخراج همزمان جداول PostgreSQL + فایل‌های باینری مسیر /media'
                              : 'Export PostgreSQL tables + /media uploads in one archive'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-xs text-[#6E675F] leading-relaxed space-y-1.5">
                      <p className="font-bold text-[#1C1B18]">
                        {isFa ? 'محتویات فایل npv-postgres-snapshot-YYYY-MM-DD.zip:' : 'Included in ZIP snapshot:'}
                      </p>
                      <ul className="space-y-1 list-disc list-inside text-[11px] text-[#6E675F]">
                        <li>
                          {isFa
                            ? 'خروجی JSON کامل جداول PostgreSQL (کاربران، دسته‌ها، کالکشن‌ها، آثار، بنرها، سفارش‌ها، نظرات، مقالات)'
                            : 'JSON snapshots of PostgreSQL tables (users, categories, artworks, orders, reviews, articles)'}
                        </li>
                        <li>
                          {isFa
                            ? 'نسخه باینری تمامی تصاویر و فایل‌های ذخیره شده در مسیر سرور (/media) درون پوشه media/'
                            : 'Binary archive of all media assets stored in uploads/ under media/'}
                        </li>
                        <li>
                          {isFa
                            ? 'فایل manifest.json شامل متادیتا، تعداد رکوردها و تاریخ دقیق تهیه نسخه پشتیبان'
                            : 'manifest.json metadata with schema version and row counts'}
                        </li>
                      </ul>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-[11px] text-[#6E675F] leading-relaxed flex items-start gap-2">
                      <Shield className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                      <span>
                        {isFa
                          ? 'این عملیات روی سرور منحصراً با کوکی امن نشست مدیرکل (HttpOnly Cookie) اجرا می‌شود و هیچ‌گونه کلید محرمانه‌ای در مرورگر نگهداری نمی‌شود.'
                          : 'Executed server-side under authenticated admin HttpOnly session cookie verification.'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadFullBackup}
                    disabled={backupExporting}
                    className="w-full py-3 px-4 rounded-xl bg-[#2B2623] hover:bg-[#171412] disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {backupExporting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {backupExporting
                        ? isFa
                          ? 'در حال استخراج جداول و فشرده‌سازی ZIP...'
                          : 'Archiving tables & media...'
                        : isFa
                          ? 'تهیه و دانلود اسنپ‌شات کامل (.zip)'
                          : 'Download Full Snapshot (.zip)'}
                    </span>
                  </button>
                </div>

                {/* Card 2: PostgreSQL Full Binary pg_dump & Restore CLI Guide */}
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] text-[#2F684E] flex items-center justify-center shrink-0">
                        <Database className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-[#1C1B18]">
                          {isFa ? 'بکاپ باینری و بازیابی کامل (pg_dump)' : 'PostgreSQL pg_dump & Restore CLI'}
                        </h3>
                        <p className="text-[11px] text-[#6E675F] mt-0.5">
                          {isFa
                            ? 'انتقال بدون نقص به سرور نهایی و هاست با حفظ هش رمزها و جداول خصوصی'
                            : 'Full lossless database + Docker volume migration between PC and host'}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#6E675F] leading-relaxed">
                      {isFa
                        ? 'برای انتقال کامل از سیستم شخصی (Docker موقت) به هاست نهایی با حفظ جدول app_private.credentials و volume فایل‌ها، از دستورات زیر در پوشه پروژه استفاده کنید:'
                        : 'Use these project scripts to create full binary PostgreSQL backups (including app_private.credentials) and verify restore integrity before moving to host:'}
                    </p>

                    <div className="space-y-2 text-[11px]">
                      {[
                        {
                          title: isFa ? '۱. بکاپ کامل Docker + دیتابیس:' : '1. Full Docker + Postgres Backup:',
                          cmd: 'npm run backup:local -- --docker',
                        },
                        {
                          title: isFa ? '۲. بکاپ محیط Node محلی:' : '2. Local Host + Postgres Backup:',
                          cmd: 'npm run backup:local -- --host',
                        },
                        {
                          title: isFa ? '۳. تست صحت بازیابی روی دیتابیس موقت:' : '3. Verify Dump Restore Integrity:',
                          cmd: 'npm run backup:test-restore -- ".local-data/backups/<dir>/database.dump"',
                        },
                        {
                          title: isFa ? '۴. اعمال مهاجرت‌های جدید اسکیما:' : '4. Apply Incremental Migrations:',
                          cmd: 'npm run db:migrate',
                        },
                      ].map((item) => (
                        <div
                          key={item.cmd}
                          className="p-2.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1"
                        >
                          <div className="font-bold text-[#1C1B18]">{item.title}</div>
                          <div className="flex items-center justify-between gap-2 bg-white border border-[#E2DBD0] rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-[#9C7A54]">
                            <span className="truncate dir-ltr">{item.cmd}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(item.cmd)}
                              className="p-1 rounded hover:bg-[#E2DBD0] text-[#6E675F] shrink-0 cursor-pointer"
                            >
                              {copiedId === item.cmd ? (
                                <Check className="w-3.5 h-3.5 text-[#2F684E]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2F: SERVER AUDIT LOGS */}
          {catalogSubTab === 'logs' && (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-[#9C7A54]" />
                    <span>{isFa ? 'گزارش جامع رویدادها و لاگ‌های سرور' : 'Server-Side Audit Logs'}</span>
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5 tabular-nums">
                    {isFa
                      ? `ثبت وقایع حساس احراز هویت، کاتالوگ، چت، سفارش، استوریج و عملیات مدیریتی (${logsTotal.toLocaleString('fa-IR')} مورد)`
                      : `Persistent server audit trail for auth, catalog, chat, orders, storage & admin (${logsTotal})`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadServerLogsData}
                    disabled={logsLoading}
                    className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] text-xs font-bold text-[#9C7A54] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                    <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await requestAppConfirm({
                        title: isFa ? 'پاکسازی لاگ‌های سرور' : 'Clear Server Logs',
                        message: isFa
                          ? 'آیا از حذف تاریخچه لاگ‌های ذخیره‌شده روی سرور اطمینان دارید؟'
                          : 'Are you sure you want to clear server audit logs?',
                        confirmLabel: isFa ? 'پاکسازی' : 'Clear',
                        cancelLabel: isFa ? 'انصراف' : 'Cancel',
                        isDanger: true,
                        isFa,
                      });
                      if (!ok) return;
                      try {
                        await clearServerLogs();
                        await loadServerLogsData();
                        triggerFeedback(isFa ? 'تاریخچه لاگ‌های سرور پاکسازی شد.' : 'Server logs cleared.');
                      } catch (err: any) {
                        triggerFeedback(err.message || 'Failed to clear logs', true);
                      }
                    }}
                    className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-xs font-bold text-[#9E3333] hover:bg-[#9E3333]/15 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isFa ? 'پاکسازی تاریخچه' : 'Clear Logs'}</span>
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearchQuery}
                    onChange={(e) => setLogSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadServerLogsData();
                    }}
                    placeholder={isFa ? 'جستجو در پیام، اکشن یا کاربر (Enter)...' : 'Search logs...'}
                    className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 text-xs text-[#1C1B18]"
                  />
                </div>

                <select
                  value={logCategoryFilter}
                  onChange={(e) => setLogCategoryFilter(e.target.value)}
                  className="min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
                >
                  <option value="all">{isFa ? 'همه بخش‌ها' : 'All Categories'}</option>
                  <option value="auth">{isFa ? 'احراز هویت (auth)' : 'Auth'}</option>
                  <option value="catalog">{isFa ? 'کاتالوگ و آثار' : 'Catalog'}</option>
                  <option value="admin">{isFa ? 'مدیریت (admin)' : 'Admin'}</option>
                  <option value="chat">{isFa ? 'چت و پیام‌ها' : 'Chat'}</option>
                  <option value="storage">{isFa ? 'استوریج تصاویر' : 'Storage'}</option>
                  <option value="order">{isFa ? 'سفارش و فاکتور' : 'Orders'}</option>
                  <option value="review">{isFa ? 'نظرات و امتیاز' : 'Reviews'}</option>
                  <option value="system">{isFa ? 'سیستم و هوش مصنوعی' : 'System'}</option>
                </select>

                <select
                  value={logLevelFilter}
                  onChange={(e) => setLogLevelFilter(e.target.value)}
                  className="min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
                >
                  <option value="all">{isFa ? 'همه سطوح' : 'All Levels'}</option>
                  <option value="info">{isFa ? 'عادی (Info)' : 'Info'}</option>
                  <option value="warn">{isFa ? 'هشدار (Warn)' : 'Warn'}</option>
                  <option value="error">{isFa ? 'خطا (Error)' : 'Error'}</option>
                </select>
              </div>

              {/* Logs List */}
              <div className="space-y-2 max-h-[56vh] overflow-y-auto">
                {logsLoading ? (
                  <div className="py-10 text-center text-xs text-[#6E675F]">
                    {isFa ? 'در حال دریافت لاگ‌های سرور...' : 'Loading server logs...'}
                  </div>
                ) : serverLogs.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                    {isFa ? 'رویدادی مطابق فیلتر انتخابی ثبت نشده است.' : 'No logs found for this filter.'}
                  </div>
                ) : (
                  serverLogs.map((entry) => {
                    const isError = entry.level === 'error';
                    const isWarn = entry.level === 'warn';
                    return (
                      <div
                        key={entry.id}
                        className={`p-3.5 rounded-xl border space-y-1.5 ${
                          isError
                            ? 'border-[#9E3333]/30 bg-[#FAEAEA]/60'
                            : isWarn
                            ? 'border-[#A66E24]/30 bg-[#FAF1E2]/60'
                            : 'border-[#E2DBD0] bg-[#FAF8F4]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-mono font-bold uppercase ${
                                isError ? 'text-[#9E3333]' : isWarn ? 'text-[#A66E24]' : 'text-[#9C7A54]'
                              }`}
                            >
                              [{entry.level}]
                            </span>
                            <span className="font-mono font-bold text-[#1C1B18]">{entry.category}</span>
                            <span className="font-mono text-[#6E675F]">{entry.action}</span>
                          </div>
                          <span className="font-mono text-[#6E675F] tabular-nums" dir="ltr">
                            {new Date(entry.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                            {entry.durationMs != null ? ` · ${entry.durationMs}ms` : ''}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-[#1C1B18] leading-relaxed">{entry.message}</p>

                        {(entry.actorName || entry.actorId || entry.targetId) && (
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E675F]">
                            {(entry.actorName || entry.actorId) && (
                              <span>
                                {isFa ? 'عامل:' : 'Actor:'} {entry.actorName || entry.actorId}
                                {entry.actorRole ? ` (${entry.actorRole})` : ''}
                              </span>
                            )}
                            {entry.targetId && (
                              <span className="font-mono">
                                {isFa ? 'هدف:' : 'Target:'} {entry.targetType ? `${entry.targetType}:` : ''}
                                {entry.targetId}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 2G: OVERSIGHT & EXECUTIVE REPORTING */}
          {catalogSubTab === 'oversight' && (() => {
            const approvedCount = products.filter((p) => p.approved !== false).length;
            const pendingCount = products.filter((p) => p.approved === false).length;
            const activeSellers = sellersList.filter(
              (s) => !s.isSuspended && (!s.membershipExpiresAt || s.membershipExpiresAt >= Date.now())
            );
            const suspendedOrExpiredSellers = sellersList.filter(
              (s) => s.isSuspended || (s.membershipExpiresAt != null && s.membershipExpiresAt < Date.now())
            );
            const expiringSoonSellers = activeSellers.filter(
              (s) => s.membershipExpiresAt != null && s.membershipExpiresAt - Date.now() <= 7 * 24 * 60 * 60 * 1000
            );

            const activeColDiscounts = storeCollections.filter((c) => {
              const pct = normalizeDiscountPercent(c.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'active';
            });
            const scheduledColDiscounts = storeCollections.filter((c) => {
              const pct = normalizeDiscountPercent(c.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'scheduled';
            });
            const activeProdDiscounts = products.filter((p) => {
              const pct = normalizeDiscountPercent(p.discountPercent);
              return pct > 0 && getDiscountScheduleState(pct, p.discountStartsAt, p.discountEndsAt) === 'active';
            });

            const discountedPublicProducts = products.filter(
              (p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount
            );

            const storeReportRows = sellersList
              .filter((s) => {
                const q = oversightStoreQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (s.displayName || '').toLowerCase().includes(q) ||
                  (s.displayNameEn || '').toLowerCase().includes(q) ||
                  (s.email || '').toLowerCase().includes(q)
                );
              })
              .map((sel) => {
                const sProds = products.filter((p) => p.sellerId === sel.uid);
                const sProdIds = new Set(sProds.map((p) => p.id));
                const sInteractions = interactions.filter((i) => sProdIds.has(i.productId));
                const sCols = storeCollections.filter((c) => c.sellerId === sel.uid);
                const sDiscProds = sProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount);
                const sActiveCols = sCols.filter(
                  (c) => getDiscountScheduleState(c.discountPercent, c.discountStartsAt, c.discountEndsAt) === 'active'
                );
                return {
                  seller: sel,
                  totalProducts: sProds.length,
                  approvedProducts: sProds.filter((p) => p.approved !== false).length,
                  pendingProducts: sProds.filter((p) => p.approved === false).length,
                  outOfStockProducts: sProds.filter((p) => getEffectiveStockStatus(p) !== 'in_stock').length,
                  collectionsCount: sCols.length,
                  discountedItemsCount: sDiscProds.length,
                  activeCollectionDiscountsCount: sActiveCols.length,
                  clicks: sInteractions.filter((i) => i.action === 'click').length,
                  sims: sInteractions.filter((i) => i.action === 'simulate').length,
                  favs: sInteractions.filter((i) => i.action === 'favorite').length,
                };
              });

            const categoryReportRows = categories.map((cat) => {
              const catProds = products.filter((p) => getEffectiveProductCategorySlug(p, categories) === cat.slug);
              const catIds = new Set(catProds.map((p) => p.id));
              const catHits = interactions.filter((i) => catIds.has(i.productId)).length;
              const catDiscounts = catProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount).length;
              return {
                cat,
                prodCount: catProds.length,
                approvedCount: catProds.filter((p) => p.approved !== false).length,
                catDiscounts,
                catHits,
              };
            });

            const exportCsvReport = () => {
              const header = [
                'Store Name (FA)',
                'Store Name (EN)',
                'Email',
                'Status',
                'Quota Limit',
                'Total Products',
                'Approved',
                'Pending',
                'Out Of Stock',
                'Collections',
                'Discounted Products',
                'Views',
                'AR Simulations',
                'Favorites',
              ];
              const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
              const lines = [
                header.map(escapeCsv).join(','),
                ...storeReportRows.map((r) =>
                  [
                    r.seller.displayName || '',
                    r.seller.displayNameEn || '',
                    r.seller.email || '',
                    r.seller.isSuspended
                      ? 'Suspended'
                      : r.seller.membershipExpiresAt && r.seller.membershipExpiresAt < Date.now()
                      ? 'Expired'
                      : 'Active',
                    r.seller.uploadLimit ?? 10,
                    r.totalProducts,
                    r.approvedProducts,
                    r.pendingProducts,
                    r.outOfStockProducts,
                    r.collectionsCount,
                    r.discountedItemsCount,
                    r.clicks,
                    r.sims,
                    r.favs,
                  ]
                    .map(escapeCsv)
                    .join(',')
                ),
              ];
              const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `npv-oversight-stores-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              triggerFeedback(isFa ? 'فایل گزارش CSV گالری‌ها دانلود شد.' : 'Gallery oversight CSV report downloaded.');
            };

            const exportJsonReport = () => {
              const payload = {
                generatedAt: new Date().toISOString(),
                summary: {
                  storesTotal: sellersList.length,
                  storesActive: activeSellers.length,
                  storesSuspendedOrExpired: suspendedOrExpiredSellers.length,
                  customersTotal: customersList.length,
                  productsTotal: products.length,
                  productsApproved: approvedCount,
                  productsPending: pendingCount,
                  productsOutOfStock: outOfStockProducts.length,
                  activeCollectionDiscounts: activeColDiscounts.length,
                  activeProductDiscounts: activeProdDiscounts.length,
                  totalEffectiveDiscountedProducts: discountedPublicProducts.length,
                  totalInteractions: interactions.length,
                },
                stores: storeReportRows.map((r) => ({
                  uid: r.seller.uid,
                  displayName: r.seller.displayName,
                  displayNameEn: r.seller.displayNameEn,
                  email: r.seller.email,
                  totalProducts: r.totalProducts,
                  approvedProducts: r.approvedProducts,
                  pendingProducts: r.pendingProducts,
                  outOfStockProducts: r.outOfStockProducts,
                  collectionsCount: r.collectionsCount,
                  discountedItemsCount: r.discountedItemsCount,
                  clicks: r.clicks,
                  sims: r.sims,
                  favs: r.favs,
                })),
                categories: categoryReportRows.map((c) => ({
                  id: c.cat.id,
                  slug: c.cat.slug,
                  nameFa: c.cat.nameFa,
                  nameEn: c.cat.nameEn,
                  baseType: c.cat.baseType,
                  isActive: c.cat.isActive,
                  productsCount: c.prodCount,
                  discountedCount: c.catDiscounts,
                  interactions: c.catHits,
                })),
              };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `npv-oversight-report-${new Date().toISOString().slice(0, 10)}.json`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              triggerFeedback(isFa ? 'فایل JSON گزارش جامع دانلود شد.' : 'Full JSON oversight report downloaded.');
            };

            return (
              <div className="space-y-5">
                {/* Executive Summary Header & Export Controls */}
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                    <div>
                      <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-[#9C7A54]" />
                        <span>{isFa ? 'مرکز نظارت جامع، تخفیف‌ها و گزارش‌دهی کل سیستم' : 'Platform Oversight & Executive Reporting'}</span>
                      </h3>
                      <p className="text-xs text-[#6E675F] mt-0.5">
                        {isFa
                          ? 'پایش لحظه‌ای وضعیت گالری‌ها، سهمیه آثار، دسته‌بندی‌ها، تخفیف‌های زمان‌دار و خروجی گزارش رسمی.'
                          : 'Live monitoring of partner galleries, quotas, category health, active discounts, and exportable reports.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCatalogSubTab('seo')}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#EFE5D8] border border-[#E2DBD0] text-xs font-bold text-[#2F684E] hover:bg-[#EFE5D8] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {isFa ? 'مرکز تخصصی SEO' : 'SEO Workspace'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={exportCsvReport}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>{isFa ? 'خروجی اکسل (CSV)' : 'Export CSV'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={exportJsonReport}
                        className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                    </div>
                  </div>

                  {/* Top Oversight KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'گالری‌های فعال' : 'Active Galleries'}</div>
                      <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{activeSellers.length}</div>
                      <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
                        {suspendedOrExpiredSellers.length} {isFa ? 'مسدود/منقضی' : 'inactive'} · {expiringSoonSellers.length} {isFa ? 'در آستانه انقضا' : 'expiring'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'آثار تاییدشده' : 'Approved Items'}</div>
                      <div className="text-xl font-black text-[#2F684E] mt-1 tabular-nums">{approvedCount}</div>
                      <div className="text-[10px] text-[#A66E24] font-bold mt-0.5 tabular-nums">
                        {pendingCount} {isFa ? 'در صف تایید' : 'pending'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'آثار ناموجود' : 'Out of Stock'}</div>
                      <div className="text-xl font-black text-[#9E3333] mt-1 tabular-nums">{outOfStockProducts.length}</div>
                      <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
                        {expiredRenewableProducts.length} {isFa ? 'مهلت ۳۰ روزه منقضی' : 'expired'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'تخفیف‌های فعال' : 'Active Discounts'}</div>
                      <div className="text-xl font-black text-[#9E3333] mt-1 tabular-nums">
                        {discountedPublicProducts.length}
                      </div>
                      <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
                        {activeColDiscounts.length} {isFa ? 'کالکشن' : 'col'} · {activeProdDiscounts.length} {isFa ? 'اثر' : 'prod'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'مجموعه‌داران عضو' : 'Registered Collectors'}</div>
                      <div className="text-xl font-black text-[#1C1B18] mt-1 tabular-nums">{customersList.length}</div>
                      <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
                        {customersList.filter((c) => c.isSuspended).length} {isFa ? 'مسدود' : 'banned'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
                      <div className="text-[11px] text-[#6E675F]">{isFa ? 'کل تعاملات و AR' : 'Total Engagement'}</div>
                      <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{totalInteractions}</div>
                      <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
                        {interactions.filter((i) => i.action === 'simulate').length} AR
                      </div>
                    </div>
                  </div>
                </div>

                {/* Per-Store Oversight Table */}
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#9C7A54]" />
                      <span>{isFa ? 'گزارش نظارتی عملکرد و سهمیه گالری‌ها' : 'Gallery Performance & Compliance Ledger'}</span>
                    </h4>
                    <input
                      type="search"
                      value={oversightStoreQuery}
                      onChange={(e) => setOversightStoreQuery(e.target.value)}
                      placeholder={isFa ? 'فیلتر نام گالری یا ایمیل...' : 'Filter gallery...'}
                      className="min-h-9 w-full sm:w-64 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start border-collapse">
                      <thead>
                        <tr className="border-b border-[#E2DBD0] text-[#6E675F] bg-[#F7F4EE]">
                          <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'نام گالری' : 'Gallery'}</th>
                          <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'سهمیه اثر' : 'Quota'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'در انتظار' : 'Pending'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'ناموجود' : 'OOS'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'کالکشن / تخفیف' : 'Col / Disc'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'بازدید / AR / علاقه‌مندی' : 'Views / AR / Fav'}</th>
                          <th className="py-2.5 px-3 font-bold text-end">{isFa ? 'مدیریت' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2DBD0] tabular-nums">
                        {storeReportRows.map((row) => {
                          const sExpired = row.seller.membershipExpiresAt != null && row.seller.membershipExpiresAt < Date.now();
                          return (
                            <tr key={row.seller.uid} className="hover:bg-[#FAF8F4]">
                              <td className="py-2.5 px-3">
                                <div className="font-black text-[#1C1B18]">{row.seller.displayName || row.seller.email}</div>
                                <div className="text-[10px] text-[#6E675F] font-mono" dir="ltr">
                                  {row.seller.displayNameEn || row.seller.email}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                {row.seller.isSuspended || sExpired ? (
                                  <span className="px-2 py-0.5 rounded-md bg-[#FAEAEA] text-[#9E3333] font-bold text-[11px]">
                                    {row.seller.isSuspended ? (isFa ? 'مسدود' : 'Suspended') : isFa ? 'منقضی' : 'Expired'}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-[#E8F2EC] text-[#2F684E] font-bold text-[11px]">
                                    {isFa ? 'فعال' : 'Active'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-[#1C1B18]">
                                {row.totalProducts} / {row.seller.uploadLimit ?? 10}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-[#A66E24]">
                                {row.pendingProducts}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-[#9E3333]">
                                {row.outOfStockProducts}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="font-bold text-[#9C7A54]">{row.collectionsCount}</span>
                                <span className="mx-1 text-[#8A8177]">/</span>
                                <span className="font-bold text-[#9E3333]">{row.discountedItemsCount}</span>
                              </td>
                              <td className="py-2.5 px-3 text-center text-[#6E675F]">
                                <strong className="text-[#1C1B18]">{row.clicks}</strong> /{' '}
                                <strong className="text-[#9C7A54]">{row.sims}</strong> /{' '}
                                <strong>{row.favs}</strong>
                              </td>
                              <td className="py-2.5 px-3 text-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSection('operations');
                                    setOpsSubTab('sellers');
                                    setExpandedSellerUid(row.seller.uid);
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-[#E2DBD0] bg-white text-[11px] font-bold text-[#9C7A54] hover:border-[#9C7A54] cursor-pointer"
                                >
                                  {isFa ? 'بررسی گالری' : 'Inspect'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Category Health & Active Discounts Split Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
                    <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#9C7A54]" />
                      <span>{isFa ? 'گزارش سلامت و آدرس‌دهی دسته‌بندی‌ها' : 'Category URL & Catalog Health'}</span>
                    </h4>
                    <div className="space-y-2">
                      {categoryReportRows.map((row) => (
                        <div
                          key={row.cat.id}
                          className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-3 text-xs tabular-nums"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-[#1C1B18]">
                              {isFa ? row.cat.nameFa : row.cat.nameEn}
                              {!row.cat.isActive && (
                                <span className="ms-2 text-[10px] text-[#A66E24] font-bold">
                                  ({isFa ? 'غیرفعال' : 'Inactive'})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[#6E675F] truncate" dir="ltr">
                              /dotgallery/dotvisionx/{row.cat.slug} · engine:{row.cat.baseType}
                            </div>
                          </div>
                          <div className="text-end shrink-0 space-y-0.5">
                            <div className="font-bold text-[#9C7A54]">
                              {row.prodCount} {isFa ? 'اثر' : 'items'} ({row.catDiscounts} {isFa ? 'تخفیف‌دار' : 'disc'})
                            </div>
                            <div className="text-[10px] text-[#6E675F]">
                              {row.catHits} {isFa ? 'تعامل' : 'hits'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
                    <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <Percent className="w-4 h-4 text-[#9E3333]" />
                      <span>
                        {isFa
                          ? `دفتر نظارت تخفیف‌های زمان‌دار (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`
                          : `Timed Discounts Ledger (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`}
                      </span>
                    </h4>

                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-xl">
                          {isFa
                            ? 'در حال حاضر هیچ تخفیف فعال یا زمان‌بندی‌شده‌ای ثبت نشده است.'
                            : 'No active or scheduled discounts right now.'}
                        </div>
                      ) : (
                        <>
                          {[...activeColDiscounts, ...scheduledColDiscounts].map((col) => {
                            const owner = sellersList.find((s) => s.uid === col.sellerId);
                            const state = getDiscountScheduleState(col.discountPercent, col.discountStartsAt, col.discountEndsAt);
                            return (
                              <div
                                key={`col-${col.id}`}
                                className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs tabular-nums"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#1C1B18] truncate">
                                    [{isFa ? 'کالکشن' : 'Collection'}] {col.nameFa}
                                  </div>
                                  <div className="text-[10px] text-[#6E675F]">
                                    {owner?.displayName || col.sellerId}
                                    {col.discountEndsAt &&
                                      ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(col.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md font-black text-[11px] shrink-0 ${
                                    state === 'active' ? 'bg-[#9E3333] text-white' : 'bg-[#FAF1E2] text-[#A66E24]'
                                  }`}
                                >
                                  {col.discountPercent}% · {state === 'active' ? (isFa ? 'فعال' : 'Active') : isFa ? 'زمان‌بندی' : 'Scheduled'}
                                </span>
                              </div>
                            );
                          })}

                          {activeProdDiscounts.map((prod) => (
                            <div
                              key={`prod-${prod.id}`}
                              className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs tabular-nums"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[#1C1B18] truncate">
                                  [{isFa ? 'اثر' : 'Artwork'}] {isFa ? prod.titleFa : prod.titleEn}
                                </div>
                                <div className="text-[10px] text-[#6E675F]">
                                  {prod.sellerName}
                                  {prod.discountEndsAt &&
                                    ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(prod.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-[#9E3333] text-white font-black text-[11px] shrink-0">
                                {prod.discountPercent}%
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* SUB-TAB 2H: DEDICATED REAL-DATA SEO WORKSPACE */}
          {catalogSubTab === 'seo' && (
            <AdminSeoPanel
              isFa={isFa}
              categories={categories}
              onNavigateToTab={(tab) => setCatalogSubTab(tab)}
              onNotify={triggerFeedback}
              onGenerateArticle={generateAiArticle}
            />
          )}
        </div>
      )}

      {/* Admin Edit Product Modal */}
      {adminEditingProduct && (
        <EditProductModal
          product={adminEditingProduct}
          isFa={isFa}
          onClose={() => setAdminEditingProduct(null)}
          onSave={async (pid, updates) => {
            await updateProduct(pid, updates);
            triggerFeedback(isFa ? 'اثر با موفقیت ویرایش شد.' : 'Artwork updated.');
          }}
          onDelete={async (pid) => {
            await deleteProduct(pid);
            triggerFeedback(isFa ? 'اثر حذف شد.' : 'Artwork deleted.');
          }}
        />
      )}

      {/* Admin Confirm Delete Modal */}
      {adminDeletingProductConfirm && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={
            adminDeletingProductConfirm.titleFa || adminDeletingProductConfirm.titleEn || adminDeletingProductConfirm.id
          }
          isDeleting={isAdminDeletingProduct}
          onConfirm={async () => {
            setIsAdminDeletingProduct(true);
            try {
              await deleteProduct(adminDeletingProductConfirm.id);
              triggerFeedback(isFa ? 'اثر حذف شد.' : 'Artwork deleted.');
            } finally {
              setIsAdminDeletingProduct(false);
              setAdminDeletingProductConfirm(null);
            }
          }}
          onCancel={() => setAdminDeletingProductConfirm(null)}
        />
      )}
      {/* Admin New-Price Prompt Modal for Restocking */}
      {adminRestockTarget && (() => {
        const isInquiryRestock = resolveProductOrderingRules(adminRestockTarget, categories).priceInquiryOnly;
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleAdminConfirmRestock}
            className="w-full max-w-md rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
              <div>
                <h3 className="text-sm font-black text-[#1C1B18]">
                  {isInquiryRestock
                    ? isFa
                      ? 'بازگرداندن به موجودی (دسته استعلام قیمت)'
                      : 'Restock Artwork (Price Inquiry Mode)'
                    : isFa
                    ? 'بازگرداندن به موجودی + ثبت قیمت جدید (الزامی)'
                    : 'Restock & Confirm New Price'}
                </h3>
                <p className="text-xs text-[#6E675F] mt-1">
                  {isInquiryRestock
                    ? isFa
                      ? `دسته‌بندی اثر «${adminRestockTarget.titleFa}» روی استعلام قیمت است؛ ثبت قیمت جدید اختیاری است.`
                      : `"${adminRestockTarget.titleEn}" belongs to a Price Inquiry category; entering a reference price is optional.`
                    : isFa
                    ? `برای موجود کردن مجدد «${adminRestockTarget.titleFa}»، وارد کردن و تایید قیمت جدید الزامی است.`
                    : `Enter and confirm a new price to restore "${adminRestockTarget.titleEn}" to stock.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdminRestockTarget(null);
                  setAdminRestockPrice('');
                }}
                className="p-1.5 rounded-lg text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#1C1B18]">
                {isInquiryRestock
                  ? isFa
                    ? 'آخرین قیمت / قیمت مرجع (تومان - اختیاری)'
                    : 'Reference Price (Tomans, optional)'
                  : isFa
                  ? 'قیمت جدید (تومان) *'
                  : 'New Price (Tomans) *'}
              </span>
              <input
                type="number"
                min="0"
                step="1"
                required={!isInquiryRestock}
                autoFocus
                value={adminRestockPrice}
                onChange={(e) => setAdminRestockPrice(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 text-sm font-bold text-[#1C1B18] tabular-nums focus:outline-none focus:border-[#2B2623]"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAdminRestockTarget(null);
                  setAdminRestockPrice('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={adminRestockSubmitting}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {adminRestockSubmitting
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : isFa
                    ? 'تایید و موجود کردن'
                    : 'Confirm & Restock'}
                </span>
              </button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* Ban Customer Modal with Optional Ban Reason */}
      {banTargetCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleConfirmBanCustomer}
            className="w-full max-w-md rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
              <div className="flex items-center gap-2 text-[#9E3333]">
                <Ban className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'مسدودسازی حساب مجموعه‌دار' : 'Ban Collector Account'}
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {banTargetCustomer.displayName || banTargetCustomer.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBanTargetCustomer(null);
                  setBanReasonDraft('');
                }}
                className="p-1.5 rounded-lg text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#FAEAEA] border border-[#9E3333]/30 text-xs text-[#9E3333] leading-relaxed">
              {isFa
                ? 'پس از مسدودسازی، این کاربر امکان ورود، ارسال پیام چت، ثبت نظر یا ثبت سفارش جدید نخواهد داشت.'
                : 'Once banned, this user will be blocked from signing in, sending chat messages, posting reviews, or placing orders.'}
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#1C1B18]">
                {isFa ? 'دلیل مسدودیت (اختیاری — برای نمایش به کاربر)' : 'Ban Reason (Optional)'}
              </span>
              <textarea
                rows={3}
                value={banReasonDraft}
                onChange={(e) => setBanReasonDraft(e.target.value)}
                placeholder={isFa ? 'مثال: ارسال نظرات اسپم یا تخلف در ثبت سفارش...' : 'Reason shown to user...'}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 text-xs text-[#1C1B18] focus:outline-none focus:border-[#2B2623] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBanTargetCustomer(null);
                  setBanReasonDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={banSaving}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#9E3333] hover:bg-[#7E2626] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>
                  {banSaving
                    ? isFa
                      ? 'در حال اعمال...'
                      : 'Banning...'
                    : isFa
                    ? 'تایید و مسدودسازی حساب'
                    : 'Confirm Ban'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct Admin-to-Customer Message Modal */}
      {directMsgCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={(e) => handleSendDirectMessageToCustomer(e, false)}
            className="w-full max-w-md rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
              <div className="flex items-center gap-2 text-[#9C7A54]">
                <Send className={`w-5 h-5 ${isFa ? '-scale-x-100' : ''}`} />
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'ارسال پیام مستقیم به مجموعه‌دار' : 'Direct Message to Collector'}
                  </h3>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {directMsgCustomer.displayName || directMsgCustomer.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDirectMsgCustomer(null);
                  setDirectMsgDraft('');
                }}
                className="p-1.5 rounded-lg text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#1C1B18]">
                {isFa ? 'متن پیام پشتیبانی *' : 'Support Message *'}
              </span>
              <textarea
                rows={4}
                required
                autoFocus
                value={directMsgDraft}
                onChange={(e) => setDirectMsgDraft(e.target.value)}
                placeholder={
                  isFa
                    ? 'پیام خود را بنویسید؛ در ویجت گفتگوی مجموعه‌دار نمایش داده خواهد شد...'
                    : 'Write your message to this collector...'
                }
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 text-xs text-[#1C1B18] focus:outline-none focus:border-[#2B2623] resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDirectMsgCustomer(null);
                  setDirectMsgDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!directMsgDraft.trim() || sendingDirectMsg}
                onClick={(e) => handleSendDirectMessageToCustomer(e, true)}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#2B2623] bg-[#EFEAE0] text-[#9C7A54] hover:bg-[#EFE5D8] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{isFa ? 'ارسال و مشاهده ترد' : 'Send & Open Thread'}</span>
              </button>
              <button
                type="submit"
                disabled={!directMsgDraft.trim() || sendingDirectMsg}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {sendingDirectMsg
                    ? isFa
                      ? 'در حال ارسال...'
                      : 'Sending...'
                    : isFa
                    ? 'ارسال پیام'
                    : 'Send Message'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
