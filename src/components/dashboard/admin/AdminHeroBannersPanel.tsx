import React, { useEffect, useRef, useState } from 'react';
import { Check, Edit, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { CategoryDefinition, HeroSlide, HeroSlideTargetType } from '../../../types/database';
import { buildHeroGradientOverlay, resolveHeroSlideImage } from '../../../utils/heroSlides';
import { uploadImageWithDetails } from '../../../utils/storageUploader';
import { requestAppConfirm } from '../../common/Toast';

interface AdminHeroBannersPanelProps {
  isFa: boolean;
  categories: CategoryDefinition[];
  heroSlides: HeroSlide[];
  createHeroSlide: (payload: Omit<HeroSlide, 'id' | 'createdAt' | 'updatedAt'>) => Promise<unknown>;
  updateHeroSlide: (id: string, payload: Partial<HeroSlide>) => Promise<unknown>;
  deleteHeroSlide: (id: string) => Promise<unknown>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AdminHeroBannersPanel({
  isFa,
  categories,
  heroSlides,
  createHeroSlide,
  updateHeroSlide,
  deleteHeroSlide,
  onNotify,
}: AdminHeroBannersPanelProps) {
  const [bannerEditorMode, setBannerEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerLabel, setBannerLabel] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerDescription, setBannerDescription] = useState('');
  const [bannerShowCta, setBannerShowCta] = useState(true);
  const [bannerActionLabel, setBannerActionLabel] = useState('مشاهده');
  const [bannerTargetType, setBannerTargetType] = useState<HeroSlideTargetType>('category');
  const [bannerTargetValue, setBannerTargetValue] = useState('categories');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerSelectedFile, setBannerSelectedFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [bannerOverlayEnabled, setBannerOverlayEnabled] = useState(true);
  const [bannerOverlayColor, setBannerOverlayColor] = useState('#1C1B18');
  const [bannerSortOrder, setBannerSortOrder] = useState<number>(1);
  const [bannerIsActive, setBannerIsActive] = useState(true);
  const [bannerSaving, setBannerSaving] = useState(false);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
    };
  }, [bannerPreviewUrl]);

  const openCreateBannerForm = () => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(null);
    setBannerLabel('');
    setBannerTitle('');
    setBannerDescription('');
    setBannerShowCta(true);
    setBannerActionLabel('مشاهده');
    setBannerTargetType('url');
    setBannerTargetValue('/#artworks');
    setBannerImageUrl('');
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
    setBannerShowCta(slide.showCta !== false);
    setBannerActionLabel(slide.actionLabel || 'مشاهده');
    setBannerTargetType(slide.targetType || 'category');
    setBannerTargetValue(slide.targetValue || 'categories');
    setBannerImageUrl(resolveHeroSlideImage(slide.imageUrl));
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
      onNotify(isFa ? 'عنوان بنر نمی‌تواند خالی باشد.' : 'Banner title is required.', true);
      return;
    }

    if (bannerShowCta && bannerTargetType === 'url') {
      const linkVal = bannerTargetValue.trim();
      if (!linkVal || /^(javascript|data|blob|vbscript):/i.test(linkVal)) {
        onNotify(
          isFa
            ? 'لطفاً لینک مقصد معتبری (مثلاً /dotgallery/artists، /#artworks یا https://...) وارد کنید.'
            : 'Please enter a valid target URL or path.',
          true
        );
        return;
      }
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

      if (!finalImage || finalImage.startsWith('data:') || finalImage.startsWith('blob:') || finalImage.startsWith('preset:')) {
        onNotify(
          isFa ? 'لطفاً تصویر بنر را آپلود کنید یا آدرس تصویر معتبر وارد نمایید.' : 'Please upload or provide a banner image URL.',
          true
        );
        return;
      }

      const payload = {
        label: bannerLabel.trim(),
        title: bannerTitle.trim(),
        description: bannerDescription.trim(),
        showCta: bannerShowCta,
        actionLabel: bannerShowCta ? bannerActionLabel.trim() || 'مشاهده' : '',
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
        onNotify(isFa ? 'اسلاید جدید بنر با موفقیت ثبت شد.' : 'Hero slide created.');
      } else if (bannerEditorMode === 'edit' && editingBannerId) {
        await updateHeroSlide(editingBannerId, payload);
        onNotify(isFa ? 'اسلاید بنر بروزرسانی شد.' : 'Hero slide updated.');
      }

      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
      setBannerSelectedFile(null);
      setBannerPreviewUrl(null);
      setBannerEditorMode('closed');
      setEditingBannerId(null);
    } catch (err: any) {
      onNotify(err?.message || (isFa ? 'خطا در ذخیره اسلاید بنر' : 'Failed to save hero slide'), true);
    } finally {
      setBannerSaving(false);
    }
  };

  return (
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
              {(bannerPreviewUrl || resolveHeroSlideImage(bannerImageUrl)) && (
                <img
                  src={bannerPreviewUrl || resolveHeroSlideImage(bannerImageUrl)}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              {bannerOverlayEnabled && (
                <div
                  className="absolute inset-0"
                  style={{ background: buildHeroGradientOverlay(bannerOverlayColor) }}
                />
              )}
              <div className="relative flex min-h-[210px] flex-col justify-center px-6 py-6 text-white">
                <div className="max-w-lg space-y-2">
                  <div className="text-xl font-black leading-snug">
                    {bannerTitle || (isFa ? 'عنوان پیش‌نمایش بنر' : 'Banner Title Preview')}
                  </div>
                  {bannerDescription && (
                    <p className="text-xs text-white/85 leading-relaxed">{bannerDescription}</p>
                  )}
                  {bannerShowCta && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold text-[#1C1B18]">
                      {bannerActionLabel || 'مشاهده'}
                    </span>
                  )}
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

            <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={bannerShowCta}
                    onChange={(e) => setBannerShowCta(e.target.checked)}
                    className="h-4 w-4 accent-[#2B2623]"
                  />
                  <span className="text-xs font-black text-[#1C1B18]">
                    {isFa ? 'نمایش دکمه «مشاهده» روی این بنر' : 'Show CTA Action Button on Banner'}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#6E675F]">
                    <span>{isFa ? 'ترتیب:' : 'Order:'}</span>
                    <input
                      type="number"
                      value={bannerSortOrder}
                      onChange={(e) => setBannerSortOrder(Number(e.target.value))}
                      className="w-16 min-h-9 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 text-xs text-[#1C1B18] tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-2 min-h-9 px-3 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bannerIsActive}
                      onChange={(e) => setBannerIsActive(e.target.checked)}
                    />
                    <span className="text-xs font-bold text-[#1C1B18]">{isFa ? 'فعال' : 'Active'}</span>
                  </label>
                </div>
              </div>

              {bannerShowCta && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#E2DBD0]/70">
                  <label className="space-y-1 block">
                    <span className="text-xs font-bold text-[#6E675F]">
                      {isFa ? 'متن دکمه *' : 'Button Label *'}
                    </span>
                    <input
                      type="text"
                      required={bannerShowCta}
                      value={bannerActionLabel}
                      onChange={(e) => setBannerActionLabel(e.target.value)}
                      placeholder={isFa ? 'مشاهده' : 'Explore'}
                      className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs text-[#1C1B18]"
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
                        else if (!bannerTargetValue || !bannerTargetValue.startsWith('/')) setBannerTargetValue('/#artworks');
                      }}
                      className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs font-bold text-[#1C1B18]"
                    >
                      <option value="url">{isFa ? 'لینک یا مسیر دلخواه' : 'Custom URL / Path'}</option>
                      <option value="category">{isFa ? 'دسته‌بندی / بخش گالری' : 'Category / Catalog'}</option>
                      <option value="premade-decor">{isFa ? 'نمایش آثار در دکور آماده' : 'Artwork in a Room'}</option>
                      <option value="studio">{isFa ? 'آتلیه انتخاب نهایی 3D / AR' : '3D / AR Studio'}</option>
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
                        className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs font-bold text-[#1C1B18]"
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
                    <div className="space-y-1.5">
                      <label className="space-y-1 block">
                        <span className="text-xs font-bold text-[#6E675F]">
                          {isFa ? 'لینک انتقال دکمه مشاهده *' : 'Target Link / Path *'}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required={bannerShowCta && bannerTargetType === 'url'}
                          disabled={bannerTargetType === 'studio' || bannerTargetType === 'premade-decor'}
                          value={bannerTargetValue}
                          onChange={(e) => setBannerTargetValue(e.target.value)}
                          placeholder="/dotgallery/artists یا /#artworks یا https://..."
                          className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs text-[#1C1B18] disabled:opacity-60"
                        />
                      </label>
                      {bannerTargetType === 'url' && (
                        <div className="flex flex-wrap gap-1">
                          {[
                            { label: isFa ? 'آثار هنری' : 'Artworks', val: '/#artworks' },
                            { label: isFa ? 'مجسمه‌ها' : '3D Sculptures', val: '/#sculptures-ar' },
                            { label: isFa ? 'هنرمندان' : 'Artists', val: '/dotgallery/artists' },
                            { label: isFa ? 'مجله' : 'Journal', val: '/blog' },
                            { label: isFa ? 'درباره ما' : 'About', val: '/about' },
                          ].map((preset) => (
                            <button
                              key={preset.val}
                              type="button"
                              onClick={() => setBannerTargetValue(preset.val)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                                bannerTargetValue === preset.val
                                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                  : 'bg-[#FAF8F4] text-[#6E675F] border-[#E2DBD0] hover:text-[#1C1B18]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Gradient & Image Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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

              <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#1C1B18]">
                    {isFa ? 'تصویر پس‌زمینه بنر (آپلود یا آدرس تصویر)' : 'Banner Image (Upload or URL)'}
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
                    placeholder="https://..."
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
                    {resolveHeroSlideImage(slide.imageUrl) && (
                      <img
                        src={resolveHeroSlideImage(slide.imageUrl)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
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
                      {slide.showCta !== false ? (
                        <>
                          <span>
                            {isFa ? 'دکمه:' : 'CTA:'} <strong>{slide.actionLabel || 'مشاهده'}</strong>
                          </span>
                          <span>
                            {isFa ? 'مقصد:' : 'Target:'} <span className="font-mono">{slide.targetType}:{slide.targetValue}</span>
                          </span>
                        </>
                      ) : (
                        <span className="text-[#8A8177]">
                          {isFa ? 'بدون دکمه مشاهده' : 'CTA hidden'}
                        </span>
                      )}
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
                        onNotify(
                          isFa
                            ? `اسلاید «${slide.title}» ${slide.isActive ? 'غیرفعال' : 'فعال'} شد.`
                            : `Slide ${slide.isActive ? 'hidden' : 'activated'}.`
                        );
                      } catch (err: any) {
                        onNotify(err?.message || 'Error updating slide', true);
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
                        onNotify(isFa ? 'اسلاید بنر حذف شد.' : 'Hero slide deleted.');
                      } catch (err: any) {
                        onNotify(err?.message || 'Error deleting slide', true);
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
  );
}
