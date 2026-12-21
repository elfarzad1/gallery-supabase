import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, ImagePlus, Landmark, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  DEFAULT_EXHIBITION_CONFIG,
  MIN_TICKET_VALIDITY_HOURS,
  calculateExhibitionHostingFee,
  type ExhibitionConfig,
  type ExhibitionItemType,
  type ExhibitionRecord,
} from '../../../utils/exhibitionRules';
import { uploadImageToStorage } from '../../../utils/storageUploader';
import { showAppToast } from '../../common/Toast';

interface DraftItem {
  localId: string;
  titleFa: string;
  ownerName: string;
  artworkType: ExhibitionItemType;
  imageUrl: string;
  dimensionsText: string;
  priceAmount: string;
  uploading?: boolean;
}

interface SellerExhibitionsTabProps {
  isFa: boolean;
}

function defaultDateRange() {
  const start = new Date(Date.now() + 24 * 3600_000);
  const end = new Date(Date.now() + 8 * 24 * 3600_000);
  const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return { start: toLocal(start), end: toLocal(end) };
}

function statusLabelFa(status: string): string {
  if (status === 'approved') return 'تایید و منتشرشده';
  if (status === 'rejected') return 'رد شده';
  if (status === 'archived') return 'بایگانی‌شده';
  return 'در انتظار بررسی ادمین';
}

function hostingStatusFa(status: string): string {
  if (status === 'paid') return 'پرداخت تایید شد';
  if (status === 'waived') return 'معاف از هزینه';
  if (status === 'pending_verification') return 'در انتظار تایید رسید';
  return 'پرداخت نشده';
}

