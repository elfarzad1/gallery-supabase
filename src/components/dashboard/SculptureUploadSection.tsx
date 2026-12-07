import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  FolderKanban,
  ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CategoryDefinition,
  ProductItem,
  ProductType,
  StoreCollection,
  UserProfile,
} from '../../types/database';
import { getCuratedHashtagGroups, getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import {
  analyzeImageFileDominantColors,
  DetectedColorSwatch,
  mergeDominantColorTags,
} from '../../utils/colorPalette';
import { CuratedHashtagGroupsPicker } from './CuratedHashtagGroupsPicker';
import { formatFileSize } from '../../utils/imageCompressor';
import { localAuthMode } from '../../lib/localAuth';
import { formatPriceInput, priceDigits } from '../../utils/priceInput';
import { resolveBaseType, resolveProductOrderingRules } from '../../utils/productCategories';
import { findDuplicateProductInStore } from '../../utils/productTitleUniqueness';
import {
  getGlbFileQuotaMetrics,
  getSellerGlbStorageSummary,
  GLB_INPUT_ACCEPT,
  getSellerQuotaSummary,
  isValidGlbFilename,
} from '../../utils/sculptureHelpers';
import {
  deleteImageFromStorage,
  formatGlbSizeMb,
  MAX_GLB_FILE_BYTES,
  uploadGlbWithDetails,
  uploadImageWithDetails,
} from '../../utils/storageUploader';
import { translateText } from '../../utils/translationHelper';
import { showAppToast } from '../common/Toast';
import { INPUT_LIMITS, sanitizeTextInput } from '../../utils/inputSanitizer';

export interface SculptureUploadSectionProps {
  isFa: boolean;
  user: UserProfile | null;
  categories: CategoryDefinition[];
  products: ProductItem[];
  collections: StoreCollection[];
  onAdd: (product: any) => Promise<void>;
  onRefreshPermission: () => Promise<void>;
  onGoToProducts: () => void;
  onGoToCollections: () => void;
  notifyFeedback: (text: string, isError?: boolean) => void;
}

export function SculptureUploadSection({
  isFa,
  user,
  categories,
  products,
  collections,
  onAdd,
  onRefreshPermission,
  onGoToProducts,
  onGoToCollections,
  notifyFeedback,
}: SculptureUploadSectionProps) {
  const quota = useMemo(
    () => getSellerQuotaSummary(products, user, categories),
    [products, user, categories]
  );

  const sculptureCategoryDef = useMemo(
    () =>
      categories.find((c) => c.isActive && resolveBaseType(c.slug, categories) === 'sculpture') ||
      categories.find((c) => resolveBaseType(c.slug, categories) === 'sculpture') ||
      null,
    [categories]
  );
  const sculptureSlug = sculptureCategoryDef?.slug || 'sculpture';
  const sculptureRules = useMemo(
    () =>
      resolveProductOrderingRules(
        { categorySlug: sculptureSlug, category: 'sculpture' as ProductType },
        categories
      ),
    [sculptureSlug, categories]
  );

  const sellerSculptures = useMemo(
    () =>
      products.filter(
        (p) =>
          p.sellerId === user?.uid &&
          resolveBaseType(p.categorySlug || p.category, categories) === 'sculpture'
      ),
    [products, user?.uid, categories]
  );

  const availableMaterials = useMemo(
    () => getMaterialsForCategory(sculptureSlug, categories),
    [sculptureSlug, categories]
  );

  const initialMaterial = availableMaterials[0]?.value || 'bronze';
  const [material, setMaterial] = useState(initialMaterial);
  const activeMaterial = availableMaterials.some((m) => m.value === material)
    ? material
    : initialMaterial;

  const curatedGroups = useMemo(
    () => getCuratedHashtagGroups(sculptureSlug, activeMaterial, categories),
    [sculptureSlug, activeMaterial, categories]
  );

  const predefinedTags = useMemo(
    () => getPredefinedTags(sculptureSlug, activeMaterial, categories),
    [sculptureSlug, activeMaterial, categories]
  );

  const resolveTagLabel = (tag: { en: string; fa: string }) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';

  const [detectedColors, setDetectedColors] = useState<DetectedColorSwatch[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    getPredefinedTags(sculptureSlug, initialMaterial, categories)
      .slice(0, 4)
      .map((t) => (isFa ? t.fa?.trim() || t.en?.trim() : t.en?.trim() || t.fa?.trim()) || '')
      .filter(Boolean)
  );
  const tagSyncRef = useRef('');
  const tagSyncKey = `${sculptureSlug}::${activeMaterial}::${isFa}`;

  useEffect(() => {
    if (activeMaterial !== material) {
      setMaterial(activeMaterial);
    }
    if (tagSyncRef.current !== tagSyncKey) {
      tagSyncRef.current = tagSyncKey;
      const baseDefaults = predefinedTags.slice(0, 4).map(resolveTagLabel).filter(Boolean);
      setSelectedTags(
        detectedColors.length > 0
          ? mergeDominantColorTags(baseDefaults, detectedColors, isFa ? 'fa' : 'en')
          : baseDefaults
      );
    }
  }, [activeMaterial, material, tagSyncKey, predefinedTags, isFa]);

  useEffect(() => {
    import('@google/model-viewer').catch(() => {});
  }, []);

  const [titleFa, setTitleFa] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descFa, setDescFa] = useState('');
  const [descEn, setDescEn] = useState('');
  const [price, setPrice] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [color, setColor] = useState('#7D5F3E');
  const [width, setWidth] = useState('45');
  const [height, setHeight] = useState('75');
  const [unitLabelFa, setUnitLabelFa] = useState('');
  const [unitLabelEn, setUnitLabelEn] = useState('');
  const [maxOrderQty, setMaxOrderQty] = useState('');

  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [coverImageUrlInput, setCoverImageUrlInput] = useState('');
  const imageBlobRef = useRef<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [selectedGlbFile, setSelectedGlbFile] = useState<File | null>(null);
  const [glbPreviewUrl, setGlbPreviewUrl] = useState<string | null>(null);
  const glbBlobRef = useRef<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [glbStageProgress, setGlbStageProgress] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<'idle' | 'image' | 'glb' | 'saving'>('idle');
  const [isTranslating, setIsTranslating] = useState(false);
  const [refreshingPerm, setRefreshingPerm] = useState(false);

  const maxImageSizeMb = user?.maxImageSizeMb ?? 2.5;
  const maxImageSizeBytes = maxImageSizeMb * 1024 * 1024;
  const maxGlbMb = Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024));

  const glbStorageSummary = useMemo(
    () =>
      getSellerGlbStorageSummary(
        products,
        user?.uid,
        categories,
        quota.sculptureLimit,
        MAX_GLB_FILE_BYTES
      ),
    [products, user?.uid, categories, quota.sculptureLimit]
  );

  const selectedGlbMetrics = useMemo(
    () =>
      selectedGlbFile
        ? getGlbFileQuotaMetrics(selectedGlbFile.size, MAX_GLB_FILE_BYTES, glbStageProgress)
        : null,
    [selectedGlbFile, glbStageProgress]
  );

  const updateImagePreview = (nextUrl: string | null) => {
    if (imageBlobRef.current && imageBlobRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(imageBlobRef.current);
    }
    imageBlobRef.current = nextUrl;
    setImagePreviewUrl(nextUrl);
  };

  const updateGlbPreview = (nextUrl: string | null) => {
    if (glbBlobRef.current && glbBlobRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(glbBlobRef.current);
    }
    glbBlobRef.current = nextUrl;
    setGlbPreviewUrl(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (imageBlobRef.current && imageBlobRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(imageBlobRef.current);
      }
      if (glbBlobRef.current && glbBlobRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(glbBlobRef.current);
      }
    };
  }, []);

  const handleRefreshPermission = async () => {
    setRefreshingPerm(true);
    try {
      await onRefreshPermission();
      showAppToast({
        type: 'info',
        title: isFa ? 'وضعیت مجوز با سرور همگام‌سازی شد.' : 'Permission status synced.',
      });
    } catch {
      // non-blocking
    } finally {
      setRefreshingPerm(false);
    }
  };

  const handleTranslate = async (text: string, targetLang: 'fa' | 'en', setter: (val: string) => void) => {
    if (!text || !text.trim()) return;
    setIsTranslating(true);
    try {
      const translated = await translateText(text, targetLang);
      setter(translated);
    } catch {
      // non-blocking
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCoverImagePick = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notifyFeedback(isFa ? 'لطفاً یک فایل تصویر معتبر انتخاب کنید.' : 'Please select a valid image file.', true);
      return;
    }
    if (file.size > maxImageSizeBytes) {
      showAppToast({
        type: 'info',
        title: isFa
          ? `تصویر کاور بزرگ‌تر از ${maxImageSizeMb} مگابایت است و هنگام ثبت بهینه می‌شود.`
          : `Cover image exceeds ${maxImageSizeMb} MB and will be auto-optimized on submit.`,
      });
    }
    setSelectedImageFile(file);
    setCoverImageUrlInput('');
    updateImagePreview(URL.createObjectURL(file));
    analyzeImageFileDominantColors(file)
      .then((res) => {
        setColor(res.primaryColorHex);
        setDetectedColors(res.colors);
        if (res.colors.length > 0) {
          setSelectedTags((prev) => mergeDominantColorTags(prev, res.colors, isFa ? 'fa' : 'en'));
        }
      })
      .catch(() => {});
  };

  const handleGlbPick = async (file: File | null | undefined) => {
    if (!file) return;
    if (!isValidGlbFilename(file.name)) {
      notifyFeedback(
        isFa ? 'فقط فایل سه‌بعدی استاندارد با پسوند .glb مجاز است.' : 'Only binary .glb 3D files are supported.',
        true
      );
      return;
    }
    if (file.size < 20) {
      notifyFeedback(isFa ? 'فایل GLB انتخابی خالی یا ناقص است.' : 'Selected GLB file is empty or incomplete.', true);
      return;
    }
    if (file.size > MAX_GLB_FILE_BYTES) {
      notifyFeedback(
        isFa
          ? `حجم فایل GLB (${formatGlbSizeMb(file.size)}) نباید بیش از ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} مگابایت باشد.`
          : `GLB file exceeds ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} MB maximum.`,
        true
      );
      return;
    }

    // Fast header verification before allocating preview or uploading
    try {
      const headerBuf = new Uint8Array(await file.slice(0, 20).arrayBuffer());
      const view = new DataView(headerBuf.buffer);
      if (headerBuf.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
        notifyFeedback(
          isFa ? 'ساختار فایل انتخابی با استاندارد glTF 2.0 (.glb) مطابقت ندارد.' : 'Invalid glTF 2.0 binary header.',
          true
        );
        return;
      }
      const declaredLen = view.getUint32(8, true);
      if (declaredLen < 20 || declaredLen > file.size) {
        notifyFeedback(
          isFa ? 'فایل GLB انتخابی آسیب‌دیده یا ناقص است.' : 'GLB file appears truncated or corrupted.',
          true
        );
        return;
      }
    } catch {
      notifyFeedback(isFa ? 'خطا در خواندن فایل .glb.' : 'Failed to inspect GLB file.', true);
      return;
    }

    setSelectedGlbFile(file);
    updateGlbPreview(URL.createObjectURL(file));
    showAppToast({
      type: 'success',
      title: isFa
        ? `فایل سه‌بعدی مجسمه آماده شد (${formatGlbSizeMb(file.size)})`
        : `3D Sculpture GLB ready (${formatGlbSizeMb(file.size)})`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quota.sculptureArEnabled || quota.sculptureLimit <= 0) {
      notifyFeedback(
        isFa
          ? 'مجوز بارگذاری مجسمه سه‌بعدی (AR) هنوز برای گالری شما فعال نشده است.'
          : 'Sculpture AR upload is not enabled for your account.',
        true
      );
      return;
    }
    if (quota.remainingSculptureSlots <= 0) {
      notifyFeedback(
        isFa
          ? `سقف مجاز ثبت مجسمه سه‌بعدی شما (${quota.sculptureLimit} اثر) تکمیل شده است.`
          : `Your sculpture quota (${quota.sculptureLimit}) is full.`,
        true
      );
      return;
    }
    if (!selectedGlbFile) {
      notifyFeedback(
        isFa ? 'لطفاً ابتدا فایل سه‌بعدی باینری با پسوند .glb را انتخاب کنید.' : 'Please select a .glb 3D model file.',
        true
      );
      return;
    }
    if (!selectedImageFile && (!coverImageUrlInput.trim() || !/^https?:\/\//i.test(coverImageUrlInput.trim()))) {
      notifyFeedback(
        isFa ? 'انتخاب تصویر کاور مجسمه الزامی است.' : 'Please choose a cover image for the sculpture.',
        true
      );
      return;
    }
    const trimmedFa = titleFa.trim();
    const trimmedEn = titleEn.trim();
    if (!trimmedFa || !trimmedEn || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
      notifyFeedback(
        isFa
          ? 'نام فارسی و نام انگلیسی مجسمه (با حروف لاتین) الزامی است.'
          : 'Persian and Latin sculpture titles are required.',
        true
      );
      return;
    }
    const dupCheck = findDuplicateProductInStore(products, user?.uid, trimmedFa, trimmedEn);
    if (dupCheck) {
      notifyFeedback(
        dupCheck.field === 'titleFa'
          ? isFa
            ? `اثری با نام فارسی «${trimmedFa}» قبلاً در گالری شما ثبت شده است.`
            : `Artwork "${trimmedFa}" already exists in your gallery.`
          : isFa
          ? `اثری با نام انگلیسی «${trimmedEn}» قبلاً در گالری شما ثبت شده است.`
          : `Artwork "${trimmedEn}" already exists in your gallery.`,
        true
      );
      return;
    }

    const trimmedPrice = price.trim();
    if (!sculptureRules.priceInquiryOnly && (trimmedPrice === '' || !Number.isSafeInteger(Number(trimmedPrice)) || Number(trimmedPrice) < 0)) {
      notifyFeedback(isFa ? 'قیمت معتبر مجسمه را به تومان وارد کنید.' : 'Enter a valid price in tomans.', true);
      return;
    }
    if (trimmedPrice !== '' && (!Number.isSafeInteger(Number(trimmedPrice)) || Number(trimmedPrice) < 0)) {
      notifyFeedback(isFa ? 'مبلغ قیمت واردشده معتبر نیست.' : 'Invalid price amount.', true);
      return;
    }

    const parsedMaxOrderQty =
      maxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(maxOrderQty)) && Number(maxOrderQty) >= 1
        ? Number(maxOrderQty)
        : undefined;
    if (parsedMaxOrderQty === undefined) {
      notifyFeedback(
        isFa ? 'سقف انتخاب باید خالی یا عدد صحیح بزرگ‌تر از صفر باشد.' : 'Max order qty must be a positive integer.',
        true
      );
      return;
    }

    const parsedWidth = parseFloat(width);
    const parsedHeight = parseFloat(height);
    if (!Number.isFinite(parsedWidth) || parsedWidth <= 0 || !Number.isFinite(parsedHeight) || parsedHeight <= 0) {
      notifyFeedback(
        isFa ? 'ابعاد عرض و ارتفاع مجسمه (به سانتی‌متر) باید بزرگ‌تر از صفر باشد.' : 'Width and height must be positive numbers.',
        true
      );
      return;
    }

    setSubmitting(true);
    setUploadStage('image');
    setUploadProgress(5);
    setGlbStageProgress(0);

    let uploadedImageUrlForRollback: string | null = null;
    let uploadedGlbUrlForRollback: string | null = null;

    try {
      let finalCoverUrl = coverImageUrlInput.trim();
      let wasAutoCompressed = false;
      if (selectedImageFile) {
        const imgRes = await uploadImageWithDetails(selectedImageFile, trimmedEn || trimmedFa, {
          maxBytes: maxImageSizeBytes,
          purpose: 'sculpture-cover',
          onProgress: (pct) => {
            setUploadProgress(Math.min(45, Math.max(5, Math.round(pct * 0.45))));
          },
        });
        finalCoverUrl = imgRes.url;
        uploadedImageUrlForRollback = imgRes.url;
        wasAutoCompressed = imgRes.wasCompressed && imgRes.originalBytes > maxImageSizeBytes;
      } else {
        setUploadProgress(45);
      }

      setUploadStage('glb');
      const glbRes = await uploadGlbWithDetails(selectedGlbFile, {
        onProgress: (pct) => {
          const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
          setGlbStageProgress(clampedPct);
          setUploadProgress(Math.min(94, Math.max(46, 46 + Math.round(clampedPct * 0.48))));
        },
      });
      setGlbStageProgress(100);
      uploadedGlbUrlForRollback = glbRes.url;

      setUploadStage('saving');
      setUploadProgress(96);

      await onAdd({
        titleFa: trimmedFa,
        titleEn: trimmedEn,
        price: trimmedPrice === '' ? null : Number(trimmedPrice),
        descriptionFa: descFa,
        descriptionEn: descEn,
        imageUrl: finalCoverUrl,
        glbFileUrl: glbRes.url,
        glbFileSizeBytes: glbRes.sizeBytes,
        category: 'sculpture' as ProductType,
        categorySlug: sculptureSlug,
        collectionId: collectionId || null,
        color,
        material: activeMaterial,
        tags: selectedTags.filter((tag) => !tag.startsWith('collection:')),
        unitLabelFa: unitLabelFa.trim() || null,
        unitLabelEn: unitLabelEn.trim() || null,
        maxOrderQty: parsedMaxOrderQty,
        sizeVariants: [],
        hasNudity: false,
        approved: false,
        width: parsedWidth,
        height: parsedHeight,
      });

      setUploadProgress(100);

      // Clean reset
      setTitleFa('');
      setTitleEn('');
      setDescFa('');
      setDescEn('');
      setPrice('');
      setCollectionId('');
      setWidth('45');
      setHeight('75');
      setUnitLabelFa('');
      setUnitLabelEn('');
      setMaxOrderQty('');
      setCoverImageUrlInput('');
      setSelectedImageFile(null);
      setDetectedColors([]);
      updateImagePreview(null);
      setSelectedGlbFile(null);
      updateGlbPreview(null);

      notifyFeedback(
        wasAutoCompressed
          ? isFa
            ? `مجسمه با فایل GLB (${formatGlbSizeMb(glbRes.sizeBytes)}) ثبت شد و تصویر کاور بهینه گردید؛ در انتظار تایید مدیریت.`
            : `Sculpture (.glb ${formatGlbSizeMb(glbRes.sizeBytes)}) submitted for Admin approval.`
          : isFa
          ? `مجسمه سه‌بعدی (${formatGlbSizeMb(glbRes.sizeBytes)}) با موفقیت ثبت شد و جهت تایید مدیریت ارسال گردید.`
          : `3D Sculpture (${formatGlbSizeMb(glbRes.sizeBytes)}) submitted for Admin approval.`
      );
      onGoToProducts();
    } catch (err: any) {
      // Clean up orphaned files if DB save failed midway
      if (uploadedImageUrlForRollback) {
        deleteImageFromStorage(uploadedImageUrlForRollback).catch(() => {});
      }
      if (uploadedGlbUrlForRollback) {
        deleteImageFromStorage(uploadedGlbUrlForRollback).catch(() => {});
      }
      notifyFeedback(
        err?.message || (isFa ? 'خطا در آپلود یا ثبت مجسمه سه‌بعدی' : 'Error uploading 3D sculpture'),
        true
      );
    } finally {
      setSubmitting(false);
      setUploadStage('idle');
      setUploadProgress(null);
      setGlbStageProgress(0);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Status Card */}
      <div className="rounded-2xl border border-[#9C7A54]/35 bg-[#FAF7F2] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#2B2623] text-[#EFE5D8] flex items-center justify-center shrink-0">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-[#1C1B18]">
                {isFa ? 'آپلود مجسمه سه‌بعدی (مدل GLB)' : 'Upload 3D Sculpture (3D / .GLB)'}
              </h3>
              <p className="text-[11px] text-[#6E675F] mt-0.5">
                {isFa
                  ? 'بخش اختصاصی بارگذاری فایل‌های سه‌بعدی .glb با پیش‌نمایش ۳۶۰ درجه و مشاهده زنده در محیط'
                  : 'Dedicated workspace for binary .glb 3D sculpture models with interactive 360° & live space preview.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1.5 rounded-xl border text-xs font-black tabular-nums ${
                !quota.sculptureArEnabled || quota.sculptureLimit <= 0
                  ? 'bg-white border-[#E2DBD0] text-[#6E675F]'
                  : quota.remainingSculptureSlots > 0
                  ? 'bg-[#E8F2EC] border-[#2F684E]/30 text-[#2F684E]'
                  : 'bg-[#FAEAEA] border-[#9E3333]/30 text-[#9E3333]'
              }`}
            >
              {!quota.sculptureArEnabled || quota.sculptureLimit <= 0
                ? isFa
                  ? 'مجوز غیرفعال'
                  : 'Permission Locked'
                : isFa
                ? `سهمیه مجسمه: ${quota.sculptureCount} از ${quota.sculptureLimit}`
                : `Sculpture Quota: ${quota.sculptureCount} / ${quota.sculptureLimit}`}
            </span>

            <button
              type="button"
              onClick={handleRefreshPermission}
              disabled={refreshingPerm}
              className="min-h-9 px-3 py-1.5 rounded-xl border border-[#E2DBD0] bg-white hover:border-[#9C7A54] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingPerm ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بروزرسانی مجوز' : 'Sync Permission'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#6E675F] tabular-nums">
          <span>
            {isFa
              ? `• فرمت مجاز سه‌بعدی: .glb (حداکثر ${maxGlbMb} مگابایت برای هر فایل)`
              : `• Required 3D format: .glb (up to ${maxGlbMb} MB per file)`}
          </span>
          <span>
            {isFa
              ? '• ظرفیت مجسمه‌های سه‌بعدی مستقل از سقف آثار عادی محاسبه می‌شود.'
              : '• 3D Sculpture quota is counted independently from regular 2D artworks.'}
          </span>
        </div>

        {/* Uploaded GLB Volume Bar */}
        {(quota.sculptureArEnabled || sellerSculptures.length > 0) && (
          <div
            data-testid="artist-glb-total-bar"
            className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-[#1C1B18]">
                {isFa ? 'نوار حجم فایل‌های GLB آپلودشده' : 'Uploaded GLB Volume'}
              </span>
              <span className="font-bold text-[#7D5F3E] tabular-nums" dir="ltr">
                {formatGlbSizeMb(glbStorageSummary.totalUploadedBytes)}
                {quota.sculptureLimit > 0
                  ? ` / ${formatGlbSizeMb(glbStorageSummary.maxAllocatedBytes)} (${glbStorageSummary.percentOfAllocatedCapacity}%)`
                  : ''}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(glbStorageSummary.percentOfAllocatedCapacity)}
              aria-label={isFa ? 'حجم کل فایل‌های GLB آپلودشده' : 'Total uploaded GLB volume'}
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
                  ? `${glbStorageSummary.uploadedSculptureCount} فایل GLB ثبت‌شده از سقف ${quota.sculptureLimit} مجسمه`
                  : `${glbStorageSummary.uploadedSculptureCount} uploaded GLB file(s) of ${quota.sculptureLimit} sculpture slots`}
              </span>
              <span>
                {isFa ? `سقف هر فایل: ${maxGlbMb} MB` : `Per-file limit: ${maxGlbMb} MB`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* State 1: Admin Permission Not Enabled */}
      {(!quota.sculptureArEnabled || quota.sculptureLimit <= 0) && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF1E2] border border-[#A66E24]/30 text-[#A66E24] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-black text-[#1C1B18]">
            {isFa
              ? 'مجوز آپلود مجسمه سه‌بعدی (GLB) هنوز برای شما فعال نشده است'
              : '3D Sculpture (.glb) Upload Not Yet Enabled'}
          </h4>
          <p className="text-xs text-[#6E675F] max-w-lg mx-auto leading-6">
            {isFa
              ? 'برای فعال‌سازی این بخش و تعیین تعداد مجسمه‌های مجاز، از مدیر کل پلتفرم درخواست فعال‌سازی «مجوز مجسمه سه‌بعدی» بدهید. بلافاصله پس از تایید ادمین، با زدن دکمه «بروزرسانی مجوز» فرم آپلود همین‌جا باز می‌شود.'
              : 'Ask the platform Admin to enable 3D Sculpture access and set your sculpture quota. Click "Sync Permission" once approved to unlock uploads immediately.'}
          </p>
          <button
            type="button"
            onClick={handleRefreshPermission}
            disabled={refreshingPerm}
            className="min-h-10 px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingPerm ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'بررسی مجدد مجوز ادمین' : 'Check Admin Permission Now'}</span>
          </button>
        </div>
      )}

      {/* State 2: Sculpture Quota Full */}
      {quota.sculptureArEnabled && quota.sculptureLimit > 0 && quota.remainingSculptureSlots <= 0 && (
        <div className="rounded-2xl border border-[#9E3333]/30 bg-[#FAEAEA] p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-black text-[#9E3333]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              {isFa
                ? `سهمیه ثبت مجسمه سه‌بعدی شما (${quota.sculptureCount} از ${quota.sculptureLimit}) تکمیل شده است.`
                : `Your Sculpture AR quota (${quota.sculptureCount} / ${quota.sculptureLimit}) is full.`}
            </span>
          </div>
          <p className="text-xs text-[#7D2626] leading-6">
            {isFa
              ? 'برای ثبت مجسمه‌های بیشتر از مدیریت درخواست افزایش سقف مجسمه دهید یا یکی از مجسمه‌های قبلی را از بخش «آثار من» مدیریت کنید.'
              : 'Contact Admin to raise your sculpture limit or manage your existing sculptures in "My Artworks".'}
          </p>
          <button
            type="button"
            onClick={onGoToProducts}
            className="min-h-9 px-4 py-1.5 rounded-xl bg-white border border-[#9E3333]/30 text-xs font-bold text-[#9E3333] hover:bg-[#FFF5F5] cursor-pointer"
          >
            {isFa ? 'مشاهده مجسمه‌های ثبت‌شده' : 'View My Sculptures'}
          </button>
        </div>
      )}

      {/* State 3: Active Sculpture Upload Form */}
      {quota.sculptureArEnabled && quota.sculptureLimit > 0 && quota.remainingSculptureSlots > 0 && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left/Top Column: .GLB 3D File + Cover Image */}
          <div className="lg:col-span-5 space-y-4">
            {/* GLB Model Dropzone */}
            <div className="rounded-2xl border border-[#9C7A54]/45 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#1C1B18]">
                  <Box className="w-4 h-4 text-[#9C7A54]" />
                  <span>{isFa ? '۱. فایل سه‌بعدی مجسمه (.glb) *' : '1. 3D Sculpture Binary (.glb) *'}</span>
                </div>
                {selectedGlbFile && (
                  <span
                    className="px-2 py-0.5 rounded-lg bg-[#EFE5D8] border border-[#9C7A54]/35 text-[11px] font-black text-[#7D5F3E] tabular-nums"
                    dir="ltr"
                  >
                    {formatGlbSizeMb(selectedGlbFile.size)}
                  </span>
                )}
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleGlbPick(e.dataTransfer.files?.[0]);
                }}
                onClick={() => glbInputRef.current?.click()}
                className="border-2 border-dashed border-[#9C7A54]/45 hover:border-[#2B2623] rounded-2xl p-4 text-center cursor-pointer bg-[#FAF7F2] transition-colors space-y-2.5"
              >
                {glbPreviewUrl && selectedGlbFile ? (
                  <div className="space-y-2">
                    <div
                      className="h-56 w-full rounded-xl overflow-hidden border border-[#E2DBD0] bg-[#1C1B18]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {React.createElement('model-viewer', {
                        src: glbPreviewUrl,
                        alt: titleFa || titleEn || 'Sculpture 3D Model',
                        'camera-controls': true,
                        'auto-rotate': true,
                        'shadow-intensity': '1',
                        style: { width: '100%', height: '100%' },
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold text-[#2F684E] tabular-nums">
                      <span>{selectedGlbFile.name}</span>
                      <span>·</span>
                      <span dir="ltr">{formatGlbSizeMb(selectedGlbFile.size)}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          glbInputRef.current?.click();
                        }}
                        className="text-[#9C7A54] underline cursor-pointer"
                      >
                        {isFa ? 'تغییر فایل GLB' : 'Change .glb'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 space-y-2">
                    <Box className="w-8 h-8 text-[#9C7A54] mx-auto" />
                    <p className="text-xs font-black text-[#1C1B18]">
                      {isFa
                        ? 'فایل .glb را اینجا بکشید یا برای انتخاب کلیک کنید'
                        : 'Drag & drop .glb file or click to browse'}
                    </p>
                    <p className="text-[11px] text-[#6E675F] leading-5">
                      {isFa
                        ? `فقط فرمت استاندارد glTF 2.0 (.glb) تا سقف ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} مگابایت. حجم فایل جهت بررسی به ادمین نمایش داده می‌شود.`
                        : `Standard binary glTF 2.0 (.glb) up to ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} MB.`}
                    </p>
                  </div>
                )}
                <input
                  type="file"
                  ref={glbInputRef}
                  accept={GLB_INPUT_ACCEPT}
                  onChange={(e) => {
                    void handleGlbPick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              {/* Selected GLB File Size Meter vs 50 MB Limit */}
              {selectedGlbFile && selectedGlbMetrics && (
                <div
                  data-testid="selected-glb-size-bar"
                  className="rounded-xl border border-[#E2DBD0] bg-[#FAF7F2] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                    <span className="text-[#1C1B18]">
                      {isFa ? 'حجم فایل انتخاب‌شده از سقف مجاز' : 'Selected File Size vs Limit'}
                    </span>
                    <span
                      className={selectedGlbMetrics.isNearLimit ? 'text-[#A66E24]' : 'text-[#2F684E]'}
                      dir="ltr"
                    >
                      {formatGlbSizeMb(selectedGlbMetrics.fileBytes)} / {maxGlbMb} MB ({selectedGlbMetrics.percentOfLimit}%)
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(selectedGlbMetrics.percentOfLimit)}
                    aria-label={isFa ? 'میزان حجم فایل GLB نسبت به سقف ۵۰ مگابایت' : 'GLB file size percentage'}
                    className="h-2 w-full rounded-full bg-[#EFE5D8] overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        selectedGlbMetrics.isNearLimit ? 'bg-[#A66E24]' : 'bg-[#9C7A54]'
                      }`}
                      style={{ width: `${Math.max(2, selectedGlbMetrics.percentOfLimit)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#6E675F] tabular-nums">
                    <span>
                      {isFa
                        ? `${formatGlbSizeMb(selectedGlbMetrics.remainingBytes)} ظرفیت باقی‌مانده تا سقف ${maxGlbMb} MB`
                        : `${formatGlbSizeMb(selectedGlbMetrics.remainingBytes)} remaining before ${maxGlbMb} MB cap`}
                    </span>
                    {submitting && uploadStage === 'glb' && (
                      <span className="font-bold text-[#7D5F3E]" dir="ltr">
                        {formatGlbSizeMb(selectedGlbMetrics.uploadedBytes)} / {formatGlbSizeMb(selectedGlbMetrics.fileBytes)}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Cover Image Dropzone */}
            <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#1C1B18]">
                  <ImageIcon className="w-4 h-4 text-[#9C7A54]" />
                  <span>{isFa ? '۲. تصویر کاور مجسمه *' : '2. Sculpture Cover Image *'}</span>
                </div>
                {selectedImageFile && (
                  <span className="text-[11px] text-[#6E675F] tabular-nums">
                    {formatFileSize(selectedImageFile.size)}
                  </span>
                )}
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleCoverImagePick(e.dataTransfer.files?.[0]);
                }}
                onClick={() => imageInputRef.current?.click()}
                className="border-2 border-dashed border-[#E2DBD0] hover:border-[#9C7A54] rounded-2xl p-4 text-center cursor-pointer bg-[#F7F4EE] transition-colors space-y-2"
              >
                {imagePreviewUrl || coverImageUrlInput ? (
                  <div className="space-y-2">
                    <div className="relative aspect-[4/3] max-h-48 mx-auto rounded-xl overflow-hidden border border-[#E2DBD0]">
                      <img
                        src={imagePreviewUrl || coverImageUrlInput}
                        alt="Sculpture Cover"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="inline-block text-[11px] font-bold text-[#9C7A54] underline">
                      {isFa ? 'تغییر تصویر کاور' : 'Change Cover Image'}
                    </span>
                  </div>
                ) : (
                  <div className="py-4 space-y-1.5">
                    <Upload className="w-7 h-7 text-[#6E675F] mx-auto" />
                    <p className="text-xs font-bold text-[#1C1B18]">
                      {isFa ? 'انتخاب یا کشیدن تصویر کاور مجسمه' : 'Choose or drop cover photo'}
                    </p>
                    <p className="text-[10px] text-[#6E675F]">
                      {isFa
                        ? `به‌صورت خودکار با سقف ${maxImageSizeMb} مگابایت بهینه‌سازی می‌شود.`
                        : `Auto-optimized up to ${maxImageSizeMb} MB.`}
                    </p>
                  </div>
                )}
                <input
                  type="file"
                  ref={imageInputRef}
                  accept="image/*"
                  onChange={(e) => {
                    handleCoverImagePick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              {!localAuthMode && (
                <input
                  type="url"
                  dir="ltr"
                  value={coverImageUrlInput}
                  onChange={(e) => {
                    setCoverImageUrlInput(e.target.value);
                    if (e.target.value.trim()) {
                      setSelectedImageFile(null);
                      updateImagePreview(null);
                    }
                  }}
                  placeholder="https://... (Preview Cover URL)"
                  className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
                />
              )}
            </div>
          </div>

          {/* Right/Bottom Column: Sculpture Details */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-[#6E675F]">
                    {isFa ? 'نام مجسمه (فارسی) *' : 'Sculpture Title (Persian) *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTranslate(titleFa, 'en', setTitleEn)}
                    disabled={isTranslating || !titleFa}
                    className="text-[11px] font-bold text-[#9C7A54] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    {isTranslating ? '...' : isFa ? 'ترجمه به انگلیسی' : 'Translate to EN'}
                  </button>
                </div>
                <input
                  type="text"
                  value={titleFa}
                  onChange={(e) => setTitleFa(e.target.value)}
                  onBlur={() => {
                    if (titleFa && !titleEn) void handleTranslate(titleFa, 'en', setTitleEn);
                  }}
                  placeholder={isFa ? 'مثال: تندیس افق برنزی' : 'e.g. Bronze Horizon'}
                  required
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-[#6E675F]">
                    {isFa ? 'نام مجسمه (لاتین) *' : 'Sculpture Title (Latin) *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTranslate(titleEn, 'fa', setTitleFa)}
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
                    if (titleEn && !titleFa) void handleTranslate(titleEn, 'fa', setTitleFa);
                  }}
                  placeholder="e.g. Bronze Horizon Sculpture"
                  required
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#6E675F]">
                    {isFa ? 'کالکشن گالری (اختیاری)' : 'Gallery Collection (Optional)'}
                  </span>
                  <button
                    type="button"
                    onClick={onGoToCollections}
                    className="text-[11px] font-bold text-[#9C7A54] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <FolderKanban className="w-3 h-3" />
                    <span>{isFa ? 'مدیریت کالکشن‌ها' : 'Manage'}</span>
                  </button>
                </div>
                <select
                  value={collectionId}
                  onChange={(e) => setCollectionId(e.target.value)}
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18]"
                >
                  <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {isFa ? col.nameFa : col.nameEn || col.nameFa}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#6E675F]">
                  {sculptureRules.priceInquiryOnly
                    ? isFa
                      ? 'قیمت مرجع (اختیاری)'
                      : 'Reference Price (Optional)'
                    : isFa
                    ? 'قیمت مجسمه (تومان، الزامی) *'
                    : 'Price (Tomans, required) *'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  required={!sculptureRules.priceInquiryOnly}
                  value={formatPriceInput(price)}
                  onChange={(e) => setPrice(priceDigits(e.target.value))}
                  placeholder={sculptureRules.priceInquiryOnly ? (isFa ? 'اختیاری' : 'Optional') : undefined}
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'جنس / متریال' : 'Material'}</span>
                <select
                  value={activeMaterial}
                  onChange={(e) => setMaterial(e.target.value)}
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18]"
                >
                  {availableMaterials.map((m) => (
                    <option key={m.value} value={m.value}>
                      {isFa ? m.labelFa : m.labelEn}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-xs font-bold text-[#6E675F] block">{isFa ? 'رنگ شاخص' : 'Tone'}</span>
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

              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'عرض پایه (cm)' : 'Width (cm)'}</span>
                <input
                  type="number"
                  min="1"
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                  required
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] tabular-nums"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#6E675F]">{isFa ? 'ارتفاع (cm)' : 'Height (cm)'}</span>
                <input
                  type="number"
                  min="1"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  required
                  className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#1C1B18] tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'توضیحات فارسی مجسمه (اختیاری)' : 'Description (Persian)'}
                </span>
                <textarea
                  maxLength={INPUT_LIMITS.description}
                  value={descFa}
                  onChange={(e) => setDescFa(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.description, multiline: true }))}
                  onBlur={() => {
                    if (descFa && !descEn) void handleTranslate(descFa, 'en', setDescEn);
                  }}
                  rows={2}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'توضیحات انگلیسی مجسمه (اختیاری)' : 'Description (English)'}
                </span>
                <textarea
                  dir="ltr"
                  maxLength={INPUT_LIMITS.description}
                  value={descEn}
                  onChange={(e) => setDescEn(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.description, multiline: true }))}
                  onBlur={() => {
                    if (descEn && !descFa) void handleTranslate(descEn, 'fa', setDescFa);
                  }}
                  rows={2}
                  className="w-full rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-2 text-xs text-[#1C1B18] resize-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] p-3">
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#6E675F]">
                  {isFa ? `واحد اختصاصی (پیش‌فرض: ${sculptureRules.unitLabelFa})` : 'Unit (FA)'}
                </span>
                <input
                  type="text"
                  maxLength={INPUT_LIMITS.tag}
                  value={unitLabelFa}
                  onChange={(e) => setUnitLabelFa(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.tag }))}
                  placeholder={sculptureRules.unitLabelFa}
                  className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#6E675F]">
                  {isFa ? `واحد انگلیسی (پیش‌فرض: ${sculptureRules.unitLabelEn})` : 'Unit (EN)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.tag}
                  value={unitLabelEn}
                  onChange={(e) => setUnitLabelEn(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.tag }))}
                  placeholder={sculptureRules.unitLabelEn}
                  className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#6E675F]">
                  {isFa
                    ? `سقف انتخاب (پیش‌فرض: ${sculptureRules.maxOrderQty ?? 'نامحدود'})`
                    : 'Max Order Qty'}
                </span>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={maxOrderQty}
                  onChange={(e) => setMaxOrderQty(e.target.value)}
                  placeholder={sculptureRules.maxOrderQty != null ? String(sculptureRules.maxOrderQty) : (isFa ? 'نامحدود' : 'Unlimited')}
                  className="w-full min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs text-[#1C1B18] tabular-nums"
                />
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C1B18]">
                <Sparkles className="w-3.5 h-3.5 text-[#9C7A54]" />
                <span>{isFa ? 'برچسب‌های مکتب، ابزار خلق اثر و رنگ:' : 'Art Movement, Tool & Color Tags:'}</span>
              </div>
              <CuratedHashtagGroupsPicker
                isFa={isFa}
                groups={curatedGroups}
                selectedTags={selectedTags}
                detectedColors={detectedColors}
                onToggleTag={(tagVal) =>
                  setSelectedTags((prev) =>
                    prev.includes(tagVal) ? prev.filter((t) => t !== tagVal) : [...prev, tagVal]
                  )
                }
              />
            </div>

            {submitting && uploadProgress != null && (
              <div className="rounded-xl border border-[#9C7A54]/30 bg-[#FAF7F2] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#7D5F3E] tabular-nums">
                  <span>
                    {uploadStage === 'image'
                      ? isFa
                        ? 'در حال بهینه‌سازی و آپلود تصویر کاور...'
                        : 'Uploading cover image...'
                      : uploadStage === 'glb' && selectedGlbMetrics
                      ? isFa
                        ? `در حال آپلود فایل GLB: ${formatGlbSizeMb(selectedGlbMetrics.uploadedBytes)} از ${formatGlbSizeMb(selectedGlbMetrics.fileBytes)} آپلود شده`
                        : `Uploading .glb: ${formatGlbSizeMb(selectedGlbMetrics.uploadedBytes)} / ${formatGlbSizeMb(selectedGlbMetrics.fileBytes)}`
                      : uploadStage === 'glb'
                      ? isFa
                        ? 'در حال آپلود امن مدل سه‌بعدی GLB...'
                        : 'Uploading .glb 3D model...'
                      : isFa
                      ? 'در حال ثبت نهایی مجسمه برای تایید ادمین...'
                      : 'Saving sculpture for Admin approval...'}
                  </span>
                  <span dir="ltr">
                    {uploadStage === 'glb' ? `${glbStageProgress}%` : `${uploadProgress}%`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadStage === 'glb' ? glbStageProgress : uploadProgress}
                  className="h-2.5 rounded-full bg-[#EFE5D8] overflow-hidden"
                >
                  <div
                    className="h-full bg-[#9C7A54] transition-all duration-300"
                    style={{
                      width: `${uploadStage === 'glb' ? glbStageProgress : uploadProgress}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                !selectedGlbFile ||
                (!selectedImageFile && !coverImageUrlInput.trim())
              }
              className="w-full min-h-11 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {submitting
                  ? isFa
                    ? 'در حال آپلود و ثبت مجسمه...'
                    : 'Uploading Sculpture...'
                  : isFa
                  ? 'ثبت مجسمه سه‌بعدی و ارسال برای تایید ادمین'
                  : 'Submit 3D Sculpture for Approval'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Sculptures Summary */}
      {sellerSculptures.length > 0 && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#2F684E]" />
              <span>
                {isFa
                  ? `مجسمه‌های ثبت‌شده گالری شما (${sellerSculptures.length})`
                  : `Your Uploaded Sculptures (${sellerSculptures.length})`}
              </span>
            </h4>
            <button
              type="button"
              onClick={onGoToProducts}
              className="text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
            >
              {isFa ? 'ویرایش / مدیریت در آثار من' : 'Manage in My Artworks'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {sellerSculptures.map((sc) => {
              const scMetrics =
                sc.glbFileSizeBytes != null && sc.glbFileSizeBytes > 0
                  ? getGlbFileQuotaMetrics(sc.glbFileSizeBytes, MAX_GLB_FILE_BYTES)
                  : null;
              return (
                <div
                  key={sc.id}
                  className="flex items-center gap-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#EFE5D8] shrink-0">
                    <img
                      src={sc.imageUrl}
                      alt={isFa ? sc.titleFa : sc.titleEn}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-bold text-[#1C1B18] truncate">
                      {isFa ? sc.titleFa : sc.titleEn}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
                      <span className={sc.approved === false ? 'text-[#A66E24]' : 'text-[#2F684E]'}>
                        {sc.approved === false
                          ? isFa
                            ? 'در انتظار تایید ادمین'
                            : 'Pending Approval'
                          : isFa
                          ? 'منتشرشده'
                          : 'Published'}
                      </span>
                      {scMetrics && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EFE5D8] text-[#7D5F3E] tabular-nums" dir="ltr">
                          {formatGlbSizeMb(scMetrics.fileBytes)} / {maxGlbMb} MB
                        </span>
                      )}
                    </div>
                    {scMetrics && (
                      <div className="h-1.5 w-full rounded-full bg-[#EFE5D8] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            scMetrics.isNearLimit ? 'bg-[#A66E24]' : 'bg-[#9C7A54]'
                          }`}
                          style={{ width: `${Math.max(4, scMetrics.percentOfLimit)}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
