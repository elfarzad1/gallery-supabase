import { formatPriceInput, priceDigits } from '../../utils/priceInput';
import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useContactMessages } from '../../contexts/ContactMessagesContext';
import {
  allowedProductCategories,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import { ProductType, ProductItem, ProductSizeVariant, UserInteraction, ChatMessage, ProductStockStatus } from '../../types/database';
import { getCuratedHashtagGroups, getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import {
  analyzeImageFileDominantColors,
  DetectedColorSwatch,
  mergeDominantColorTags,
} from '../../utils/colorPalette';
import { CuratedHashtagGroupsPicker } from './CuratedHashtagGroupsPicker';
import { formatFileSize } from '../../utils/imageCompressor';
import {
  deleteImageFromStorage,
  formatGlbSizeMb,
  MAX_GLB_FILE_BYTES,
  uploadImageWithDetails,
} from '../../utils/storageUploader';
import { getSellerGlbStorageSummary, getSellerQuotaSummary } from '../../utils/sculptureHelpers';
import { translateText } from '../../utils/translationHelper';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import { storePath } from '../../utils/productPath';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import {
  fromDateTimeLocalInput,
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
  toDateTimeLocalInput,
} from '../../utils/discount';
import {
  buildUniqueProductTitlesFromFile,
  findDuplicateProductInStore,
  normalizeProductTitleKey,
} from '../../utils/productTitleUniqueness';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import ChatAttachmentImage from '../chat/ChatAttachmentImage';
import SellerQuotaAndChecklist from './seller/SellerQuotaAndChecklist';

const EditProductModal = lazy(() => import('./EditProductModal'));
const LocalOrdersPanel = lazy(() =>
  import('./LocalOrdersPanel').then((mod) => ({ default: mod.LocalOrdersPanel }))
);
const SculptureUploadSection = lazy(() =>
  import('./SculptureUploadSection').then((mod) => ({ default: mod.SculptureUploadSection }))
);
const SellerExhibitionsTab = lazy(() => import('./seller/SellerExhibitionsTab'));
const QuestionsManagementPanel = lazy(() => import('./QuestionsManagementPanel'));
const ReviewManagementPanel = lazy(() => import('../ReviewManagementPanel'));
import {
  Upload,
  Layers,
  Sparkles,
  Check,
  AlertTriangle,
  Grid,
  Plus,
  Eye,
  Edit,
  Trash2,
  ImageIcon,
  RefreshCw,
  Building2,
  Globe,
  ExternalLink,
  Copy,
  CheckCircle2,
  ShieldCheck,
  FileText,
  X,
  Tag,
  Lock,
  MessageSquare,
  Send,
  Package,
  HelpCircle,
  FolderKanban,
  Clock,
  Megaphone,
  Percent,
  ZoomIn,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Hash,
  Box,
  Landmark,
} from 'lucide-react';

export type SellerManagementSection = 'catalog' | 'comms';

export interface SellerPanelProps {
  isFa: boolean;
  products: ProductItem[];
  interactions: UserInteraction[];
  onAdd: (product: any) => Promise<void>;
  onLaunch: (category: ProductType, presetId: string) => void;
  onOpenProduct?: (product: ProductItem) => void;
  section?: SellerManagementSection;
  onSectionChange?: (section: SellerManagementSection) => void;
}

export function SellerPanel({
  isFa,
  products,
  interactions,
  onAdd,
  onLaunch,
  onOpenProduct,
  section,
  onSectionChange,
}: SellerPanelProps) {
  const {
    user,
    allUserProfiles,
    categories,
    activeCategories,
    storeCollections,
    createStoreCollection,
    updateStoreCollection,
    deleteStoreCollection,
    updateSellerProfile,
    updateProduct,
    deleteProduct,
    refreshCurrentUser,
  } = useAuth();
  const {
    sellerConversations,
    loadThreadMessages,
    sendSellerReply,
    markChatAsRead,
    unreadSellerChatCount,
    broadcastMessages,
    unreadBroadcastCount,
    markBroadcastsSeen,
    registerChatActivity,
  } = useContactMessages();

  const canDirectChat = Boolean(user?.allowDirectChat);
  const sellerBroadcasts = React.useMemo(
    () =>
      broadcastMessages.filter(
        (b) => b.broadcastScope === 'sellers' || b.broadcastScope === 'all'
      ),
    [broadcastMessages]
  );

  const [internalSection, setInternalSection] = useState<SellerManagementSection>('catalog');
  const activeSection = section ?? internalSection;
  const setActiveSection = (next: SellerManagementSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  // Sub-tabs within Section 1 ('catalog') and Section 2 ('comms')
  const [catalogSubTab, setCatalogSubTab] = useState<'products' | 'collections' | 'upload' | 'sculpture-upload' | 'exhibitions' | 'orders'>('products');
  const [commsSubTab, setCommsSubTab] = useState<'brand' | 'chat' | 'reviews' | 'questions'>('brand');

  const allowedCategories = allowedProductCategories(user, categories);
  const allowedCategoryDefs = activeCategories.filter((c) => allowedCategories.includes(c.slug));
  const regularAllowedCategoryDefs = allowedCategoryDefs.filter(
    (c) => resolveBaseType(c.slug, categories) !== 'sculpture'
  );
  const bulkAllowedCategoryDefs = regularAllowedCategoryDefs;

  useEffect(() => {
    if (catalogSubTab === 'upload' || catalogSubTab === 'sculpture-upload') {
      void refreshCurrentUser();
    }
  }, [catalogSubTab, refreshCurrentUser]);
  const myCollections = React.useMemo(
    () =>
      storeCollections
        .filter((c) => c.sellerId === user?.uid)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [storeCollections, user?.uid]
  );
  const maxCollections = user?.maxCollections ?? 5;
  const maxImageSizeMb = user?.maxImageSizeMb ?? 2.5;
  const maxImageSizeBytes = maxImageSizeMb * 1024 * 1024;
  const uploadLimit = user?.uploadLimit ?? 10;

  const notifyFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    showAppToast({
      type: isError ? 'error' : 'success',
      title: text,
    });
    setTimeout(() => setFeedback(null), 4500);
  };

  const notifyAutoCompressIfOversized = (files: File[]) => {
    const oversized = files.filter((f) => f.size > maxImageSizeBytes);
    if (oversized.length > 0) {
      showAppToast({
        type: 'info',
        title: isFa
          ? 'تصویر انتخاب‌شده از سقف مجاز گالری بزرگ‌تر است و به‌صورت خودکار بهینه‌سازی می‌شود.'
          : 'Selected image exceeds your limit and will be auto-compressed.',
        message: isFa
          ? `سقف فعلی حساب شما ${maxImageSizeMb} مگابایت است؛ برای آپلود تصاویر با حجم بالاتر از ادمین درخواست افزایش سقف دهید.`
          : `Current limit is ${maxImageSizeMb} MB. Request a higher limit from Admin if needed.`,
      });
    }
  };

  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [deletingSellerProduct, setDeletingSellerProduct] = useState<ProductItem | null>(null);
  const [isDeletingSellerProduct, setIsDeletingSellerProduct] = useState(false);

  // Phase 4: Inline quick price edit & stock lifecycle controls
  const [inlinePriceEditId, setInlinePriceEditId] = useState<string | null>(null);
  const [inlinePriceDraft, setInlinePriceDraft] = useState('');
  const [savingInlinePriceId, setSavingInlinePriceId] = useState<string | null>(null);
  const [stockSavingId, setStockSavingId] = useState<string | null>(null);
  const [restockTargetProduct, setRestockTargetProduct] = useState<ProductItem | null>(null);
  const [restockPriceDraft, setRestockPriceDraft] = useState('');
  const [restockingSubmitting, setRestockingSubmitting] = useState(false);

  const [uploadMode, setUploadMode] = useState<'single' | 'bulk'>('single');
  const [singleUploadProgress, setSingleUploadProgress] = useState<number | null>(null);
  const [sellerSearch, setSellerSearch] = useState('');
  const [sellerPage, setSellerPage] = useState(1);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Post-upload multi-select bulk hashtagging states
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [showPostBulkTagPanel, setShowPostBulkTagPanel] = useState(false);
  const [postBulkTagMode, setPostBulkTagMode] = useState<'append' | 'replace' | 'remove'>('append');
  const [postBulkTags, setPostBulkTags] = useState<string[]>([]);
  const [postBulkTagInput, setPostBulkTagInput] = useState('');
  const [postBulkTagSaving, setPostBulkTagSaving] = useState(false);
  const [postBulkTagProgress, setPostBulkTagProgress] = useState<{ current: number; total: number } | null>(null);

  const handleStartInlinePriceEdit = (prod: ProductItem) => {
    setInlinePriceEditId(prod.id);
    setInlinePriceDraft(prod.price != null ? String(prod.price) : '');
  };

  const handleSaveInlinePrice = async (prod: ProductItem) => {
    const trimmed = inlinePriceDraft.trim();
    if (!trimmed || !/^\d+$/.test(trimmed)) {
      notifyFeedback(
        isFa ? 'مبلغ قیمت باید یک عدد صحیح غیرمنفی (به تومان) وارد شود.' : 'Price must be a valid non-negative integer.',
        true
      );
      return;
    }
    const numericPrice = Number(trimmed);
    if (!Number.isSafeInteger(numericPrice) || numericPrice < 0) {
      notifyFeedback(
        isFa ? 'مبلغ قیمت واردشده معتبر نیست.' : 'Invalid price amount.',
        true
      );
      return;
    }
    setSavingInlinePriceId(prod.id);
    try {
      await updateProduct(prod.id, { price: numericPrice });
      setInlinePriceEditId(null);
      setInlinePriceDraft('');
      notifyFeedback(
        isFa
          ? `قیمت «${prod.titleFa}» به ${numericPrice.toLocaleString('fa-IR')} تومان بروزرسانی شد.`
          : `Price updated to ${numericPrice.toLocaleString('en-US')} Tomans.`
      );
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در ثبت سریع قیمت' : 'Failed to update price'), true);
    } finally {
      setSavingInlinePriceId(null);
    }
  };

  const handleQuickStockChange = async (prod: ProductItem, nextStatus: ProductStockStatus) => {
    const currentStatus = getEffectiveStockStatus(prod);
    if (nextStatus === currentStatus) return;

    if (currentStatus !== 'in_stock' && nextStatus === 'in_stock') {
      setRestockTargetProduct(prod);
      setRestockPriceDraft(prod.price != null ? String(prod.price) : '');
      return;
    }

    if (nextStatus === 'out_of_stock_permanent') {
      const ok = await requestAppConfirm({
        title: isFa ? 'ثبت ناموجود دائمی (غیرقابل تمدید)' : 'Mark Permanently Out of Stock',
        message: isFa
          ? `آیا مطمئن هستید اثر «${prod.titleFa}» به عنوان ناموجود غیرقابل تمدید ثبت شود؟ این اثر بلافاصله از دید مجموعه‌داران و جستجو مخفی می‌شود و برای بازگرداندن آن ثبت قیمت جدید الزامی خواهد بود.`
          : `Mark "${prod.titleEn}" as permanently out of stock? It will be hidden immediately from collectors and search.`,
        confirmLabel: isFa ? 'تایید و مخفی‌سازی' : 'Confirm',
        cancelLabel: isFa ? 'انصراف' : 'Cancel',
        isDanger: true,
        isFa,
      });
      if (!ok) return;
    }

    setStockSavingId(prod.id);
    try {
      await updateProduct(prod.id, { stockStatus: nextStatus });
      if (nextStatus === 'out_of_stock_renewable') {
        notifyFeedback(
          isFa
            ? 'این اثر ناموجود قابل تمدید ثبت شد؛ شما ۱ ماه فرصت دارید موجودی را تمدید و قیمت جدید ثبت کنید، در غیر این صورت برای مجموعه‌داران نمایش داده نمی‌شود.'
            : 'Marked out of stock (renewable). You have 30 days to restock with a new price before it is hidden.'
        );
      } else {
        notifyFeedback(
          isFa
            ? 'اثر به عنوان ناموجود دائمی ثبت شد و از ویترین مجموعه‌داران مخفی گردید.'
            : 'Artwork marked permanently out of stock and hidden from collectors.'
        );
      }
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در تغییر وضعیت موجودی' : 'Failed to update stock status'), true);
    } finally {
      setStockSavingId(null);
    }
  };

  const handleConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTargetProduct) return;
    const isInquiryRestock = resolveProductOrderingRules(restockTargetProduct, categories).priceInquiryOnly;
    const trimmed = restockPriceDraft.trim();
    if (!isInquiryRestock && (!trimmed || !/^\d+$/.test(trimmed))) {
      notifyFeedback(
        isFa
          ? 'برای موجود کردن مجدد اثر، وارد کردن و تایید قیمت جدید الزامی است.'
          : 'A valid new integer price is required to restock this artwork.',
        true
      );
      return;
    }
    let nextPrice: number | null = null;
    if (trimmed) {
      if (!/^\d+$/.test(trimmed)) {
        notifyFeedback(isFa ? 'مبلغ قیمت واردشده نامعتبر است.' : 'Invalid price.', true);
        return;
      }
      nextPrice = Number(trimmed);
      if (!Number.isSafeInteger(nextPrice) || nextPrice < 0) {
        notifyFeedback(isFa ? 'مبلغ قیمت واردشده نامعتبر است.' : 'Invalid price.', true);
        return;
      }
    }

    setRestockingSubmitting(true);
    try {
      await updateProduct(restockTargetProduct.id, {
        stockStatus: 'in_stock',
        ...(nextPrice !== null ? { price: nextPrice } : isInquiryRestock ? { price: null } : {}),
      });
      notifyFeedback(
        nextPrice !== null
          ? isFa
            ? `اثر «${restockTargetProduct.titleFa}» با قیمت جدید ${nextPrice.toLocaleString('fa-IR')} تومان دوباره موجود شد.`
            : `"${restockTargetProduct.titleEn}" restocked at ${nextPrice.toLocaleString('en-US')} Tomans.`
          : isFa
          ? `اثر «${restockTargetProduct.titleFa}» در حالت استعلام قیمت موجود شد.`
          : `"${restockTargetProduct.titleEn}" restocked in Price Inquiry mode.`
      );
      setRestockTargetProduct(null);
      setRestockPriceDraft('');
    } catch (err: any) {
      notifyFeedback(err?.message || (isFa ? 'خطا در موجود کردن اثر' : 'Failed to restock artwork'), true);
    } finally {
      setRestockingSubmitting(false);
    }
  };

  // Brand Profile states (Name is immutable for Sellers)
  const [compLogo, setCompLogo] = useState(user?.companyLogo || '');
  const [compSlogan, setCompSlogan] = useState(user?.companySlogan || '');
  const [compDesc, setCompDesc] = useState(user?.companyDescription || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedBrandUrl, setCopiedBrandUrl] = useState(false);
  const compLogoFileInputRef = useRef<HTMLInputElement>(null);

  // Store Collections CRUD states
  const [newColNameFa, setNewColNameFa] = useState('');
  const [newColNameEn, setNewColNameEn] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [newColDiscountPct, setNewColDiscountPct] = useState('');
  const [newColDiscountStarts, setNewColDiscountStarts] = useState('');
  const [newColDiscountEnds, setNewColDiscountEnds] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColNameFa, setEditColNameFa] = useState('');
  const [editColNameEn, setEditColNameEn] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [editColDiscountPct, setEditColDiscountPct] = useState('');
  const [editColDiscountStarts, setEditColDiscountStarts] = useState('');
  const [editColDiscountEnds, setEditColDiscountEnds] = useState('');
  const [savingCol, setSavingCol] = useState(false);

  // Seller Chat Inbox states
  const [selectedChatThreadId, setSelectedChatThreadId] = useState<string | null>(null);
  const [chatThreadMessages, setChatThreadMessages] = useState<ChatMessage[]>([]);
  const [chatThreadLoading, setChatThreadLoading] = useState(false);
  const [sellerChatInput, setSellerChatInput] = useState('');
  const [sendingSellerReply, setSendingSellerReply] = useState(false);

  useEffect(() => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
    }
  }, [user]);

  useEffect(() => {
    if (!selectedChatThreadId) return;
    let active = true;
    setChatThreadLoading(true);
    loadThreadMessages(selectedChatThreadId, 'seller')
      .then((msgs) => {
        if (active) setChatThreadMessages(msgs);
      })
      .finally(() => {
        if (active) setChatThreadLoading(false);
      });
    markChatAsRead(selectedChatThreadId, 'seller').catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedChatThreadId]);

  useEffect(() => {
    const active = activeSection === 'comms' && commsSubTab === 'chat';
    registerChatActivity('seller-comms-chat', active);
    return () => {
      registerChatActivity('seller-comms-chat', false);
    };
  }, [activeSection, commsSubTab, registerChatActivity]);

  useEffect(() => {
    if (activeSection === 'comms' && commsSubTab === 'chat' && unreadBroadcastCount > 0) {
      markBroadcastsSeen();
    }
  }, [activeSection, commsSubTab, unreadBroadcastCount, markBroadcastsSeen]);

  const handleSendSellerChatReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canDirectChat || !selectedChatThreadId || !sellerChatInput.trim() || sendingSellerReply) return;
    setSendingSellerReply(true);
    const text = sellerChatInput.trim();
    setSellerChatInput('');
    try {
      const ok = await sendSellerReply(selectedChatThreadId, text);
      if (ok) {
        const updated = await loadThreadMessages(selectedChatThreadId, 'seller');
        setChatThreadMessages(updated);
      } else {
        showAppToast({
          type: 'error',
          title: isFa ? 'ارسال پیام انجام نشد.' : 'Failed to send message.',
        });
      }
    } finally {
      setSendingSellerReply(false);
    }
  };

  const handleResetBrandForm = () => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
      showAppToast({
        type: 'info',
        title: isFa ? 'تغییرات فرم بازنشانی شد.' : 'Form reset to saved values.',
      });
    }
  };

  const handleCopyBrandLink = () => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com';
    const canonicalStorePath = user ? storePath(user, allUserProfiles) : '/dotgallery';
    const fullUrl = `${baseUrl}${canonicalStorePath}`;

    try {
      navigator.clipboard.writeText(fullUrl);
      setCopiedBrandUrl(true);
      setTimeout(() => setCopiedBrandUrl(false), 2500);
      showAppToast({
        type: 'success',
        title: isFa ? 'لینک اختصاصی گالری کپی شد.' : 'Gallery URL copied to clipboard.',
      });
    } catch {
      // clipboard fallback
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    try {
      showAppToast({
        type: 'info',
        title: isFa ? 'در حال بهینه‌سازی و آپلود لوگوی برند...' : 'Optimizing & uploading brand logo...',
      });
      const result = await uploadImageWithDetails(file, `logo-${user?.uid || 'seller'}`, {
        maxBytes: maxImageSizeBytes,
        purpose: 'profile-asset',
      });
      setCompLogo(result.url);
      showAppToast({
        type: 'success',
        title: result.wasCompressed
          ? isFa
            ? 'لوگوی گالری بهینه‌سازی و با موفقیت آپلود شد.'
            : 'Brand logo auto-compressed & uploaded.'
          : isFa
          ? 'لوگوی گالری با موفقیت آپلود شد.'
          : 'Brand logo uploaded successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در آپلود لوگو به فضای ابری' : 'Failed to upload brand logo.',
        message: err?.message,
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      // Display name is intentionally excluded here: only Admin may change seller store names after creation
      await updateSellerProfile({
        companyLogo: compLogo,
        companySlogan: compSlogan,
        companyDescription: compDesc,
      });
      showAppToast({
        type: 'success',
        title: isFa ? 'اطلاعات هویتی گالری با موفقیت ذخیره شد.' : 'Gallery profile saved successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره‌سازی پروفایل' : 'Failed to save profile',
        message: err.message,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // Form states for Single Upload
  const [titleFa, setTitleFa] = useState('');
  const [price, setPrice] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descFa, setDescFa] = useState('');
  const [descEn, setDescEn] = useState('');
  const initialAllowedCategory = (regularAllowedCategoryDefs[0]?.slug || 'rug') as ProductType;
  const initialSingleMaterial =
    getMaterialsForCategory(initialAllowedCategory, categories)[0]?.value || 'carpet';
  const [category, setCategory] = useState<ProductType>(initialAllowedCategory);
  const [color, setColor] = useState('#880d1e');
  const [material, setMaterial] = useState(initialSingleMaterial);
  const [imageUrl, setImageUrl] = useState('');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const singlePreviewUrlRef = useRef<string | null>(null);
  const [width, setWidth] = useState<string>('150');
  const [height, setHeight] = useState<string>('220');
  const [singleUnitLabelFa, setSingleUnitLabelFa] = useState('');
  const [singleUnitLabelEn, setSingleUnitLabelEn] = useState('');
  const [singleMaxOrderQty, setSingleMaxOrderQty] = useState('');
  const [singleSizeVariants, setSingleSizeVariants] = useState<ProductSizeVariant[]>([]);
  const [singleImageAspect, setSingleImageAspect] = useState<number | null>(null);

  const setSinglePreviewObjectUrl = (nextUrl: string | null) => {
    if (singlePreviewUrlRef.current && singlePreviewUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(singlePreviewUrlRef.current);
    }
    singlePreviewUrlRef.current = nextUrl;
    setUploadedImage(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (singlePreviewUrlRef.current && singlePreviewUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(singlePreviewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const activeSrc = uploadedImage || imageUrl;
    if (activeSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          const aspect = img.naturalWidth / img.naturalHeight;
          setSingleImageAspect(aspect);
          const wNum = parseFloat(width) || 150;
          setHeight(Math.round(wNum / aspect).toString());
        }
      };
      img.src = activeSrc;
    } else {
      setSingleImageAspect(null);
    }
  }, [uploadedImage, imageUrl]);

  const handleSingleWidthChange = (val: string) => {
    setWidth(val);
    const wNum = parseFloat(val);
    if (wNum && singleImageAspect && wNum > 0) {
      setHeight(Math.round(wNum / singleImageAspect).toString());
    }
  };

  const handleSingleHeightChange = (val: string) => {
    setHeight(val);
    const hNum = parseFloat(val);
    if (hNum && singleImageAspect && hNum > 0) {
      setWidth(Math.round(hNum * singleImageAspect).toString());
    }
  };

  const resolveHashtagLabel = (tag: { en: string; fa: string }) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';

  const singleValidMaterials = React.useMemo(
    () => getMaterialsForCategory(category, categories),
    [category, categories]
  );
  const activeSingleMaterial = singleValidMaterials.some((m) => m.value === material)
    ? material
    : (singleValidMaterials[0]?.value || material);

  const singleHashtagGroups = React.useMemo(
    () => getCuratedHashtagGroups(category, activeSingleMaterial, categories),
    [category, activeSingleMaterial, categories]
  );

  const singlePredefinedTags = React.useMemo(
    () => getPredefinedTags(category, activeSingleMaterial, categories),
    [category, activeSingleMaterial, categories]
  );

  const singleTagSyncKey = `${category}::${activeSingleMaterial}::${isFa}::${singlePredefinedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastSingleTagSyncKeyRef = useRef<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    getPredefinedTags(initialAllowedCategory, initialSingleMaterial, categories)
      .slice(0, 4)
      .map((t) => (isFa ? t.fa?.trim() || t.en?.trim() : t.en?.trim() || t.fa?.trim()) || '')
      .filter(Boolean)
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [singleDetectedColors, setSingleDetectedColors] = useState<DetectedColorSwatch[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeSingleMaterial !== material) {
      setMaterial(activeSingleMaterial);
    }
    if (lastSingleTagSyncKeyRef.current !== singleTagSyncKey) {
      lastSingleTagSyncKeyRef.current = singleTagSyncKey;
      const baseDefaults = singlePredefinedTags
        .slice(0, 4)
        .map(resolveHashtagLabel)
        .filter(Boolean);
      setSelectedTags(
        singleDetectedColors.length > 0
          ? mergeDominantColorTags(baseDefaults, singleDetectedColors, isFa ? 'fa' : 'en')
          : baseDefaults
      );
    }
  }, [activeSingleMaterial, material, singleTagSyncKey, singlePredefinedTags, isFa]);

  const singleBaseType = resolveBaseType(category, categories);
  useEffect(() => {
    const isSingle = singleBaseType === 'rug' || singleBaseType === 'table-rug';
    setWidth(isSingle ? '150' : '60');
    setHeight(isSingle ? '220' : '60');
  }, [category, singleBaseType]);

  // Phase 3.3: Unified 10-Row Bulk Upload states with per-row progress, hashtags & recovery
  type BulkRowStatus = 'pending' | 'uploading' | 'completed' | 'error';
  type BulkRowItem = {
    id: string;
    file: File;
    previewUrl: string;
    titleFa: string;
    titleEn: string;
    descriptionFa: string;
    price: string;
    material: string;
    width: string;
    height: string;
    color?: string;
    detectedColors?: DetectedColorSwatch[];
    tags: string[];
    aspect?: number;
    status: BulkRowStatus;
    progress: number;
    errorMessage?: string;
    wasCompressed?: boolean;
  };

  const parseHashtagTokens = (raw: string): string[] => {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const parts =
      !trimmed.includes(',') && !trimmed.includes('،') && (trimmed.match(/#/g)?.length || 0) > 1
        ? trimmed.split('#')
        : trimmed.split(/[,،\n]+/);
    const out: string[] = [];
    const seen = new Set<string>();
    for (const part of parts) {
      const clean = part.trim().replace(/^#+/, '').slice(0, 100);
      if (clean && !clean.startsWith('collection:') && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        out.push(clean);
      }
    }
    return out;
  };

  const [bulkRows, setBulkRows] = useState<BulkRowItem[]>([]);
  const bulkRowsRef = useRef<BulkRowItem[]>([]);
  useEffect(() => {
    bulkRowsRef.current = bulkRows;
  }, [bulkRows]);

  useEffect(() => {
    return () => {
      bulkRowsRef.current.forEach((row) => {
        if (row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
    };
  }, []);

  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  const initialBulkCategory = (bulkAllowedCategoryDefs[0]?.slug || allowedCategories[0] || 'rug') as ProductType;
  const [bulkSharedCategory, setBulkSharedCategory] = useState<ProductType>(initialBulkCategory);
  const [bulkSharedCollectionId, setBulkSharedCollectionId] = useState<string>('');
  const [bulkHashtagMode, setBulkHashtagMode] = useState<'shared' | 'individual'>('shared');

  const bulkDefaultMaterial = React.useMemo(
    () => getMaterialsForCategory(bulkSharedCategory, categories)[0]?.value || 'carpet',
    [bulkSharedCategory, categories]
  );
  const bulkHashtagGroups = React.useMemo(
    () => getCuratedHashtagGroups(bulkSharedCategory, bulkDefaultMaterial, categories),
    [bulkSharedCategory, bulkDefaultMaterial, categories]
  );
  const bulkSuggestedTags = React.useMemo(
    () => getPredefinedTags(bulkSharedCategory, bulkDefaultMaterial, categories),
    [bulkSharedCategory, bulkDefaultMaterial, categories]
  );
  const bulkStarterTags = React.useMemo(
    () =>
      bulkSuggestedTags
        .slice(0, 4)
        .map(resolveHashtagLabel)
        .filter((tag) => Boolean(tag) && !tag.startsWith('collection:')),
    [bulkSuggestedTags, isFa]
  );
  const bulkTagSyncKey = `${bulkSharedCategory}::${bulkDefaultMaterial}::${isFa}::${bulkSuggestedTags
    .map((t) => `${t.fa}|${t.en}`)
    .join('||')}`;
  const lastBulkTagSyncKeyRef = useRef<string>('');

  const [bulkSharedTags, setBulkSharedTags] = useState<string[]>(() => bulkStarterTags);
  const [bulkSharedTagInput, setBulkSharedTagInput] = useState('');
  const [bulkRowTagDrafts, setBulkRowTagDrafts] = useState<Record<string, string>>({});
  const [bulkSubmitProgress, setBulkSubmitProgress] = useState<{ current: number; total: number } | null>(null);
  const [bulkTranslatingRowId, setBulkTranslatingRowId] = useState<string | null>(null);
  const [bulkPreviewRowId, setBulkPreviewRowId] = useState<string | null>(null);

  useEffect(() => {
    const allowed = allowedProductCategories(user, categories);
    const nonSculptureAllowed = allowed.filter((slug) => resolveBaseType(slug, categories) !== 'sculpture');
    if (nonSculptureAllowed.length && !nonSculptureAllowed.includes(category)) {
      setCategory(nonSculptureAllowed[0]);
    }
    if (nonSculptureAllowed.length && !nonSculptureAllowed.includes(bulkSharedCategory)) {
      setBulkSharedCategory(nonSculptureAllowed[0]);
    }
  }, [user?.uid, user?.allowedCategories, user?.sculptureArEnabled, user?.sculptureArLimit, categories, category, bulkSharedCategory]);

  useEffect(() => {
    if (lastBulkTagSyncKeyRef.current !== bulkTagSyncKey) {
      lastBulkTagSyncKeyRef.current = bulkTagSyncKey;
      setBulkSharedTags(bulkStarterTags);
      if (bulkHashtagMode === 'shared') {
        setBulkRows((prev) =>
          prev.map((row) =>
            row.status !== 'completed' ? { ...row, tags: bulkStarterTags } : row
          )
        );
      }
    }
  }, [bulkTagSyncKey, bulkStarterTags, bulkHashtagMode]);

  const handleBulkSharedCategoryChange = (nextCategory: ProductType) => {
    setBulkSharedCategory(nextCategory);
    const validMats = getMaterialsForCategory(nextCategory, categories);
    const defaultMat = validMats[0]?.value || 'carpet';
    const nextStarterTags = getPredefinedTags(nextCategory, defaultMat, categories)
      .slice(0, 4)
      .map((t) => (isFa ? t.fa : t.en))
      .filter((tag) => !tag.startsWith('collection:'));
    setBulkSharedTags(nextStarterTags);
    setBulkRows((prev) =>
      prev.map((row) => ({
        ...row,
        material: validMats.some((m) => m.value === row.material) ? row.material : defaultMat,
        ...(row.status !== 'completed' && bulkHashtagMode === 'shared' ? { tags: nextStarterTags } : {}),
      }))
    );
  };

  const handleBulkSharedTagsUpdate = (updater: (prev: string[]) => string[]) => {
    setBulkSharedTags((prev) => {
      const next = updater(prev).filter((tag) => !tag.startsWith('collection:'));
      setBulkRows((rows) =>
        rows.map((row) => (row.status !== 'completed' ? { ...row, tags: next } : row))
      );
      return next;
    });
  };

  const handleBulkHashtagModeChange = (mode: 'shared' | 'individual') => {
    setBulkHashtagMode(mode);
    if (mode === 'shared') {
      setBulkRows((rows) =>
        rows.map((row) => (row.status !== 'completed' ? { ...row, tags: [...bulkSharedTags] } : row))
      );
    }
  };

  const handleCopyTagsToAllRows = (tags: string[]) => {
    const clean = [...new Set(tags.filter((t) => Boolean(t.trim()) && !t.startsWith('collection:')))];
    setBulkSharedTags(clean);
    setBulkRows((rows) =>
      rows.map((row) => (row.status !== 'completed' ? { ...row, tags: clean } : row))
    );
    showAppToast({
      type: 'info',
      title: isFa ? 'هشتگ‌ها روی تمام ردیف‌های منتظر اعمال شد.' : 'Hashtags applied to all pending rows.',
    });
  };

  const updateBulkRow = (id: string, updates: Partial<BulkRowItem>) => {
    setBulkRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...updates } : row)));
  };

  const handleBulkRowWidthChange = (row: BulkRowItem, nextW: string) => {
    const wNum = parseFloat(nextW);
    if (wNum && row.aspect && wNum > 0) {
      updateBulkRow(row.id, { width: nextW, height: Math.round(wNum / row.aspect).toString() });
    } else {
      updateBulkRow(row.id, { width: nextW });
    }
  };

  const handleBulkRowHeightChange = (row: BulkRowItem, nextH: string) => {
    const hNum = parseFloat(nextH);
    if (hNum && row.aspect && hNum > 0) {
      updateBulkRow(row.id, { height: nextH, width: Math.round(hNum * row.aspect).toString() });
    } else {
      updateBulkRow(row.id, { height: nextH });
    }
  };

  const removeBulkRow = (id: string) => {
    setBulkRows((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target && target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((r) => r.id !== id);
    });
    if (bulkPreviewRowId === id) {
      setBulkPreviewRowId(null);
    }
  };

  const handleClearCompletedBulkRows = () => {
    setBulkRows((prev) => {
      prev.forEach((row) => {
        if (row.status === 'completed' && row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
      return prev.filter((r) => r.status !== 'completed');
    });
  };

  const clearBulkRows = () => {
    setBulkRows((prev) => {
      prev.forEach((row) => {
        if (row.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(row.previewUrl);
        }
      });
      return [];
    });
    setBulkPreviewRowId(null);
    setBulkSubmitProgress(null);
  };

  const sellerProducts = products.filter((p) => p.sellerId === user?.uid);
  const sellerQuota = getSellerQuotaSummary(products, user, categories);
  const sellerSculptures = sellerProducts.filter(
    (p) => resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories) === 'sculpture'
  );
  const sculptureArEnabled = sellerQuota.sculptureArEnabled;
  const sculptureArLimit = sellerQuota.sculptureLimit;
  const maxGlbMb = Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024));
  const glbStorageSummary = getSellerGlbStorageSummary(
    products,
    user?.uid,
    categories,
    sculptureArLimit,
    MAX_GLB_FILE_BYTES
  );
  const remainingSlots = sellerQuota.remainingRegularSlots;
  const maxBulkAllowed = Math.min(10, remainingSlots);
  const filteredSellerProducts = sellerProducts.filter((product) =>
    [product.titleFa, product.titleEn, product.category, product.material, ...(product.tags || [])].some((value) =>
      value?.toLowerCase().includes(sellerSearch.trim().toLowerCase())
    )
  );
  const sellerPageCount = Math.max(1, Math.ceil(filteredSellerProducts.length / 20));
  const currentSellerPage = Math.min(sellerPage, sellerPageCount);
  const visibleSellerProducts = filteredSellerProducts.slice(
    (currentSellerPage - 1) * 20,
    currentSellerPage * 20
  );

  const selectedSellerProductObjects = React.useMemo(() => {
    const idSet = new Set(selectedProductIds);
    return sellerProducts.filter((p) => idSet.has(p.id));
  }, [sellerProducts, selectedProductIds]);

  const suggestedPostBulkTags = React.useMemo(() => {
    const targetList =
      selectedSellerProductObjects.length > 0
        ? selectedSellerProductObjects
        : visibleSellerProducts.slice(0, 5);
    const map = new Map<string, { en: string; fa: string }>();
    targetList.forEach((p) => {
      const catSlug = getEffectiveProductCategorySlug(p, categories);
      getPredefinedTags(catSlug, p.material || 'carpet', categories).forEach((tag) => {
        const key = `${tag.en}|${tag.fa}`;
        if (!map.has(key)) map.set(key, tag);
      });
    });
    if (map.size === 0) {
      getPredefinedTags(allowedCategories[0] || 'rug', 'carpet', categories).forEach((tag) => {
        map.set(`${tag.en}|${tag.fa}`, tag);
      });
    }
    return Array.from(map.values()).slice(0, 18);
  }, [selectedSellerProductObjects, visibleSellerProducts, categories, allowedCategories]);

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleApplyPostBulkTags = async () => {
    if (selectedSellerProductObjects.length === 0) {
      notifyFeedback(
        isFa ? 'ابتدا حداقل یک اثر را برای هشتگ‌گذاری جمعی انتخاب کنید.' : 'Select at least one artwork first.',
        true
      );
      return;
    }
    const pendingInputTags = parseHashtagTokens(postBulkTagInput);
    const effectiveTags = Array.from(new Set([...postBulkTags, ...pendingInputTags]));

    if (postBulkTagMode !== 'replace' && effectiveTags.length === 0) {
      notifyFeedback(
        isFa ? 'حداقل یک هشتگ انتخاب یا تایپ کنید.' : 'Select or enter at least one hashtag.',
        true
      );
      return;
    }

    setPostBulkTagSaving(true);
    setPostBulkTagProgress({ current: 0, total: selectedSellerProductObjects.length });
    let updatedCount = 0;

    try {
      for (let i = 0; i < selectedSellerProductObjects.length; i++) {
        const prod = selectedSellerProductObjects[i];
        setPostBulkTagProgress({ current: i + 1, total: selectedSellerProductObjects.length });
        const existingClean = (prod.tags || []).filter((t) => !t.startsWith('collection:'));
        let nextTags: string[] = existingClean;

        if (postBulkTagMode === 'append') {
          const seen = new Set(existingClean.map((t) => t.toLowerCase()));
          nextTags = [...existingClean];
          for (const tag of effectiveTags) {
            if (!seen.has(tag.toLowerCase())) {
              seen.add(tag.toLowerCase());
              nextTags.push(tag);
            }
          }
        } else if (postBulkTagMode === 'replace') {
          nextTags = [...effectiveTags];
        } else if (postBulkTagMode === 'remove') {
          const removeSet = new Set(effectiveTags.map((t) => t.toLowerCase()));
          nextTags = existingClean.filter((t) => !removeSet.has(t.toLowerCase()));
        }

        const unchanged =
          nextTags.length === existingClean.length &&
          nextTags.every((t, idx) => t === existingClean[idx]);
        if (!unchanged) {
          await updateProduct(prod.id, { tags: nextTags });
          updatedCount++;
        }
      }

      if (pendingInputTags.length > 0) {
        setPostBulkTags(effectiveTags);
        setPostBulkTagInput('');
      }

      notifyFeedback(
        updatedCount > 0
          ? isFa
            ? `هشتگ‌های ${updatedCount} اثر انتخاب‌شده با موفقیت بروزرسانی شد.`
            : `Updated hashtags for ${updatedCount} selected artwork(s).`
          : isFa
          ? 'تغییری در هشتگ‌های آثار انتخاب‌شده لازم نبود.'
          : 'No hashtag changes were needed.'
      );
    } catch (err: any) {
      notifyFeedback(
        err?.message || (isFa ? 'خطا در بروزرسانی جمعی هشتگ‌ها' : 'Failed to update bulk hashtags'),
        true
      );
    } finally {
      setPostBulkTagSaving(false);
      setPostBulkTagProgress(null);
    }
  };

  const applySingleFileColors = async (file: File) => {
    try {
      const result = await analyzeImageFileDominantColors(file);
      setColor(result.primaryColorHex);
      setSingleDetectedColors(result.colors);
      if (result.colors.length > 0) {
        setSelectedTags((prev) => mergeDominantColorTags(prev, result.colors, isFa ? 'fa' : 'en'));
      }
    } catch {
      // non-blocking fallback if image cannot be decoded on canvas
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    setSelectedFile(file);
    setImageUrl('');
    setSinglePreviewObjectUrl(URL.createObjectURL(file));
    void applySingleFileColors(file);
    showAppToast({
      type: 'info',
      title: isFa ? 'پیش‌نمایش تصویر و تشخیص خودکار ۲ رنگ غالب آماده شد.' : 'Preview ready with 2-color palette detection.',
    });
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    setSelectedFile(file);
    setImageUrl('');
    setSinglePreviewObjectUrl(URL.createObjectURL(file));
    void applySingleFileColors(file);
    showAppToast({
      type: 'info',
      title: isFa ? 'پیش‌نمایش تصویر و تشخیص خودکار ۲ رنگ غالب آماده شد.' : 'Preview ready with 2-color palette detection.',
    });
  };

  const handleTranslateField = async (text: string, targetLang: 'fa' | 'en', setter: (val: string) => void) => {
    if (!text || !text.trim()) return;
    setIsTranslating(true);
    try {
      const translated = await translateText(text, targetLang);
      setter(translated);
    } catch {
      // ignore translation error
    } finally {
      setIsTranslating(false);
    }
  };

  const handleTranslateBulkRowField = async (rowId: string, text: string, targetLang: 'fa' | 'en') => {
    if (!text || !text.trim()) return;
    setBulkTranslatingRowId(rowId);
    try {
      const translated = await translateText(text, targetLang);
      if (targetLang === 'en') {
        updateBulkRow(rowId, { titleEn: translated });
      } else {
        updateBulkRow(rowId, { titleFa: translated });
      }
    } catch {
      // ignore translation error
    } finally {
      setBulkTranslatingRowId(null);
    }
  };

  const handleBulkFilesSelect = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    if (!allowedCategories.length) {
      notifyFeedback(
        isFa ? 'هیچ دسته‌ای برای شما فعال نیست؛ با مدیریت تماس بگیرید.' : 'No artwork category is enabled for your account.',
        true
      );
      return;
    }

    if (remainingSlots <= 0) {
      notifyFeedback(
        isFa
          ? `سهمیه ثبت اثر گالری شما (${uploadLimit} اثر) تکمیل شده است. برای افزودن آثار جدید از ادمین درخواست افزایش سقف دهید.`
          : `Your upload quota (${uploadLimit} artworks) is full. Contact Admin to increase your limit.`,
        true
      );
      return;
    }

    const availableInBatch = Math.max(0, maxBulkAllowed - bulkRows.length);
    if (availableInBatch <= 0) {
      notifyFeedback(
        isFa
          ? `حداکثر ${maxBulkAllowed} تصویر متناسب با سهمیه باقی‌مانده در لیست فعلی قرار گرفته است.`
          : `You already have the maximum ${maxBulkAllowed} items allowed for your remaining quota.`,
        true
      );
      return;
    }

    const rawFiles = Array.from(filesList).filter((f) => f.type.startsWith('image/'));
    if (rawFiles.length === 0) {
      notifyFeedback(isFa ? 'لطفاً فایل تصویر معتبر انتخاب کنید.' : 'Please select valid image files.', true);
      return;
    }

    const files = rawFiles.slice(0, availableInBatch);
    if (rawFiles.length > availableInBatch) {
      showAppToast({
        type: 'warning',
        title: isFa
          ? `تنها ${availableInBatch} تصویر به لیست اضافه شد.`
          : `Only ${availableInBatch} images were added.`,
        message: isFa
          ? `با توجه به ${sellerQuota.regularCount} اثر عادی ثبت‌شده و سقف ${sellerQuota.regularLimit}، ظرفیت باقی‌مانده شما ${remainingSlots} اثر است. برای ثبت بیشتر از ادمین درخواست افزایش سقف دهید.`
          : `Remaining quota is ${remainingSlots} of ${sellerQuota.regularLimit}. Request a higher limit from Admin if needed.`,
      });
    }

    notifyAutoCompressIfOversized(files);

    const activeCategory = allowedCategories.includes(bulkSharedCategory)
      ? bulkSharedCategory
      : allowedCategories[0] || 'rug';
    const defaultMat = getMaterialsForCategory(activeCategory, categories)[0]?.value || 'carpet';
    const defaultBase = resolveBaseType(activeCategory, categories);
    const defaultW = defaultBase === 'rug' || defaultBase === 'table-rug' ? 150 : 60;

    const preparedDims = await Promise.all(
      files.map(async (file) => {
        const previewUrl = URL.createObjectURL(file);
        let aspect: number | undefined;
        let calculatedH = defaultBase === 'rug' || defaultBase === 'table-rug' ? 220 : 60;
        let detectedColorHex = '#8C9094';
        let detectedColors: DetectedColorSwatch[] = [];

        try {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (img.naturalWidth && img.naturalHeight) {
                aspect = img.naturalWidth / img.naturalHeight;
                calculatedH = Math.max(1, Math.round(defaultW / aspect));
              }
              resolve();
            };
            img.onerror = () => resolve();
            img.src = previewUrl;
          });
        } catch {
          // keep default dimensions
        }

        try {
          const paletteResult = await analyzeImageFileDominantColors(file);
          detectedColorHex = paletteResult.primaryColorHex;
          detectedColors = paletteResult.colors;
        } catch {
          // fallback neutral palette
        }

        return { file, previewUrl, aspect, calculatedH, detectedColorHex, detectedColors };
      })
    );

    const usedFaKeys = new Set<string>();
    const usedEnKeys = new Set<string>();
    sellerProducts.forEach((p) => {
      const fk = normalizeProductTitleKey(p.titleFa);
      const ek = normalizeProductTitleKey(p.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });
    bulkRows.forEach((r) => {
      const fk = normalizeProductTitleKey(r.titleFa);
      const ek = normalizeProductTitleKey(r.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });

    let nextNumber = sellerProducts.length + bulkRows.length + 1;
    const starterTagsBase =
      bulkHashtagMode === 'shared'
        ? [...bulkSharedTags]
        : getPredefinedTags(activeCategory, defaultMat, categories)
            .slice(0, 4)
            .map((t) => (isFa ? t.fa : t.en))
            .filter((tag) => !tag.startsWith('collection:'));

    const preparedRows: BulkRowItem[] = preparedDims.map((item, idx) => {
      const uniqueTitles = buildUniqueProductTitlesFromFile({
        rawFileName: item.file.name,
        usedFaKeys,
        usedEnKeys,
        preferredNumber: nextNumber,
      });
      nextNumber = uniqueTitles.nextNumber;

      const rowTags =
        item.detectedColors.length > 0
          ? mergeDominantColorTags(starterTagsBase, item.detectedColors, isFa ? 'fa' : 'en')
          : [...starterTagsBase];

      return {
        id: `bulk-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file: item.file,
        previewUrl: item.previewUrl,
        titleFa: uniqueTitles.titleFa,
        titleEn: uniqueTitles.titleEn,
        descriptionFa: '',
        price: '',
        material: defaultMat,
        width: String(defaultW),
        height: String(item.calculatedH),
        color: item.detectedColorHex,
        detectedColors: item.detectedColors,
        tags: rowTags,
        aspect: item.aspect,
        status: 'pending' as const,
        progress: 0,
      };
    });

    setBulkRows((prev) => [...prev, ...preparedRows]);
    showAppToast({
      type: 'success',
      title: isFa
        ? `${preparedRows.length} تصویر با نام‌های یکتا آماده تکمیل مشخصات شد.`
        : `${preparedRows.length} images added with unique names.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remainingSlots <= 0) {
      notifyFeedback(
        isFa
          ? `سهمیه ثبت اثر شما (${uploadLimit} اثر) تکمیل شده است؛ برای ارتقای سقف با ادمین تماس بگیرید.`
          : `Upload limit (${uploadLimit}) reached. Request a higher limit from Admin.`,
        true
      );
      return;
    }
    if (!regularAllowedCategoryDefs.some((c) => c.slug === category)) {
      notifyFeedback(isFa ? 'دسترسی ثبت اثر در این دسته برای شما فعال نیست.' : 'This category is not enabled for your account.', true);
      return;
    }
    if (!selectedFile && (!imageUrl || !imageUrl.startsWith('http'))) {
      notifyFeedback(isFa ? 'لطفاً فایل تصویر کاور اثر را انتخاب کنید.' : 'Please choose a cover image file.', true);
      return;
    }
    if (!titleFa.trim() || !titleEn.trim() || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(titleEn.trim())) {
      notifyFeedback(isFa ? 'نام فارسی و نام انگلیسی اثر را با حروف لاتین وارد کنید.' : 'Enter Persian and Latin artwork names.', true);
      return;
    }
    const singleDup = findDuplicateProductInStore(products, user?.uid, titleFa.trim(), titleEn.trim());
    if (singleDup) {
      notifyFeedback(
        singleDup.field === 'titleFa'
          ? isFa
            ? `اثری با نام فارسی «${titleFa.trim()}» قبلاً در گالری شما ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
            : `A artwork named "${titleFa.trim()}" already exists in your gallery.`
          : isFa
          ? `اثری با نام انگلیسی «${titleEn.trim()}» قبلاً در گالری شما ثبت شده است. لطفاً نام دیگری انتخاب کنید.`
          : `A artwork named "${titleEn.trim()}" already exists in your gallery.`,
        true
      );
      return;
    }
    const singleCatRules = resolveProductOrderingRules(
      { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
      categories
    );
    const cleanedVariants: ProductSizeVariant[] = [];
    for (let idx = 0; idx < singleSizeVariants.length; idx++) {
      const v = singleSizeVariants[idx];
      const lbl = (v.label || '').trim();
      const wCm = Number(v.widthCm);
      const hCm = Number(v.heightCm);
      const vPrice = Number(v.price);
      if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
      if (!lbl) {
        notifyFeedback(isFa ? `نام سایز ردیف ${idx + 1} را وارد کنید.` : `Enter label for size row ${idx + 1}.`, true);
        return;
      }
      if (!Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
        notifyFeedback(isFa ? `ابعاد ردیف سایز «${lbl}» نامعتبر است.` : `Invalid dimensions for "${lbl}".`, true);
        return;
      }
      if (!singleCatRules.priceInquiryOnly && (!Number.isSafeInteger(vPrice) || vPrice < 0)) {
        notifyFeedback(isFa ? `قیمت معتبر برای سایز «${lbl}» وارد کنید.` : `Enter valid price for "${lbl}".`, true);
        return;
      }
      cleanedVariants.push({
        id: v.id || `var-${Date.now()}-${idx}`,
        label: lbl,
        widthCm: wCm,
        heightCm: hCm,
        price: Number.isFinite(vPrice) && vPrice >= 0 ? Math.round(vPrice) : 0,
      });
    }

    const trimmedSinglePrice = price.trim() !== ''
      ? price.trim()
      : cleanedVariants.length > 0
      ? String(cleanedVariants[0].price)
      : '';
    if (!singleCatRules.priceInquiryOnly && (trimmedSinglePrice === '' || !Number.isSafeInteger(Number(trimmedSinglePrice)) || Number(trimmedSinglePrice) < 0)) {
      notifyFeedback(isFa ? 'قیمت معتبر اثر را به تومان وارد کنید.' : 'Enter a valid price in tomans.', true);
      return;
    }
    if (trimmedSinglePrice !== '' && (!Number.isSafeInteger(Number(trimmedSinglePrice)) || Number(trimmedSinglePrice) < 0)) {
      notifyFeedback(isFa ? 'مبلغ قیمت واردشده معتبر نیست.' : 'Invalid price.', true);
      return;
    }
    const parsedSingleMaxQty =
      singleMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(singleMaxOrderQty)) && Number(singleMaxOrderQty) >= 1
        ? Number(singleMaxOrderQty)
        : undefined;
    if (parsedSingleMaxQty === undefined) {
      notifyFeedback(isFa ? 'سقف سفارش اختصاصی باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive integer.', true);
      return;
    }
    setSubmitting(true);
    setSingleUploadProgress(selectedFile ? 5 : 90);
    let uploadedUrlForRollback: string | null = null;

    try {
      let finalUrl = imageUrl;
      let wasAutoCompressed = false;
      if (selectedFile) {
        const uploadRes = await uploadImageWithDetails(selectedFile, titleEn || titleFa || 'product', {
          maxBytes: maxImageSizeBytes,
          onProgress: (pct) => {
            setSingleUploadProgress(Math.min(92, Math.max(5, Math.round(pct * 0.92))));
          },
        });
        finalUrl = uploadRes.url;
        uploadedUrlForRollback = uploadRes.url;
        wasAutoCompressed = uploadRes.wasCompressed && uploadRes.originalBytes > maxImageSizeBytes;
      }
      setSingleUploadProgress(96);

      const productPayload = {
        titleFa: titleFa.trim(),
        titleEn: titleEn.trim(),
        price: trimmedSinglePrice === '' ? null : Number(trimmedSinglePrice),
        descriptionFa: descFa,
        descriptionEn: descEn,
        imageUrl: finalUrl,
        category: resolveBaseType(category, categories) as ProductType,
        categorySlug: category,
        collectionId: collectionId || null,
        color,
        material,
        tags: selectedTags.filter((tag) => !tag.startsWith('collection:')),
        unitLabelFa: singleUnitLabelFa.trim() || null,
        unitLabelEn: singleUnitLabelEn.trim() || null,
        maxOrderQty: parsedSingleMaxQty,
        sizeVariants: cleanedVariants,
        hasNudity: false,
        approved: false,
        width: parseFloat(width) || 100,
        height: parseFloat(height) || 100,
      };

      await onAdd(productPayload);
      setSingleUploadProgress(100);

      setTitleFa('');
      setPrice('');
      setCollectionId('');
      setTitleEn('');
      setDescFa('');
      setDescEn('');
      setImageUrl('');
      setSingleUnitLabelFa('');
      setSingleUnitLabelEn('');
      setSingleMaxOrderQty('');
      setSingleSizeVariants([]);
      setSinglePreviewObjectUrl(null);
      setSelectedFile(null);
      setSingleDetectedColors([]);
      notifyFeedback(
        wasAutoCompressed
          ? isFa
            ? 'تصویر بزرگ‌تر از سقف مجاز بهینه‌سازی و اثر با موفقیت برای تایید مدیریت ثبت شد.'
            : 'Oversized image was auto-compressed and artwork submitted for approval.'
          : isFa
          ? 'اثر با موفقیت ثبت شد و پس از تایید مدیریت منتشر می‌شود.'
          : 'Artwork submitted and queued for Admin approval.'
      );
      setCatalogSubTab('products');
    } catch (err: any) {
      if (uploadedUrlForRollback) {
        deleteImageFromStorage(uploadedUrlForRollback).catch(() => {});
      }
      notifyFeedback(err.message || (isFa ? 'خطا در ثبت اثر' : 'Error submitting artwork'), true);
    } finally {
      setSubmitting(false);
      setSingleUploadProgress(null);
    }
  };

  const handleApplyFirstRowDefaultsToAll = () => {
    if (bulkRows.length < 2) return;
    const first = bulkRows[0];
    setBulkRows((prev) =>
      prev.map((row, idx) =>
        idx === 0
          ? row
          : {
              ...row,
              price: first.price || row.price,
              material: first.material || row.material,
            }
      )
    );
    showAppToast({
      type: 'info',
      title: isFa ? 'قیمت و متریال ردیف اول به تمام ردیف‌ها اعمال شد.' : 'Applied row 1 price & material to all rows.',
    });
  };

  const handleFixDuplicateBulkTitles = () => {
    if (bulkRows.length === 0) return;
    const usedFaKeys = new Set<string>();
    const usedEnKeys = new Set<string>();
    sellerProducts.forEach((p) => {
      const fk = normalizeProductTitleKey(p.titleFa);
      const ek = normalizeProductTitleKey(p.titleEn);
      if (fk) usedFaKeys.add(fk);
      if (ek) usedEnKeys.add(ek);
    });

    let fixedCount = 0;
    let nextNumber = sellerProducts.length + 1;

    setBulkRows((prev) =>
      prev.map((row) => {
        if (row.status === 'completed') {
          const fk = normalizeProductTitleKey(row.titleFa);
          const ek = normalizeProductTitleKey(row.titleEn);
          if (fk) usedFaKeys.add(fk);
          if (ek) usedEnKeys.add(ek);
          return row;
        }
        let nextFa = row.titleFa.trim();
        let nextEn = row.titleEn.trim();
        let changed = false;

        if (!nextFa || usedFaKeys.has(normalizeProductTitleKey(nextFa))) {
          const baseFa = nextFa || `طرح ${nextNumber}`;
          let suffix = 2;
          let candidate = usedFaKeys.has(normalizeProductTitleKey(baseFa)) ? `${baseFa} ${suffix}` : baseFa;
          while (usedFaKeys.has(normalizeProductTitleKey(candidate))) {
            suffix++;
            candidate = `${baseFa} ${suffix}`;
          }
          nextFa = candidate;
          changed = true;
        }
        if (!nextEn || usedEnKeys.has(normalizeProductTitleKey(nextEn))) {
          const baseEn = /^[a-zA-Z0-9]/.test(nextEn) ? nextEn : `Design ${nextNumber}`;
          let suffix = 2;
          let candidate = usedEnKeys.has(normalizeProductTitleKey(baseEn)) ? `${baseEn} ${suffix}` : baseEn;
          while (usedEnKeys.has(normalizeProductTitleKey(candidate))) {
            suffix++;
            candidate = `${baseEn} ${suffix}`;
          }
          nextEn = candidate;
          changed = true;
        }

        usedFaKeys.add(normalizeProductTitleKey(nextFa));
        usedEnKeys.add(normalizeProductTitleKey(nextEn));
        nextNumber++;
        if (changed) fixedCount++;
        return changed ? { ...row, titleFa: nextFa, titleEn: nextEn } : row;
      })
    );

    showAppToast({
      type: 'success',
      title:
        fixedCount > 0
          ? isFa
            ? `${fixedCount} عنوان تکراری به‌صورت خودکار یکتا شد.`
            : `${fixedCount} duplicate title(s) made unique.`
          : isFa
          ? 'تمام عناوین یکتا هستند.'
          : 'All titles are already unique.',
    });
  };

  const handleSubmitAllBulk = async () => {
    const pendingRows = bulkRows.filter((r) => r.status !== 'completed');
    if (pendingRows.length === 0) {
      notifyFeedback(
        isFa ? 'تمام ردیف‌های این لیست با موفقیت آپلود شده‌اند.' : 'All rows in this list are already completed.'
      );
      return;
    }
    if (!allowedCategories.includes(bulkSharedCategory)) {
      notifyFeedback(isFa ? 'دسترسی ثبت اثر در این دسته برای شما فعال نیست.' : 'Category not enabled for your account.', true);
      return;
    }
    if (pendingRows.length > remainingSlots) {
      notifyFeedback(
        isFa
          ? `تعداد موارد باقیمانده (${pendingRows.length}) از سهمیه باقی‌مانده شما (${remainingSlots}) بیشتر است. ردیف‌های اضافی را حذف کنید یا از ادمین افزایش سقف بگیرید.`
          : `Remaining rows (${pendingRows.length}) exceeds remaining quota (${remainingSlots}).`,
        true
      );
      return;
    }

    const seenBatchFa = new Map<string, number>();
    const seenBatchEn = new Map<string, number>();

    for (let i = 0; i < bulkRows.length; i++) {
      const row = bulkRows[i];
      if (row.status === 'completed') {
        const fkDone = normalizeProductTitleKey(row.titleFa);
        const ekDone = normalizeProductTitleKey(row.titleEn);
        if (fkDone) seenBatchFa.set(fkDone, i + 1);
        if (ekDone) seenBatchEn.set(ekDone, i + 1);
        continue;
      }
      const rowNum = i + 1;
      const trimmedFa = row.titleFa.trim();
      const trimmedEn = row.titleEn.trim();
      if (!trimmedFa) {
        notifyFeedback(
          isFa ? `لطفاً عنوان فارسی ردیف ${rowNum} را وارد کنید.` : `Enter Persian title for row ${rowNum}.`,
          true
        );
        return;
      }
      if (!trimmedEn || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
        notifyFeedback(
          isFa
            ? `عنوان انگلیسی ردیف ${rowNum} باید با حروف و اعداد لاتین معتبر وارد شود.`
            : `Enter a valid Latin English title for row ${rowNum}.`,
          true
        );
        return;
      }

      const faKey = normalizeProductTitleKey(trimmedFa);
      const enKey = normalizeProductTitleKey(trimmedEn);
      if (seenBatchFa.has(faKey)) {
        notifyFeedback(
          isFa
            ? `عنوان فارسی ردیف ${rowNum} («${trimmedFa}») با ردیف ${seenBatchFa.get(faKey)} یکسان است. لطفاً نام هر اثر را یکتا کنید یا روی «اصلاح خودکار نام‌های تکراری» بزنید.`
            : `Persian title on row ${rowNum} duplicates row ${seenBatchFa.get(faKey)}.`,
          true
        );
        return;
      }
      if (seenBatchEn.has(enKey)) {
        notifyFeedback(
          isFa
            ? `عنوان انگلیسی ردیف ${rowNum} («${trimmedEn}») با ردیف ${seenBatchEn.get(enKey)} یکسان است. لطفاً نام هر اثر را یکتا کنید یا روی «اصلاح خودکار نام‌های تکراری» بزنید.`
            : `English title on row ${rowNum} duplicates row ${seenBatchEn.get(enKey)}.`,
          true
        );
        return;
      }

      const storeDup = findDuplicateProductInStore(products, user?.uid, trimmedFa, trimmedEn);
      if (storeDup) {
        notifyFeedback(
          storeDup.field === 'titleFa'
            ? isFa
              ? `عنوان فارسی ردیف ${rowNum} («${trimmedFa}») قبلاً در گالری شما ثبت شده است. لطفاً نام دیگری بنویسید یا «اصلاح خودکار نام‌های تکراری» را بزنید.`
              : `Persian title on row ${rowNum} ("${trimmedFa}") already exists in your gallery.`
            : isFa
            ? `عنوان انگلیسی ردیف ${rowNum} («${trimmedEn}») قبلاً در گالری شما ثبت شده است. لطفاً نام دیگری بنویسید یا «اصلاح خودکار نام‌های تکراری» را بزنید.`
            : `English title on row ${rowNum} ("${trimmedEn}") already exists in your gallery.`,
          true
        );
        return;
      }

      seenBatchFa.set(faKey, rowNum);
      seenBatchEn.set(enKey, rowNum);

      const bulkCatRules = resolveProductOrderingRules(
        { categorySlug: bulkSharedCategory, category: resolveBaseType(bulkSharedCategory, categories) as ProductType },
        categories
      );
      const rowPriceTrimmed = row.price.trim();
      if (!bulkCatRules.priceInquiryOnly && (rowPriceTrimmed === '' || !Number.isSafeInteger(Number(rowPriceTrimmed)) || Number(rowPriceTrimmed) < 0)) {
        notifyFeedback(
          isFa ? `قیمت معتبر (به تومان) را در ردیف ${rowNum} وارد کنید.` : `Enter a valid integer price for row ${rowNum}.`,
          true
        );
        return;
      }
      if (rowPriceTrimmed !== '' && (!Number.isSafeInteger(Number(rowPriceTrimmed)) || Number(rowPriceTrimmed) < 0)) {
        notifyFeedback(
          isFa ? `قیمت ردیف ${rowNum} معتبر نیست.` : `Invalid price on row ${rowNum}.`,
          true
        );
        return;
      }
      if (!(parseFloat(row.width) > 0) || !(parseFloat(row.height) > 0)) {
        notifyFeedback(
          isFa ? `عرض و ارتفاع ردیف ${rowNum} باید بیشتر از صفر باشد.` : `Width and height must be positive on row ${rowNum}.`,
          true
        );
        return;
      }
    }

    setSubmitting(true);
    setBulkRows((prev) =>
      prev.map((r) =>
        r.status === 'completed'
          ? r
          : { ...r, status: 'pending', progress: 0, errorMessage: undefined }
      )
    );

    const rowsToProcess = [...pendingRows];
    let anyOversizedCompressed = false;
    let savedCount = 0;

    try {
      for (let i = 0; i < rowsToProcess.length; i++) {
        const row = rowsToProcess[i];
        setBulkSubmitProgress({ current: i + 1, total: rowsToProcess.length });
        updateBulkRow(row.id, { status: 'uploading', progress: 5, errorMessage: undefined });

        try {
          const uploadRes = await uploadImageWithDetails(row.file, row.titleEn || row.titleFa || `bulk-${i + 1}`, {
            maxBytes: maxImageSizeBytes,
            onProgress: (pct) => {
              updateBulkRow(row.id, {
                progress: Math.min(90, Math.max(5, Math.round(pct * 0.9))),
              });
            },
          });
          const wasCompressedOverLimit = uploadRes.wasCompressed && uploadRes.originalBytes > maxImageSizeBytes;
          if (wasCompressedOverLimit) {
            anyOversizedCompressed = true;
          }

          updateBulkRow(row.id, { progress: 94 });

          const rawRowTags = bulkHashtagMode === 'shared' ? bulkSharedTags : row.tags;
          const cleanedTags = Array.from(
            new Set(
              (rawRowTags || [])
                .map((t) => t.trim().replace(/^#+/, ''))
                .filter((tag) => Boolean(tag) && !tag.startsWith('collection:'))
            )
          );
          const baseRowTags =
            cleanedTags.length > 0
              ? cleanedTags
              : bulkHashtagMode === 'individual'
              ? []
              : getPredefinedTags(bulkSharedCategory, row.material, categories)
                  .slice(0, 4)
                  .map((t) => (isFa ? t.fa : t.en))
                  .filter((tag) => !tag.startsWith('collection:'));
          const tags =
            row.detectedColors && row.detectedColors.length > 0
              ? mergeDominantColorTags(baseRowTags, row.detectedColors, isFa ? 'fa' : 'en')
              : baseRowTags;

          await onAdd({
            titleFa: row.titleFa.trim(),
            titleEn: row.titleEn.trim(),
            price: row.price.trim() === '' ? null : Number(row.price.trim()),
            descriptionFa: row.descriptionFa.trim(),
            descriptionEn: '',
            imageUrl: uploadRes.url,
            category: resolveBaseType(bulkSharedCategory, categories) as ProductType,
            categorySlug: bulkSharedCategory,
            collectionId: bulkSharedCollectionId || null,
            color: row.color || '#8C9094',
            material: row.material,
            tags,
            hasNudity: false,
            approved: false,
            width: parseFloat(row.width) || 100,
            height: parseFloat(row.height) || 100,
          });

          savedCount++;
          updateBulkRow(row.id, {
            status: 'completed',
            progress: 100,
            wasCompressed: wasCompressedOverLimit,
            errorMessage: undefined,
          });
        } catch (rowErr: any) {
          const msg =
            rowErr?.message ||
            (isFa ? 'خطا در آپلود یا ثبت این اثر در سرور.' : 'Failed to upload or save this artwork.');
          updateBulkRow(row.id, {
            status: 'error',
            errorMessage: msg,
          });
          notifyFeedback(
            isFa
              ? `آپلود روی «${row.titleFa || row.file.name}» متوقف شد (${msg}). موارد تکمیل‌شده حفظ شدند؛ روی «ادامه آپلود موارد باقیمانده» بزنید.`
              : `Stopped on "${row.titleEn || row.file.name}": ${msg}. Completed items are preserved; click Resume Remaining.`,
            true
          );
          return;
        }
      }

      notifyFeedback(
        anyOversizedCompressed
          ? isFa
            ? `${savedCount} اثر با موفقیت آپلود (و تصاویر بزرگ بهینه‌سازی) شد و برای تایید ارسال گردید.`
            : `${savedCount} artworks uploaded and submitted for approval.`
          : isFa
          ? `تمام ${savedCount} اثر گروهی با موفقیت آپلود و برای تایید مدیریت ارسال شدند.`
          : `All ${savedCount} artworks uploaded and submitted for Admin approval.`
      );
    } finally {
      setBulkSubmitProgress(null);
      setSubmitting(false);
    }
  };

  const productStats = React.useMemo(() => {
    const counts = new Map<string, { clicks: number; sims: number; favs: number }>();
    interactions.forEach((interaction) => {
      const stats = counts.get(interaction.productId) || { clicks: 0, sims: 0, favs: 0 };
      if (interaction.action === 'click') stats.clicks += 1;
      if (interaction.action === 'simulate') stats.sims += 1;
      if (interaction.action === 'favorite') stats.favs += 1;
      counts.set(interaction.productId, stats);
    });
    return counts;
  }, [interactions]);

  const getProductStats = (prodId: string) => productStats.get(prodId) || { clicks: 0, sims: 0, favs: 0 };

  const selectedChatConversation = sellerConversations.find((c) => c.threadId === selectedChatThreadId);

  return (
    <div className="space-y-5 text-[#1C1B18]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Internal 2-Section Bar when SellerPanel is rendered standalone */}
      {!section && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                {isFa ? 'بخش ۱: آثار و کالکشن‌ها' : 'Section 1: Artworks & Collections'}
              </div>
              <div className={`text-xs mt-0.5 ${activeSection === 'catalog' ? 'text-white/80' : 'text-[#6E675F]'}`}>
                {isFa ? 'مشاهده آمار آثار، ویرایش و ثبت اثر جدید' : 'Manage inventory, analytics, and uploads'}
              </div>
            </div>
            <Grid className="w-5 h-5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('comms')}
            className={`flex items-center justify-between rounded-2xl border p-4 text-start transition-colors cursor-pointer ${
              activeSection === 'comms'
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
            }`}
          >
            <div>
              <div className="text-sm font-black">
                {isFa ? 'بخش ۲: هویت گالری، گفتگوی مجموعه‌داران و دیدگاه‌ها' : 'Section 2: Brand, Collector Chat & Reviews'}
              </div>
              <div className={`text-xs mt-0.5 tabular-nums ${activeSection === 'comms' ? 'text-white/80' : 'text-[#6E675F]'}`}>
                {isFa ? 'پروفایل گالری، پاسخ به مجموعه‌داران و مدیریت دیدگاه‌ها' : 'Gallery profile, collector inbox & reviews'}
                {unreadSellerChatCount > 0 && ` · ${unreadSellerChatCount} ${isFa ? 'پیام جدید' : 'new'}`}
              </div>
            </div>
            <MessageSquare className="w-5 h-5 shrink-0" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 1: CATALOG, ANALYTICS & UPLOAD                            */}
      {/* ================================================================= */}
      {activeSection === 'catalog' && (
        <div className="space-y-5">
          <SellerQuotaAndChecklist
            isFa={isFa}
            artworkCount={sellerProducts.length}
            uploadLimit={uploadLimit}
            collectionsCount={myCollections.length}
            maxCollections={maxCollections}
            maxImageSizeMb={maxImageSizeMb}
            hasBrandLogo={Boolean(user?.companyLogo)}
            hasBrandDescription={Boolean(user?.companyDescription?.trim())}
            onQuickJump={(target) => {
              if (target === 'brand') {
                setActiveSection('comms');
                setCommsSubTab('brand');
              } else {
                setCatalogSubTab(target);
              }
            }}
          />
          {/* Sub-navigation inside Section 1 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DBD0] bg-white p-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-1">
              <button
                type="button"
                onClick={() => setCatalogSubTab('orders')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  catalogSubTab === 'orders' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>{isFa ? 'سفارش‌ها' : 'Orders'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('products')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  catalogSubTab === 'products' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Grid className="w-4 h-4" />
                <span>{isFa ? 'آثار من' : 'My Artworks'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('collections')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                  catalogSubTab === 'collections' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>
                  {isFa
                    ? `کالکشن‌های گالری (${myCollections.length}/${maxCollections})`
                    : `Collections (${myCollections.length}/${maxCollections})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('upload')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  catalogSubTab === 'upload' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>{isFa ? 'افزودن اثر جدید' : 'Add Artwork'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('sculpture-upload')}
                className={`min-h-9 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                  catalogSubTab === 'sculpture-upload'
                    ? 'bg-[#2B2623] text-white'
                    : sculptureArEnabled && sculptureArLimit > 0
                    ? 'text-[#7D5F3E] bg-[#EFE5D8]/70 hover:bg-[#EFE5D8]'
                    : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Box className="w-4 h-4" />
                <span>{isFa ? 'آپلود مجسمه' : 'Upload Sculpture'}</span>
                {sculptureArEnabled && sculptureArLimit > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      catalogSubTab === 'sculpture-upload'
                        ? 'bg-[#9C7A54] text-white'
                        : 'bg-white text-[#7D5F3E] border border-[#9C7A54]/30'
                    }`}
                  >
                    {sellerSculptures.length}/{sculptureArLimit}
                  </span>
                ) : (
                  <Lock className="w-3 h-3 opacity-65" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setCatalogSubTab('exhibitions')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  catalogSubTab === 'exhibitions'
                    ? 'bg-[#2B2623] text-white'
                    : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Landmark className="w-4 h-4" />
                <span>{isFa ? 'نمایشگاه‌ها' : 'Exhibitions'}</span>
              </button>
            </div>

            <div className="text-xs text-[#6E675F] tabular-nums px-2 flex flex-wrap items-center gap-3">
              <span>
                {isFa
                  ? `${sellerQuota.regularCount} اثر از سقف ${sellerQuota.regularLimit} اثر مجاز`
                  : `${sellerQuota.regularCount} of ${sellerQuota.regularLimit} artworks`}
              </span>
              {sculptureArEnabled && sculptureArLimit > 0 && (
                <span className="font-bold text-[#7D5F3E] inline-flex items-center gap-1">
                  <span>·</span>
                  <span>{isFa ? 'سهمیه مجسمه سه‌بعدی:' : 'AR Sculptures:'}</span>
                  <bdi dir="ltr">{sellerSculptures.length}/{sculptureArLimit}</bdi>
                </span>
              )}
            </div>
          </div>

          {catalogSubTab === 'orders' && (
            <Suspense fallback={<div className="py-10 text-center text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
              <LocalOrdersPanel isFa={isFa} />
            </Suspense>
          )}

          {catalogSubTab === 'exhibitions' && (
            <Suspense fallback={<div className="py-10 text-center text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
              <SellerExhibitionsTab isFa={isFa} />
            </Suspense>
          )}

          {catalogSubTab === 'sculpture-upload' && (
            <Suspense fallback={<div className="py-10 text-center text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
              <SculptureUploadSection
                isFa={isFa}
                user={user}
                categories={categories}
                products={products}
                collections={myCollections}
                onAdd={onAdd}
                onRefreshPermission={refreshCurrentUser}
                onGoToProducts={() => setCatalogSubTab('products')}
                onGoToCollections={() => setCatalogSubTab('collections')}
                notifyFeedback={notifyFeedback}
              />
            </Suspense>
          )}

          {feedback && (
            <div
              className={`p-3.5 text-xs font-bold rounded-xl flex items-center gap-2 border ${
                feedback.isError
                  ? 'border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333]'
                  : 'border-[#E2DBD0] bg-[#EFE5D8] text-[#2F684E]'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* SUB-TAB 1A: PRODUCTS LIST & KPI */}
          {catalogSubTab === 'products' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#E2DBD0]">
                  <div className="text-xs text-[#6E675F]">{isFa ? 'آثار ثبت‌شده' : 'Uploaded Artworks'}</div>
                  <div className="text-2xl font-black text-[#1C1B18] mt-1 tabular-nums">{sellerProducts.length}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#E2DBD0]">
                  <div className="text-xs text-[#6E675F]">{isFa ? 'مجموع بازدید آثار' : 'Total Artwork Views'}</div>
                  <div className="text-2xl font-black text-[#9C7A54] mt-1 tabular-nums">
                    {sellerProducts.reduce((acc, p) => acc + getProductStats(p.id).clicks, 0)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#E2DBD0]">
                  <div className="text-xs text-[#6E675F]">{isFa ? 'شبیه‌سازی‌های سه‌بعدی / AR' : '3D / AR Simulations'}</div>
                  <div className="text-2xl font-black text-[#9C7A54] mt-1 tabular-nums">
                    {sellerProducts.reduce((acc, p) => acc + getProductStats(p.id).sims, 0)}
                  </div>
                </div>
              </div>

              {((sculptureArEnabled && sculptureArLimit > 0) || sellerSculptures.length > 0) && (
                <div
                  data-testid="seller-overview-glb-bar"
                  className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E2DBD0] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Box className="w-4 h-4 text-[#9C7A54] shrink-0" />
                      <span className="text-xs font-black text-[#1C1B18]">
                        {isFa ? 'نوار حجم فایل‌های GLB آپلودشده' : 'Uploaded GLB Volume'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-black text-[#7D5F3E] tabular-nums" dir="ltr">
                        {formatGlbSizeMb(glbStorageSummary.totalUploadedBytes)}
                        {sculptureArLimit > 0
                          ? ` / ${formatGlbSizeMb(glbStorageSummary.maxAllocatedBytes)} (${glbStorageSummary.percentOfAllocatedCapacity}%)`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCatalogSubTab('sculpture-upload')}
                        className="px-2.5 py-1 rounded-lg bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        {isFa ? 'آپلود مجسمه' : 'Upload Sculpture'}
                      </button>
                    </div>
                  </div>

                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(glbStorageSummary.percentOfAllocatedCapacity)}
                    aria-label={isFa ? 'نوار حجم فایل‌های GLB آپلودشده' : 'Uploaded GLB Volume'}
                    className="h-2.5 w-full rounded-full bg-[#EFE5D8] overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        glbStorageSummary.percentOfAllocatedCapacity >= 80
                          ? 'bg-[#A66E24]'
                          : 'bg-[#2F684E]'
                      }`}
                      style={{
                        width: `${
                          glbStorageSummary.totalUploadedBytes > 0
                            ? Math.max(3, glbStorageSummary.percentOfAllocatedCapacity)
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E675F] tabular-nums">
                    <span>
                      {isFa
                        ? `${glbStorageSummary.uploadedSculptureCount} فایل GLB آپلودشده از سهمیه ${sculptureArLimit} مجسمه`
                        : `${glbStorageSummary.uploadedSculptureCount} uploaded GLB file(s) of ${sculptureArLimit} sculpture slots`}
                    </span>
                    <span>
                      {isFa ? `سقف هر فایل: ${maxGlbMb} MB` : `Per-file limit: ${maxGlbMb} MB`}
                    </span>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="text-sm font-black text-[#1C1B18]">
                      {isFa ? 'فهرست آثار گالری شما' : 'Your Artist Gallery Catalog'}
                    </h4>
                    {filteredSellerProducts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = visibleSellerProducts.map((p) => p.id);
                            const allSelected =
                              visibleIds.length > 0 && visibleIds.every((id) => selectedProductIds.includes(id));
                            if (allSelected) {
                              setSelectedProductIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                            } else {
                              setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                              setShowPostBulkTagPanel(true);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] hover:border-[#9C7A54] text-[11px] font-bold text-[#9C7A54] cursor-pointer"
                        >
                          {visibleSellerProducts.length > 0 &&
                          visibleSellerProducts.every((p) => selectedProductIds.includes(p.id))
                            ? isFa
                              ? 'لغو انتخاب صفحه'
                              : 'Deselect Page'
                            : isFa
                            ? 'انتخاب همه صفحه'
                            : 'Select Page'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPostBulkTagPanel((prev) => !prev)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            showPostBulkTagPanel || selectedSellerProductObjects.length > 0
                              ? 'bg-[#2B2623] text-white border-[#2B2623]'
                              : 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#9C7A54]'
                          }`}
                        >
                          <Hash className="w-3.5 h-3.5" />
                          <span>
                            {isFa ? 'هشتگ‌گذاری جمعی' : 'Bulk Hashtags'}
                            {selectedSellerProductObjects.length > 0 ? ` (${selectedSellerProductObjects.length})` : ''}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="search"
                    value={sellerSearch}
                    onChange={(event) => {
                      setSellerSearch(event.target.value);
                      setSellerPage(1);
                    }}
                    placeholder={isFa ? 'جستجو در عنوان، دسته، جنس یا هشتگ...' : 'Search artworks or hashtags...'}
                    className="min-h-10 w-full sm:w-72 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 text-xs text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#2B2623]"
                  />
                </div>

                {/* Post-Upload Multi-Select Bulk Hashtagging Bar */}
                {(showPostBulkTagPanel || selectedSellerProductObjects.length > 0) && sellerProducts.length > 0 && (
                  <div className="rounded-2xl border border-[#E2DBD0] bg-[#EFE5D8]/55 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#1C1B18]">
                        <Hash className="w-4 h-4 text-[#9C7A54]" />
                        <span className="tabular-nums">
                          {selectedSellerProductObjects.length > 0
                            ? isFa
                              ? `${selectedSellerProductObjects.length} اثر برای هشتگ‌گذاری جمعی انتخاب شده`
                              : `${selectedSellerProductObjects.length} artwork(s) selected for bulk tagging`
                            : isFa
                            ? 'تیک کنار آثار زیر را بزنید تا به صورت جمعی هشتگ بخورند'
                            : 'Check artworks below to bulk-edit their hashtags'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {filteredSellerProducts.length > visibleSellerProducts.length && (
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds(filteredSellerProducts.map((p) => p.id))}
                            className="font-bold text-[#9C7A54] hover:underline cursor-pointer tabular-nums"
                          >
                            {isFa
                              ? `انتخاب کل ${filteredSellerProducts.length} نتیجه`
                              : `Select all ${filteredSellerProducts.length} results`}
                          </button>
                        )}
                        {selectedSellerProductObjects.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds([])}
                            className="font-bold text-[#9E3333] hover:underline cursor-pointer"
                          >
                            {isFa ? 'پاک کردن انتخاب‌ها' : 'Clear Selection'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                      <div className="md:col-span-4 space-y-1">
                        <span className="text-[11px] font-bold text-[#6E675F] block">
                          {isFa ? 'نحوه اعمال هشتگ:' : 'Action Mode:'}
                        </span>
                        <select
                          value={postBulkTagMode}
                          onChange={(e) => setPostBulkTagMode(e.target.value as 'append' | 'replace' | 'remove')}
                          disabled={postBulkTagSaving}
                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18]"
                        >
                          <option value="append">
                            {isFa ? 'افزودن به هشتگ‌های فعلی (پیشنهادی)' : 'Append to existing hashtags'}
                          </option>
                          <option value="replace">
                            {isFa ? 'جایگزینی کامل با هشتگ‌های زیر' : 'Replace all hashtags'}
                          </option>
                          <option value="remove">
                            {isFa ? 'حذف این هشتگ‌ها از انتخاب‌شده‌ها' : 'Remove these hashtags'}
                          </option>
                        </select>
                      </div>

                      <div className="md:col-span-8 space-y-1">
                        <span className="text-[11px] font-bold text-[#6E675F] block">
                          {isFa
                            ? 'افزودن هشتگ دلخواه (با ویرگول یا Enter جدا کنید):'
                            : 'Add custom hashtags (comma or Enter):'}
                        </span>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={postBulkTagInput}
                            disabled={postBulkTagSaving}
                            onChange={(e) => setPostBulkTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const parsed = parseHashtagTokens(postBulkTagInput);
                                if (parsed.length > 0) {
                                  setPostBulkTags((prev) => Array.from(new Set([...prev, ...parsed])));
                                  setPostBulkTagInput('');
                                }
                              }
                            }}
                            placeholder={isFa ? 'مثلاً: هنر_معاصر, مدرن, نقاشی' : 'e.g. contemporary_art, modern, painting'}
                            className="flex-1 min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                          />
                          <button
                            type="button"
                            disabled={postBulkTagSaving || !postBulkTagInput.trim()}
                            onClick={() => {
                              const parsed = parseHashtagTokens(postBulkTagInput);
                              if (parsed.length > 0) {
                                setPostBulkTags((prev) => Array.from(new Set([...prev, ...parsed])));
                                setPostBulkTagInput('');
                              }
                            }}
                            className="px-3 min-h-9 rounded-xl border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-xs font-bold text-[#9C7A54] cursor-pointer disabled:opacity-40"
                          >
                            {isFa ? 'افزودن' : 'Add'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Suggested + Active Bulk Tags */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedPostBulkTags.map((tag) => {
                          const tagVal = isFa ? tag.fa : tag.en;
                          const isSelected = postBulkTags.some((t) => t.toLowerCase() === tagVal.toLowerCase());
                          return (
                            <button
                              key={`${tag.en}-${tag.fa}`}
                              type="button"
                              disabled={postBulkTagSaving}
                              onClick={() => {
                                setPostBulkTags((prev) =>
                                  isSelected
                                    ? prev.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                    : [...prev, tagVal]
                                );
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                  : 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#9C7A54]'
                              }`}
                            >
                              #{tagVal}
                            </button>
                          );
                        })}
                        {postBulkTags
                          .filter(
                            (custom) =>
                              !suggestedPostBulkTags.some(
                                (s) => (isFa ? s.fa : s.en).toLowerCase() === custom.toLowerCase()
                              )
                          )
                          .map((custom) => (
                            <button
                              key={custom}
                              type="button"
                              disabled={postBulkTagSaving}
                              onClick={() =>
                                setPostBulkTags((prev) => prev.filter((t) => t !== custom))
                              }
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-[#2B2623] text-white border-[#2B2623] flex items-center gap-1 cursor-pointer"
                            >
                              <span>#{custom}</span>
                              <X className="w-3 h-3" />
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#6E675F] tabular-nums">
                        {postBulkTags.length > 0
                          ? isFa
                            ? `${postBulkTags.length} هشتگ انتخاب‌شده`
                            : `${postBulkTags.length} hashtag(s) queued`
                          : isFa
                          ? 'هشتگی انتخاب نشده است'
                          : 'No hashtags selected'}
                      </span>
                      <button
                        type="button"
                        disabled={postBulkTagSaving || selectedSellerProductObjects.length === 0}
                        onClick={handleApplyPostBulkTags}
                        className="min-h-9 px-4 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer tabular-nums"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {postBulkTagProgress
                            ? isFa
                              ? `در حال اعمال (${postBulkTagProgress.current} از ${postBulkTagProgress.total})...`
                              : `Applying (${postBulkTagProgress.current}/${postBulkTagProgress.total})...`
                            : isFa
                            ? `اعمال هشتگ روی ${selectedSellerProductObjects.length} اثر`
                            : `Apply to ${selectedSellerProductObjects.length} Artwork(s)`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {visibleSellerProducts.length > 0 ? (
                    visibleSellerProducts.map((prod) => {
                      const stats = getProductStats(prod.id);
                      const stockStatus = getEffectiveStockStatus(prod);
                      const remainingDays = getRenewalRemainingDays(prod);
                      const renewableExpired = isRenewableExpired(prod);
                      const isEditingInlinePrice = inlinePriceEditId === prod.id;
                      const isRowSelected = selectedProductIds.includes(prod.id);
                      const cleanTags = (prod.tags || []).filter((t) => !t.startsWith('collection:'));
                      return (
                        <div
                          key={prod.id}
                          className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                            isRowSelected
                              ? 'bg-[#EFE5D8]/45 border-[#2B2623]'
                              : stockStatus === 'out_of_stock_permanent' || renewableExpired
                              ? 'bg-[#FAEAEA]/55 border-[#9E3333]/30'
                              : stockStatus === 'out_of_stock_renewable'
                              ? 'bg-[#FAF1E2]/60 border-[#A66E24]/30'
                              : 'bg-[#FAF8F4] border-[#E2DBD0] hover:border-[#9C7A54]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              onChange={() => toggleProductSelection(prod.id)}
                              aria-label={isFa ? `انتخاب ${prod.titleFa}` : `Select ${prod.titleEn}`}
                              className="w-4 h-4 rounded border-[#9C7A54] accent-[#2B2623] shrink-0 cursor-pointer"
                            />
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#F7F4EE] border border-[#E2DBD0] shrink-0 flex items-center justify-center">
                              {prod.imageUrl ? (
                                <img src={prod.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-[#8A8177]" />
                              )}
                            </div>
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-[#1C1B18]">
                                  {isFa ? prod.titleFa : prod.titleEn}
                                </span>
                                <span
                                  className={`text-[11px] font-bold ${
                                    prod.approved === false ? 'text-[#A66E24]' : 'text-[#2F684E]'
                                  }`}
                                >
                                  ·{' '}
                                  {prod.approved === false
                                    ? isFa
                                      ? 'در انتظار تایید'
                                      : 'Pending Approval'
                                    : isFa
                                    ? 'منتشرشده'
                                    : 'Published'}
                                </span>
                                {prod.glbFileUrl && (
                                  <span
                                    className="inline-flex items-center gap-1 rounded-md bg-[#EFE5D8] border border-[#9C7A54]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#7D5F3E] tabular-nums"
                                    dir="ltr"
                                  >
                                    <Box className="w-3 h-3" />
                                    GLB{prod.glbFileSizeBytes ? ` · ${formatGlbSizeMb(prod.glbFileSizeBytes)} / ${maxGlbMb} MB` : ''}
                                  </span>
                                )}

                                {/* Stock Lifecycle Indicator */}
                                {stockStatus === 'in_stock' && (
                                  <span className="text-[11px] font-bold text-[#2F684E]">
                                    · {isFa ? 'موجود' : 'In Stock'}
                                  </span>
                                )}
                                {stockStatus === 'out_of_stock_renewable' && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                                      renewableExpired ? 'text-[#9E3333]' : 'text-[#A66E24]'
                                    }`}
                                  >
                                    <Clock className="w-3 h-3" />
                                    <span>
                                      {renewableExpired
                                        ? isFa
                                          ? 'ناموجود قابل تمدید · مهلت ۳۰ روزه منقضی‌شده (مخفی از مجموعه‌دار)'
                                          : 'Renewable OOS · Expired (Hidden)'
                                        : isFa
                                        ? `ناموجود قابل تمدید · ${remainingDays ?? 30} روز فرصت تمدید`
                                        : `Renewable OOS · ${remainingDays ?? 30}d left`}
                                    </span>
                                  </span>
                                )}
                                {stockStatus === 'out_of_stock_permanent' && (
                                  <span className="text-[11px] font-bold text-[#9E3333]">
                                    · {isFa ? 'ناموجود دائمی (مخفی از مجموعه‌دار)' : 'Permanent OOS (Hidden)'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6E675F] tabular-nums">
                                {(() => {
                                  const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(prod, categories), categories);
                                  const colObj = prod.collectionId ? myCollections.find((c) => c.id === prod.collectionId) : undefined;
                                  return (
                                    <>
                                      {catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : prod.category} · {(() => {
                                        const material = getMaterialsForCategory(getEffectiveProductCategorySlug(prod, categories), categories).find((option) => option.value === prod.material);
                                        return material ? (isFa ? material.labelFa : material.labelEn) : prod.material;
                                      })()}
                                      {colObj && ` · ${isFa ? colObj.nameFa : colObj.nameEn || colObj.nameFa}`}
                                    </>
                                  );
                                })()}
                              </div>
                              {cleanTags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {cleanTags.slice(0, 4).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 rounded bg-[#F7F4EE] border border-[#E2DBD0] text-[10px] font-bold text-[#6E675F]"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                  {cleanTags.length > 4 && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#EFE5D8] text-[10px] font-bold text-[#9C7A54] tabular-nums">
                                      +{(cleanTags.length - 4).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 shrink-0 justify-end">
                            {/* Inline Quick Price Edit */}
                            {isEditingInlinePrice ? (
                              <div className="flex items-center gap-1.5 rounded-xl border border-[#2B2623] bg-white px-2 py-1">
                                <input
                                  type="text" inputMode="numeric"
                                  
                                  
                                  autoFocus
                                  value={formatPriceInput(inlinePriceDraft)}
                                  onChange={(e) => setInlinePriceDraft(priceDigits(e.target.value))}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveInlinePrice(prod);
                                    } else if (e.key === 'Escape') {
                                      setInlinePriceEditId(null);
                                      setInlinePriceDraft('');
                                    }
                                  }}
                                  placeholder={isFa ? 'قیمت (تومان)' : 'Price'}
                                  className="w-28 bg-transparent text-xs font-bold text-[#1C1B18] focus:outline-none tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={savingInlinePriceId === prod.id}
                                  onClick={() => handleSaveInlinePrice(prod)}
                                  title={isFa ? 'ذخیره فوری قیمت' : 'Save Price'}
                                  className="p-1.5 rounded-lg bg-[#2B2623] text-white hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlinePriceEditId(null);
                                    setInlinePriceDraft('');
                                  }}
                                  title={isFa ? 'انصراف' : 'Cancel'}
                                  className="p-1.5 rounded-lg border border-[#E2DBD0] text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartInlinePriceEdit(prod)}
                                title={isFa ? 'ویرایش سریع و لحظه‌ای قیمت' : 'Quick Inline Price Edit'}
                                className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer tabular-nums"
                              >
                                {(() => {
                                  const disc = resolveEffectiveDiscount(prod, myCollections);
                                  if (disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null) {
                                    return (
                                      <span className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded bg-[#9E3333] text-white text-[10px] font-black">
                                          {isFa
                                            ? `${disc.discountPercent.toLocaleString('fa-IR')}٪`
                                            : `${disc.discountPercent}%`}
                                        </span>
                                        <span className="line-through text-[#8A8177] text-[11px]">
                                          {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                        </span>
                                        <span className="text-[#9E3333] font-black">
                                          {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                                        </span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span>
                                      {prod.price != null
                                        ? `${prod.price.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                                        : isFa
                                        ? 'ثبت قیمت'
                                        : 'Set Price'}
                                    </span>
                                  );
                                })()}
                                <Edit className="w-3 h-3 text-[#6E675F]" />
                              </button>
                            )}

                            {/* Quick Stock Status Selector */}
                            <select
                              value={stockStatus}
                              disabled={stockSavingId === prod.id}
                              onChange={(e) => handleQuickStockChange(prod, e.target.value as ProductStockStatus)}
                              aria-label={isFa ? 'وضعیت موجودی اثر' : 'Artwork stock status'}
                              className="min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1C1B18] cursor-pointer disabled:opacity-50"
                            >
                              <option value="in_stock">{isFa ? 'موجود' : 'In Stock'}</option>
                              <option value="out_of_stock_renewable">
                                {isFa ? 'ناموجود قابل تمدید (۳۰ روزه)' : 'Out of Stock (30d Renewable)'}
                              </option>
                              <option value="out_of_stock_permanent">
                                {isFa ? 'ناموجود غیرقابل تمدید (دائمی)' : 'Out of Stock (Permanent)'}
                              </option>
                            </select>

                            {stockStatus !== 'in_stock' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStockChange(prod, 'in_stock')}
                                className="min-h-9 px-3 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                {isFa ? 'موجود کردن + قیمت جدید' : 'Restock + New Price'}
                              </button>
                            )}

                            <div className="text-[11px] text-[#6E675F] flex items-center gap-3 tabular-nums">
                              <span>
                                {isFa ? 'بازدید' : 'Views'}: <strong className="text-[#1C1B18]">{stats.clicks}</strong>
                              </span>
                              <span>
                                {isFa ? 'شبیه‌سازی' : 'AR'}: <strong className="text-[#9C7A54]">{stats.sims}</strong>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => (onOpenProduct ? onOpenProduct(prod) : onLaunch(prod.category, prod.id))}
                                title={isFa ? 'مشاهده صفحه اثر' : 'View Artwork Details'}
                                className="p-2 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-[#6E675F] hover:text-[#7D5F3E] hover:border-[#9C7A54] transition-colors cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingProduct(prod)}
                                title={isFa ? 'ویرایش کامل اثر' : 'Edit Artwork'}
                                className="p-2 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-[#6E675F] hover:text-[#7D5F3E] hover:border-[#9C7A54] transition-colors cursor-pointer"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingSellerProduct(prod)}
                                title={isFa ? 'حذف اثر' : 'Delete Artwork'}
                                className="p-2 rounded-lg bg-[#FAEAEA] border border-[#9E3333]/30 text-[#9E3333] hover:bg-[#9E3333]/15 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 text-center text-xs text-[#6E675F] space-y-3">
                      <p>
                        {sellerSearch
                          ? isFa
                            ? 'اثری با این جست‌وجو پیدا نشد.'
                            : 'No artworks match your search.'
                          : isFa
                          ? 'هنوز اثری در گالری شما ثبت نشده است.'
                          : 'No artworks uploaded yet.'}
                      </p>
                      {!sellerSearch && (
                        <button
                          type="button"
                          onClick={() => setCatalogSubTab('upload')}
                          className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] text-white text-xs font-bold hover:bg-[#171412] transition-colors cursor-pointer"
                        >
                          {isFa ? 'ثبت اولین اثر' : 'Add Your First Artwork'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {sellerPageCount > 1 && (
                  <div className="flex items-center justify-center gap-4 text-xs pt-2 tabular-nums">
                    <button
                      type="button"
                      disabled={currentSellerPage === 1}
                      onClick={() => setSellerPage(currentSellerPage - 1)}
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-4 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'قبلی' : 'Previous'}
                    </button>
                    <span>
                      {currentSellerPage} / {sellerPageCount}
                    </span>
                    <button
                      type="button"
                      disabled={currentSellerPage === sellerPageCount}
                      onClick={() => setSellerPage(currentSellerPage + 1)}
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-4 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'بعدی' : 'Next'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 1A-2: STORE COLLECTIONS MANAGEMENT */}
          {catalogSubTab === 'collections' && (
            <div className="max-w-4xl space-y-5">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                  <div>
                    <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#9C7A54]" />
                      <span>{isFa ? 'مدیریت کالکشن‌های هنری' : 'Art Collections Manager'}</span>
                    </h3>
                    <p className="text-xs text-[#6E675F] mt-0.5">
                      {isFa
                        ? 'آثار خود را از دسته‌های مختلف در کالکشن‌های موضوعی گروه‌بندی کنید.'
                        : 'Group artworks from different categories into curated collections.'}
                    </p>
                  </div>
                  <div className="text-xs font-black text-[#9C7A54] tabular-nums">
                    {myCollections.length} / {maxCollections} {isFa ? 'کالکشن' : 'collections'}
                  </div>
                </div>

                {/* Quota Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-[#EFEAE0] overflow-hidden">
                    <div
                      className="h-full bg-[#2B2623] transition-all"
                      style={{
                        width: `${Math.min(100, (myCollections.length / Math.max(1, maxCollections)) * 100)}%`,
                      }}
                    />
                  </div>
                  {myCollections.length >= maxCollections && (
                    <p className="text-[11px] font-bold text-[#A66E24]">
                      {isFa
                        ? `شما به سقف مجاز ${maxCollections} کالکشن رسیده‌اید. برای افزایش سهمیه با مدیر کل تماس بگیرید.`
                        : `You have reached your ${maxCollections}-collection quota. Contact Admin to increase.`}
                    </p>
                  )}
                </div>

                {/* Create Collection Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newColNameFa.trim()) return;
                    const pct = normalizeDiscountPercent(newColDiscountPct);
                    const startsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountStarts) : null;
                    const endsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountEnds) : null;
                    if (pct > 0 && startsAt != null && endsAt != null && endsAt < startsAt) {
                      notifyFeedback(
                        isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                        true
                      );
                      return;
                    }
                    setCreatingCol(true);
                    try {
                      await createStoreCollection({
                        nameFa: newColNameFa.trim(),
                        nameEn: newColNameEn.trim() || undefined,
                        description: newColDesc.trim() || undefined,
                        discountPercent: pct > 0 ? pct : null,
                        discountStartsAt: startsAt,
                        discountEndsAt: endsAt,
                      });
                      setNewColNameFa('');
                      setNewColNameEn('');
                      setNewColDesc('');
                      setNewColDiscountPct('');
                      setNewColDiscountStarts('');
                      setNewColDiscountEnds('');
                      notifyFeedback(
                        isFa ? `کالکشن «${newColNameFa.trim()}» ساخته شد.` : `Collection "${newColNameFa.trim()}" created.`
                      );
                    } catch (err: any) {
                      notifyFeedback(err?.message || (isFa ? 'خطا در ساخت کالکشن' : 'Failed to create collection'), true);
                    } finally {
                      setCreatingCol(false);
                    }
                  }}
                  className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'نام فارسی کالکشن *' : 'Collection Name (FA) *'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        disabled={myCollections.length >= maxCollections}
                        value={newColNameFa}
                        onChange={(e) => setNewColNameFa(e.target.value)}
                        placeholder={isFa ? 'مثال: کالکشن پاییزه ونتو' : 'Collection name'}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] disabled:opacity-50"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'نام انگلیسی (اختیاری)' : 'English Name (optional)'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={60}
                        disabled={myCollections.length >= maxCollections}
                        value={newColNameEn}
                        onChange={(e) => setNewColNameEn(e.target.value)}
                        placeholder="e.g. Veneto Autumn"
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] disabled:opacity-50"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'توضیح کوتاه (اختیاری)' : 'Short Description'}
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        disabled={myCollections.length >= maxCollections}
                        value={newColDesc}
                        onChange={(e) => setNewColDesc(e.target.value)}
                        placeholder={isFa ? 'توضیح درباره تم و کاربرد کالکشن...' : 'Theme or style summary...'}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] disabled:opacity-50"
                      />
                    </label>
                  </div>

                  {/* Collection Timed Discount Inputs */}
                  <div className="rounded-xl border border-[#E2DBD0] bg-white p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#9C7A54] flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تخفیف زمان‌دار کل کالکشن (اختیاری)' : 'Timed Collection Discount (Optional)'}</span>
                      </span>
                      <span className="text-[11px] text-[#6E675F]">
                        {isFa
                          ? 'اگر روی کالکشن و اثر هر دو تخفیف ثبت شود، فقط آخرین تخفیف اعمال‌شده محاسبه می‌شود.'
                          : 'Last-applied wins if both collection and artwork discounts are active.'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#6E675F]">
                          {isFa ? 'درصد تخفیف (۰ تا ۹۹٪)' : 'Discount % (0–99)'}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="99"
                          step="1"
                          disabled={myCollections.length >= maxCollections}
                          value={newColDiscountPct}
                          onChange={(e) => setNewColDiscountPct(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18] tabular-nums disabled:opacity-50"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#6E675F]">
                          {isFa ? 'شروع (اختیاری)' : 'Starts At (Optional)'}
                        </span>
                        <input
                          type="datetime-local"
                          dir="ltr"
                          disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                          value={newColDiscountStarts}
                          onChange={(e) => setNewColDiscountStarts(e.target.value)}
                          className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] text-[#1C1B18] disabled:opacity-40"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-[11px] font-bold text-[#6E675F]">
                          {isFa ? 'پایان (اختیاری)' : 'Ends At (Optional)'}
                        </span>
                        <input
                          type="datetime-local"
                          dir="ltr"
                          disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                          value={newColDiscountEnds}
                          onChange={(e) => setNewColDiscountEnds(e.target.value)}
                          className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] text-[#1C1B18] disabled:opacity-40"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingCol || !newColNameFa.trim() || myCollections.length >= maxCollections}
                      className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{creatingCol ? (isFa ? 'در حال ساخت...' : 'Creating...') : isFa ? 'ایجاد کالکشن جدید' : 'Create Collection'}</span>
                    </button>
                  </div>
                </form>

                {/* Collections List */}
                <div className="space-y-2.5">
                  {myCollections.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
                      {isFa
                        ? 'هنوز هیچ کالکشنی برای گالری خود نساخته‌اید.'
                        : 'No collections created yet.'}
                    </div>
                  ) : (
                    myCollections.map((col) => {
                      const colProductsCount = sellerProducts.filter(
                        (p) =>
                          p.collectionId === col.id ||
                          (p.tags || []).some(
                            (t) => t === `collection:${col.nameFa}` || (col.nameEn && t === `collection:${col.nameEn}`)
                          )
                      ).length;
                      const isEditing = editingColId === col.id;
                      const colPct = normalizeDiscountPercent(col.discountPercent);
                      const colSchedule = getDiscountScheduleState(colPct, col.discountStartsAt, col.discountEndsAt);

                      return (
                        <div
                          key={col.id}
                          className="p-4 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] space-y-3"
                        >
                          {isEditing ? (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <input
                                  type="text"
                                  value={editColNameFa}
                                  onChange={(e) => setEditColNameFa(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18]"
                                  placeholder={isFa ? 'نام فارسی' : 'Name FA'}
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={editColNameEn}
                                  onChange={(e) => setEditColNameEn(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                                  placeholder="Name EN"
                                />
                                <input
                                  type="text"
                                  value={editColDesc}
                                  onChange={(e) => setEditColDesc(e.target.value)}
                                  className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                                  placeholder={isFa ? 'توضیحات' : 'Description'}
                                />
                              </div>

                              {/* Edit Collection Timed Discount */}
                              <div className="rounded-xl border border-[#E2DBD0] bg-white p-3 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-[#9C7A54] flex items-center gap-1">
                                    <Percent className="w-3.5 h-3.5" />
                                    <span>{isFa ? 'درصد تخفیف و زمان‌بندی کالکشن' : 'Collection Discount & Schedule'}</span>
                                  </span>
                                  {(normalizeDiscountPercent(editColDiscountPct) > 0 || editColDiscountStarts || editColDiscountEnds) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditColDiscountPct('');
                                        setEditColDiscountStarts('');
                                        setEditColDiscountEnds('');
                                      }}
                                      className="text-[11px] font-bold text-[#9E3333] hover:underline cursor-pointer"
                                    >
                                      {isFa ? 'حذف تخفیف کالکشن' : 'Clear Discount'}
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    max="99"
                                    step="1"
                                    value={editColDiscountPct}
                                    onChange={(e) => setEditColDiscountPct(e.target.value)}
                                    placeholder={isFa ? 'درصد تخفیف (۰-۹۹)' : 'Discount %'}
                                    className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18] tabular-nums"
                                  />
                                  <input
                                    type="datetime-local"
                                    dir="ltr"
                                    value={editColDiscountStarts}
                                    onChange={(e) => setEditColDiscountStarts(e.target.value)}
                                    disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                                    className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] text-[#1C1B18] disabled:opacity-40"
                                  />
                                  <input
                                    type="datetime-local"
                                    dir="ltr"
                                    value={editColDiscountEnds}
                                    onChange={(e) => setEditColDiscountEnds(e.target.value)}
                                    disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                                    className="min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] text-[#1C1B18] disabled:opacity-40"
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingColId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
                                >
                                  {isFa ? 'انصراف' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCol || !editColNameFa.trim()}
                                  onClick={async () => {
                                    const nextPct = normalizeDiscountPercent(editColDiscountPct);
                                    const nextStarts = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountStarts) : null;
                                    const nextEnds = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountEnds) : null;
                                    if (nextPct > 0 && nextStarts != null && nextEnds != null && nextEnds < nextStarts) {
                                      notifyFeedback(
                                        isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                                        true
                                      );
                                      return;
                                    }
                                    const discChanged =
                                      nextPct !== colPct ||
                                      (nextStarts ?? null) !== (col.discountStartsAt ?? null) ||
                                      (nextEnds ?? null) !== (col.discountEndsAt ?? null);
                                    setSavingCol(true);
                                    try {
                                      await updateStoreCollection(col.id, {
                                        nameFa: editColNameFa.trim(),
                                        nameEn: editColNameEn.trim(),
                                        description: editColDesc.trim(),
                                        ...(discChanged
                                          ? nextPct > 0
                                            ? {
                                                discountPercent: nextPct,
                                                discountStartsAt: nextStarts,
                                                discountEndsAt: nextEnds,
                                                discountUpdatedAt: Date.now(),
                                              }
                                            : {
                                                discountPercent: null,
                                                discountStartsAt: null,
                                                discountEndsAt: null,
                                                discountUpdatedAt: null,
                                              }
                                          : {}),
                                      });
                                      setEditingColId(null);
                                      notifyFeedback(isFa ? 'کالکشن ویرایش شد.' : 'Collection updated.');
                                    } catch (err: any) {
                                      notifyFeedback(err?.message || 'Error updating collection', true);
                                    } finally {
                                      setSavingCol(false);
                                    }
                                  }}
                                  className="px-4 py-1.5 rounded-lg bg-[#2B2623] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isFa ? 'ذخیره' : 'Save'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-black text-[#1C1B18]">{col.nameFa}</span>
                                  {col.nameEn && (
                                    <span className="text-[#6E675F] font-mono text-[11px]" dir="ltr">
                                      ({col.nameEn})
                                    </span>
                                  )}
                                  <span className="text-[#9C7A54] font-bold tabular-nums">
                                    · {colProductsCount} {isFa ? 'اثر' : 'items'}
                                  </span>
                                  {colPct > 0 && (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums ${
                                        colSchedule === 'active'
                                          ? 'bg-[#9E3333] text-white'
                                          : colSchedule === 'scheduled'
                                          ? 'bg-[#FAF1E2] text-[#A66E24]'
                                          : 'bg-[#EFEAE0] text-[#6E675F]'
                                      }`}
                                    >
                                      {isFa ? `${colPct.toLocaleString('fa-IR')}٪ تخفیف` : `${colPct}% OFF`}
                                      {colSchedule === 'scheduled' && (isFa ? ' · زمان‌بندی شده' : ' · Scheduled')}
                                      {colSchedule === 'expired' && (isFa ? ' · منقضی' : ' · Expired')}
                                    </span>
                                  )}
                                </div>
                                {col.description && (
                                  <p className="text-[11px] text-[#6E675F] truncate">{col.description}</p>
                                )}
                                {colPct > 0 && (col.discountStartsAt || col.discountEndsAt) && (
                                  <p className="text-[10px] text-[#6E675F] tabular-nums">
                                    {col.discountStartsAt && (
                                      <span>
                                        {isFa ? 'شروع' : 'Start'}: {new Date(col.discountStartsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                      </span>
                                    )}
                                    {col.discountStartsAt && col.discountEndsAt && ' · '}
                                    {col.discountEndsAt && (
                                      <span>
                                        {isFa ? 'پایان' : 'End'}: {new Date(col.discountEndsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingColId(col.id);
                                    setEditColNameFa(col.nameFa);
                                    setEditColNameEn(col.nameEn || '');
                                    setEditColDesc(col.description || '');
                                    setEditColDiscountPct(col.discountPercent && col.discountPercent > 0 ? String(col.discountPercent) : '');
                                    setEditColDiscountStarts(toDateTimeLocalInput(col.discountStartsAt));
                                    setEditColDiscountEnds(toDateTimeLocalInput(col.discountEndsAt));
                                  }}
                                  className="p-2 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#7D5F3E] cursor-pointer"
                                  title={isFa ? 'ویرایش کالکشن و تخفیف' : 'Edit Collection & Discount'}
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await requestAppConfirm({
                                      title: isFa ? 'حذف کالکشن' : 'Delete Collection',
                                      message: isFa
                                        ? `کالکشن «${col.nameFa}» حذف شود؟ (آثار داخل آن حذف نمی‌شوند و فقط از این کالکشن جدا می‌شوند)`
                                        : `Delete collection "${col.nameFa}"? Artworks remain in your catalog.`,
                                      confirmLabel: isFa ? 'حذف کالکشن' : 'Delete',
                                      cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                      isDanger: true,
                                      isFa,
                                    });
                                    if (!ok) return;
                                    try {
                                      await deleteStoreCollection(col.id);
                                      notifyFeedback(isFa ? 'کالکشن حذف شد.' : 'Collection deleted.');
                                    } catch (err: any) {
                                      notifyFeedback(err?.message || 'Failed to delete collection', true);
                                    }
                                  }}
                                  className="p-2 rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                                  title={isFa ? 'حذف کالکشن' : 'Delete Collection'}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 1B: SINGLE / BULK UPLOAD */}
          {catalogSubTab === 'upload' && (
            <div className="max-w-4xl rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
                <div className="flex items-center gap-2">
                  <Upload className="w-5 h-5 text-[#9C7A54]" />
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'ثبت اثر هنری جدید' : 'Register New Artwork'}
                  </h3>
                </div>

                <div className="flex items-center bg-[#F7F4EE] p-1 rounded-xl border border-[#E2DBD0]">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadMode('single');
                      clearBulkRows();
                    }}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      uploadMode === 'single' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    {isFa ? 'ثبت تکی' : 'Single'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('bulk')}
                    className={`min-h-8 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      uploadMode === 'bulk' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    {isFa ? 'ثبت گروهی (تا ۱۰ تصویر)' : 'Bulk (Up to 10)'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 py-2.5 text-xs">
                <span className="text-[#6E675F] tabular-nums">
                  {isFa
                    ? `سقف بهینه‌سازی خودکار تصویر گالری: ${maxImageSizeMb} مگابایت (تصاویر بزرگ‌تر به‌صورت خودکار فشرده می‌شوند)`
                    : `Auto-compression target: ${maxImageSizeMb} MB (larger images are compressed automatically)`}
                </span>
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <button
                    type="button"
                    onClick={() => setCatalogSubTab('sculpture-upload')}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-bold transition-colors cursor-pointer bg-[#EFE5D8] border-[#9C7A54]/40 text-[#7D5F3E] hover:bg-[#9C7A54] hover:text-white"
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>
                      {sculptureArEnabled && sculptureArLimit > 0
                        ? isFa
                          ? `آپلود مجسمه AR (${sellerSculptures.length}/${sculptureArLimit}) ←`
                          : `Go to Upload Sculpture (${sellerSculptures.length}/${sculptureArLimit}) →`
                        : isFa
                        ? 'بخش آپلود مجسمه ←'
                        : 'Upload Sculpture Tab →'}
                    </span>
                  </button>
                  <span className="font-bold text-[#9C7A54]">
                    {isFa
                      ? `ظرفیت آثار باقی‌مانده: ${remainingSlots} از ${uploadLimit}`
                      : `Remaining quota: ${remainingSlots} / ${uploadLimit}`}
                  </span>
                </div>
              </div>

              {uploadMode === 'single' && (
                regularAllowedCategoryDefs.length === 0 ? (
                  <div className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-6 text-center space-y-3">
                    <p className="text-xs font-bold text-[#6E675F]">
                      {isFa
                        ? 'در حال حاضر دسته‌بندی آثار دو‌بعدی برای گالری شما فعال نیست.'
                        : 'No regular 2D artwork category is enabled for your gallery.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCatalogSubTab('sculpture-upload')}
                      className="min-h-9 px-4 py-2 rounded-xl bg-[#2B2623] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Box className="w-4 h-4" />
                      <span>{isFa ? 'ورود به بخش آپلود مجسمه' : 'Go to Upload Sculpture'}</span>
                    </button>
                  </div>
                ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {remainingSlots <= 0 && (
                    <div className="rounded-2xl border border-[#9E3333]/30 bg-[#FAEAEA] p-4 text-xs text-[#9E3333] space-y-1">
                      <div className="font-black flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {isFa
                            ? `سهمیه ثبت آثار عادی گالری شما (${sellerQuota.regularLimit} اثر) تکمیل شده است.`
                            : `Your regular artwork quota (${sellerQuota.regularLimit} artworks) is full.`}
                        </span>
                      </div>
                      <p>
                        {isFa
                          ? 'برای افزودن آثار عادی جدید از ادمین درخواست افزایش سقف دهید. سهمیه مجسمه‌های سه‌بعدی (.glb) مستقل است و در تب «آپلود مجسمه» محاسبه می‌شود.'
                          : 'Request an artwork quota upgrade from Admin. Your 3D sculpture (.glb) quota in "Upload Sculpture" is tracked independently.'}
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'کالکشن گالری (اختیاری)' : 'Collection (optional)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCatalogSubTab('collections')}
                          className="text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                        >
                          {isFa ? '+ مدیریت کالکشن‌ها' : '+ Manage'}
                        </button>
                      </div>
                      <select
                        value={collectionId}
                        onChange={(event) => setCollectionId(event.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] focus:outline-none focus:border-[#2B2623]"
                      >
                        <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                        {myCollections.map((col) => (
                          <option key={col.id} value={col.id}>
                            {isFa ? col.nameFa : col.nameEn || col.nameFa}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(() => {
                      const singleCatRules = resolveProductOrderingRules(
                        { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
                        categories
                      );
                      return (
                        <label className="block space-y-1">
                          <span className="text-xs font-bold text-[#6E675F]">
                            {singleCatRules.priceInquiryOnly
                              ? isFa
                                ? 'قیمت مرجع (اختیاری — دسته استعلامی)'
                                : 'Reference Price (Optional)'
                              : isFa
                              ? 'قیمت (تومان، الزامی)'
                              : 'Price (Tomans, required)'}
                          </span>
                          <input
                            type="text" inputMode="numeric"
                            required={!singleCatRules.priceInquiryOnly}
                            value={formatPriceInput(price)}
                            onChange={(event) => setPrice(priceDigits(event.target.value))}
                            placeholder={singleCatRules.priceInquiryOnly ? (isFa ? 'اختیاری' : 'Optional') : undefined}
                            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] tabular-nums focus:outline-none focus:border-[#2B2623]"
                          />
                        </label>
                      );
                    })()}
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'دسته‌بندی اثر' : 'Artwork Category'}
                      </span>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as ProductType)}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] focus:outline-none focus:border-[#2B2623]"
                      >
                        {regularAllowedCategoryDefs.map((catDef) => (
                          <option key={catDef.slug} value={catDef.slug}>
                            {isFa ? catDef.nameFa : catDef.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'نام اثر (فارسی) *' : 'Artwork Title (Persian) *'}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleTranslateField(titleFa, 'en', setTitleEn)}
                          disabled={isTranslating || !titleFa}
                          className="text-[11px] font-bold text-[#9C7A54] hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          {isTranslating ? (isFa ? 'در حال ترجمه...' : 'Translating...') : isFa ? 'ترجمه به انگلیسی' : 'Translate to EN'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={titleFa}
                        onChange={(e) => setTitleFa(e.target.value)}
                        onBlur={() => {
                          if (titleFa && !titleEn) handleTranslateField(titleFa, 'en', setTitleEn);
                        }}
                        placeholder={isFa ? 'مثال: تابلوی نقاشی باغ خیال' : 'e.g. Garden of Imagination'}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18]"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'نام اثر (انگلیسی با حروف لاتین) *' : 'Artwork Title (Latin) *'}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleTranslateField(titleEn, 'fa', setTitleFa)}
                          disabled={isTranslating || !titleEn}
                          className="text-[11px] font-bold text-[#9C7A54] hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          {isTranslating ? '...' : isFa ? 'ترجمه به فارسی' : 'Translate to FA'}
                        </button>
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={titleEn}
                        onChange={(e) => setTitleEn(e.target.value)}
                        onBlur={() => {
                          if (titleEn && !titleFa) handleTranslateField(titleEn, 'fa', setTitleFa);
                        }}
                        placeholder="e.g. Garden of Imagination"
                        required
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? 'توضیحات (فارسی - اختیاری)' : 'Description (Persian)'}
                      </label>
                      <textarea
                        value={descFa}
                        onChange={(e) => setDescFa(e.target.value)}
                        onBlur={() => {
                          if (descFa && !descEn) handleTranslateField(descFa, 'en', setDescEn);
                        }}
                        rows={2}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? 'توضیحات انگلیسی (اختیاری)' : 'Description (English)'}
                      </label>
                      <textarea
                        dir="ltr"
                        value={descEn}
                        onChange={(e) => setDescEn(e.target.value)}
                        onBlur={() => {
                          if (descEn && !descFa) handleTranslateField(descEn, 'fa', setDescFa);
                        }}
                        rows={2}
                        className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F]">{isFa ? 'جنس / متریال' : 'Material'}</label>
                      <select
                        value={material}
                        onChange={(e) => setMaterial(e.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18]"
                      >
                        {getMaterialsForCategory(category, categories).map((m) => (
                          <option key={m.value} value={m.value}>
                            {isFa ? m.labelFa : m.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F]">{isFa ? 'رنگ زمینه' : 'Color'}</label>
                      <div className="flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 min-h-10">
                        <input
                          type="color"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="w-7 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-[#6E675F] uppercase">{color}</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F]">{isFa ? 'عرض (سانتی‌متر)' : 'Width (cm)'}</label>
                      <input
                        type="number"
                        min="1"
                        value={width}
                        onChange={(e) => handleSingleWidthChange(e.target.value)}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F]">{isFa ? 'طول/ارتفاع (سانتی‌متر)' : 'Height (cm)'}</label>
                      <input
                        type="number"
                        min="1"
                        value={height}
                        onChange={(e) => handleSingleHeightChange(e.target.value)}
                        required
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] tabular-nums"
                      />
                    </div>
                  </div>

                  {(() => {
                    const singleCatRules = resolveProductOrderingRules(
                      { categorySlug: category, category: resolveBaseType(category, categories) as ProductType },
                      categories
                    );
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3">
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#6E675F]">
                            {isFa ? `واحد اختصاصی اثر (پیش‌فرض: ${singleCatRules.unitLabelFa})` : 'Unit Override (FA)'}
                          </span>
                          <input
                            type="text"
                            value={singleUnitLabelFa}
                            onChange={(e) => setSingleUnitLabelFa(e.target.value)}
                            placeholder={singleCatRules.unitLabelFa}
                            className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#6E675F]">
                            {isFa ? `واحد انگلیسی (پیش‌فرض: ${singleCatRules.unitLabelEn})` : 'Unit Override (EN)'}
                          </span>
                          <input
                            type="text"
                            dir="ltr"
                            value={singleUnitLabelEn}
                            onChange={(e) => setSingleUnitLabelEn(e.target.value)}
                            placeholder={singleCatRules.unitLabelEn}
                            className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-bold text-[#6E675F]">
                            {isFa
                              ? `سقف انتخاب اثر (پیش‌فرض: ${singleCatRules.maxOrderQty ?? 'نامحدود'})`
                              : 'Max Order Qty Override'}
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={singleMaxOrderQty}
                            onChange={(e) => setSingleMaxOrderQty(e.target.value)}
                            placeholder={singleCatRules.maxOrderQty != null ? String(singleCatRules.maxOrderQty) : (isFa ? 'نامحدود' : 'Unlimited')}
                            className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] tabular-nums"
                          />
                        </label>
                      </div>
                    );
                  })()}

                  {(categories.find((c) => c.slug === category)?.hasSizeVariants || singleSizeVariants.length > 0) && (
                    <div className="rounded-xl border border-[#E2DBD0] bg-[#EFE5D8]/60 p-3.5 space-y-3">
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
                            setSingleSizeVariants((prev) => [
                              ...prev,
                              {
                                id: `var-${Date.now()}-${prev.length}`,
                                label: '',
                                widthCm: Number(width) || 200,
                                heightCm: Number(height) || 300,
                                price: Number(price) || 0,
                              },
                            ])
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#2B2623] hover:bg-[#171412] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isFa ? 'افزودن سایز و قیمت جدید' : 'Add Size Variant'}</span>
                        </button>
                      </div>

                      {singleSizeVariants.length === 0 ? (
                        <p className="text-[11px] text-[#6E675F]">
                          {isFa
                            ? 'می‌توانید اندازه‌های مختلف اثر و قیمت هر اندازه را اضافه کنید.'
                            : 'This category supports multiple size/price variants. Click above to add rows.'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {singleSizeVariants.map((variant, idx) => (
                            <div
                              key={variant.id}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[#E2DBD0] bg-white p-2.5"
                            >
                              <label className="sm:col-span-4 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#6E675F]">
                                  {isFa ? 'نام اندازه (مثلاً ۵۰ × ۷۰ سانتی‌متر)' : 'Size Label'}
                                </span>
                                <input
                                  type="text"
                                  value={variant.label}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                                    )
                                  }
                                  placeholder={isFa ? 'مثلاً ۵۰ × ۷۰ سانتی‌متر' : 'e.g. 50 × 70 cm'}
                                  className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-xs text-[#1C1B18]"
                                />
                              </label>
                              <label className="sm:col-span-2 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#6E675F]">
                                  {isFa ? 'عرض (cm)' : 'W (cm)'}
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  value={variant.widthCm || ''}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, widthCm: Number(e.target.value) || 0 } : row
                                      )
                                    )
                                  }
                                  className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-xs text-[#1C1B18] tabular-nums"
                                />
                              </label>
                              <label className="sm:col-span-2 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#6E675F]">
                                  {isFa ? 'طول (cm)' : 'H (cm)'}
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  value={variant.heightCm || ''}
                                  onChange={(e) =>
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, heightCm: Number(e.target.value) || 0 } : row
                                      )
                                    )
                                  }
                                  className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2 text-xs text-[#1C1B18] tabular-nums"
                                />
                              </label>
                              <label className="sm:col-span-3 space-y-1 block">
                                <span className="text-[10px] font-bold text-[#6E675F]">
                                  {isFa ? 'قیمت (تومان)' : 'Price'}
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={formatPriceInput(variant.price ? String(variant.price) : '')}
                                  onChange={(e) => {
                                    const digits = priceDigits(e.target.value);
                                    setSingleSizeVariants((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, price: digits ? Number(digits) : 0 } : row
                                      )
                                    );
                                  }}
                                  className="w-full min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-xs text-[#1C1B18] tabular-nums"
                                />
                              </label>
                              <div className="sm:col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setSingleSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                                  title={isFa ? 'حذف سایز' : 'Remove size'}
                                  className="p-2 rounded-lg bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#6E675F]">
                      {isFa ? 'تصویر اثر' : 'Design Image'}
                    </label>
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-[#E2DBD0] hover:border-[#9C7A54] rounded-2xl p-5 text-center cursor-pointer bg-[#F7F4EE] transition-colors space-y-2 relative"
                    >
                      {uploadedImage ? (
                        <div className="space-y-2">
                          <div className="relative aspect-video max-h-56 mx-auto rounded-xl overflow-hidden border border-[#E2DBD0]">
                            <img src={uploadedImage} alt="Preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-xs font-bold text-white opacity-0 hover:opacity-100 transition-opacity">
                              {isFa ? 'تغییر تصویر' : 'Change Image'}
                            </div>
                          </div>
                          {selectedFile && (
                            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#6E675F] tabular-nums">
                              <span>{selectedFile.name}</span>
                              <span>·</span>
                              <span>{formatFileSize(selectedFile.size)}</span>
                              {selectedFile.size > maxImageSizeBytes && (
                                <span className="px-2 py-0.5 rounded-md bg-[#FAF1E2] text-[#A66E24] font-bold">
                                  {isFa
                                    ? `بزرگ‌تر از ${maxImageSizeMb}MB (فشرده‌سازی خودکار هنگام ثبت)`
                                    : `Exceeds ${maxImageSizeMb}MB (auto-compressed on submit)`}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <Upload className="w-7 h-7 text-[#6E675F] mx-auto" />
                          <p className="text-xs text-[#6E675F]">
                            {isFa ? 'تصویر اثر را بکشید یا برای انتخاب کلیک کنید.' : 'Drag & drop or click to choose image.'}
                          </p>
                        </>
                      )}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-2.5">
                    <span className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'برچسب‌های مکتب هنری، ابزار خلق اثر و رنگ:' : 'Art Movement, Tools & Color Tags:'}
                    </span>
                    <CuratedHashtagGroupsPicker
                      isFa={isFa}
                      groups={singleHashtagGroups}
                      selectedTags={selectedTags}
                      detectedColors={singleDetectedColors}
                      onToggleTag={(tagVal) => {
                        setSelectedTags((prev) =>
                          prev.includes(tagVal) ? prev.filter((t) => t !== tagVal) : [...prev, tagVal]
                        );
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      (!selectedFile && !imageUrl) ||
                      remainingSlots <= 0
                    }
                    className="w-full min-h-11 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer tabular-nums"
                  >
                    {submitting ? (
                      <span>
                        {isFa
                          ? `در حال بهینه‌سازی و ثبت...${singleUploadProgress != null ? ` (${singleUploadProgress.toLocaleString('fa-IR')}٪)` : ''}`
                          : `Uploading & Submitting...${singleUploadProgress != null ? ` (${singleUploadProgress}%)` : ''}`}
                      </span>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>{isFa ? 'ثبت اثر و ارسال برای تایید' : 'Submit Artwork'}</span>
                      </>
                    )}
                  </button>
                </form>
                )
              )}

              {uploadMode === 'bulk' && (
                <div className="space-y-4">
                  {/* Quota status notice before/during bulk upload */}
                  {remainingSlots <= 0 ? (
                    <div className="rounded-2xl border border-[#9E3333]/30 bg-[#FAEAEA] p-4 text-xs text-[#9E3333] space-y-1">
                      <div className="font-black flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {isFa
                            ? `سهمیه ثبت اثر گالری شما (${uploadLimit} اثر) تکمیل شده است.`
                            : `Your upload quota (${uploadLimit} artworks) is full.`}
                        </span>
                      </div>
                      <p>
                        {isFa
                          ? 'برای افزودن آثار جدید، از بخش پشتیبانی/مدیریت درخواست افزایش سقف آپلود بدهید.'
                          : 'Please contact Admin to request an upload limit upgrade.'}
                      </p>
                    </div>
                  ) : remainingSlots < 10 ? (
                    <div className="rounded-2xl border border-[#A66E24]/30 bg-[#FAF1E2] p-3.5 text-xs text-[#7A4E16] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#A66E24]" />
                      <div className="space-y-0.5 tabular-nums">
                        <div className="font-bold">
                          {isFa
                            ? `از سقف ${sellerQuota.regularLimit} اثر عادی شما، تاکنون ${sellerQuota.regularCount} اثر ثبت شده و تنها ${remainingSlots} ظرفیت باقی مانده است.`
                            : `${sellerQuota.regularCount} of ${sellerQuota.regularLimit} regular artworks used; ${remainingSlots} slot(s) remaining.`}
                        </div>
                        <div className="text-[11px] text-[#A66E24]">
                          {isFa
                            ? `در این ثبت گروهی حداکثر ${maxBulkAllowed} تصویر قابل انتخاب است. برای ظرفیت بیشتر از ادمین درخواست افزایش سقف دهید.`
                            : `Up to ${maxBulkAllowed} images can be added in this batch. Contact Admin to request a higher limit.`}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Shared top controls: Category & Collection */}
                  <div className="rounded-2xl border border-[#E2DBD0] bg-[#F7F4EE] p-4 space-y-3">
                    <div className="text-xs font-black text-[#1C1B18]">
                      {isFa ? 'تنظیمات مشترک لیست گروهی' : 'Shared Bulk Settings'}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'دسته‌بندی مشترک همه ردیف‌ها *' : 'Shared Category *'}
                        </span>
                        <select
                          value={bulkSharedCategory}
                          onChange={(e) => handleBulkSharedCategoryChange(e.target.value as ProductType)}
                          disabled={submitting || bulkAllowedCategoryDefs.length === 0}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-xs font-bold text-[#1C1B18] focus:outline-none focus:border-[#2B2623]"
                        >
                          {bulkAllowedCategoryDefs.map((catDef) => (
                            <option key={catDef.slug} value={catDef.slug}>
                              {isFa ? catDef.nameFa : catDef.nameEn}
                            </option>
                          ))}
                        </select>
                        {(allowedCategoryDefs.some((c) => resolveBaseType(c.slug, categories) === 'sculpture') || Boolean(user?.sculptureArEnabled)) && (
                          <span className="text-[11px] text-[#6E675F] flex flex-wrap items-center gap-1.5 pt-1">
                            <span>
                              {isFa
                                ? 'توجه: آثار مجسمه به دلیل نیاز به فایل .glb در بخش اختصاصی آپلود می‌شوند:'
                                : 'Note: Sculptures require a .glb 3D file and are uploaded in the dedicated section:'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCatalogSubTab('sculpture-upload')}
                              className="font-bold text-[#9C7A54] hover:underline cursor-pointer"
                            >
                              {isFa ? 'رفتن به آپلود مجسمه' : 'Go to Upload Sculpture'}
                            </button>
                          </span>
                        )}
                      </label>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#6E675F]">
                            {isFa ? 'کالکشن مشترک گالری (اختیاری)' : 'Shared Gallery Collection (optional)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCatalogSubTab('collections')}
                            className="text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                          >
                            {isFa ? '+ مدیریت کالکشن‌ها' : '+ Manage'}
                          </button>
                        </div>
                        <select
                          value={bulkSharedCollectionId}
                          onChange={(e) => setBulkSharedCollectionId(e.target.value)}
                          disabled={submitting}
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3 py-2 text-xs font-bold text-[#1C1B18] focus:outline-none focus:border-[#2B2623]"
                        >
                          <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                          {myCollections.map((col) => (
                            <option key={col.id} value={col.id}>
                              {isFa ? col.nameFa : col.nameEn || col.nameFa}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Bulk vs Individual Hashtagging Question & Controls */}
                    <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
                            <Hash className="w-3.5 h-3.5 text-[#9C7A54]" />
                            <span>
                              {isFa
                                ? 'روش هشتگ‌گذاری این لیست چگونه باشد؟'
                                : 'How should hashtags be applied to this batch?'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6E675F]">
                            {isFa
                              ? 'می‌توانید برای کل لیست ۱۰تایی یک مجموعه هشتگ یکسان ثبت کنید یا برای هر اثر به صورت تکی و فردی هشتگ بزنید.'
                              : 'Apply the same hashtags across all rows, or customize hashtags individually per artwork.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] p-1 shrink-0">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleBulkHashtagModeChange('shared')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              bulkHashtagMode === 'shared'
                                ? 'bg-[#2B2623] text-white'
                                : 'text-[#6E675F] hover:text-[#1C1B18]'
                            }`}
                          >
                            {isFa ? 'همه یکسان (مشترک)' : 'Same for All'}
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleBulkHashtagModeChange('individual')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              bulkHashtagMode === 'individual'
                                ? 'bg-[#2B2623] text-white'
                                : 'text-[#6E675F] hover:text-[#1C1B18]'
                            }`}
                          >
                            {isFa ? 'تکی و فردی (هر ردیف جدا)' : 'Individual per Row'}
                          </button>
                        </div>
                      </div>

                      {bulkHashtagMode === 'shared' ? (
                        <div className="space-y-2.5 pt-1 border-t border-[#E2DBD0]">
                          <CuratedHashtagGroupsPicker
                            isFa={isFa}
                            compact
                            disabled={submitting}
                            groups={bulkHashtagGroups}
                            selectedTags={bulkSharedTags}
                            onToggleTag={(tagVal) =>
                              handleBulkSharedTagsUpdate((prev) =>
                                prev.some((t) => t.toLowerCase() === tagVal.toLowerCase())
                                  ? prev.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                  : [...prev, tagVal]
                              )
                            }
                          />
                          {bulkSharedTags.some(
                            (custom) =>
                              !bulkSuggestedTags.some(
                                (s) => resolveHashtagLabel(s).toLowerCase() === custom.toLowerCase()
                              )
                          ) && (
                            <div className="flex flex-wrap gap-1.5">
                              {bulkSharedTags
                                .filter(
                                  (custom) =>
                                    !bulkSuggestedTags.some(
                                      (s) => resolveHashtagLabel(s).toLowerCase() === custom.toLowerCase()
                                    )
                                )
                                .map((custom) => (
                                  <button
                                    key={custom}
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      handleBulkSharedTagsUpdate((prev) => prev.filter((t) => t !== custom))
                                    }
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-[#2B2623] text-white border-[#2B2623] flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>#{custom}</span>
                                    <X className="w-3 h-3" />
                                  </button>
                                ))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={bulkSharedTagInput}
                              disabled={submitting}
                              onChange={(e) => setBulkSharedTagInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const parsed = parseHashtagTokens(bulkSharedTagInput);
                                  if (parsed.length > 0) {
                                    handleBulkSharedTagsUpdate((prev) => Array.from(new Set([...prev, ...parsed])));
                                    setBulkSharedTagInput('');
                                  }
                                }
                              }}
                              placeholder={
                                isFa ? 'افزودن هشتگ دلخواه برای کل لیست (با ویرگول)...' : 'Add custom shared hashtag...'
                              }
                              className="flex-1 min-w-52 min-h-9 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                            />
                            <button
                              type="button"
                              disabled={submitting || !bulkSharedTagInput.trim()}
                              onClick={() => {
                                const parsed = parseHashtagTokens(bulkSharedTagInput);
                                if (parsed.length > 0) {
                                  handleBulkSharedTagsUpdate((prev) => Array.from(new Set([...prev, ...parsed])));
                                  setBulkSharedTagInput('');
                                }
                              }}
                              className="px-3 min-h-9 rounded-lg border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-xs font-bold text-[#9C7A54] cursor-pointer disabled:opacity-40"
                            >
                              {isFa ? '+ افزودن به همه' : '+ Add to All'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-1 border-t border-[#E2DBD0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E675F]">
                          <span>
                            {isFa
                              ? 'حالت هشتگ‌گذاری تکی فعال است؛ در بخش هشتگ زیر هر ردیف می‌توانید هشتگ‌های اختصاصی همان اثر را انتخاب یا تایپ کنید.'
                              : 'Individual hashtagging is active — customize tags directly on each artwork card below.'}
                          </span>
                          {bulkRows.some((r) => r.status !== 'completed') && bulkSharedTags.length > 0 && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleCopyTagsToAllRows(bulkSharedTags)}
                              className="font-bold text-[#9C7A54] hover:underline cursor-pointer"
                            >
                              {isFa ? 'بازنشانی همه به هشتگ‌های پایه دسته' : 'Reset pending rows to category defaults'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Hidden shared file input */}
                  <input
                    type="file"
                    ref={bulkFileInputRef}
                    onChange={(e) => {
                      handleBulkFilesSelect(e.target.files);
                      e.target.value = '';
                    }}
                    multiple
                    accept="image/*"
                    className="hidden"
                  />

                  {bulkRows.length === 0 ? (
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (remainingSlots > 0) handleBulkFilesSelect(e.dataTransfer.files);
                      }}
                      onClick={() => {
                        if (remainingSlots > 0) bulkFileInputRef.current?.click();
                      }}
                      className={`border-2 border-dashed rounded-2xl p-10 text-center space-y-2 transition-colors ${
                        remainingSlots > 0
                          ? 'border-[#E2DBD0] hover:border-[#9C7A54] cursor-pointer bg-[#F7F4EE]'
                          : 'border-[#9E3333]/30 bg-[#FAEAEA]/55 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <Layers className="w-9 h-9 text-[#9C7A54] mx-auto" />
                      <h4 className="text-sm font-black text-[#1C1B18] tabular-nums">
                        {isFa
                          ? `انتخاب همزمان تا ${maxBulkAllowed} تصویر اثر`
                          : `Select up to ${maxBulkAllowed} artwork images`}
                      </h4>
                      <p className="text-xs text-[#6E675F]">
                        {isFa
                          ? 'تمام تصاویر به‌صورت یک لیست یکپارچه نمایش داده می‌شوند؛ تصاویر حجیم هنگام ثبت خودکار فشرده می‌شوند.'
                          : 'All selected images appear in one simultaneous list; oversized images are auto-compressed on submit.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(() => {
                        const completedCount = bulkRows.filter((r) => r.status === 'completed').length;
                        const pendingCount = bulkRows.length - completedCount;
                        const hasErrors = bulkRows.some((r) => r.status === 'error');
                        const totalBatchPct = bulkRows.length
                          ? Math.round(
                              bulkRows.reduce((sum, r) => sum + (r.status === 'completed' ? 100 : r.progress), 0) /
                                bulkRows.length
                            )
                          : 0;

                        const duplicateRowIds = new Set<string>();
                        const storeFaSet = new Set(sellerProducts.map((p) => normalizeProductTitleKey(p.titleFa)).filter(Boolean));
                        const storeEnSet = new Set(sellerProducts.map((p) => normalizeProductTitleKey(p.titleEn)).filter(Boolean));
                        const batchFaCounts = new Map<string, number>();
                        const batchEnCounts = new Map<string, number>();
                        bulkRows.forEach((r) => {
                          if (r.status === 'completed') return;
                          const fk = normalizeProductTitleKey(r.titleFa);
                          const ek = normalizeProductTitleKey(r.titleEn);
                          if (fk) batchFaCounts.set(fk, (batchFaCounts.get(fk) || 0) + 1);
                          if (ek) batchEnCounts.set(ek, (batchEnCounts.get(ek) || 0) + 1);
                        });
                        bulkRows.forEach((r) => {
                          if (r.status === 'completed') return;
                          const fk = normalizeProductTitleKey(r.titleFa);
                          const ek = normalizeProductTitleKey(r.titleEn);
                          if (
                            (fk && (storeFaSet.has(fk) || (batchFaCounts.get(fk) || 0) > 1)) ||
                            (ek && (storeEnSet.has(ek) || (batchEnCounts.get(ek) || 0) > 1))
                          ) {
                            duplicateRowIds.add(r.id);
                          }
                        });

                        return (
                          <>
                            {/* Toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="font-black text-[#9C7A54] tabular-nums">
                                  {isFa
                                    ? `${completedCount} از ${bulkRows.length} اثر آپلود کامل شد (${totalBatchPct}٪)`
                                    : `${completedCount} of ${bulkRows.length} completed (${totalBatchPct}%)`}
                                </span>
                                <span className="text-[11px] text-[#6E675F]">
                                  {isFa ? '(برای بزرگ‌نمایی روی تصویر هر ردیف کلیک کنید)' : '(Click any thumbnail to zoom)'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {duplicateRowIds.size > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleFixDuplicateBulkTitles}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#A66E24]/35 bg-[#FAF1E2] hover:bg-[#EFE5D8] text-[11px] font-bold text-[#A66E24] cursor-pointer disabled:opacity-50"
                                  >
                                    {isFa ? `اصلاح خودکار نام‌های تکراری (${duplicateRowIds.size})` : `Fix Duplicate Names (${duplicateRowIds.size})`}
                                  </button>
                                )}
                                {bulkRows.length > 1 && pendingCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleApplyFirstRowDefaultsToAll}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] hover:bg-[#EFE5D8] text-[11px] font-bold text-[#9C7A54] cursor-pointer disabled:opacity-50"
                                  >
                                    {isFa ? 'کپی قیمت و متریال ردیف ۱ به همه' : 'Copy Row 1 Price & Material'}
                                  </button>
                                )}
                                {completedCount > 0 && !submitting && (
                                  <button
                                    type="button"
                                    onClick={handleClearCompletedBulkRows}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#2F684E]/30 bg-[#E8F2EC] text-[11px] font-bold text-[#2F684E] hover:bg-[#2F684E]/15 cursor-pointer"
                                  >
                                    {isFa ? 'حذف ردیف‌های کامل‌شده' : 'Clear Completed'}
                                  </button>
                                )}
                                {bulkRows.length < maxBulkAllowed && (
                                  <button
                                    type="button"
                                    onClick={() => bulkFileInputRef.current?.click()}
                                    disabled={submitting}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#EFE5D8] border border-[#E2DBD0] text-[11px] font-bold text-[#2F684E] hover:bg-[#EFE5D8] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{isFa ? 'افزودن تصویر' : 'Add Images'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={clearBulkRows}
                                  disabled={submitting}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#9E3333] hover:bg-[#FAEAEA] cursor-pointer disabled:opacity-50"
                                >
                                  {isFa ? 'پاک‌سازی لیست' : 'Clear All'}
                                </button>
                              </div>
                            </div>

                            {/* Unified Top-to-Bottom List */}
                            <div className="space-y-3">
                              {bulkRows.map((row, index) => {
                                const isOversized = row.file.size > maxImageSizeBytes;
                                const isTranslatingThisRow = bulkTranslatingRowId === row.id;
                                const isCompleted = row.status === 'completed';
                                const isUploading = row.status === 'uploading';
                                const isError = row.status === 'error';
                                const isDuplicateTitle = duplicateRowIds.has(row.id);
                                const lockRowInputs = submitting || isCompleted;

                                return (
                                  <div
                                    key={row.id}
                                    className={`rounded-2xl border p-3.5 space-y-3 transition-colors ${
                                      isCompleted
                                        ? 'border-[#2F684E]/35 bg-[#E8F2EC]/60'
                                        : isError
                                        ? 'border-[#9E3333]/35 bg-[#FAEAEA]/60'
                                        : isUploading
                                        ? 'border-[#2B2623] bg-white shadow-xs'
                                        : 'border-[#E2DBD0] bg-[#F7F4EE]'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => setBulkPreviewRowId(row.id)}
                                          title={isFa ? 'بزرگ‌نمایی و بررسی تصویر پیش از ثبت' : 'Click to enlarge preview'}
                                          className="group relative w-20 h-20 rounded-xl overflow-hidden border border-[#E2DBD0] bg-white shrink-0 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#2B2623]"
                                        >
                                          <img
                                            src={row.previewUrl}
                                            alt={row.titleFa || `Row ${index + 1}`}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                                          />
                                          <span className="absolute top-1 start-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-black text-white tabular-nums">
                                            {index + 1}
                                          </span>
                                          <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                            <ZoomIn className="w-5 h-5" />
                                          </span>
                                        </button>
                                        <div className="min-w-0 space-y-1">
                                          <div className="text-xs font-bold text-[#1C1B18] truncate" dir="ltr">
                                            {row.file.name}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E675F] tabular-nums">
                                            <span>{formatFileSize(row.file.size)}</span>
                                            {isOversized && (
                                              <span className="px-1.5 py-0.5 rounded bg-[#FAF1E2] text-[#A66E24] font-bold">
                                                {isFa ? 'فشرده‌سازی خودکار' : 'Auto-compress'}
                                              </span>
                                            )}
                                            {isDuplicateTitle && (
                                              <span className="px-1.5 py-0.5 rounded bg-[#FAEAEA] text-[#9E3333] font-bold">
                                                {isFa ? 'نام تکراری در گالری/لیست' : 'Duplicate Title'}
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => setBulkPreviewRowId(row.id)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#E2DBD0] text-[#9C7A54] font-bold hover:border-[#9C7A54] cursor-pointer"
                                            >
                                              <ZoomIn className="w-3 h-3" />
                                              <span>{isFa ? 'بزرگ‌نمایی تصویر' : 'Zoom'}</span>
                                            </button>
                                          </div>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => removeBulkRow(row.id)}
                                        disabled={submitting}
                                        className="p-1.5 rounded-lg text-[#9E3333] hover:bg-[#9E3333]/15 transition-colors cursor-pointer disabled:opacity-40"
                                        title={isFa ? 'حذف ردیف' : 'Remove row'}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[11px] font-bold text-[#6E675F]">
                                            {isFa ? 'عنوان فارسی *' : 'Persian Title *'}
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => handleTranslateBulkRowField(row.id, row.titleFa, 'en')}
                                            disabled={isTranslatingThisRow || !row.titleFa.trim() || lockRowInputs}
                                            className="text-[11px] font-bold text-[#9C7A54] hover:underline disabled:opacity-40 cursor-pointer"
                                          >
                                            {isTranslatingThisRow ? '...' : isFa ? 'ترجمه به انگلیسی' : 'To EN'}
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          value={row.titleFa}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { titleFa: e.target.value })}
                                          placeholder={isFa ? 'مثال: طرح مدرن شماره ۱' : 'Persian artwork title'}
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs text-[#1C1B18] disabled:opacity-65"
                                        />
                                      </div>

                                      <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[11px] font-bold text-[#6E675F]">
                                            {isFa ? 'عنوان انگلیسی (لاتین) *' : 'English Title (Latin) *'}
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => handleTranslateBulkRowField(row.id, row.titleEn, 'fa')}
                                            disabled={isTranslatingThisRow || !row.titleEn.trim() || lockRowInputs}
                                            className="text-[11px] font-bold text-[#9C7A54] hover:underline disabled:opacity-40 cursor-pointer"
                                          >
                                            {isTranslatingThisRow ? '...' : isFa ? 'ترجمه به فارسی' : 'To FA'}
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          dir="ltr"
                                          value={row.titleEn}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { titleEn: e.target.value })}
                                          placeholder="e.g. Modern Design 1"
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs text-[#1C1B18] disabled:opacity-65"
                                        />
                                      </div>
                                    </div>

                                    <input
                                      type="text"
                                      value={row.descriptionFa}
                                      disabled={lockRowInputs}
                                      onChange={(e) => updateBulkRow(row.id, { descriptionFa: e.target.value })}
                                      placeholder={isFa ? 'توضیحات کوتاه اثر (اختیاری)' : 'Short artwork description (optional)'}
                                      className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs text-[#1C1B18] disabled:opacity-65"
                                    />

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#6E675F]">
                                          {resolveProductOrderingRules(
                                            { categorySlug: bulkSharedCategory, category: resolveBaseType(bulkSharedCategory, categories) as ProductType },
                                            categories
                                          ).priceInquiryOnly
                                            ? isFa
                                              ? 'قیمت مرجع (اختیاری)'
                                              : 'Price (Optional)'
                                            : isFa
                                            ? 'قیمت (تومان) *'
                                            : 'Price (Tomans) *'}
                                        </span>
                                        <input
                                          type="text" inputMode="numeric"
                                          value={formatPriceInput(row.price)}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { price: priceDigits(e.target.value) })}
                                          placeholder="0"
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs text-[#1C1B18] tabular-nums disabled:opacity-65"
                                        />
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#6E675F]">
                                          {isFa ? 'متریال' : 'Material'}
                                        </span>
                                        <select
                                          value={row.material}
                                          disabled={lockRowInputs}
                                          onChange={(e) => updateBulkRow(row.id, { material: e.target.value })}
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1C1B18] disabled:opacity-65"
                                        >
                                          {getMaterialsForCategory(bulkSharedCategory, categories).map((m) => (
                                            <option key={m.value} value={m.value}>
                                              {isFa ? m.labelFa : m.labelEn}
                                            </option>
                                          ))}
                                        </select>
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#6E675F]">
                                          {isFa ? 'عرض (cm)' : 'Width (cm)'}
                                        </span>
                                        <input
                                          type="number"
                                          min="1"
                                          value={row.width}
                                          disabled={lockRowInputs}
                                          onChange={(e) => handleBulkRowWidthChange(row, e.target.value)}
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-bold text-[#1C1B18] tabular-nums disabled:opacity-65"
                                        />
                                      </label>

                                      <label className="space-y-1 block">
                                        <span className="text-[11px] font-bold text-[#6E675F]">
                                          {isFa ? 'ارتفاع (cm)' : 'Height (cm)'}
                                        </span>
                                        <input
                                          type="number"
                                          min="1"
                                          value={row.height}
                                          disabled={lockRowInputs}
                                          onChange={(e) => handleBulkRowHeightChange(row, e.target.value)}
                                          className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-white px-3 py-1.5 text-xs font-bold text-[#1C1B18] tabular-nums disabled:opacity-65"
                                        />
                                      </label>
                                    </div>

                                    {/* Per-Row Individual or Shared Hashtags */}
                                    <div className="rounded-xl border border-[#E2DBD0]/80 bg-white/85 p-2.5 space-y-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1">
                                          <Hash className="w-3 h-3 text-[#9C7A54]" />
                                          <span>
                                            {bulkHashtagMode === 'individual'
                                              ? isFa
                                                ? 'هشتگ‌های تکی این اثر:'
                                                : 'Row Hashtags:'
                                              : isFa
                                              ? 'هشتگ‌های مشترک اعمال‌شده:'
                                              : 'Applied Shared Hashtags:'}
                                          </span>
                                        </span>
                                        {bulkHashtagMode === 'shared' ? (
                                          <button
                                            type="button"
                                            disabled={lockRowInputs}
                                            onClick={() => setBulkHashtagMode('individual')}
                                            className="text-[10px] font-bold text-[#9C7A54] hover:underline cursor-pointer disabled:opacity-40"
                                          >
                                            {isFa ? 'شخصی‌سازی تکی این ردیف' : 'Customize Individually'}
                                          </button>
                                        ) : (
                                          bulkRows.length > 1 && !lockRowInputs && (
                                            <button
                                              type="button"
                                              onClick={() => handleCopyTagsToAllRows(row.tags)}
                                              className="text-[10px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                                            >
                                              {isFa ? 'کپی این هشتگ‌ها به همه ردیف‌ها' : 'Apply row tags to all'}
                                            </button>
                                          )
                                        )}
                                      </div>

                                      {bulkHashtagMode === 'shared' ? (
                                        <div className="space-y-1.5">
                                          {row.detectedColors && row.detectedColors.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1">
                                              {row.detectedColors.map((sw) => (
                                                <span
                                                  key={sw.id}
                                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#E2DBD0] text-[10px] font-bold text-[#4E4841]"
                                                >
                                                  <span
                                                    className="w-2.5 h-2.5 rounded-sm border border-black/20"
                                                    style={{ backgroundColor: sw.hex }}
                                                  />
                                                  <span>#{isFa ? sw.tagFa : sw.tagEn}</span>
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                          <div className="flex flex-wrap gap-1">
                                            {bulkSharedTags.length > 0 ? (
                                              bulkSharedTags.map((tag) => (
                                                <span
                                                  key={tag}
                                                  className="px-2 py-0.5 rounded-md bg-[#EFE5D8] border border-[#E2DBD0] text-[10px] font-bold text-[#2F684E]"
                                                >
                                                  #{tag}
                                                </span>
                                              ))
                                            ) : (
                                              <span className="text-[10px] text-[#8A8177]">
                                                {isFa ? 'بدون هشتگ مشترک (از تنظیمات بالا انتخاب کنید)' : 'No shared hashtags'}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="space-y-2">
                                          {(() => {
                                            const rowGroups = getCuratedHashtagGroups(
                                              bulkSharedCategory,
                                              row.material,
                                              categories
                                            );
                                            const suggested = getPredefinedTags(
                                              bulkSharedCategory,
                                              row.material,
                                              categories
                                            );
                                            const customTags = row.tags.filter(
                                              (rt) =>
                                                !suggested.some(
                                                  (s) => resolveHashtagLabel(s).toLowerCase() === rt.toLowerCase()
                                                ) &&
                                                !(row.detectedColors || []).some(
                                                  (dc) =>
                                                    dc.tagFa.toLowerCase() === rt.toLowerCase() ||
                                                    dc.tagEn.toLowerCase() === rt.toLowerCase()
                                                )
                                            );
                                            return (
                                              <>
                                                <CuratedHashtagGroupsPicker
                                                  isFa={isFa}
                                                  compact
                                                  disabled={lockRowInputs}
                                                  groups={rowGroups}
                                                  selectedTags={row.tags}
                                                  detectedColors={row.detectedColors}
                                                  onToggleTag={(tagVal) => {
                                                    const isSelected = row.tags.some(
                                                      (t) => t.toLowerCase() === tagVal.toLowerCase()
                                                    );
                                                    const nextTags = isSelected
                                                      ? row.tags.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                                                      : [...row.tags, tagVal];
                                                    updateBulkRow(row.id, { tags: nextTags });
                                                  }}
                                                />
                                                {customTags.length > 0 && (
                                                  <div className="flex flex-wrap gap-1">
                                                    {customTags.map((custom) => (
                                                      <button
                                                        key={`${row.id}-${custom}`}
                                                        type="button"
                                                        disabled={lockRowInputs}
                                                        onClick={() =>
                                                          updateBulkRow(row.id, {
                                                            tags: row.tags.filter((t) => t !== custom),
                                                          })
                                                        }
                                                        className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-[#2B2623] text-white border-[#2B2623] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                                      >
                                                        <span>#{custom}</span>
                                                        {!lockRowInputs && <X className="w-2.5 h-2.5" />}
                                                      </button>
                                                    ))}
                                                  </div>
                                                )}
                                              </>
                                            );
                                          })()}

                                          {!lockRowInputs && (
                                            <div className="flex gap-1.5">
                                              <input
                                                type="text"
                                                value={bulkRowTagDrafts[row.id] || ''}
                                                onChange={(e) =>
                                                  setBulkRowTagDrafts((prev) => ({
                                                    ...prev,
                                                    [row.id]: e.target.value,
                                                  }))
                                                }
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const parsed = parseHashtagTokens(bulkRowTagDrafts[row.id] || '');
                                                    if (parsed.length > 0) {
                                                      updateBulkRow(row.id, {
                                                        tags: Array.from(new Set([...row.tags, ...parsed])),
                                                      });
                                                      setBulkRowTagDrafts((prev) => ({ ...prev, [row.id]: '' }));
                                                    }
                                                  }
                                                }}
                                                placeholder={
                                                  isFa ? 'افزودن هشتگ اختصاصی برای این ردیف...' : 'Add custom tag...'
                                                }
                                                className="flex-1 min-h-8 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] px-2.5 text-[11px] text-[#1C1B18]"
                                              />
                                              <button
                                                type="button"
                                                disabled={!(bulkRowTagDrafts[row.id] || '').trim()}
                                                onClick={() => {
                                                  const parsed = parseHashtagTokens(bulkRowTagDrafts[row.id] || '');
                                                  if (parsed.length > 0) {
                                                    updateBulkRow(row.id, {
                                                      tags: Array.from(new Set([...row.tags, ...parsed])),
                                                    });
                                                    setBulkRowTagDrafts((prev) => ({ ...prev, [row.id]: '' }));
                                                  }
                                                }}
                                                className="px-2.5 min-h-8 rounded-lg border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-[11px] font-bold text-[#9C7A54] cursor-pointer disabled:opacity-40"
                                              >
                                                {isFa ? '+ افزودن' : '+ Add'}
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* Per-Row Upload Progress & Completion Strip (Directly Below Each Product Row) */}
                                    {(isUploading || isCompleted || isError || submitting) && (
                                      <div className="pt-2 border-t border-[#E2DBD0]/70 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                                          <span
                                            className={`flex items-center gap-1.5 ${
                                              isCompleted
                                                ? 'text-[#2F684E]'
                                                : isError
                                                ? 'text-[#9E3333]'
                                                : isUploading
                                                ? 'text-[#9C7A54]'
                                                : 'text-[#6E675F]'
                                            }`}
                                          >
                                            {isCompleted ? (
                                              <>
                                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                  {isFa
                                                    ? 'آپلود کامل شد · Upload is completed'
                                                    : 'Upload is completed'}
                                                </span>
                                              </>
                                            ) : isError ? (
                                              <>
                                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                  {isFa ? 'خطا در آپلود:' : 'Upload failed:'} {row.errorMessage}
                                                </span>
                                              </>
                                            ) : isUploading ? (
                                              <span>
                                                {isFa ? 'در حال بهینه‌سازی و آپلود...' : 'Uploading...'}
                                              </span>
                                            ) : (
                                              <span>{isFa ? 'در صف انتظار...' : 'Queued...'}</span>
                                            )}
                                          </span>

                                          <span
                                            className={`font-black ${
                                              isCompleted
                                                ? 'text-[#2F684E]'
                                                : isError
                                                ? 'text-[#9E3333]'
                                                : 'text-[#9C7A54]'
                                            }`}
                                          >
                                            {isCompleted
                                              ? isFa
                                                ? '۱۰۰٪'
                                                : '100%'
                                              : isFa
                                              ? `${row.progress.toLocaleString('fa-IR')}٪`
                                              : `${row.progress}%`}
                                          </span>
                                        </div>

                                        <div className="w-full h-2 rounded-full bg-[#E2DBD0] overflow-hidden">
                                          <div
                                            className={`h-full transition-all duration-200 ${
                                              isCompleted
                                                ? 'bg-[#2F684E]'
                                                : isError
                                                ? 'bg-[#9E3333]'
                                                : 'bg-[#2B2623]'
                                            }`}
                                            style={{ width: `${isCompleted ? 100 : Math.max(isUploading ? 6 : 0, row.progress)}%` }}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Batch Action Button (Submit All or Resume Incomplete Rows) */}
                            {pendingCount > 0 ? (
                              <button
                                type="button"
                                onClick={handleSubmitAllBulk}
                                disabled={submitting || pendingCount === 0 || remainingSlots <= 0}
                                className={`w-full min-h-12 rounded-xl text-white font-black text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer tabular-nums ${
                                  hasErrors
                                    ? 'bg-[#A66E24] hover:bg-[#8A5A1C]'
                                    : 'bg-[#2B2623] hover:bg-[#171412]'
                                }`}
                              >
                                {bulkSubmitProgress ? (
                                  <span>
                                    {isFa
                                      ? `در حال آپلود و ثبت اثر ${bulkSubmitProgress.current} از ${bulkSubmitProgress.total}...`
                                      : `Uploading & submitting ${bulkSubmitProgress.current} of ${bulkSubmitProgress.total}...`}
                                  </span>
                                ) : hasErrors || completedCount > 0 ? (
                                  <>
                                    <RotateCcw className="w-4 h-4" />
                                    <span>
                                      {isFa
                                        ? `ادامه آپلود موارد باقیمانده (${pendingCount} اثر)`
                                        : `Resume Remaining (${pendingCount} items)`}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-4 h-4" />
                                    <span>
                                      {isFa
                                        ? `ثبت یک‌جای لیست (${pendingCount} اثر) و ارسال برای تایید`
                                        : `Submit All (${pendingCount} Items)`}
                                    </span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <div className="rounded-xl border border-[#2F684E]/30 bg-[#E8F2EC] p-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs font-black text-[#2F684E]">
                                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                                  <span>
                                    {isFa
                                      ? 'آپلود تمام آثار گروهی کامل شد و برای تایید مدیریت ارسال گردید.'
                                      : 'All bulk artworks completed and queued for Admin approval.'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={clearBulkRows}
                                    className="px-3 py-1.5 rounded-lg border border-[#2F684E]/35 bg-white text-xs font-bold text-[#2F684E] hover:bg-[#2F684E]/15 cursor-pointer"
                                  >
                                    {isFa ? 'شروع دسته جدید' : 'Start New Batch'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCatalogSubTab('products')}
                                    className="px-4 py-1.5 rounded-lg bg-[#2B2623] text-white text-xs font-bold hover:bg-[#171412] cursor-pointer"
                                  >
                                    {isFa ? 'مشاهده آثار گالری' : 'Go to My Artworks'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: BRAND IDENTITY, SELLER CHAT INBOX & REVIEWS           */}
      {/* ================================================================= */}
      {activeSection === 'comms' && (
        <div className="space-y-5">
          {/* Sub-navigation inside Section 2 */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E2DBD0] bg-white p-2 w-full sm:w-fit">
            <button
              type="button"
              onClick={() => setCommsSubTab('brand')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'brand' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>{isFa ? 'هویت برند و گالری' : 'Gallery Profile'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('chat')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                commsSubTab === 'chat' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>
                {isFa ? 'گفتگو با مجموعه‌داران و اطلاعیه‌ها' : 'Collector Chat & Notices'}
                {unreadSellerChatCount + unreadBroadcastCount > 0 &&
                  ` (${unreadSellerChatCount + unreadBroadcastCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('reviews')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'reviews' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isFa ? 'دیدگاه‌های مجموعه‌داران گالری' : 'Gallery Reviews'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCommsSubTab('questions')}
              className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                commsSubTab === 'questions' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>{isFa ? 'پرسش و پاسخ مجموعه‌داران' : 'Collector Q&A'}</span>
            </button>
          </div>

          {/* SUB-TAB 2A: BRAND PROFILE (STORE NAME LOCKED FOR SELLER) */}
          {commsSubTab === 'brand' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Current Registered Profile Summary */}
              <div className="lg:col-span-5 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-3">
                  <div className="flex items-center gap-2 text-[#9C7A54]">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs font-black">{isFa ? 'کارت هویت رسمی گالری' : 'Official Gallery Identity'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyBrandLink}
                      className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E2DBD0] text-[11px] font-bold text-[#1C1B18] hover:bg-[#EFEAE0] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedBrandUrl ? <Check className="w-3 h-3 text-[#2F684E]" /> : <Copy className="w-3 h-3" />}
                      <span>{isFa ? 'کپی لینک' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (user?.uid) window.location.assign(storePath(user, allUserProfiles));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#2B2623] text-[11px] font-bold text-white hover:bg-[#171412] flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{isFa ? 'مشاهده گالری' : 'Visit'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="h-16 min-w-[64px] max-w-[140px] px-2 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] flex items-center justify-center shrink-0 overflow-hidden">
                    {user?.companyLogo ? (
                      user.companyLogo.startsWith('data:image') || user.companyLogo.startsWith('http') ? (
                        <img src={user.companyLogo} alt="Logo" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-2xl">{user.companyLogo}</span>
                      )
                    ) : (
                      <Building2 className="w-7 h-7 text-[#9C7A54]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-black text-[#1C1B18] truncate">
                        {user?.displayName || (isFa ? 'نام گالری ثبت نشده' : 'Gallery Name Not Set')}
                      </h4>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#9C7A54] shrink-0" />
                    </div>
                    <div className="text-[11px] text-[#6E675F] font-mono mt-0.5 truncate" dir="ltr">
                      {user ? storePath(user, allUserProfiles) : '/dotgallery/artist'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1">
                  <div className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-[#9C7A54]" />
                    <span>{isFa ? 'شعار برند:' : 'Slogan:'}</span>
                  </div>
                  <p className="text-xs text-[#1C1B18]">
                    {user?.companySlogan ? `«${user.companySlogan}»` : isFa ? 'شعاری ثبت نشده است.' : 'No slogan yet.'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1">
                  <div className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-[#9C7A54]" />
                    <span>{isFa ? 'معرفی گالری:' : 'Description:'}</span>
                  </div>
                  <p className="text-xs text-[#6E675F] leading-relaxed">
                    {user?.companyDescription || (isFa ? 'توضیحاتی ثبت نشده است.' : 'No description yet.')}
                  </p>
                </div>
              </div>

              {/* Edit Form */}
              <div className="lg:col-span-7 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-3">
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'ویرایش مشخصات نمایشی گالری' : 'Edit Brand Presentation'}
                  </h3>
                </div>

                {/* Locked Store Name Notice & Readonly Inputs */}
                <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-3">
                  <div className="flex items-start gap-2 text-xs text-[#6E675F]">
                    <Lock className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                    <span>
                      {isFa
                        ? 'نام فارسی و انگلیسی گالری پس از ایجاد حساب کاربری غیرقابل تغییر توسط هنرمند است و فقط توسط مدیر کل سیستم ویرایش می‌شود.'
                        : 'Gallery display name is locked after creation and can only be edited by a system administrator.'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? 'نام گالری (فارسی - قفل‌شده)' : 'Gallery Name (Locked)'}
                      </label>
                      <input
                        type="text"
                        value={user?.displayName || ''}
                        readOnly
                        disabled
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#E2DBD0] px-3 py-2 text-xs text-[#6E675F] cursor-not-allowed"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#6E675F] block">
                        {isFa ? 'شناسه انگلیسی گالری (قفل‌شده)' : 'English Slug (Locked)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={user?.displayNameEn || ''}
                        readOnly
                        disabled
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#E2DBD0] px-3 py-2 text-xs text-[#6E675F] font-mono cursor-not-allowed"
                      />
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#6E675F] block">
                      {isFa ? 'شعار تبلیغاتی برند:' : 'Brand Slogan:'}
                    </label>
                    <input
                      type="text"
                      value={compSlogan}
                      onChange={(e) => setCompSlogan(e.target.value)}
                      placeholder={isFa ? 'مثال: روایت هنر از نگاه من' : 'Your artistic statement...'}
                      className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 py-2 text-xs text-[#1C1B18] focus:outline-none focus:border-[#2B2623]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'توضیحات و معرفی گالری:' : 'About Your Gallery:'}
                      </label>
                      <span className="text-[11px] text-[#8A8177] tabular-nums">
                        {compDesc.length} {isFa ? 'کاراکتر' : 'chars'}
                      </span>
                    </div>
                    <textarea
                      value={compDesc}
                      onChange={(e) => setCompDesc(e.target.value)}
                      rows={4}
                      placeholder={isFa ? 'معرفی کوتاهی از سابقه و ویژگی آثار گالری خود بنویسید...' : 'Describe your gallery...'}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 py-2.5 text-xs text-[#1C1B18] focus:outline-none focus:border-[#2B2623] resize-none leading-relaxed"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[#6E675F] block">
                      {isFa ? 'لوگوی گالری (تصویر یا لینک):' : 'Gallery Logo (Upload or URL):'}
                    </label>
                    <div className="flex items-center gap-2.5">
                      <div className="h-11 min-w-[44px] max-w-[100px] px-2 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] flex items-center justify-center shrink-0 overflow-hidden">
                        {compLogo ? (
                          compLogo.startsWith('data:image') || compLogo.startsWith('http') ? (
                            <img src={compLogo} alt="Preview" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <span className="text-lg">{compLogo}</span>
                          )
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#8A8177]" />
                        )}
                      </div>

                      <input
                        type="text"
                        value={compLogo}
                        onChange={(e) => setCompLogo(e.target.value)}
                        placeholder={isFa ? 'لینک لوگو یا ایموجی...' : 'Logo URL or emoji...'}
                        className="flex-1 min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18]"
                      />

                      <input
                        type="file"
                        ref={compLogoFileInputRef}
                        onChange={handleLogoUpload}
                        accept="image/*"
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => compLogoFileInputRef.current?.click()}
                        className="min-h-10 px-3.5 py-2 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] text-xs font-bold text-[#9C7A54] hover:bg-[#EFE5D8] flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>{isFa ? 'آپلود' : 'Upload'}</span>
                      </button>

                      {compLogo && (
                        <button
                          type="button"
                          onClick={() => setCompLogo('')}
                          className="p-2.5 rounded-xl bg-[#FAEAEA] border border-[#9E3333]/30 text-[#9E3333] hover:bg-[#9E3333]/15 shrink-0 cursor-pointer"
                          title={isFa ? 'حذف لوگو' : 'Remove logo'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2DBD0]">
                    <button
                      type="button"
                      onClick={handleResetBrandForm}
                      className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] text-xs font-bold text-[#6E675F] hover:text-[#1C1B18] flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isFa ? 'بازنشانی' : 'Reset'}</span>
                    </button>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {savingProfile
                          ? isFa
                            ? 'در حال ذخیره...'
                            : 'Saving...'
                          : isFa
                          ? 'ذخیره اطلاعات گالری'
                          : 'Save Gallery Profile'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* SUB-TAB 2B: SELLER CUSTOMER CHAT INBOX & ADMIN ANNOUNCEMENTS */}
          {commsSubTab === 'chat' && (
            <div className="space-y-4">
              {/* Admin Broadcasts / Announcements for Sellers */}
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#9C7A54]" />
                    <h4 className="text-xs font-black text-[#1C1B18]">
                      {isFa ? 'اطلاعیه‌ها و پیام‌های مدیریت' : 'Admin Announcements'}
                    </h4>
                  </div>
                  <span className="text-[11px] font-bold text-[#6E675F] tabular-nums">
                    {sellerBroadcasts.length} {isFa ? 'اطلاعیه' : 'notices'}
                  </span>
                </div>

                {sellerBroadcasts.length === 0 ? (
                  <p className="text-xs text-[#6E675F] py-2">
                    {isFa ? 'در حال حاضر اطلاعیه جدیدی از طرف مدیریت ثبت نشده است.' : 'No announcements from Admin yet.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {sellerBroadcasts.map((notice) => (
                      <div
                        key={notice.id}
                        className="rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#9C7A54]">
                            {notice.broadcastTitle || (isFa ? 'اطلاعیه رسمی مدیریت' : 'Official Admin Notice')}
                          </span>
                          <span className="text-[10px] text-[#8A8177] tabular-nums shrink-0">
                            {new Date(notice.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                          </span>
                        </div>
                        <p className="text-xs text-[#1C1B18] leading-relaxed whitespace-pre-wrap">{notice.text}</p>
                        <div className="text-[10px] text-[#6E675F]">
                          {notice.senderName || (isFa ? 'مدیریت سامانه' : 'System Admin')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Chat Status Banner */}
              {!canDirectChat && (
                <div className="rounded-2xl border border-[#A66E24]/30 bg-[#FAF1E2] p-4 flex items-start gap-3">
                  <Lock className="w-5 h-5 text-[#A66E24] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-[#7A4E16]">
                      {isFa
                        ? 'دسترسی گفتگوی مستقیم این گالری توسط مدیر کل غیرفعال است'
                        : 'Direct Collector Chat is Disabled for This Gallery'}
                    </h4>
                    <p className="text-xs text-[#A66E24] leading-relaxed">
                      {isFa
                        ? 'در حال حاضر پیام‌ها و استعلام‌های جدید مجموعه‌داران به پشتیبانی مرکزی هدایت می‌شوند و امکان ارسال پاسخ جدید در این بخش بسته است؛ اما تاریخچه گفتگوهای قبلی شما همچنان قابل مشاهده است.'
                        : 'New collector inquiries are routed to central support and replying is disabled, while your historical threads remain viewable below.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Historical & Live Collector Conversations */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#E2DBD0] bg-white p-3 space-y-2 h-[500px] overflow-y-auto">
                  <div className="flex items-center justify-between px-2 py-1.5 text-xs font-bold text-[#6E675F] border-b border-[#E2DBD0]">
                    <span>{isFa ? 'گفتگوهای مجموعه‌داران با گالری' : 'Collector Conversations'}</span>
                    <span className="tabular-nums">{sellerConversations.length}</span>
                  </div>

                  {sellerConversations.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#6E675F]">
                      {isFa ? 'هنوز پیامی از مجموعه‌داران برای گالری شما ارسال نشده است.' : 'No collector chats yet.'}
                    </div>
                  ) : (
                    sellerConversations.map((conv) => {
                      const isSelected = selectedChatThreadId === conv.threadId;
                      return (
                        <button
                          key={conv.threadId}
                          type="button"
                          onClick={() => setSelectedChatThreadId(conv.threadId)}
                          className={`w-full text-start p-3 rounded-xl border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#EFEAE0] border-[#2B2623] text-[#1C1B18]'
                              : 'bg-[#F7F4EE] border-[#E2DBD0] text-[#1C1B18] hover:border-[#E2DBD0]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs truncate">{conv.userName}</span>
                            {conv.unreadBySellerCount > 0 && (
                              <span className="text-[11px] font-black text-[#9E3333] tabular-nums shrink-0">
                                {conv.unreadBySellerCount} {isFa ? 'جدید' : 'new'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-[#6E675F] truncate">
                            {conv.lastMessage?.text || '...'}
                          </p>
                          <span className="mt-1 block text-[10px] text-[#8A8177] tabular-nums">
                            {new Date(conv.lastMessage.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="md:col-span-2 rounded-2xl border border-[#E2DBD0] bg-white flex flex-col h-[500px] overflow-hidden">
                  {selectedChatThreadId ? (
                    <>
                      <div className="px-4 py-3 border-b border-[#E2DBD0] bg-[#F7F4EE] flex items-center justify-between">
                        <h4 className="text-xs font-black text-[#1C1B18]">
                          {selectedChatConversation?.userName || (isFa ? 'مجموعه‌دار' : 'Collector')}
                        </h4>
                        {!canDirectChat && (
                          <span className="text-[11px] font-bold text-[#A66E24]">
                            {isFa ? 'فقط خواندنی' : 'Read-only'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 p-4 space-y-3 overflow-y-auto text-xs bg-[#FAF8F4]">
                        {chatThreadLoading ? (
                          <div className="text-center text-[#6E675F] py-8">
                            {isFa ? 'در حال دریافت پیام‌ها...' : 'Loading messages...'}
                          </div>
                        ) : chatThreadMessages.length === 0 ? (
                          <div className="text-center text-[#6E675F] py-8">
                            {isFa ? 'پیامی یافت نشد.' : 'No messages found.'}
                          </div>
                        ) : (
                          chatThreadMessages.map((msg) => {
                            const isFromStore = msg.senderRole === 'seller';
                            return (
                              <div
                                key={msg.id}
                                className={`flex flex-col ${isFromStore ? 'items-end' : 'items-start'}`}
                              >
                                <div
                                  className={`max-w-[82%] rounded-2xl p-3 border ${
                                    isFromStore
                                      ? 'bg-[#2B2623] border-[#2B2623] text-white'
                                      : 'bg-white border-[#E2DBD0] text-[#1C1B18]'
                                  }`}
                                >
                                  {msg.productRef && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        window.dispatchEvent(
                                          new CustomEvent('npv-open-product', {
                                            detail: {
                                              id: msg.productRef!.id,
                                              slug: msg.productRef!.slug,
                                            },
                                          })
                                        )
                                      }
                                      className={`mb-2 w-full text-start p-2 rounded-xl text-[11px] flex items-center gap-2 transition-opacity hover:opacity-90 cursor-pointer ${
                                        isFromStore
                                          ? 'bg-white/15 text-white'
                                          : 'bg-[#F7F4EE] border border-[#E2DBD0] text-[#1C1B18] hover:border-[#9C7A54]'
                                      }`}
                                    >
                                      <Package className="w-4 h-4 shrink-0" />
                                      <span className="font-bold truncate underline underline-offset-2">{msg.productRef.title}</span>
                                    </button>
                                  )}
                                  {(msg.attachmentUrl || msg.attachmentExpiresAt) && (
                                    <ChatAttachmentImage
                                      attachmentUrl={msg.attachmentUrl}
                                      attachmentExpiresAt={msg.attachmentExpiresAt}
                                      createdAt={msg.createdAt}
                                      isFa={isFa}
                                      inverted={isFromStore}
                                    />
                                  )}
                                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                  <span
                                    className={`mt-1 block text-[10px] tabular-nums ${
                                      isFromStore ? 'text-white/75' : 'text-[#8A8177]'
                                    }`}
                                  >
                                    {new Date(msg.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {canDirectChat ? (
                        <form
                          onSubmit={handleSendSellerChatReply}
                          className="p-3 border-t border-[#E2DBD0] bg-[#F7F4EE] flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={sellerChatInput}
                            onChange={(e) => setSellerChatInput(e.target.value)}
                            placeholder={isFa ? 'پاسخ خود به مجموعه‌دار را بنویسید...' : 'Reply to collector...'}
                            className="flex-1 min-h-10 rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-xs text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#2B2623]"
                          />
                          <button
                            type="submit"
                            disabled={!sellerChatInput.trim() || sendingSellerReply}
                            className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] text-white text-xs font-bold hover:bg-[#171412] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                            <span>{isFa ? 'ارسال' : 'Send'}</span>
                          </button>
                        </form>
                      ) : (
                        <div className="p-3 border-t border-[#E2DBD0] bg-[#F7F4EE] text-center text-[11px] font-bold text-[#A66E24]">
                          {isFa
                            ? 'امکان ارسال پاسخ جدید غیرفعال است؛ دسترسی گفتگوی مستقیم این گالری توسط مدیرکل بسته شده است.'
                            : 'Replying is disabled because direct chat for this gallery is turned off by Admin.'}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#6E675F] space-y-2">
                      <MessageSquare className="w-10 h-10 text-[#9C7A54]" />
                      <p>{isFa ? 'یک گفتگو را برای مشاهده انتخاب کنید.' : 'Select a conversation to view.'}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2C: SELLER PRODUCT REVIEWS */}
          {commsSubTab === 'reviews' && (
            <Suspense fallback={<div className="py-10 text-center text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
              <ReviewManagementPanel language={isFa ? 'fa' : 'en'} />
            </Suspense>
          )}

          {/* SUB-TAB 2D: SELLER CUSTOMER Q&A */}
          {commsSubTab === 'questions' && (
            <Suspense fallback={<div className="py-10 text-center text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</div>}>
              <QuestionsManagementPanel isFa={isFa} />
            </Suspense>
          )}
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <Suspense fallback={null}>
          <EditProductModal
          product={editingProduct}
          requirePrice
          lockApprovedImage
          isFa={isFa}
          onClose={() => setEditingProduct(null)}
          onSave={async (pid, updates) => {
            try {
              await updateProduct(pid, updates);
              showAppToast({
                type: 'success',
                title: isFa ? 'اثر با موفقیت ویرایش شد.' : 'Artwork updated successfully.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در ویرایش اثر' : 'Update failed',
                message: err.message,
              });
            }
          }}
          onDelete={async (pid) => {
            try {
              await deleteProduct(pid);
              showAppToast({
                type: 'success',
                title: isFa ? 'اثر با موفقیت حذف شد.' : 'Artwork deleted.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در حذف اثر' : 'Deletion failed',
                message: err.message,
              });
            }
          }}
        />
        </Suspense>
      )}

      {/* Confirm Delete Modal */}
      {deletingSellerProduct && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={deletingSellerProduct.titleFa || deletingSellerProduct.titleEn || deletingSellerProduct.id}
          isDeleting={isDeletingSellerProduct}
          onConfirm={async () => {
            setIsDeletingSellerProduct(true);
            try {
              await deleteProduct(deletingSellerProduct.id);
              showAppToast({
                type: 'success',
                title: isFa ? 'اثر با موفقیت حذف شد.' : 'Artwork deleted.',
              });
            } catch (err: any) {
              showAppToast({
                type: 'error',
                title: isFa ? 'خطا در حذف اثر' : 'Deletion failed',
                message: err.message,
              });
            } finally {
              setIsDeletingSellerProduct(false);
              setDeletingSellerProduct(null);
            }
          }}
          onCancel={() => setDeletingSellerProduct(null)}
        />
      )}
      {/* New-Price Prompt Modal when Restocking an Out-of-Stock Product */}
      {restockTargetProduct && (() => {
        const isRestockInquiry = resolveProductOrderingRules(restockTargetProduct, categories).priceInquiryOnly;
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <form
            onSubmit={handleConfirmRestock}
            className="w-full max-w-md rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
              <div>
                <h3 className="text-sm font-black text-[#1C1B18]">
                  {isRestockInquiry
                    ? isFa
                      ? 'تمدید موجودی (دسته استعلام قیمت)'
                      : 'Restock (Price Inquiry Mode)'
                    : isFa
                    ? 'تمدید موجودی و ثبت قیمت جدید (الزامی)'
                    : 'Restock & Confirm New Price (Required)'}
                </h3>
                <p className="text-xs text-[#6E675F] mt-1">
                  {isRestockInquiry
                    ? isFa
                      ? `دسته‌بندی «${restockTargetProduct.titleFa}» روی استعلام قیمت تنظیم شده است؛ وارد کردن قیمت مرجع اختیاری است.`
                      : `"${restockTargetProduct.titleEn}" belongs to a Price Inquiry category; entering a reference price is optional.`
                    : isFa
                    ? `اثر «${restockTargetProduct.titleFa}» پیش‌تر ناموجود شده بود؛ برای بازگشت به ویترین باید قیمت جدید آن را وارد و تایید کنید.`
                    : `"${restockTargetProduct.titleEn}" was out of stock. Enter and confirm a new price to restore visibility.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRestockTargetProduct(null);
                  setRestockPriceDraft('');
                }}
                className="p-1.5 rounded-lg text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-[#1C1B18]">
                {isRestockInquiry
                  ? isFa
                    ? 'آخرین قیمت / قیمت مرجع (تومان - اختیاری)'
                    : 'Reference Price (Tomans, optional)'
                  : isFa
                  ? 'قیمت جدید (تومان) *'
                  : 'New Price (Tomans) *'}
              </span>
              <input
                type="text" inputMode="numeric"
                required={!isRestockInquiry}
                autoFocus
                value={formatPriceInput(restockPriceDraft)}
                onChange={(e) => setRestockPriceDraft(priceDigits(e.target.value))}
                placeholder={isFa ? 'مثلاً ۲۵۰۰۰۰۰۰' : 'e.g. 25000000'}
                className="w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3.5 text-sm font-bold text-[#1C1B18] tabular-nums focus:outline-none focus:border-[#2B2623]"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRestockTargetProduct(null);
                  setRestockPriceDraft('');
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#E2DBD0] bg-white text-xs font-bold text-[#6E675F] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={restockingSubmitting}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {restockingSubmitting
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : isFa
                    ? 'تایید قیمت و موجود کردن'
                    : 'Confirm Price & Restock'}
                </span>
              </button>
            </div>
          </form>
        </div>
        );
      })()}
      {/* Bulk Upload High-Res Thumbnail Lightbox Preview Modal */}
      {bulkPreviewRowId && (() => {
        const previewIdx = bulkRows.findIndex((r) => r.id === bulkPreviewRowId);
        const previewRow = previewIdx >= 0 ? bulkRows[previewIdx] : null;
        if (!previewRow) return null;
        const canPrev = previewIdx > 0;
        const canNext = previewIdx < bulkRows.length - 1;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            dir={isFa ? 'rtl' : 'ltr'}
            onClick={() => setBulkPreviewRowId(null)}
          >
            <div
              className="w-full max-w-3xl rounded-2xl bg-white border border-[#E2DBD0] overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#E2DBD0] bg-[#F7F4EE] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#1C1B18] truncate">
                    #{previewIdx + 1} · {previewRow.titleFa || previewRow.file.name}
                  </div>
                  <div className="text-[11px] text-[#6E675F] font-mono truncate" dir="ltr">
                    {previewRow.file.name} · {formatFileSize(previewRow.file.size)} · {previewRow.width}×{previewRow.height} cm
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!canPrev}
                    onClick={() => canPrev && setBulkPreviewRowId(bulkRows[previewIdx - 1].id)}
                    className="p-2 rounded-xl border border-[#E2DBD0] bg-white text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-35 cursor-pointer"
                    title={isFa ? 'تصویر قبلی' : 'Previous'}
                  >
                    {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={!canNext}
                    onClick={() => canNext && setBulkPreviewRowId(bulkRows[previewIdx + 1].id)}
                    className="p-2 rounded-xl border border-[#E2DBD0] bg-white text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-35 cursor-pointer"
                    title={isFa ? 'تصویر بعدی' : 'Next'}
                  >
                    {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPreviewRowId(null)}
                    className="p-2 rounded-xl border border-[#E2DBD0] bg-white text-[#6E675F] hover:bg-[#FAEAEA] hover:text-[#9E3333] cursor-pointer"
                    title={isFa ? 'بستن' : 'Close'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="bg-[#1C1B18] flex items-center justify-center max-h-[75vh] overflow-hidden p-3">
                <img
                  src={previewRow.previewUrl}
                  alt={previewRow.titleFa || previewRow.file.name}
                  referrerPolicy="no-referrer"
                  className="max-h-[70vh] w-auto max-w-full object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default SellerPanel;