export default function SellerExhibitionsTab({ isFa }: SellerExhibitionsTabProps) {
  const initialDates = useMemo(() => defaultDateRange(), []);
  const [config, setConfig] = useState<ExhibitionConfig>(DEFAULT_EXHIBITION_CONFIG);
  const [exhibitions, setExhibitions] = useState<ExhibitionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Submission form state
  const [titleFa, setTitleFa] = useState('');
  const [summaryFa, setSummaryFa] = useState('');
  const [artStyle, setArtStyle] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [startsAt, setStartsAt] = useState(initialDates.start);
  const [endsAt, setEndsAt] = useState(initialDates.end);
  const [hasPaintings, setHasPaintings] = useState(true);
  const [hasSculptures, setHasSculptures] = useState(false);
  const [declaredPaintingCount, setDeclaredPaintingCount] = useState(1);
  const [declaredSculptureCount, setDeclaredSculptureCount] = useState(0);
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [watermarkText, setWatermarkText] = useState('');
  const [isPaidTicket, setIsPaidTicket] = useState(false);
  const [ticketPrice, setTicketPrice] = useState(0);
  const [ticketValidityHours, setTicketValidityHours] = useState(MIN_TICKET_VALIDITY_HOURS);
  const [hostingReceiptNumber, setHostingReceiptNumber] = useState('');
  const [items, setItems] = useState<DraftItem[]>([
    {
      localId: 'item-1',
      titleFa: '',
      ownerName: '',
      artworkType: 'painting',
      imageUrl: '',
      dimensionsText: '',
      priceAmount: '',
    },
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, mineRes] = await Promise.all([
        fetch('/api/exhibitions/config', { credentials: 'same-origin' }),
        fetch('/api/exhibitions/mine', { credentials: 'same-origin' }),
      ]);
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json().catch(() => ({}));
        if (cfgData?.config) setConfig(cfgData.config);
      }
      if (mineRes.ok) {
        const mineData = await mineRes.json().catch(() => ({}));
        if (Array.isArray(mineData?.exhibitions)) setExhibitions(mineData.exhibitions);
      }
    } catch {
      // Keep fallback state silently
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const effectivePaintings = hasPaintings ? Math.max(0, Math.round(declaredPaintingCount)) : 0;
  const effectiveSculptures = hasSculptures ? Math.max(0, Math.round(declaredSculptureCount)) : 0;
  const declaredTotalCount = effectivePaintings + effectiveSculptures;
  const estimatedHostingFee = calculateExhibitionHostingFee(
    { paintingCount: effectivePaintings, sculptureCount: effectiveSculptures },
    config
  );

  const handleUploadCover = async (file: File | null) => {
    if (!file) return;
    setCoverUploading(true);
    try {
      const url = await uploadImageToStorage(file, file.name, { category: 'exhibition' });
      setCoverUrl(url);
      showAppToast({ type: 'success', title: isFa ? 'تصویر کاور با موفقیت بررسی و آپلود شد.' : 'Cover uploaded.' });
    } catch (err: any) {
      showAppToast({ type: 'error', title: err?.message || (isFa ? 'خطا در آپلود تصویر کاور.' : 'Cover upload failed.') });
    } finally {
      setCoverUploading(false);
    }
  };

  const handleUploadItemImage = async (localId: string, file: File | null) => {
    if (!file) return;
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, uploading: true } : it)));
    try {
      const url = await uploadImageToStorage(file, file.name, { category: 'exhibition' });
      setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, imageUrl: url, uploading: false } : it)));
      showAppToast({ type: 'success', title: isFa ? 'تصویر اثر با موفقیت بررسی و آپلود شد.' : 'Artwork uploaded.' });
    } catch (err: any) {
      setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, uploading: false } : it)));
      showAppToast({ type: 'error', title: err?.message || (isFa ? 'آپلود تصویر اثر ناموفق بود.' : 'Upload failed.') });
    }
  };

  const handleAddItem = () => {
    if (items.length >= config.maxArtworksPerExhibition) {
      showAppToast({
        type: 'error',
        title: isFa
          ? `حداکثر ${config.maxArtworksPerExhibition.toLocaleString('fa-IR')} اثر در هر نمایشگاه مجاز است.`
          : `Max ${config.maxArtworksPerExhibition} artworks allowed.`,
      });
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        localId: `item-${Date.now()}-${prev.length}`,
        titleFa: '',
        ownerName: '',
        artworkType: hasPaintings ? 'painting' : 'sculpture',
        imageUrl: '',
        dimensionsText: '',
        priceAmount: '',
      },
    ]);
  };

  const handleRemoveItem = (localId: string) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.localId !== localId)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPaidTicket && Number(ticketValidityHours) < MIN_TICKET_VALIDITY_HOURS) {
      showAppToast({
        type: 'error',
        title: isFa
          ? `حداقل مدت اعتبار هر بلیط نمایشگاه ${MIN_TICKET_VALIDITY_HOURS.toLocaleString('fa-IR')} ساعت است.`
          : `Minimum ticket validity is ${MIN_TICKET_VALIDITY_HOURS} hours.`,
      });
      return;
    }
    if (!coverUrl) {
      showAppToast({ type: 'error', title: isFa ? 'لطفاً تصویر کاور نمایشگاه را آپلود کنید.' : 'Upload a cover image.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        titleFa: titleFa.trim(),
        summaryFa: summaryFa.trim(),
        artStyle: artStyle.trim(),
        coverUrl,
        startsAt: new Date(startsAt).getTime(),
        endsAt: new Date(endsAt).getTime(),
        hasPaintings,
        hasSculptures,
        declaredTotalCount,
        declaredPaintingCount: effectivePaintings,
        declaredSculptureCount: effectiveSculptures,
        enableWatermark,
        watermarkText: watermarkText.trim(),
        ticketPrice: isPaidTicket ? Math.max(0, Math.round(Number(ticketPrice) || 0)) : 0,
        ticketValidityHours: isPaidTicket ? Math.round(Number(ticketValidityHours) || MIN_TICKET_VALIDITY_HOURS) : null,
        hostingReceiptNumber: hostingReceiptNumber.trim(),
        items: items.map((it) => ({
          titleFa: it.titleFa.trim(),
          ownerName: it.ownerName.trim(),
          artworkType: it.artworkType,
          imageUrl: it.imageUrl,
          dimensionsText: it.dimensionsText.trim() || null,
          priceAmount: it.priceAmount.trim() ? Number(it.priceAmount) : null,
        })),
      };

      const res = await fetch('/api/exhibitions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAppToast({ type: 'error', title: data?.error || (isFa ? 'ثبت درخواست نمایشگاه ناموفق بود.' : 'Submission failed.') });
        return;
      }

      showAppToast({
        type: 'success',
        title: isFa ? 'درخواست نمایشگاه ثبت شد و در صف بررسی مدیریت قرار گرفت.' : 'Exhibition request submitted.',
      });
      setTitleFa('');
      setSummaryFa('');
      setArtStyle('');
      setCoverUrl('');
      setHostingReceiptNumber('');
      setItems([
        {
          localId: `item-${Date.now()}`,
          titleFa: '',
          ownerName: '',
          artworkType: 'painting',
          imageUrl: '',
          dimensionsText: '',
          priceAmount: '',
        },
      ]);
      await loadData();
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطای ارتباط با سرور.' : 'Network error.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0EBE2] pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-black text-[#1C1B18]">
              <Landmark className="h-5 w-5 text-[#9C7A54]" />
              <span>{isFa ? 'درخواست برگزاری نمایشگاه زمان‌بندی‌شده' : 'Request Scheduled Exhibition'}</span>
            </h3>
            <p className="mt-1 text-xs leading-6 text-[#6E675F]">
              {isFa
                ? 'تمامی تصاویر نمایشگاه نیز مشمول بررسی امنیتی، محدودیت حجم و تبدیل اجباری به WebP باکیفیت هستند.'
                : 'All exhibition images undergo the same strict validation, size limits, and lossless/high-quality WebP conversion.'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs">
            <div className="text-[#6E675F]">
              {isFa
                ? `سقف آثار: ${config.maxArtworksPerExhibition.toLocaleString('fa-IR')} اثر (حداکثر ${config.maxSculpturesPerExhibition.toLocaleString('fa-IR')} مجسمه)`
                : `Limits: ${config.maxArtworksPerExhibition} artworks (max ${config.maxSculpturesPerExhibition} sculptures)`}
            </div>
            <div className="mt-1 font-black text-[#7D5F3E] tabular-nums">
              {isFa
                ? `هزینه برآوردی برگزاری: ${estimatedHostingFee.toLocaleString('fa-IR')} تومان`
                : `Estimated hosting fee: ${estimatedHostingFee.toLocaleString()} Toman`}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#1C1B18]">
                {isFa ? 'عنوان نمایشگاه *' : 'Exhibition Title *'}
              </label>
              <input
                type="text"
                required
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                placeholder={isFa ? 'مثلاً: رنگ‌های معاصر پاییزی' : 'e.g. Autumn Contemporary'}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs focus:border-[#2B2623] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#1C1B18]">
                {isFa ? 'سبک هنری نمایشگاه *' : 'Art Style *'}
              </label>
              <input
                type="text"
                required
                value={artStyle}
                onChange={(e) => setArtStyle(e.target.value)}
                placeholder={isFa ? 'مثلاً: مدرن، امپرسیونیسم، مجسمه‌سازی معاصر' : 'e.g. Abstract, Modern'}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs focus:border-[#2B2623] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#1C1B18]">
              {isFa ? 'توضیح کوتاه نمایشگاه *' : 'Summary *'}
            </label>
            <textarea
              required
              rows={2}
              value={summaryFa}
              onChange={(e) => setSummaryFa(e.target.value)}
              placeholder={isFa ? 'معرفی کوتاه ایده، صاحبان آثار و ویژگی‌های این رویداد' : 'Short summary...'}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3 text-xs focus:border-[#2B2623] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#1C1B18]">
                <CalendarDays className="h-3.5 w-3.5 text-[#9C7A54]" />
                {isFa ? 'زمان شروع *' : 'Start Date *'}
              </label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#1C1B18]">
                <CalendarDays className="h-3.5 w-3.5 text-[#9C7A54]" />
                {isFa ? 'زمان پایان *' : 'End Date *'}
              </label>
              <input
                type="datetime-local"
                required
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#1C1B18]">
                {isFa ? 'تصویر کاور نمایشگاه *' : 'Cover Image *'}
              </label>
              <label className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#9C7A54] bg-[#FAF8F4] px-3 text-xs font-bold text-[#7D5F3E] hover:bg-[#EFE5D8]/50">
                <Upload className="h-4 w-4" />
                <span>
                  {coverUploading
                    ? isFa
                      ? 'در حال بررسی و آپلود...'
                      : 'Uploading...'
                    : coverUrl
                    ? isFa
                      ? 'تغییر کاور آپلودشده'
                      : 'Change Cover'
                    : isFa
                    ? 'آپلود تصویر کاور'
                    : 'Upload Cover'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadCover(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {/* Declaration of counts & types */}
          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3">
            <h4 className="text-xs font-black text-[#1C1B18]">
              {isFa ? 'اعلام نوع و تعداد آثار نمایشگاه (جهت محاسبه هزینه برگزاری)' : 'Artwork Type & Count Declaration'}
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[#E2DBD0] bg-white p-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#1C1B18] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasPaintings}
                    onChange={(e) => {
                      setHasPaintings(e.target.checked);
                      if (e.target.checked && declaredPaintingCount === 0) setDeclaredPaintingCount(1);
                    }}
                  />
                  <span>{isFa ? 'نمایشگاه شامل تابلو / اثر دیواری است' : 'Includes paintings'}</span>
                </label>
                {hasPaintings && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#6E675F]">{isFa ? 'تعداد تابلوها:' : 'Count:'}</span>
                    <input
                      type="number"
                      min={1}
                      max={config.maxArtworksPerExhibition}
                      value={declaredPaintingCount}
                      onChange={(e) => setDeclaredPaintingCount(Math.max(1, Number(e.target.value) || 1))}
                      className="min-h-9 w-24 rounded-lg border border-[#E2DBD0] px-2 text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-[#E2DBD0] bg-white p-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#1C1B18] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasSculptures}
                    onChange={(e) => {
                      setHasSculptures(e.target.checked);
                      if (e.target.checked && declaredSculptureCount === 0) setDeclaredSculptureCount(1);
                    }}
                  />
                  <span>{isFa ? 'نمایشگاه شامل مجسمه است' : 'Includes sculptures'}</span>
                </label>
                {hasSculptures && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#6E675F]">
                      {isFa ? `تعداد مجسمه‌ها (حداکثر ${config.maxSculpturesPerExhibition}):` : 'Count:'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={config.maxSculpturesPerExhibition}
                      value={declaredSculptureCount}
                      onChange={(e) =>
                        setDeclaredSculptureCount(
                          Math.min(config.maxSculpturesPerExhibition, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="min-h-9 w-24 rounded-lg border border-[#E2DBD0] px-2 text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>
            </div>
            <p className="text-[11px] font-bold text-[#6E675F] tabular-nums">
              {isFa
                ? `جمع کل آثار اعلام‌شده: ${declaredTotalCount.toLocaleString('fa-IR')} اثر · هزینه برگزاری: ${estimatedHostingFee.toLocaleString('fa-IR')} تومان`
                : `Total declared: ${declaredTotalCount} · Hosting fee: ${estimatedHostingFee.toLocaleString()} Toman`}
            </p>
          </div>

          {/* Watermark + Paid Ticket */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-black text-[#1C1B18]">
                <ShieldCheck className="h-4 w-4 text-[#9C7A54]" />
                {isFa ? 'تنظیمات واترمارک روی آثار' : 'Watermark Preference'}
              </h4>
              <label className="flex items-center gap-2 text-xs font-bold text-[#1C1B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableWatermark}
                  onChange={(e) => setEnableWatermark(e.target.checked)}
                />
                <span>
                  {isFa
                    ? 'واترمارک اختصاصی روی تصاویر نمایشگاه نمایش داده شود'
                    : 'Show dynamic watermark overlay on artworks'}
                </span>
              </label>
              {enableWatermark && (
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder={isFa ? 'متن دلخواه واترمارک (اختیاری)' : 'Optional watermark label'}
                  className="min-h-9 w-full rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs"
                />
              )}
              <p className="text-[11px] text-[#6E675F]">
                {isFa
                  ? 'در هر دو حالت، راست‌کلیک ذخیره و دانلود مستقیم غیرفعال است و کیفیت اصلی تصاویر کاهش نمی‌یابد.'
                  : 'Right-click save & direct downloads are always disabled without reducing quality.'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-black text-[#1C1B18]">
                <Clock className="h-4 w-4 text-[#9C7A54]" />
                {isFa ? 'تنظیمات بلیط ورود بازدیدکنندگان' : 'Entry Ticket Settings'}
              </h4>
              <label className="flex items-center gap-2 text-xs font-bold text-[#1C1B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPaidTicket}
                  onChange={(e) => setIsPaidTicket(e.target.checked)}
                />
                <span>{isFa ? 'بازدید از این نمایشگاه نیازمند خرید بلیط است' : 'Require paid ticket'}</span>
              </label>
              {isPaidTicket && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'مبلغ بلیط (تومان)' : 'Ticket Price (Toman)'}
                    </label>
                    <input
                      type="number"
                      min={1000}
                      value={ticketPrice || ''}
                      onChange={(e) => setTicketPrice(Number(e.target.value) || 0)}
                      className="min-h-9 w-full rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#6E675F]">
                      {isFa
                        ? `مدت اعتبار هر بلیط (حداقل ${MIN_TICKET_VALIDITY_HOURS.toLocaleString('fa-IR')} ساعت)`
                        : `Validity hours (min ${MIN_TICKET_VALIDITY_HOURS}h)`}
                    </label>
                    <input
                      type="number"
                      min={MIN_TICKET_VALIDITY_HOURS}
                      max={720}
                      value={ticketValidityHours}
                      onChange={(e) => setTicketValidityHours(Number(e.target.value) || MIN_TICKET_VALIDITY_HOURS)}
                      className="min-h-9 w-full rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Hosting payment receipt */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#1C1B18]">
              {isFa ? 'شماره پیگیری پرداخت هزینه برگزاری نمایشگاه (در صورت پرداخت)' : 'Hosting Fee Receipt Reference (optional)'}
            </label>
            <input
              type="text"
              value={hostingReceiptNumber}
              onChange={(e) => setHostingReceiptNumber(e.target.value)}
              placeholder={isFa ? 'شماره رسید واریز را وارد کنید تا ادمین تایید نماید' : 'Payment receipt number'}
              className="min-h-10 w-full max-w-md rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs"
            />
          </div>

          {/* Artworks inside exhibition */}
          <div className="space-y-3 border-t border-[#F0EBE2] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-[#1C1B18]">
                {isFa ? 'آثار ارائه‌شده در نمایشگاه و صاحبان اثر' : 'Exhibition Artworks & Owners'}
              </h4>
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#9C7A54] bg-white px-3 text-xs font-bold text-[#7D5F3E] hover:bg-[#EFE5D8]/60 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isFa ? 'افزودن اثر' : 'Add Artwork'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div key={item.localId} className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-black text-[#7D5F3E]">
                      {isFa ? `اثر شماره ${(idx + 1).toLocaleString('fa-IR')}` : `Artwork #${idx + 1}`}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.localId)}
                        className="text-[#9E3333] hover:opacity-80 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      required
                      value={item.titleFa}
                      onChange={(e) =>
                        setItems((prev) => prev.map((it) => (it.localId === item.localId ? { ...it, titleFa: e.target.value } : it)))
                      }
                      placeholder={isFa ? 'عنوان اثر *' : 'Title *'}
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={item.ownerName}
                      onChange={(e) =>
                        setItems((prev) => prev.map((it) => (it.localId === item.localId ? { ...it, ownerName: e.target.value } : it)))
                      }
                      placeholder={isFa ? 'نام صاحب اثر *' : 'Owner name *'}
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs"
                    />
                    <select
                      value={item.artworkType}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it) =>
                            it.localId === item.localId ? { ...it, artworkType: e.target.value as ExhibitionItemType } : it
                          )
                        )
                      }
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-2 text-xs"
                    >
                      <option value="painting">{isFa ? 'تابلو / اثر دیواری' : 'Painting'}</option>
                      <option value="sculpture">{isFa ? 'مجسمه' : 'Sculpture'}</option>
                    </select>
                    <input
                      type="text"
                      value={item.dimensionsText}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it) => (it.localId === item.localId ? { ...it, dimensionsText: e.target.value } : it))
                        )
                      }
                      placeholder={isFa ? 'ابعاد (اختیاری)' : 'Dimensions'}
                      className="min-h-9 rounded-lg border border-[#E2DBD0] bg-white px-3 text-xs"
                    />
                    <label className="flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#9C7A54] bg-white px-2 text-xs font-bold text-[#7D5F3E]">
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {item.uploading
                          ? '...'
                          : item.imageUrl
                          ? isFa
                            ? 'تصویر آماده'
                            : 'Ready'
                          : isFa
                          ? 'آپلود تصویر *'
                          : 'Upload *'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadItemImage(item.localId, e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || coverUploading}
            className="min-h-11 rounded-xl bg-[#2B2623] px-6 text-xs font-bold text-[#FAF8F4] hover:bg-[#1C1B18] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? isFa
                ? 'در حال ارسال درخواست...'
                : 'Submitting...'
              : isFa
              ? 'ارسال درخواست نمایشگاه برای تایید ادمین'
              : 'Submit Exhibition Request'}
          </button>
        </form>
      </div>

      {/* Seller's own exhibitions */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <h3 className="text-sm font-black text-[#1C1B18]">
          {isFa ? 'نمایشگاه‌های ثبت‌شده شما' : 'Your Exhibition Requests'}
        </h3>
        {loading ? (
          <p className="text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</p>
        ) : exhibitions.length === 0 ? (
          <p className="text-xs text-[#6E675F]">{isFa ? 'هنوز درخواست نمایشگاهی ثبت نکرده‌اید.' : 'No exhibitions yet.'}</p>
        ) : (
          <div className="space-y-3">
            {exhibitions.map((ex) => (
              <div key={ex.id} className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-black text-[#1C1B18]">{ex.titleFa}</h4>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold border border-[#E2DBD0] text-[#1C1B18]">
                      {statusLabelFa(ex.status)}
                    </span>
                    <span className="rounded-md bg-[#EFE5D8] px-2 py-0.5 text-[10px] font-bold text-[#7D5F3E]">
                      {hostingStatusFa(ex.hostingPaymentStatus)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6E675F] tabular-nums">
                    {ex.artStyle} · {ex.declaredTotalCount.toLocaleString('fa-IR')} اثر · هزینه برگزاری:{' '}
                    {ex.hostingFeeAmount.toLocaleString('fa-IR')} تومان
                    {ex.ticketPrice > 0
                      ? ` · بلیط: ${ex.ticketPrice.toLocaleString('fa-IR')} تومان (${ex.ticketValidityHours} ساعت)`
                      : ' · ورود رایگان'}
                  </p>
                  {ex.adminNote && (
                    <p className="text-[11px] font-bold text-[#7D5F3E]">یادداشت مدیر: {ex.adminNote}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
