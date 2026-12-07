import { formatPriceInput, priceDigits } from '../../utils/priceInput';
import React, { useState, useRef, useEffect } from 'react';
import { ProductItem, ProductSizeVariant, ProductStockStatus, ProductType } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import {
  allowedProductCategories,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import { getCuratedHashtagGroups, getMaterialsForCategory } from '../../utils/hashtagHelper';
import {
  analyzeImageFileDominantColors,
  analyzeImageUrlDominantColors,
  DetectedColorSwatch,
  mergeDominantColorTags,
} from '../../utils/colorPalette';
import { CuratedHashtagGroupsPicker } from './CuratedHashtagGroupsPicker';
import { translateText } from '../../utils/translationHelper';
import {
  formatGlbSizeMb,
  MAX_GLB_FILE_BYTES,
  uploadGlbWithDetails,
  uploadImageWithDetails,
} from '../../utils/storageUploader';
import {
  GLB_INPUT_ACCEPT,
  isValidGlbFilename,
} from '../../utils/sculptureHelpers';
import { Edit, X, Upload, Image as ImageIcon, Sparkles, Check, Trash2, Lock, Percent, Plus, Layers, Box } from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { showAppToast } from '../common/Toast';
import {
  fromDateTimeLocalInput,
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
  toDateTimeLocalInput,
} from '../../utils/discount';
import { findDuplicateProductInStore } from '../../utils/productTitleUniqueness';

export interface EditProductModalProps {
  product: ProductItem;
  isFa: boolean;
  onClose: () => void;
  onSave: (productId: string, updates: Partial<ProductItem>) => Promise<void>;
  onDelete?: (productId: string) => Promise<void>;
  requirePrice?: boolean;
  lockApprovedImage?: boolean;
}

export function EditProductModal({
  product,
  isFa,
  onClose,
  onSave,
  onDelete,
  requirePrice = false,
  lockApprovedImage,
}: EditProductModalProps) {
  const { user, categories, storeCollections, products } = useAuth();
  const allowedCategories = allowedProductCategories(user, categories);
  const productSellerId = product.sellerId || user?.uid || '';
  const sellerStoreCollections = storeCollections
    .filter((c) => c.sellerId === productSellerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const legacyCollectionTag =
    (product.tags || []).find((tag) => tag.startsWith('collection:'))?.slice('collection:'.length) || '';
  const matchedLegacyCol = sellerStoreCollections.find(
    (c) => c.nameFa === legacyCollectionTag || c.nameEn === legacyCollectionTag
  );

  const initialCategorySlug = getEffectiveProductCategorySlug(product, categories);
  const initialStockStatus = getEffectiveStockStatus(product);
  const [stockStatus, setStockStatus] = useState<ProductStockStatus>(initialStockStatus);
  const [titleFa, setTitleFa] = useState(product.titleFa || '');
  const [price, setPrice] = useState(product.price == null ? '' : String(product.price));
  const [titleEn, setTitleEn] = useState(product.titleEn || '');
  const [descFa, setDescFa] = useState(product.descriptionFa || '');
  const [descEn, setDescEn] = useState(product.descriptionEn || '');
  const [categorySlug, setCategorySlug] = useState<string>(initialCategorySlug);
  const [material, setMaterial] = useState(product.material || 'carpet');
  const [color, setColor] = useState(product.color || '#880d1e');
  const [imageUrl, setImageUrl] = useState(product.imageUrl || '');
  const [tagsInput, setTagsInput] = useState(
    (product.tags || []).filter((tag) => !tag.startsWith('collection:')).join(', ')
  );
  const [collectionId, setCollectionId] = useState<string>(
    product.collectionId || matchedLegacyCol?.id || ''
  );
  const [width, setWidth] = useState(product.width?.toString() || '150');
  const [height, setHeight] = useState(product.height?.toString() || '220');
  const [unitLabelFa, setUnitLabelFa] = useState(product.unitLabelFa || '');
  const [unitLabelEn, setUnitLabelEn] = useState(product.unitLabelEn || '');
  const [maxOrderQty, setMaxOrderQty] = useState(
    product.maxOrderQty != null ? String(product.maxOrderQty) : ''
  );
  const [imageAspect, setImageAspect] = useState<number | null>(null);
  const [discountPercentInput, setDiscountPercentInput] = useState<string>(
    product.discountPercent && product.discountPercent > 0 ? String(product.discountPercent) : ''
  );
  const [discountStartsAtInput, setDiscountStartsAtInput] = useState<string>(
    toDateTimeLocalInput(product.discountStartsAt)
  );
  const [discountEndsAtInput, setDiscountEndsAtInput] = useState<string>(
    toDateTimeLocalInput(product.discountEndsAt)
  );
  const [sizeVariants, setSizeVariants] = useState<ProductSizeVariant[]>(() =>
    Array.isArray(product.sizeVariants) ? product.sizeVariants.map((v) => ({ ...v })) : []
  );
  const [glbFileUrl, setGlbFileUrl] = useState(product.glbFileUrl || '');
  const [glbFileSizeBytes, setGlbFileSizeBytes] = useState<number | null>(
    typeof product.glbFileSizeBytes === 'number' ? product.glbFileSizeBytes : null
  );
  const [uploadingGlb, setUploadingGlb] = useState(false);

  const selectedCategoryDef = categories.find((c) => c.slug === categorySlug);
  const isSculpture = resolveBaseType(categorySlug, categories) === 'sculpture';
  const supportsSizeVariants = Boolean(selectedCategoryDef?.hasSizeVariants) || sizeVariants.length > 0;
  const availableMaterials = getMaterialsForCategory(categorySlug, categories);
  const curatedGroups = getCuratedHashtagGroups(categorySlug, material, categories);
  const [detectedColors, setDetectedColors] = useState<DetectedColorSwatch[]>([]);
  const [analyzingColors, setAnalyzingColors] = useState(false);

  useEffect(() => {
    if (isSculpture || glbFileUrl) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [isSculpture, glbFileUrl]);

  useEffect(() => {
    if (imageUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          setImageAspect(img.naturalWidth / img.naturalHeight);
        }
      };
      img.src = imageUrl;
    } else {
      setImageAspect(null);
    }
  }, [imageUrl]);

  const handleWidthChange = (val: string) => {
    setWidth(val);
    const wNum = parseFloat(val);
    if (wNum && imageAspect && wNum > 0) {
      setHeight(Math.round(wNum / imageAspect).toString());
    }
  };

  const handleHeightChange = (val: string) => {
    setHeight(val);
    const hNum = parseFloat(val);
    if (hNum && imageAspect && hNum > 0) {
      setWidth(Math.round(hNum * imageAspect).toString());
    }
  };
  
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [, setIsTranslating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const glbFileInputRef = useRef<HTMLInputElement>(null);

  const handleTranslate = async (text: string, targetLang: 'fa' | 'en', setter: (val: string) => void) => {
    if (!text) return;
    setIsTranslating(true);
    try {
      const result = await translateText(text, targetLang);
      setter(result);
    } catch {
      // translation error fallback
    } finally {
      setIsTranslating(false);
    }
  };

  const isImageLocked =
    (lockApprovedImage ?? (user?.role !== 'admin')) && product.approved !== false;

  const applyDetectedColors = (primaryHex: string, swatches: DetectedColorSwatch[]) => {
    setColor(primaryHex);
    setDetectedColors(swatches);
    if (swatches.length > 0) {
      setTagsInput((prevInput) => {
        const current = prevInput
          .split(/[,،]+/)
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean);
        return mergeDominantColorTags(current, swatches, isFa ? 'fa' : 'en').join(', ');
      });
    }
  };

  const handleAnalyzeExistingImageColors = async () => {
    if (!imageUrl || analyzingColors) return;
    setAnalyzingColors(true);
    try {
      const res = await analyzeImageUrlDominantColors(imageUrl);
      applyDetectedColors(res.primaryColorHex, res.colors);
      setStatusMsg(
        isFa
          ? '۲ رنگ غالب کل اثر با پالت ۱۴ رنگ نرمال‌سازی و در هشتگ‌ها ثبت شد.'
          : 'Extracted top 2 normalized colors and updated tags.'
      );
    } catch {
      setStatusMsg(
        isFa
          ? 'دسترسی مستقیم مرورگر به پیکسل‌های این آدرس خارجی محدود است؛ تصویر را مجدداً آپلود کنید.'
          : 'Could not read pixels from external URL due to CORS; upload the file directly.'
      );
    } finally {
      setAnalyzingColors(false);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isImageLocked) return;
    const file = e.target.files?.[0];
    if (file) {
      const maxMb = user?.role === 'seller' ? (user.maxImageSizeMb ?? 2.5) : 10;
      const maxBytes = maxMb * 1024 * 1024;
      const exceededCeiling = file.size > maxBytes;
      try {
        setUploadingImage(true);
        analyzeImageFileDominantColors(file)
          .then((res) => applyDetectedColors(res.primaryColorHex, res.colors))
          .catch(() => {});
        setStatusMsg(
          exceededCeiling
            ? isFa
              ? `حجم تصویر بیش از سقف ${maxMb} مگابایت است؛ در حال فشرده‌سازی خودکار و آپلود...`
              : `Image exceeds ${maxMb} MB limit; auto-compressing and uploading...`
            : isFa
              ? 'در حال آپلود تصویر به فضای ذخیره‌سازی ابری...'
              : 'Uploading image to Cloud Storage...'
        );
        const result = await uploadImageWithDetails(file, titleEn || titleFa || 'edited-product', {
          maxBytes,
          productId: product.id,
        });
        setImageUrl(result.url);
        if (exceededCeiling) {
          const notice = isFa
            ? `تصویر انتخاب‌شده از سقف مجاز گالری (${maxMb} مگابایت) بزرگ‌تر بود و به‌صورت خودکار بهینه‌سازی شد؛ برای آپلود تصاویر با حجم بالاتر از ادمین درخواست افزایش سقف دهید.`
            : `Image exceeded your ${maxMb} MB gallery limit and was auto-compressed; ask Admin to raise your ceiling for larger files.`;
          setStatusMsg(notice);
          showAppToast({ type: 'info', title: isFa ? 'بهینه‌سازی خودکار تصویر' : 'Image Auto-Optimized', message: notice });
        } else {
          setStatusMsg(isFa ? 'تصویر و ۲ رنگ غالب با موفقیت ذخیره شد!' : 'Image & dominant colors saved!');
        }
      } catch (err: any) {
        setStatusMsg(err?.message || (isFa ? 'خطا در آپلود تصویر' : 'Error uploading image'));
      } finally {
        setUploadingImage(false);
      }
    }
  };

  const handleGlbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isImageLocked) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isValidGlbFilename(file.name)) {
      setStatusMsg(isFa ? 'فقط فایل سه‌بعدی استاندارد با پسوند .glb مجاز است.' : 'Only standard .glb 3D files are supported.');
      return;
    }
    if (file.size > MAX_GLB_FILE_BYTES) {
      setStatusMsg(
        isFa
          ? `حجم فایل GLB نباید بیشتر از ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} مگابایت باشد.`
          : `GLB file exceeds ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} MB maximum.`
      );
      return;
    }
    try {
      setUploadingGlb(true);
      setStatusMsg(
        isFa
          ? `در حال آپلود مدل سه‌بعدی (${formatGlbSizeMb(file.size)})...`
          : `Uploading 3D GLB model (${formatGlbSizeMb(file.size)})...`
      );
      const res = await uploadGlbWithDetails(file, { productId: product.id });
      setGlbFileUrl(res.url);
      setGlbFileSizeBytes(res.sizeBytes);
      setStatusMsg(
        isFa
          ? `مدل سه‌بعدی GLB با موفقیت ذخیره شد (${formatGlbSizeMb(res.sizeBytes)}).`
          : `3D GLB model uploaded (${formatGlbSizeMb(res.sizeBytes)}).`
      );
    } catch (err: any) {
      setStatusMsg(err?.message || (isFa ? 'خطا در آپلود فایل GLB' : 'Failed to upload GLB file'));
    } finally {
      setUploadingGlb(false);
    }
  };

  const isRestocking = initialStockStatus !== 'in_stock' && stockStatus === 'in_stock';
  const catRules = resolveProductOrderingRules(
    {
      ...product,
      categorySlug,
      category: resolveBaseType(categorySlug, categories) as ProductType,
      unitLabelFa: unitLabelFa.trim() || null,
      unitLabelEn: unitLabelEn.trim() || null,
      maxOrderQty: maxOrderQty.trim() !== '' ? Number(maxOrderQty) : null,
    },
    categories
  );
  const effectiveRequirePrice = (requirePrice || isRestocking) && !catRules.priceInquiryOnly;
  const remainingDays = getRenewalRemainingDays(product);
  const expiredRenewable = isRenewableExpired(product);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFa = titleFa.trim();
    const trimmedEn = titleEn.trim();
    if (!trimmedFa) {
      setStatusMsg(isFa ? 'نام فارسی اثر الزامی است.' : 'Persian artwork title is required.');
      return;
    }
    if (!trimmedEn || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
      setStatusMsg(isFa ? 'نام انگلیسی اثر الزامی است و باید با حروف لاتین وارد شود.' : 'Artwork English title is required and must use Latin characters.');
      return;
    }
    const dupEdit = findDuplicateProductInStore(products, productSellerId, trimmedFa, trimmedEn, product.id);
    if (dupEdit) {
      setStatusMsg(
        dupEdit.field === 'titleFa'
          ? isFa
            ? `اثر دیگری با نام فارسی «${trimmedFa}» در این گالری ثبت شده است.`
            : `Another artwork in this gallery already uses "${trimmedFa}".`
          : isFa
          ? `اثر دیگری با نام انگلیسی «${trimmedEn}» در این گالری ثبت شده است.`
          : `Another artwork in this gallery already uses "${trimmedEn}".`
      );
      return;
    }
    const cleanedVariants: ProductSizeVariant[] = [];
    for (let idx = 0; idx < sizeVariants.length; idx++) {
      const v = sizeVariants[idx];
      const lbl = (v.label || '').trim();
      const wCm = Number(v.widthCm);
      const hCm = Number(v.heightCm);
      const vPrice = Number(v.price);
      if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
      if (!lbl) {
        setStatusMsg(isFa ? `نام/عنوان ردیف سایز ${idx + 1} را وارد کنید.` : `Enter label for size row ${idx + 1}.`);
        return;
      }
      if (!Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
        setStatusMsg(isFa ? `عرض و طول ردیف «${lbl}» باید بزرگ‌تر از صفر باشد.` : `Dimensions for "${lbl}" must be positive.`);
        return;
      }
      if (!catRules.priceInquiryOnly && (!Number.isSafeInteger(vPrice) || vPrice < 0)) {
        setStatusMsg(isFa ? `قیمت معتبر برای سایز «${lbl}» وارد کنید.` : `Enter a valid price for "${lbl}".`);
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

    const effectivePriceRaw =
      price.trim() !== ''
        ? price.trim()
        : cleanedVariants.length > 0
        ? String(cleanedVariants[0].price)
        : '';

    if (effectiveRequirePrice && (effectivePriceRaw === '' || !Number.isSafeInteger(Number(effectivePriceRaw)) || Number(effectivePriceRaw) < 0)) {
      setStatusMsg(
        isRestocking
          ? isFa
            ? 'برای بازگرداندن اثر به حالت موجود، وارد کردن قیمت جدید معتبر (به تومان) الزامی است.'
            : 'Please enter a valid new price in tomans to restock this artwork.'
          : isFa
          ? 'قیمت معتبر اثر را به تومان وارد کنید.'
          : 'Enter a valid price in tomans.'
      );
      return;
    }
    if (isSculpture && !glbFileUrl.trim()) {
      setStatusMsg(
        isFa ? 'برای دسته مجسمه و آثار حجمی، فایل سه‌بعدی GLB الزامی است.' : 'A .glb 3D model file is required for sculptures.'
      );
      return;
    }
    setSaving(true);
    try {
      const parsedTags = tagsInput
        .split(/[,،]+/)
        .map(t => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const nextDiscountPct = normalizeDiscountPercent(discountPercentInput);
      const nextDiscountStartsAt = nextDiscountPct > 0 ? fromDateTimeLocalInput(discountStartsAtInput) : null;
      const nextDiscountEndsAt = nextDiscountPct > 0 ? fromDateTimeLocalInput(discountEndsAtInput) : null;

      if (
        nextDiscountPct > 0 &&
        nextDiscountStartsAt != null &&
        nextDiscountEndsAt != null &&
        nextDiscountEndsAt < nextDiscountStartsAt
      ) {
        setStatusMsg(
          isFa
            ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.'
            : 'Discount end time cannot be earlier than start time.'
        );
        setSaving(false);
        return;
      }

      const prevPct = normalizeDiscountPercent(product.discountPercent);
      const discountChanged =
        nextDiscountPct !== prevPct ||
        (nextDiscountStartsAt ?? null) !== (product.discountStartsAt ?? null) ||
        (nextDiscountEndsAt ?? null) !== (product.discountEndsAt ?? null);

      const priceChanged = price !== (product.price == null ? '' : String(product.price));

      const parsedMaxQty =
        maxOrderQty.trim() === ''
          ? null
          : Number.isSafeInteger(Number(maxOrderQty)) && Number(maxOrderQty) >= 1
          ? Number(maxOrderQty)
          : undefined;

      if (parsedMaxQty === undefined) {
        setStatusMsg(
          isFa
            ? 'سقف تعداد سفارش باید خالی یا عدد صحیح بزرگ‌تر از صفر باشد.'
            : 'Max order quantity must be empty or a positive integer.'
        );
        setSaving(false);
        return;
      }

      const prevVariantsJson = JSON.stringify(product.sizeVariants || []);
      const nextVariantsJson = JSON.stringify(cleanedVariants);
      const variantsChanged = prevVariantsJson !== nextVariantsJson;

      await onSave(product.id, {
        titleFa: trimmedFa,
        ...(priceChanged || isRestocking || (effectivePriceRaw !== '' && price === '')
          ? { price: effectivePriceRaw === '' ? null : Number(effectivePriceRaw) }
          : {}),
        ...(stockStatus !== initialStockStatus ? { stockStatus } : {}),
        titleEn: trimmedEn,
        descriptionFa: descFa,
        descriptionEn: descEn,
        category: resolveBaseType(categorySlug, categories) as ProductType,
        categorySlug,
        collectionId: collectionId || null,
        material,
        color,
        ...(!isImageLocked ? { imageUrl } : {}),
        ...(isSculpture
          ? !isImageLocked
            ? { glbFileUrl: glbFileUrl.trim(), glbFileSizeBytes: glbFileSizeBytes ?? null }
            : {}
          : { glbFileUrl: null, glbFileSizeBytes: null }),
        tags: parsedTags.filter((tag) => !tag.startsWith('collection:')),
        width: parseFloat(width) || 100,
        height: parseFloat(height) || 100,
        unitLabelFa: unitLabelFa.trim() || null,
        unitLabelEn: unitLabelEn.trim() || null,
        maxOrderQty: parsedMaxQty,
        ...(variantsChanged ? { sizeVariants: cleanedVariants } : {}),
        ...(discountChanged
          ? nextDiscountPct > 0
            ? {
                discountPercent: nextDiscountPct,
                discountStartsAt: nextDiscountStartsAt,
                discountEndsAt: nextDiscountEndsAt,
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
      onClose();
    } catch (err: any) {
      setStatusMsg(err.message || 'Error updating product');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProductClick = () => {
    setShowConfirmDelete(true);
  };

  const handleConfirmDelete = async () => {
    if (!onDelete) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete(product.id);
      onClose();
    } catch {
      // delete error ignored
    } finally {
      setDeleting(false);
      setShowConfirmDelete(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#181614] border border-[#2E2924] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-8">
        <div className="p-4 border-b border-[#2E2924] flex items-center justify-between bg-[#141210]/60">
          <div className="flex items-center gap-2 text-[#C4A47C] font-bold text-sm">
            <Edit className="w-4 h-4" />
            <span>
              {isImageLocked
                ? isFa
                  ? 'ویرایش مشخصات اثر'
                  : 'Edit Artwork Details'
                : isFa
                ? 'ویرایش کامل اثر و تصویر'
                : 'Edit Artwork Details & Image'}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-[#8A8177] hover:text-white hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto scrollbar-thin">
          <div className="space-y-1">
            <label className="block space-y-1">
              <span className="text-[11px] text-[#8A8177]">
                {isFa ? 'کالکشن گالری (اختیاری)' : 'Gallery Collection (optional)'}
              </span>
              <select
                value={collectionId}
                onChange={(event) => setCollectionId(event.target.value)}
                className="w-full rounded-xl border border-[#2E2924] bg-[#141210] px-3 py-2 text-xs text-[#F7F4EE]"
              >
                <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                {sellerStoreCollections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {isFa ? col.nameFa : col.nameEn || col.nameFa}
                  </option>
                ))}
              </select>
            </label>
            {legacyCollectionTag && !collectionId && (
              <p className="text-[10px] text-[#C4A47C]">
                {isFa
                  ? `برچسب کالکشن قدیمی: «${legacyCollectionTag}» (با ذخیره کردن، می‌توانید کالکشن رسمی انتخاب کنید)`
                  : `Legacy collection tag: "${legacyCollectionTag}"`}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-[#8A8177]">
                {catRules.priceInquiryOnly
                  ? isFa
                    ? 'قیمت مرجع / آخرین قیمت ثبت‌شده (تومان - اختیاری)'
                    : 'Reference / Last Price (tomans, optional)'
                  : isRestocking
                  ? isFa
                    ? 'قیمت جدید اثر (تومان - الزامی برای موجود شدن) *'
                    : 'New Price (tomans - required to restock) *'
                  : isFa
                  ? requirePrice
                    ? 'قیمت (تومان، الزامی)'
                    : 'قیمت (تومان، اختیاری)'
                  : requirePrice
                  ? 'Price (tomans, required)'
                  : 'Price (tomans, optional)'}
              </span>
              <input
                type="text" inputMode="numeric"
                required={effectiveRequirePrice}
                value={formatPriceInput(price)}
                onChange={event => setPrice(priceDigits(event.target.value))}
                placeholder={catRules.priceInquiryOnly ? (isFa ? 'اختیاری (به‌عنوان آخرین قیمت)' : 'Optional') : undefined}
                className={`w-full bg-[#141210] border rounded-xl px-3 py-2 text-xs text-[#F7F4EE] ${
                  isRestocking && !catRules.priceInquiryOnly ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-[#2E2924]'
                }`}
              />
              {catRules.priceInquiryOnly && (
                <span className="block text-[10px] text-[#C4A47C] leading-4">
                  {isFa
                    ? 'این دسته‌بندی روی «استعلام قیمت» تنظیم شده است و وارد کردن قیمت اختیاری است.'
                    : 'This category is set to Price Inquiry Only; price is optional.'}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#8A8177]">
                {isFa ? 'وضعیت موجودی اثر' : 'Stock Status'}
              </span>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as ProductStockStatus)}
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] font-bold"
              >
                <option value="in_stock">
                  {isFa ? 'موجود (فعال در ویترین)' : 'In Stock (Active)'}
                </option>
                <option value="out_of_stock_renewable">
                  {isFa ? 'ناموجود (قابل تمدید - مهلت ۱ ماهه)' : 'Out of Stock (Renewable - 30d)'}
                </option>
                <option value="out_of_stock_permanent">
                  {isFa ? 'ناموجود دائمی (مخفی برای مخاطبان)' : 'Out of Stock Permanently (Hidden)'}
                </option>
              </select>
            </label>
          </div>

          {stockStatus === 'out_of_stock_renewable' && (
            <div className="p-2.5 rounded-xl bg-[#9C7A54]/15 border border-[#9C7A54]/35 text-[#C4A47C] text-[11px] font-bold leading-5">
              {expiredRenewable
                ? isFa
                  ? 'مهلت ۱ ماهه این اثر به پایان رسیده و از نمایش عمومی گالری مخفی است. برای فعال‌سازی مجدد، وضعیت را روی «موجود» گذاشته و قیمت جدید ثبت کنید.'
                  : 'The 30-day renewal deadline has expired; switch to In Stock and confirm a new price to publish.'
                : initialStockStatus === 'out_of_stock_renewable' && remainingDays != null
                ? isFa
                  ? `این اثر در حالت ناموجود قابل تمدید است (${remainingDays} روز تا پایان مهلت ۱ ماهه باقی مانده).`
                  : `Renewable out-of-stock (${remainingDays} days remaining).`
                : isFa
                ? 'با ذخیره این حالت، شما ۱ ماه فرصت دارید موجودی را تمدید و قیمت جدید ثبت کنید؛ در غیر این صورت اثر از نمایش عمومی گالری مخفی می‌شود.'
                : 'You will have 30 days to restock and set a new price before this item is hidden from visitors.'}
            </div>
          )}

          {stockStatus === 'out_of_stock_permanent' && (
            <div className="p-2.5 rounded-xl bg-[#9E3333]/15 border border-[#9E3333]/35 text-[#FAEAEA] text-[11px] font-bold leading-5">
              {isFa
                ? 'این اثر به‌صورت دائمی ناموجود ثبت شده و بلافاصله از نمایش عمومی مخاطبان و جستجو مخفی می‌گردد.'
                : 'This artwork will be immediately hidden from all visitor views and search.'}
            </div>
          )}

          {isRestocking && (
            <div className="p-2.5 rounded-xl bg-[#2F684E]/20 border border-[#2F684E]/40 text-[#E8F2EC] text-[11px] font-bold leading-5">
              {isFa
                ? 'برای بازگشت اثر به وضعیت «موجود»، قیمت جدید اثر را در کادر قیمت بررسی/وارد کرده و ذخیره کنید.'
                : 'Please verify or enter a new price in the Price field to restock this artwork.'}
            </div>
          )}

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-[#9C7A54]/15 border border-[#9C7A54]/30 text-[#C4A47C] text-xs text-center font-bold">
              {statusMsg}
            </div>
          )}

          {/* Timed Product Discount */}
          {(() => {
            const draftPct = normalizeDiscountPercent(discountPercentInput);
            const draftStarts = draftPct > 0 ? fromDateTimeLocalInput(discountStartsAtInput) : null;
            const draftEnds = draftPct > 0 ? fromDateTimeLocalInput(discountEndsAtInput) : null;
            const prevPct = normalizeDiscountPercent(product.discountPercent);
            const discountModified =
              draftPct !== prevPct ||
              (draftStarts ?? null) !== (product.discountStartsAt ?? null) ||
              (draftEnds ?? null) !== (product.discountEndsAt ?? null);
            const scheduleState = getDiscountScheduleState(draftPct, draftStarts, draftEnds);
            const numericDraftPrice =
              price.trim() !== '' && Number.isFinite(Number(price)) ? Number(price) : null;
            const previewEffective = resolveEffectiveDiscount(
              {
                price: numericDraftPrice,
                collectionId: collectionId || null,
                discountPercent: draftPct || null,
                discountStartsAt: draftStarts,
                discountEndsAt: draftEnds,
                discountUpdatedAt: discountModified ? Date.now() : (product.discountUpdatedAt ?? null),
              },
              sellerStoreCollections
            );

            return (
              <div className="rounded-xl border border-[#9C7A54]/30 bg-[#141210]/80 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#C4A47C]">
                    <Percent className="w-3.5 h-3.5" />
                    <span>{isFa ? 'تخفیف زمان‌دار اختصاصی اثر (اختیاری)' : 'Timed Artwork Discount (Optional)'}</span>
                  </div>
                  {(draftPct > 0 || discountStartsAtInput || discountEndsAtInput) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountPercentInput('');
                        setDiscountStartsAtInput('');
                        setDiscountEndsAtInput('');
                      }}
                      className="text-[11px] font-bold text-[#FAEAEA] hover:underline cursor-pointer"
                    >
                      {isFa ? 'حذف تخفیف اثر' : 'Clear discount'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8A8177]">
                      {isFa ? 'درصد تخفیف (۰ تا ۹۹٪)' : 'Discount % (0–99)'}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="99"
                      step="1"
                      value={discountPercentInput}
                      onChange={(e) => setDiscountPercentInput(e.target.value)}
                      placeholder="0"
                      className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-3 py-2 text-xs font-bold text-[#F7F4EE] tabular-nums"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8A8177]">
                      {isFa ? 'شروع تخفیف (اختیاری)' : 'Start Time (Optional)'}
                    </span>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={discountStartsAtInput}
                      onChange={(e) => setDiscountStartsAtInput(e.target.value)}
                      disabled={draftPct <= 0}
                      className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-2.5 py-2 text-[11px] text-[#F7F4EE] disabled:opacity-40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8A8177]">
                      {isFa ? 'پایان تخفیف (اختیاری)' : 'End Time (Optional)'}
                    </span>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={discountEndsAtInput}
                      onChange={(e) => setDiscountEndsAtInput(e.target.value)}
                      disabled={draftPct <= 0}
                      className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-2.5 py-2 text-[11px] text-[#F7F4EE] disabled:opacity-40"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#181614] border border-[#2E2924] px-3 py-2 text-[11px]">
                  <span className="text-[#D6CEC1] leading-5">
                    {isFa
                      ? 'قانون عدم تداخل: فقط یک تخفیف اعمال می‌شود؛ در صورت فعال بودن هم‌زمان تخفیف کالکشن، آخرین تخفیف ثبت‌شده اولویت دارد.'
                      : 'Only one discount applies at a time: if both collection and artwork discounts are active, the most recently updated one wins.'}
                  </span>
                  {previewEffective.hasDiscount && previewEffective.originalPrice != null && previewEffective.finalPrice != null ? (
                    <div className="flex items-center gap-2 font-bold tabular-nums shrink-0">
                      <span className="px-2 py-0.5 rounded bg-[#9E3333]/25 text-[#FAEAEA]">
                        {isFa
                          ? `${previewEffective.discountPercent}٪ (${previewEffective.source === 'product' ? 'تخفیف اثر' : 'تخفیف کالکشن'})`
                          : `${previewEffective.discountPercent}% (${previewEffective.source})`}
                      </span>
                      <span className="line-through text-[#8A8177]">
                        {previewEffective.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                      <span className="text-[#E8F2EC]">
                        {previewEffective.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                      </span>
                    </div>
                  ) : draftPct > 0 ? (
                    <span className="text-[#C4A47C] font-bold shrink-0">
                      {scheduleState === 'scheduled'
                        ? isFa
                          ? 'زمان‌بندی شده (هنوز شروع نشده)'
                          : 'Scheduled'
                        : scheduleState === 'expired'
                        ? isFa
                          ? 'منقضی شده'
                          : 'Expired'
                        : isFa
                        ? `${draftPct}٪ فعال`
                        : `${draftPct}% Active`}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })()}

          {/* Image Upload & Preview */}
          <div className="space-y-2">
            <label className="text-[11px] text-[#8A8177] font-bold flex items-center gap-1.5">
              <span>
                {isImageLocked
                  ? isFa
                    ? 'تصویر اثر (تاییدشده و غیرقابل ویرایش)'
                    : 'Artwork Image (Approved & Locked)'
                  : isFa
                  ? 'تصویر اثر (ذخیره‌سازی مستقیم در فضای ابری)'
                  : 'Artwork Image (Cloud Storage)'}
              </span>
              {isImageLocked && <Lock className="w-3.5 h-3.5 text-[#C4A47C]" />}
            </label>
            <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#141210] rounded-xl border border-[#2E2924]">
              <div className="w-24 h-24 rounded-lg overflow-hidden bg-black border border-[#2E2924] shrink-0 relative group flex items-center justify-center">
                {imageUrl ? (
                  <img src={imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-[#6E675F] m-auto" />
                )}
                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-[#C4A47C] border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {isImageLocked ? (
                <div className="flex-1 w-full rounded-xl border border-[#9C7A54]/30 bg-[#9C7A54]/10 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#C4A47C]">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isFa
                        ? 'تصویر پس از تایید مدیرکل قفل شده است'
                        : 'Image Locked After Admin Approval'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#D6CEC1] leading-relaxed">
                    {isFa
                      ? 'امکان ویرایش یا جایگزینی تصویر برای آثار تاییدشده در پنل هنرمند غیرفعال است؛ سایر مشخصات (قیمت، موجودی، توضیحات و...) همچنان قابل ویرایش هستند.'
                      : 'Image editing is disabled once approved by Admin. You may still update price, stock status, title, and details.'}
                  </p>
                </div>
              ) : (
                <div className="flex-1 space-y-2 w-full">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="px-3 py-2 rounded-xl bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isFa ? 'آپلود تصویر جدید به فضای ابری' : 'Upload New Image to Cloud Storage'}
                    </button>
                    <span className="text-[10px] text-[#8A8177] font-mono">
                      {isFa ? '(سقف ۱۰ مگابایت، فشرده‌سازی خودکار)' : '(10MB max, auto-compressed)'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="یا لینک مستقیمی مانند https://..."
                    className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-3 py-1.5 text-xs text-[#F7F4EE]"
                  />
                  <span className="text-[9px] text-[#8A8177] block">
                    {user?.role !== 'admin' && product.approved === false
                      ? isFa
                        ? '⏳ این اثر هنوز در صف تایید است؛ تا پیش از تایید ادمین می‌توانید تصویر آن را ویرایش کنید.'
                        : '⏳ Pending approval: you can edit the image until an Admin approves it.'
                      : imageUrl.startsWith('/media/')
                      ? '✅ ذخیره شده در فضای فایل سایت'
                      : '⚠️ تصویر از یک آدرس خارجی نمایش داده می‌شود.'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {isSculpture && (
            <div className="bg-[#141210] border border-[#9C7A54]/35 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#C4A47C]">
                  <Box className="w-4 h-4" />
                  <span>{isFa ? 'مدل سه‌بعدی مجسمه (GLB) برای مشاهده در فضا' : '3D Sculpture Model (.glb) for Live Space'}</span>
                </div>
                {glbFileSizeBytes != null && glbFileSizeBytes > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#9C7A54]/20 border border-[#9C7A54]/40 text-[11px] font-bold text-[#F7F4EE] tabular-nums" dir="ltr">
                    {formatGlbSizeMb(glbFileSizeBytes)}
                  </span>
                )}
              </div>

              {glbFileUrl && (
                <div className="h-48 w-full rounded-xl overflow-hidden border border-[#2E2924] bg-[#1D1B18]">
                  {React.createElement('model-viewer', {
                    src: glbFileUrl,
                    alt: titleFa || titleEn || 'Sculpture 3D Model',
                    'camera-controls': true,
                    'auto-rotate': true,
                    'shadow-intensity': '1',
                    style: { width: '100%', height: '100%' },
                  })}
                </div>
              )}

              {!isImageLocked && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="file"
                    ref={glbFileInputRef}
                    onChange={handleGlbFileChange}
                    accept={GLB_INPUT_ACCEPT}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingGlb}
                    onClick={() => glbFileInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingGlb
                        ? isFa
                          ? 'در حال آپلود GLB...'
                          : 'Uploading GLB...'
                        : glbFileUrl
                        ? isFa
                          ? 'تغییر فایل GLB'
                          : 'Replace GLB File'
                        : isFa
                        ? 'آپلود فایل .glb *'
                        : 'Upload .glb File *'}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#8A8177] tabular-nums">
                    {isFa
                      ? `فرمت باینری استاندارد .glb (حداکثر ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} مگابایت)`
                      : `Binary .glb up to ${Math.round(MAX_GLB_FILE_BYTES / (1024 * 1024))} MB`}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => handleTranslate(titleFa, 'en', setTitleEn)}
                  className="text-[9px] text-[#C4A47C] hover:underline cursor-pointer"
                >
                  {isFa ? '✨ ترجمه به انگلیسی' : '✨ Translate to EN'}
                </button>
                <label className="text-[11px] text-[#8A8177]">{isFa ? 'عنوان فارسی' : 'Title (Farsi)'}</label>
              </div>
              <input
                type="text"
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                required
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => handleTranslate(titleEn, 'fa', setTitleFa)}
                  className="text-[9px] text-[#C4A47C] hover:underline cursor-pointer"
                >
                  {isFa ? '✨ ترجمه به فارسی' : '✨ Translate to FA'}
                </button>
                <label className="text-[11px] text-[#D6CEC1] font-bold flex items-center gap-1">
                  <span>{isFa ? 'عنوان انگلیسی اثر:' : 'Artwork Title (English):'}</span>
                  <span className="text-[#9E3333]">*</span>
                </label>
              </div>
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                required
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE]"
              />
            </div>
          </div>

          {/* Descriptions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-[#8A8177] block">{isFa ? 'توضیحات فارسی' : 'Description (Farsi)'}</label>
              <textarea
                value={descFa}
                onChange={(e) => setDescFa(e.target.value)}
                rows={2}
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#8A8177] block">{isFa ? 'توضیحات انگلیسی' : 'Description (English)'}</label>
              <textarea
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                rows={2}
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] resize-none"
              />
            </div>
          </div>

          {/* Category & Material */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-[#C4A47C] font-bold block flex items-center justify-between">
                <span>{isFa ? 'دسته‌بندی اصلی (قابل تغییر)' : 'Main Category (Editable)'}</span>
                <span className="text-[9px] text-[#8A8177] font-mono">({isFa ? 'تغییر نوع اثر' : 'Change Type'})</span>
              </label>
              <select
                value={categorySlug}
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  setCategorySlug(nextSlug);
                  const nextMaterials = getMaterialsForCategory(nextSlug, categories);
                  if (!nextMaterials.some((m) => m.value === material)) {
                    setMaterial(nextMaterials[0]?.value || 'carpet');
                  }
                }}
                className="w-full bg-[#141210] border border-[#9C7A54]/35 rounded-xl px-3 py-2 text-xs text-[#F7F4EE] font-bold focus:border-[#C4A47C] focus:outline-none"
              >
                {categories
                  .filter((c) => c.isActive || c.slug === categorySlug)
                  .map((cat) => {
                    const initialBase = resolveBaseType(initialCategorySlug, categories);
                    const targetBase = resolveBaseType(cat.slug, categories);
                    const lockedAcrossSculpture =
                      isImageLocked && (initialBase === 'sculpture') !== (targetBase === 'sculpture');
                    const isAllowed =
                      !lockedAcrossSculpture &&
                      (user?.role === 'admin' ||
                        cat.slug === initialCategorySlug ||
                        allowedCategories.includes(cat.slug));
                    return (
                      <option key={cat.slug} value={cat.slug} disabled={!isAllowed}>
                        {isFa ? cat.nameFa : cat.nameEn}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[#8A8177] block">{isFa ? 'جنس / متریال' : 'Material'}</label>
              <select
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] font-bold focus:border-[#C4A47C] focus:outline-none"
              >
                {availableMaterials.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isFa ? m.labelFa : m.labelEn}
                  </option>
                ))}
                {!availableMaterials.some((m) => m.value === material) && material && (
                  <option value={material}>{material}</option>
                )}
              </select>
            </div>
          </div>

          {/* Dimensions, Color & Tags */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-[#8A8177] block">{isFa ? 'عرض (سانتی‌متر)' : 'Width (cm)'}</label>
                <input
                  type="number"
                  value={width}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] font-bold focus:outline-none focus:border-[#C4A47C]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#8A8177] block">{isFa ? 'طول (سانتی‌متر)' : 'Height (cm)'}</label>
                <input
                  type="number"
                  value={height}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] font-bold focus:outline-none focus:border-[#C4A47C]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#8A8177] block">{isFa ? 'رنگ شاخص' : 'Primary Color'}</label>
                <div className="flex items-center justify-between gap-2 bg-[#141210] border border-[#2E2924] rounded-xl px-2.5 py-1.5 min-h-[34px]">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="text-[10px] font-mono text-[#D6CEC1] uppercase">{color}</span>
                  </div>
                  {imageUrl && (
                    <button
                      type="button"
                      disabled={analyzingColors}
                      onClick={handleAnalyzeExistingImageColors}
                      title={isFa ? 'استخراج ۲ رنگ غالب از تصویر' : 'Auto-extract 2 dominant colors'}
                      className="text-[10px] font-bold text-[#C4A47C] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {analyzingColors ? '...' : isFa ? 'تشخیص خودکار' : 'Auto'}
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#8A8177] block">{isFa ? 'هشتگ‌ها (با ویرگول)' : 'Tags (comma separated)'}</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  className="w-full bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE]"
                />
              </div>
            </div>
            <div className="rounded-xl border border-[#2E2924] bg-[#141210]/70 p-3">
              <CuratedHashtagGroupsPicker
                isFa={isFa}
                compact
                theme="dark"
                groups={curatedGroups}
                detectedColors={detectedColors}
                selectedTags={tagsInput
                  .split(/[,،]+/)
                  .map((t) => t.trim().replace(/^#/, ''))
                  .filter(Boolean)}
                onToggleTag={(tagVal) => {
                  const currentList = tagsInput
                    .split(/[,،]+/)
                    .map((t) => t.trim().replace(/^#/, ''))
                    .filter(Boolean);
                  const active = currentList.some((t) => t.toLowerCase() === tagVal.toLowerCase());
                  const next = active
                    ? currentList.filter((t) => t.toLowerCase() !== tagVal.toLowerCase())
                    : [...currentList, tagVal];
                  setTagsInput(next.join(', '));
                }}
              />
            </div>
            {imageAspect && (
              <div className="flex items-center justify-between p-2 rounded-xl bg-[#9C7A54]/15 border border-[#9C7A54]/30 text-[11px] text-[#C4A47C]">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C4A47C]" />
                  <span>
                    {isFa 
                      ? `نسبت ابعاد عکس: ۱ به ${(1 / imageAspect).toFixed(2)} (همگام با تصویر)`
                      : `Image Aspect Ratio: 1 : ${(1 / imageAspect).toFixed(2)}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const wNum = parseFloat(width) || 150;
                    setHeight(Math.round(wNum / imageAspect).toString());
                  }}
                  className="px-2 py-0.5 rounded bg-[#9C7A54]/25 hover:bg-[#9C7A54]/40 text-[#F7F4EE] text-[10px] font-bold transition-all cursor-pointer"
                >
                  {isFa ? 'تطبیق ابعاد' : 'Sync Ratio'}
                </button>
              </div>
            )}
          </div>

          {/* Per-product Ordering Unit & Max Qty Override */}
          <div className="rounded-xl border border-[#2E2924] bg-[#141210]/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#F7F4EE]">
                {isFa ? 'واحد شمارش و سقف انتخاب اختصاصی این اثر (اختیاری)' : 'Artwork Ordering Unit & Max Quantity Override (Optional)'}
              </span>
              <span className="text-[10px] text-[#8A8177] tabular-nums">
                {isFa
                  ? `پیش‌فرض دسته: ${catRules.unitLabelFa} · ${catRules.maxOrderQty != null ? `حداکثر ${catRules.maxOrderQty}` : 'نامحدود'}`
                  : `Effective: ${catRules.unitLabelEn} · ${catRules.maxOrderQty ?? 'Unlimited'}`}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10px] text-[#8A8177]">{isFa ? 'واحد فارسی (مثلاً عدد، تابلو، قاب)' : 'Unit (Persian)'}</span>
                <input
                  type="text"
                  value={unitLabelFa}
                  onChange={e => setUnitLabelFa(e.target.value)}
                  placeholder={catRules.unitLabelFa}
                  className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-[#8A8177]">{isFa ? 'واحد انگلیسی (مثلاً Piece)' : 'Unit (English)'}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={unitLabelEn}
                  onChange={e => setUnitLabelEn(e.target.value)}
                  placeholder={catRules.unitLabelEn}
                  className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-[#8A8177]">{isFa ? 'سقف انتخاب در هر سبد (خالی = پیش‌فرض)' : 'Max Order Qty (empty = inherit)'}</span>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={maxOrderQty}
                  onChange={e => setMaxOrderQty(e.target.value)}
                  placeholder={catRules.maxOrderQty != null ? String(catRules.maxOrderQty) : (isFa ? 'پیش‌فرض دسته' : 'Category default')}
                  className="w-full bg-[#181614] border border-[#2E2924] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] tabular-nums"
                />
              </label>
            </div>
          </div>

          {supportsSizeVariants && (
            <div className="rounded-xl border border-[#9C7A54]/30 bg-[#141210]/80 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#C4A47C]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {isFa
                      ? 'سایزها و قیمت‌های متنوع اثر (اختیاری)'
                      : 'Artwork Size & Price Variants (Optional)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSizeVariants((prev) => [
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
                  className="px-2.5 py-1.5 rounded-lg bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] text-[11px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isFa ? 'افزودن سایز و قیمت جدید' : 'Add Size Variant'}</span>
                </button>
              </div>

              {sizeVariants.length === 0 ? (
                <p className="text-[11px] text-[#8A8177]">
                  {isFa
                    ? 'در صورت نیاز، اندازه‌های مختلف اثر و قیمت هرکدام را اضافه کنید.'
                    : 'Add multiple sizes with distinct dimensions and prices for this artwork.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {sizeVariants.map((variant, idx) => (
                    <div
                      key={variant.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[#2E2924] bg-[#181614] p-2.5"
                    >
                      <label className="sm:col-span-4 space-y-1 block">
                        <span className="text-[10px] text-[#8A8177]">{isFa ? 'نام اندازه (مثلاً ۵۰ × ۷۰ سانتی‌متر)' : 'Size Label'}</span>
                        <input
                          type="text"
                          value={variant.label}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                            )
                          }
                          placeholder={isFa ? 'مثلاً ۵۰ × ۷۰ سانتی‌متر' : 'e.g. 50 × 70 cm'}
                          className="w-full bg-[#141210] border border-[#2E2924] rounded-lg px-2.5 py-1.5 text-xs text-[#F7F4EE]"
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1 block">
                        <span className="text-[10px] text-[#8A8177]">{isFa ? 'عرض (cm)' : 'W (cm)'}</span>
                        <input
                          type="number"
                          min="1"
                          value={variant.widthCm || ''}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, widthCm: Number(e.target.value) || 0 } : row
                              )
                            )
                          }
                          className="w-full bg-[#141210] border border-[#2E2924] rounded-lg px-2 py-1.5 text-xs text-[#F7F4EE] tabular-nums"
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1 block">
                        <span className="text-[10px] text-[#8A8177]">{isFa ? 'طول (cm)' : 'H (cm)'}</span>
                        <input
                          type="number"
                          min="1"
                          value={variant.heightCm || ''}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, heightCm: Number(e.target.value) || 0 } : row
                              )
                            )
                          }
                          className="w-full bg-[#141210] border border-[#2E2924] rounded-lg px-2 py-1.5 text-xs text-[#F7F4EE] tabular-nums"
                        />
                      </label>
                      <label className="sm:col-span-3 space-y-1 block">
                        <span className="text-[10px] text-[#8A8177]">{isFa ? 'قیمت (تومان)' : 'Price'}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatPriceInput(variant.price ? String(variant.price) : '')}
                          onChange={(e) => {
                            const digits = priceDigits(e.target.value);
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, price: digits ? Number(digits) : 0 } : row
                              )
                            );
                          }}
                          className="w-full bg-[#141210] border border-[#2E2924] rounded-lg px-2.5 py-1.5 text-xs text-[#F7F4EE] tabular-nums"
                        />
                      </label>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                          title={isFa ? 'حذف سایز' : 'Remove size'}
                          className="p-2 rounded-lg bg-[#9E3333]/20 text-[#FAEAEA] hover:bg-[#9E3333]/35 cursor-pointer"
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

          <div className="flex items-center justify-between pt-4 border-t border-[#2E2924]">
            {onDelete ? (
              <button
                type="button"
                onClick={handleDeleteProductClick}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-[#9E3333]/20 text-[#FAEAEA] hover:bg-[#9E3333]/35 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? (isFa ? 'در حال حذف...' : 'Deleting...') : (isFa ? 'حذف اثر' : 'Delete Artwork')}
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#221F1C] hover:bg-[#2B2623] text-[#D6CEC1] text-xs font-bold transition-all cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImage || uploadingGlb}
                className="px-5 py-2 rounded-xl bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <div className="w-3 h-3 border-2 border-[#F7F4EE] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {isFa ? 'ذخیره تغییرات' : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {showConfirmDelete && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={product.titleFa || product.titleEn || product.id}
          isDeleting={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setShowConfirmDelete(false);
          }}
        />
      )}
    </div>
  );
}

export default EditProductModal;
