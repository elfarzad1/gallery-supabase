import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Mail,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import type { LegalPageKind } from '../LegalPage';
import type {
  AboutCapabilityCard,
  LegalSection,
  SiteSettings,
} from '../../types/database';
import { uploadImageWithDetails } from '../../utils/storageUploader';
import {
  DEFAULT_SITE_SETTINGS,
  mergeSiteSettings,
  resolveSiteLogo,
  sanitizeSafeAssetUrl,
  sanitizeSiteSettings,
} from '../../utils/siteSettings';
import {
  INPUT_LIMITS,
  sanitizeEmailInput,
  sanitizeTextInput,
} from '../../utils/inputSanitizer';
import { requestAppConfirm } from '../common/Toast';
import dotVisionXLogo from '../../assets/images/dotvisionx_logo_1795531797318.jpg';

interface AdminSiteSettingsPanelProps {
  isFa: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
  onPreviewPage?: (path: string) => void;
}

type CmsSectionTab = 'brand' | 'about' | 'contact' | 'legal';

const MAX_LEGAL_SECTIONS = 20;

export default function AdminSiteSettingsPanel({
  isFa,
  onNotify,
  onPreviewPage,
}: AdminSiteSettingsPanelProps) {
  const { siteSettings, updateSiteSettings, resetSiteSettings } = useAuth();

  const [draft, setDraft] = useState<SiteSettings>(() => mergeSiteSettings(siteSettings));
  const [isDirty, setIsDirty] = useState(false);
  const [activeTab, setActiveTab] = useState<CmsSectionTab>('brand');
  const [legalKind, setLegalKind] = useState<LegalPageKind>('terms');
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [logoUrlInput, setLogoUrlInput] = useState<string>(siteSettings.brand.logoUrl || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isDirty) {
      const merged = mergeSiteSettings(siteSettings);
      setDraft(merged);
      setLogoUrlInput(merged.brand.logoUrl || '');
    }
  }, [siteSettings, isDirty]);

  const markDraft = (updater: (prev: SiteSettings) => SiteSettings) => {
    setDraft((prev) => updater(prev));
    setIsDirty(true);
    setFormError(null);
    setFormSuccess(null);
  };

  const handlePreview = (path: string) => {
    if (onPreviewPage) {
      onPreviewPage(path);
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({ npvNavigation: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      const msg = isFa
        ? 'فرمت لوگو باید PNG، JPG یا WebP باشد.'
        : 'Logo file must be PNG, JPG, or WebP.';
      setFormError(msg);
      onNotify(msg, true);
      return;
    }

    setLogoUploading(true);
    setLogoUploadProgress(0);
    setFormError(null);
    try {
      const uploaded = await uploadImageWithDetails(file, file.name, {
        purpose: 'profile-asset',
        category: 'catalog',
        maxDimension: 1024,
        quality: 0.92,
        onProgress: (pct) => setLogoUploadProgress(pct),
      });
      const safeUrl = sanitizeSafeAssetUrl(uploaded.url);
      if (!safeUrl) {
        throw new Error(isFa ? 'آدرس فایل آپلودشده معتبر نبود.' : 'Uploaded asset URL is invalid.');
      }
      setLogoUrlInput(safeUrl);
      markDraft((prev) => ({
        ...prev,
        brand: { ...prev.brand, logoUrl: safeUrl },
      }));
      onNotify(
        isFa
          ? 'تصویر لوگو آپلود شد. برای اعمال عمومی دکمه ذخیره را بزنید.'
          : 'Logo uploaded. Click Save & Publish to apply sitewide.'
      );
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'آپلود تصویر لوگو ناموفق بود.' : 'Logo upload failed.');
      setFormError(msg);
      onNotify(msg, true);
    } finally {
      setLogoUploading(false);
    }
  };

  const handleLogoUrlInputChange = (raw: string) => {
    const cleaned = raw.replace(/[\u0000-\u001F\u007F<>`"'\\]/g, '').slice(0, 1500);
    setLogoUrlInput(cleaned);
    const trimmed = cleaned.trim();
    if (!trimmed) {
      markDraft((prev) => ({ ...prev, brand: { ...prev.brand, logoUrl: '' } }));
      return;
    }
    const safeUrl = sanitizeSafeAssetUrl(trimmed);
    if (safeUrl) {
      markDraft((prev) => ({ ...prev, brand: { ...prev.brand, logoUrl: safeUrl } }));
    } else {
      setIsDirty(true);
      setFormSuccess(null);
    }
  };

  const hasInvalidLogoInput = Boolean(logoUrlInput.trim() && !sanitizeSafeAssetUrl(logoUrlInput));

  const handleSaveAll = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (hasInvalidLogoInput) {
      const msg = isFa
        ? 'آدرس لوگو نامعتبر است. فقط تصویر آپلودشده (/media/...) یا لینک امن https:// مجاز است.'
        : 'Invalid logo URL. Only uploaded media or HTTPS URLs are allowed.';
      setFormError(msg);
      onNotify(msg, true);
      return;
    }

    const emailTrimmed = draft.contact.email.trim();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      const msg = isFa ? 'فرمت ایمیل تماس با ما صحیح نیست.' : 'Contact email format is invalid.';
      setFormError(msg);
      onNotify(msg, true);
      return;
    }

    // Normalize legal paragraphs (strip trailing blank entries) before saving
    const normalizedDraft: SiteSettings = {
      ...draft,
      brand: {
        ...draft.brand,
        logoUrl: logoUrlInput.trim() ? sanitizeSafeAssetUrl(logoUrlInput) : '',
      },
      legal: {
        terms: {
          ...draft.legal.terms,
          sections: draft.legal.terms.sections.map((sec) => ({
            ...sec,
            paragraphsFa: sec.paragraphsFa.map((p) => p.trim()).filter(Boolean),
            paragraphsEn: sec.paragraphsEn.map((p) => p.trim()).filter(Boolean),
          })),
        },
        privacy: {
          ...draft.legal.privacy,
          sections: draft.legal.privacy.sections.map((sec) => ({
            ...sec,
            paragraphsFa: sec.paragraphsFa.map((p) => p.trim()).filter(Boolean),
            paragraphsEn: sec.paragraphsEn.map((p) => p.trim()).filter(Boolean),
          })),
        },
        'return-policy': {
          ...draft.legal['return-policy'],
          sections: draft.legal['return-policy'].sections.map((sec) => ({
            ...sec,
            paragraphsFa: sec.paragraphsFa.map((p) => p.trim()).filter(Boolean),
            paragraphsEn: sec.paragraphsEn.map((p) => p.trim()).filter(Boolean),
          })),
        },
      },
    };

    setIsSaving(true);
    try {
      const saved = await updateSiteSettings(sanitizeSiteSettings(normalizedDraft));
      setDraft(saved);
      setLogoUrlInput(saved.brand.logoUrl || '');
      setIsDirty(false);
      const okMsg = isFa
        ? 'لوگو، برندینگ و محتوای صفحات سایت با موفقیت ذخیره و منتشر شد.'
        : 'Site logo, branding, and page contents published successfully.';
      setFormSuccess(okMsg);
      onNotify(okMsg);
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'ذخیره تنظیمات سایت ناموفق بود.' : 'Failed saving settings.');
      setFormError(msg);
      onNotify(msg, true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'بازگردانی محتوای سایت به پیش‌فرض' : 'Reset Site Content to Defaults',
      message: isFa
        ? 'آیا مطمئن هستید که می‌خواهید لوگو، متن درباره ما، تماس با ما و تمامی قوانین را به نسخه پیش‌فرض گالری برگردانید؟'
        : 'Reset custom logo, About, Contact, and Legal pages back to default dotVisionX copy?',
      confirmLabel: isFa ? 'بله، بازگردانی شود' : 'Yes, Reset',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;

    setIsResetting(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const restored = await resetSiteSettings();
      setDraft(restored);
      setLogoUrlInput(restored.brand.logoUrl || '');
      setIsDirty(false);
      const msg = isFa
        ? 'تمامی بخش‌های سایت و لوگو به تنظیمات پیش‌فرض بازگردانده شد.'
        : 'Site logo and content restored to defaults.';
      setFormSuccess(msg);
      onNotify(msg);
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'بازگردانی تنظیمات ناموفق بود.' : 'Reset failed.');
      setFormError(msg);
      onNotify(msg, true);
    } finally {
      setIsResetting(false);
    }
  };

  const updateCapability = (index: number, patch: Partial<AboutCapabilityCard>) => {
    markDraft((prev) => ({
      ...prev,
      about: {
        ...prev.about,
        capabilities: prev.about.capabilities.map((card, i) =>
          i === index ? { ...card, ...patch } : card
        ),
      },
    }));
  };

  const activeLegal = draft.legal[legalKind];

  const updateLegalField = <K extends keyof typeof activeLegal>(
    field: K,
    value: (typeof activeLegal)[K]
  ) => {
    markDraft((prev) => ({
      ...prev,
      legal: {
        ...prev.legal,
        [legalKind]: {
          ...prev.legal[legalKind],
          [field]: value,
        },
      },
    }));
  };

  const updateLegalSection = (index: number, patch: Partial<LegalSection>) => {
    markDraft((prev) => ({
      ...prev,
      legal: {
        ...prev.legal,
        [legalKind]: {
          ...prev.legal[legalKind],
          sections: prev.legal[legalKind].sections.map((sec, i) =>
            i === index ? { ...sec, ...patch } : sec
          ),
        },
      },
    }));
  };

  const addLegalSection = () => {
    if (activeLegal.sections.length >= MAX_LEGAL_SECTIONS) return;
    const num = activeLegal.sections.length + 1;
    markDraft((prev) => ({
      ...prev,
      legal: {
        ...prev.legal,
        [legalKind]: {
          ...prev.legal[legalKind],
          sections: [
            ...prev.legal[legalKind].sections,
            {
              titleFa: `${num.toLocaleString('fa-IR')}. بند جدید`,
              titleEn: `${num}. New Section`,
              paragraphsFa: ['متن بند جدید را در این کادر بنویسید.'],
              paragraphsEn: ['Enter section text here.'],
            },
          ],
        },
      },
    }));
  };

  const removeLegalSection = (index: number) => {
    if (activeLegal.sections.length <= 1) return;
    markDraft((prev) => ({
      ...prev,
      legal: {
        ...prev.legal,
        [legalKind]: {
          ...prev.legal[legalKind],
          sections: prev.legal[legalKind].sections.filter((_, i) => i !== index),
        },
      },
    }));
  };

  const moveLegalSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeLegal.sections.length) return;
    markDraft((prev) => {
      const next = [...prev.legal[legalKind].sections];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return {
        ...prev,
        legal: {
          ...prev.legal,
          [legalKind]: {
            ...prev.legal[legalKind],
            sections: next,
          },
        },
      };
    });
  };

  const activePreviewLogo = resolveSiteLogo(draft, dotVisionXLogo);
  const inputClass =
    'w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#1C1B18] focus:bg-white';
  const textareaClass =
    'w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5 text-xs leading-6 text-[#1C1B18] focus:bg-white resize-y';

  return (
    <form onSubmit={handleSaveAll} className="space-y-5">
      {/* Header & Section Tabs */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2DBD0]">
          <div>
            <h3 className="text-sm font-black text-[#1C1B18]">
              {isFa
                ? 'مدیریت لوگو، هویت برند و محتوای صفحات سایت'
                : 'Site Branding, Logo & Static Pages CMS'}
            </h3>
            <p className="text-xs text-[#6E675F] mt-1">
              {isFa
                ? 'لوگوی گالری، درباره ما، اطلاعات تماس و متن قوانین را بدون تغییر کد اصلی ویرایش و منتشر کنید.'
                : 'Edit global site logo, About Us, Contact Desk, and Legal pages without touching source code.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isSaving || isResetting}
              onClick={handleResetDefaults}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs font-bold text-[#6E675F] hover:border-[#9E3333]/40 hover:text-[#9E3333] cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازگردانی پیش‌فرض' : 'Reset Defaults'}</span>
            </button>
            <button
              type="submit"
              disabled={isSaving || isResetting || logoUploading}
              className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] px-5 py-2 text-xs font-bold text-[#F7F4EE] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving
                  ? isFa
                    ? 'در حال انتشار...'
                    : 'Publishing...'
                  : isFa
                  ? 'ذخیره و انتشار تغییرات'
                  : 'Save & Publish'}
              </span>
            </button>
          </div>
        </div>

        {/* Section Switcher */}
        <nav
          aria-label={isFa ? 'بخش‌های ویرایش محتوای سایت' : 'Site CMS Sections'}
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'brand', fa: 'لوگو و هویت برند', en: 'Logo & Brand', icon: Palette },
              { id: 'about', fa: 'صفحه درباره ما', en: 'About Page', icon: Sparkles },
              { id: 'contact', fa: 'صفحه تماس با ما', en: 'Contact Page', icon: Mail },
              { id: 'legal', fa: 'قوانین، حریم خصوصی و مرجوعی', en: 'Legal Pages', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-[#2B2623] bg-[#2B2623] text-white'
                    : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:border-[#9C7A54] hover:text-[#1C1B18]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{isFa ? tab.fa : tab.en}</span>
              </button>
            );
          })}
        </nav>

        {isDirty && !formSuccess && (
          <div className="rounded-xl border border-[#9C7A54]/35 bg-[#FAF5EC] px-3.5 py-2.5 text-xs text-[#7D5F3E] flex items-center justify-between gap-2">
            <span>
              {isFa
                ? 'تغییراتی در پیش‌نویس ایجاد کرده‌اید که هنوز منتشر نشده است.'
                : 'You have unpublished draft edits.'}
            </span>
            <button
              type="submit"
              disabled={isSaving}
              className="font-black underline underline-offset-4 hover:text-[#1C1B18] cursor-pointer"
            >
              {isFa ? 'انتشار فوری' : 'Publish now'}
            </button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] p-3 text-xs text-[#9E3333] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div
            role="status"
            className="rounded-xl border border-[#2F684E]/30 bg-[#E8F2EC] p-3 text-xs text-[#2F684E] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: BRAND IDENTITY & GLOBAL SITE LOGO                          */}
      {/* ================================================================= */}
      {activeTab === 'brand' && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
            <div>
              <h4 className="text-sm font-black text-[#1C1B18]">
                {isFa ? 'لوگوی اصلی گالری و عنوان نمایشی هدر' : 'Primary Gallery Logo & Header Wordmark'}
              </h4>
              <p className="text-xs text-[#6E675F] mt-0.5">
                {isFa
                  ? 'لوگو در هدر گالری، آیکون مرورگر، صفحه ورود، درباره ما، تماس و صفحات قوانین به‌روزرسانی می‌شود.'
                  : 'Updates across gallery headers, browser favicon, auth modal, About, Contact, and Legal pages.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handlePreview('/')}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'مشاهده صفحه نخست' : 'Preview Home'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Logo Upload & Preview Box */}
            <div className="lg:col-span-5 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-2xl border border-[#D6CEC1] bg-white overflow-hidden flex items-center justify-center shrink-0">
                  <img
                    src={activePreviewLogo}
                    alt={isFa ? 'پیش‌نمایش لوگوی گالری' : 'Gallery Logo Preview'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-black text-[#1C1B18]">
                    {draft.brand.logoUrl
                      ? isFa
                        ? 'لوگوی اختصاصی فعال است'
                        : 'Custom Logo Active'
                      : isFa
                      ? 'در حال استفاده از لوگوی پیش‌فرض'
                      : 'Using Built-in Default Logo'}
                  </p>
                  <p className="text-[11px] leading-5 text-[#6E675F]">
                    {isFa
                      ? 'پیشنهاد: تصویر مربعی با فرمت PNG، JPG یا WebP (حداکثر ۱۰۲۴ پیکسل).'
                      : 'Recommended: Square PNG, JPG, or WebP up to 1024px.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] px-4 py-2 text-xs font-bold text-white cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {logoUploading
                      ? isFa
                        ? `در حال آپلود... ${logoUploadProgress}%`
                        : `Uploading... ${logoUploadProgress}%`
                      : isFa
                      ? 'آپلود تصویر لوگوی جدید'
                      : 'Upload New Logo'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={logoUploading}
                    onChange={handleLogoFileChange}
                    className="sr-only"
                  />
                </label>

                {draft.brand.logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrlInput('');
                      markDraft((prev) => ({
                        ...prev,
                        brand: { ...prev.brand, logoUrl: '' },
                      }));
                    }}
                    className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-white px-3.5 py-2 text-xs font-bold text-[#6E675F] hover:text-[#9E3333] cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{isFa ? 'حذف و لوگوی پیش‌فرض' : 'Use Default Logo'}</span>
                  </button>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold text-[#6E675F]">
                  {isFa ? 'یا لینک مستقیم لوگو (/media/... یا https://...)' : 'Or direct Logo URL (/media/... or https://...)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={1500}
                  value={logoUrlInput}
                  onChange={(e) => handleLogoUrlInputChange(e.target.value)}
                  placeholder="https://example.com/logo.webp"
                  className={`${inputClass} font-mono text-left bg-white ${
                    hasInvalidLogoInput ? 'border-[#9E3333]' : ''
                  }`}
                />
                {hasInvalidLogoInput && (
                  <p className="text-[11px] font-bold text-[#9E3333]">
                    {isFa
                      ? 'فقط آدرس فایل آپلودشده (/media/...) یا لینک https:// مجاز است.'
                      : 'Only /media/... assets or https:// URLs are allowed.'}
                  </p>
                )}
              </label>

              {/* Mini Header Wordmark Live Preview */}
              <div className="rounded-xl border border-[#E2DBD0] bg-white p-3.5 flex items-center gap-3">
                <img
                  src={activePreviewLogo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-cover border border-[#E2DBD0] shrink-0"
                />
                <div className="min-w-0">
                  <span dir="ltr" className="block text-xs font-bold tracking-[.2em] text-[#1C1B18]">
                    {draft.brand.wordmarkPrimary || DEFAULT_SITE_SETTINGS.brand.wordmarkPrimary}
                    {draft.brand.wordmarkAccent && (
                      <> <span className="text-[#9C7A54]">{draft.brand.wordmarkAccent}</span></>
                    )}
                  </span>
                  <span className="block text-[10px] text-[#6E675F] truncate">
                    {isFa ? draft.brand.taglineFa : draft.brand.taglineEn}
                  </span>
                </div>
              </div>
            </div>

            {/* Brand Names & Wordmarks */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'عنوان اصلی لوگوتایپ (بخش اول)' : 'Wordmark Primary Text'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={40}
                  value={draft.brand.wordmarkPrimary}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        wordmarkPrimary: sanitizeTextInput(e.target.value, { maxLength: 40 }),
                      },
                    }))
                  }
                  className={`${inputClass} font-mono text-left`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'کلمه تاکیدی لوگوتایپ (رنگ طلایی)' : 'Wordmark Accent Word'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={40}
                  value={draft.brand.wordmarkAccent}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        wordmarkAccent: sanitizeTextInput(e.target.value, { maxLength: 40 }),
                      },
                    }))
                  }
                  className={`${inputClass} font-mono text-left`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'نام کامل گالری (فارسی)' : 'Brand Name (Persian)'}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={INPUT_LIMITS.title}
                  value={draft.brand.nameFa}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        nameFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }),
                      },
                    }))
                  }
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'نام کامل گالری (انگلیسی)' : 'Brand Name (English)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.title}
                  value={draft.brand.nameEn}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        nameEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }),
                      },
                    }))
                  }
                  className={`${inputClass} text-left`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'شعار زیر لوگو در هدر (فارسی)' : 'Header Tagline (Persian)'}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.brand.taglineFa}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        taglineFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                      },
                    }))
                  }
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'شعار زیر لوگو در هدر (انگلیسی)' : 'Header Tagline (English)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.brand.taglineEn}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        taglineEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                      },
                    }))
                  }
                  className={`${inputClass} text-left`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'متن فوتر سراسر سایت (فارسی)' : 'Sitewide Footer Caption (Persian)'}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.brand.footerCaptionFa}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        footerCaptionFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                      },
                    }))
                  }
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'متن فوتر سراسر سایت (انگلیسی)' : 'Sitewide Footer Caption (English)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.brand.footerCaptionEn}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      brand: {
                        ...prev.brand,
                        footerCaptionEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                      },
                    }))
                  }
                  className={`${inputClass} text-left`}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ABOUT PAGE (/about)                                        */}
      {/* ================================================================= */}
      {activeTab === 'about' && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
            <div>
              <h4 className="text-sm font-black text-[#1C1B18]">
                {isFa ? 'محتوای صفحه درباره ما (/about)' : 'About Page Content (/about)'}
              </h4>
              <p className="text-xs text-[#6E675F] mt-0.5">
                {isFa
                  ? 'تیتر معرفی، داستان گالری، سه کارت مزیت و دعوت‌نامه همکاری هنرمندان.'
                  : 'Hero headline, gallery story, 3 capability cards, and partner atelier invitation.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handlePreview('/about')}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'مشاهده صفحه درباره ما' : 'Preview About Page'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'زیرتیتر بالای صفحه (فارسی)' : 'Hero Eyebrow (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.about.eyebrowFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      eyebrowFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'زیرتیتر بالای صفحه (انگلیسی)' : 'Hero Eyebrow (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.about.eyebrowEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      eyebrowEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر اصلی H1 (فارسی)' : 'Main Headline H1 (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.address}
                value={draft.about.headlineFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      headlineFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.address }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر اصلی H1 (انگلیسی)' : 'Main Headline H1 (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.address}
                value={draft.about.headlineEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      headlineEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.address }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'متن داستان و معرفی گالری (فارسی)' : 'Gallery Story (Persian)'}
                </span>
                <span className="text-[10px] font-semibold text-[#8A8177] tabular-nums">
                  {draft.about.storyFa.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {INPUT_LIMITS.description.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </div>
              <textarea
                rows={4}
                dir="rtl"
                maxLength={INPUT_LIMITS.description}
                value={draft.about.storyFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      storyFa: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.description,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={textareaClass}
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'متن داستان و معرفی گالری (انگلیسی)' : 'Gallery Story (English)'}
                </span>
                <span className="text-[10px] font-semibold text-[#8A8177] tabular-nums">
                  {draft.about.storyEn.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {INPUT_LIMITS.description.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </div>
              <textarea
                rows={4}
                dir="ltr"
                maxLength={INPUT_LIMITS.description}
                value={draft.about.storyEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      storyEn: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.description,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={`${textareaClass} text-left`}
              />
            </label>
          </div>

          {/* Capabilities Section */}
          <div className="border-t border-[#E2DBD0] pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'برچسب بخش ویژگی‌ها (فارسی)' : 'Capabilities Eyebrow (Persian)'}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.about.capabilitiesEyebrowFa}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      about: {
                        ...prev.about,
                        capabilitiesEyebrowFa: sanitizeTextInput(e.target.value, {
                          maxLength: INPUT_LIMITS.shortText,
                        }),
                      },
                    }))
                  }
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'برچسب بخش ویژگی‌ها (انگلیسی)' : 'Capabilities Eyebrow (English)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.about.capabilitiesEyebrowEn}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      about: {
                        ...prev.about,
                        capabilitiesEyebrowEn: sanitizeTextInput(e.target.value, {
                          maxLength: INPUT_LIMITS.shortText,
                        }),
                      },
                    }))
                  }
                  className={`${inputClass} text-left`}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'عنوان بخش ویژگی‌ها (فارسی)' : 'Capabilities Title (Persian)'}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.about.capabilitiesTitleFa}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      about: {
                        ...prev.about,
                        capabilitiesTitleFa: sanitizeTextInput(e.target.value, {
                          maxLength: INPUT_LIMITS.shortText,
                        }),
                      },
                    }))
                  }
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#6E675F]">
                  {isFa ? 'عنوان بخش ویژگی‌ها (انگلیسی)' : 'Capabilities Title (English)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.shortText}
                  value={draft.about.capabilitiesTitleEn}
                  onChange={(e) =>
                    markDraft((prev) => ({
                      ...prev,
                      about: {
                        ...prev.about,
                        capabilitiesTitleEn: sanitizeTextInput(e.target.value, {
                          maxLength: INPUT_LIMITS.shortText,
                        }),
                      },
                    }))
                  }
                  className={`${inputClass} text-left`}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {draft.about.capabilities.map((card, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3"
                >
                  <p className="text-xs font-black text-[#9C7A54]">
                    {isFa ? `کارت مزیت ${(idx + 1).toLocaleString('fa-IR')}` : `Capability Card ${idx + 1}`}
                  </p>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'عنوان (فارسی)' : 'Title (FA)'}
                    </span>
                    <input
                      type="text"
                      dir="rtl"
                      maxLength={INPUT_LIMITS.title}
                      value={card.titleFa}
                      onChange={(e) =>
                        updateCapability(idx, {
                          titleFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }),
                        })
                      }
                      className={`${inputClass} bg-white`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'عنوان (انگلیسی)' : 'Title (EN)'}
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={INPUT_LIMITS.title}
                      value={card.titleEn}
                      onChange={(e) =>
                        updateCapability(idx, {
                          titleEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }),
                        })
                      }
                      className={`${inputClass} bg-white text-left`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'توضیح (فارسی)' : 'Description (FA)'}
                    </span>
                    <textarea
                      rows={3}
                      dir="rtl"
                      maxLength={600}
                      value={card.descriptionFa}
                      onChange={(e) =>
                        updateCapability(idx, {
                          descriptionFa: sanitizeTextInput(e.target.value, {
                            maxLength: 600,
                            multiline: true,
                          }),
                        })
                      }
                      className={`${textareaClass} bg-white`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'توضیح (انگلیسی)' : 'Description (EN)'}
                    </span>
                    <textarea
                      rows={3}
                      dir="ltr"
                      maxLength={600}
                      value={card.descriptionEn}
                      onChange={(e) =>
                        updateCapability(idx, {
                          descriptionEn: sanitizeTextInput(e.target.value, {
                            maxLength: 600,
                            multiline: true,
                          }),
                        })
                      }
                      className={`${textareaClass} bg-white text-left`}
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Partner CTA Banner */}
          <div className="border-t border-[#E2DBD0] pt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر بنر همکاری هنرمندان (فارسی)' : 'Partner Banner Title (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.about.partnerTitleFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      partnerTitleFa: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.shortText,
                      }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر بنر همکاری هنرمندان (انگلیسی)' : 'Partner Banner Title (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.about.partnerTitleEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      partnerTitleEn: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.shortText,
                      }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'توضیح بنر همکاری (فارسی)' : 'Partner Banner Description (Persian)'}
              </span>
              <textarea
                rows={3}
                dir="rtl"
                maxLength={800}
                value={draft.about.partnerDescFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      partnerDescFa: sanitizeTextInput(e.target.value, {
                        maxLength: 800,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={textareaClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'توضیح بنر همکاری (انگلیسی)' : 'Partner Banner Description (English)'}
              </span>
              <textarea
                rows={3}
                dir="ltr"
                maxLength={800}
                value={draft.about.partnerDescEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    about: {
                      ...prev.about,
                      partnerDescEn: sanitizeTextInput(e.target.value, {
                        maxLength: 800,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={`${textareaClass} text-left`}
              />
            </label>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: CONTACT PAGE (/contact)                                    */}
      {/* ================================================================= */}
      {activeTab === 'contact' && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
            <div>
              <h4 className="text-sm font-black text-[#1C1B18]">
                {isFa ? 'اطلاعات صفحه تماس با ما (/contact)' : 'Contact Page Settings (/contact)'}
              </h4>
              <p className="text-xs text-[#6E675F] mt-0.5">
                {isFa
                  ? 'نشانی دفتر، شماره تلفن‌های مشاوره، ایمیل رسمی و ساعات پاسخگویی گالری.'
                  : 'Office address, phone numbers, official support email, and desk hours.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handlePreview('/contact')}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'مشاهده صفحه تماس با ما' : 'Preview Contact Page'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'زیرتیتر بالای صفحه (فارسی)' : 'Eyebrow (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.eyebrowFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      eyebrowFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'زیرتیتر بالای صفحه (انگلیسی)' : 'Eyebrow (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.eyebrowEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      eyebrowEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر صفحه تماس (فارسی)' : 'Headline (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.headlineFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      headlineFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'تیتر صفحه تماس (انگلیسی)' : 'Headline (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.headlineEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      headlineEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'توضیح کوتاه بالای صفحه (فارسی)' : 'Subtitle (Persian)'}
              </span>
              <textarea
                rows={3}
                dir="rtl"
                maxLength={600}
                value={draft.contact.subtitleFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      subtitleFa: sanitizeTextInput(e.target.value, {
                        maxLength: 600,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={textareaClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'توضیح کوتاه بالای صفحه (انگلیسی)' : 'Subtitle (English)'}
              </span>
              <textarea
                rows={3}
                dir="ltr"
                maxLength={600}
                value={draft.contact.subtitleEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      subtitleEn: sanitizeTextInput(e.target.value, {
                        maxLength: 600,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={`${textareaClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'نشانی دفتر مرکزی (فارسی)' : 'Office Address (Persian)'}
              </span>
              <textarea
                rows={2}
                dir="rtl"
                maxLength={INPUT_LIMITS.address}
                value={draft.contact.addressFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      addressFa: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.address,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={textareaClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'نشانی دفتر مرکزی (انگلیسی)' : 'Office Address (English)'}
              </span>
              <textarea
                rows={2}
                dir="ltr"
                maxLength={INPUT_LIMITS.address}
                value={draft.contact.addressEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      addressEn: sanitizeTextInput(e.target.value, {
                        maxLength: INPUT_LIMITS.address,
                        multiline: true,
                      }),
                    },
                  }))
                }
                className={`${textareaClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'شماره تلفن‌های تماس' : 'Phone Numbers'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={120}
                value={draft.contact.phones}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      phones: sanitizeTextInput(e.target.value, { maxLength: 120 }),
                    },
                  }))
                }
                className={`${inputClass} font-mono text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'ایمیل رسمی گالری' : 'Official Gallery Email'}
              </span>
              <input
                type="email"
                dir="ltr"
                maxLength={INPUT_LIMITS.email}
                value={draft.contact.email}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      email: sanitizeEmailInput(e.target.value, INPUT_LIMITS.email),
                    },
                  }))
                }
                className={`${inputClass} font-mono text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'ساعات پاسخگویی (فارسی)' : 'Support Hours (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.hoursFa}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      hoursFa: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'ساعات پاسخگویی (انگلیسی)' : 'Support Hours (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={draft.contact.hoursEn}
                onChange={(e) =>
                  markDraft((prev) => ({
                    ...prev,
                    contact: {
                      ...prev.contact,
                      hoursEn: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }),
                    },
                  }))
                }
                className={`${inputClass} text-left`}
              />
            </label>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: LEGAL PAGES (/terms, /privacy, /return-policy)             */}
      {/* ================================================================= */}
      {activeTab === 'legal' && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { kind: 'terms', fa: 'قوانین و مقررات', en: 'Terms of Service' },
                  { kind: 'privacy', fa: 'حریم خصوصی', en: 'Privacy Policy' },
                  { kind: 'return-policy', fa: 'شرایط مرجوعی و لغو', en: 'Return Policy' },
                ] as const
              ).map((tab) => {
                const active = legalKind === tab.kind;
                return (
                  <button
                    key={tab.kind}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLegalKind(tab.kind)}
                    className={`min-h-9 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'border-[#9C7A54] bg-[#EFE5D8] text-[#1C1B18]'
                        : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:border-[#9C7A54]'
                    }`}
                  >
                    {isFa ? tab.fa : tab.en}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => handlePreview(`/${legalKind}`)}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? `مشاهده صفحه /${legalKind}` : `Preview /${legalKind}`}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'برچسب بالای صفحه (فارسی)' : 'Eyebrow (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={activeLegal.eyebrowFa}
                onChange={(e) =>
                  updateLegalField(
                    'eyebrowFa',
                    sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText })
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'برچسب بالای صفحه (انگلیسی)' : 'Eyebrow (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={activeLegal.eyebrowEn}
                onChange={(e) =>
                  updateLegalField(
                    'eyebrowEn',
                    sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText })
                  )
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'عنوان سند (فارسی)' : 'Page Title (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={INPUT_LIMITS.shortText}
                value={activeLegal.titleFa}
                onChange={(e) =>
                  updateLegalField(
                    'titleFa',
                    sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText })
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'عنوان سند (انگلیسی)' : 'Page Title (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortText}
                value={activeLegal.titleEn}
                onChange={(e) =>
                  updateLegalField(
                    'titleEn',
                    sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText })
                  )
                }
                className={`${inputClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'خلاصه سند (فارسی)' : 'Summary (Persian)'}
              </span>
              <textarea
                rows={3}
                dir="rtl"
                maxLength={800}
                value={activeLegal.summaryFa}
                onChange={(e) =>
                  updateLegalField(
                    'summaryFa',
                    sanitizeTextInput(e.target.value, { maxLength: 800, multiline: true })
                  )
                }
                className={textareaClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'خلاصه سند (انگلیسی)' : 'Summary (English)'}
              </span>
              <textarea
                rows={3}
                dir="ltr"
                maxLength={800}
                value={activeLegal.summaryEn}
                onChange={(e) =>
                  updateLegalField(
                    'summaryEn',
                    sanitizeTextInput(e.target.value, { maxLength: 800, multiline: true })
                  )
                }
                className={`${textareaClass} text-left`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'برچسب تاریخ بروزرسانی (فارسی)' : 'Last Updated (Persian)'}
              </span>
              <input
                type="text"
                dir="rtl"
                maxLength={120}
                value={activeLegal.updatedFa}
                onChange={(e) =>
                  updateLegalField(
                    'updatedFa',
                    sanitizeTextInput(e.target.value, { maxLength: 120 })
                  )
                }
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'برچسب تاریخ بروزرسانی (انگلیسی)' : 'Last Updated (English)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={120}
                value={activeLegal.updatedEn}
                onChange={(e) =>
                  updateLegalField(
                    'updatedEn',
                    sanitizeTextInput(e.target.value, { maxLength: 120 })
                  )
                }
                className={`${inputClass} text-left`}
              />
            </label>
          </div>

          {/* Clauses Editor */}
          <div className="border-t border-[#E2DBD0] pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 className="text-xs font-black text-[#1C1B18]">
                  {isFa
                    ? `بندهای صفحه (${activeLegal.sections.length.toLocaleString('fa-IR')} بند)`
                    : `Document Clauses (${activeLegal.sections.length})`}
                </h5>
                <p className="text-[11px] text-[#6E675F] mt-0.5">
                  {isFa
                    ? 'برای جدا کردن پاراگراف‌ها در متن هر بند، یک خط خالی بین آن‌ها بگذارید.'
                    : 'Separate multiple paragraphs within a clause using a blank line.'}
                </p>
              </div>
              <button
                type="button"
                disabled={activeLegal.sections.length >= MAX_LEGAL_SECTIONS}
                onClick={addLegalSection}
                className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-[#EFE5D8] hover:bg-[#E2D3BE] px-3.5 py-1.5 text-xs font-bold text-[#2B2623] cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isFa ? 'افزودن بند جدید' : 'Add Clause'}</span>
              </button>
            </div>

            <div className="space-y-4">
              {activeLegal.sections.map((section, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DBD0] pb-2.5">
                    <span className="text-xs font-black text-[#9C7A54] tabular-nums">
                      {isFa
                        ? `بند ${(idx + 1).toLocaleString('fa-IR')}`
                        : `Clause ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveLegalSection(idx, -1)}
                        aria-label={isFa ? `انتقال بند ${idx + 1} به بالا` : `Move clause ${idx + 1} up`}
                        className="p-1.5 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#1C1B18] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeLegal.sections.length - 1}
                        onClick={() => moveLegalSection(idx, 1)}
                        aria-label={isFa ? `انتقال بند ${idx + 1} به پایین` : `Move clause ${idx + 1} down`}
                        className="p-1.5 rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#1C1B18] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={activeLegal.sections.length <= 1}
                        onClick={() => removeLegalSection(idx)}
                        aria-label={isFa ? `حذف بند ${idx + 1}` : `Remove clause ${idx + 1}`}
                        className="p-1.5 rounded-lg border border-[#9E3333]/25 bg-white text-[#9E3333] hover:bg-[#FAEAEA] disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#6E675F]">
                        {isFa ? 'عنوان بند (فارسی)' : 'Clause Title (FA)'}
                      </span>
                      <input
                        type="text"
                        dir="rtl"
                        maxLength={INPUT_LIMITS.shortText}
                        value={section.titleFa}
                        onChange={(e) =>
                          updateLegalSection(idx, {
                            titleFa: sanitizeTextInput(e.target.value, {
                              maxLength: INPUT_LIMITS.shortText,
                            }),
                          })
                        }
                        className={`${inputClass} bg-white`}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#6E675F]">
                        {isFa ? 'عنوان بند (انگلیسی)' : 'Clause Title (EN)'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={INPUT_LIMITS.shortText}
                        value={section.titleEn}
                        onChange={(e) =>
                          updateLegalSection(idx, {
                            titleEn: sanitizeTextInput(e.target.value, {
                              maxLength: INPUT_LIMITS.shortText,
                            }),
                          })
                        }
                        className={`${inputClass} bg-white text-left`}
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#6E675F]">
                          {isFa ? 'متن بند (فارسی)' : 'Clause Text (FA)'}
                        </span>
                        <span className="text-[10px] font-semibold text-[#8A8177] tabular-nums">
                          {section.paragraphsFa.join('\n\n').length.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {(INPUT_LIMITS.description * 3).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        dir="rtl"
                        maxLength={INPUT_LIMITS.description * 3}
                        value={section.paragraphsFa.join('\n\n')}
                        onChange={(e) => {
                          const cleaned = sanitizeTextInput(e.target.value, {
                            maxLength: INPUT_LIMITS.description * 3,
                            multiline: true,
                          });
                          updateLegalSection(idx, {
                            paragraphsFa: cleaned.split(/\n{2,}/),
                          });
                        }}
                        className={`${textareaClass} bg-white`}
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#6E675F]">
                          {isFa ? 'متن بند (انگلیسی)' : 'Clause Text (EN)'}
                        </span>
                        <span className="text-[10px] font-semibold text-[#8A8177] tabular-nums">
                          {section.paragraphsEn.join('\n\n').length.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {(INPUT_LIMITS.description * 3).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        dir="ltr"
                        maxLength={INPUT_LIMITS.description * 3}
                        value={section.paragraphsEn.join('\n\n')}
                        onChange={(e) => {
                          const cleaned = sanitizeTextInput(e.target.value, {
                            maxLength: INPUT_LIMITS.description * 3,
                            multiline: true,
                          });
                          updateLegalSection(idx, {
                            paragraphsEn: cleaned.split(/\n{2,}/),
                          });
                        }}
                        className={`${textareaClass} bg-white text-left`}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
