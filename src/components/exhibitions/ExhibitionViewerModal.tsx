import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Lock, QrCode, ShieldCheck, Ticket, Users, X } from 'lucide-react';
import type { Language } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import type { ExhibitionItemRecord, ExhibitionRecord } from '../../utils/exhibitionRules';
import { shouldOpenQrForLiveEnvironment } from '../../utils/arLaunchHelpers';
import ArtworkProtectionGuard from '../common/ArtworkProtectionGuard';
import { showAppToast } from '../common/Toast';

interface ExhibitionViewPayload extends ExhibitionRecord {
  owners?: string[];
  viewerHasAccess?: boolean;
  viewerTicketExpiresAt?: number | null;
  viewerTicketPending?: boolean;
  viewerTicketCode?: string | null;
  locked?: boolean;
}

interface ExhibitionViewerModalProps {
  exhibitionId: string;
  language?: Language;
  onClose: () => void;
}

export default function ExhibitionViewerModal({
  exhibitionId,
  language = 'fa',
  onClose,
}: ExhibitionViewerModalProps) {
  const isFa = language === 'fa';
  const { user } = useAuth();
  const isDesktop = shouldOpenQrForLiveEnvironment();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exhibition, setExhibition] = useState<ExhibitionViewPayload | null>(null);
  const [receiptNumber, setReceiptNumber] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const loadExhibition = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/exhibitions/${encodeURIComponent(exhibitionId)}/view`, {
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.exhibition) {
        setError(data?.error || (isFa ? 'خطا در دریافت اطلاعات نمایشگاه.' : 'Failed loading exhibition.'));
        setExhibition(null);
      } else {
        setExhibition(data.exhibition);
      }
    } catch {
      setError(isFa ? 'خطای ارتباط با سرور.' : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [exhibitionId, isFa]);

  useEffect(() => {
    void loadExhibition();
  }, [loadExhibition]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exhibition) return;
    if (!user) {
      showAppToast({ type: 'error', title: isFa ? 'برای خرید بلیط نمایشگاه ابتدا وارد حساب کاربری شوید.' : 'Please sign in first.' });
      return;
    }
    const cleanReceipt = receiptNumber.trim();
    if (cleanReceipt.length < 4) {
      showAppToast({
        type: 'error',
        title: isFa ? 'شماره پیگیری پرداخت (حداقل ۴ کاراکتر) را وارد کنید.' : 'Enter a valid receipt reference.',
      });
      return;
    }

    setSubmittingTicket(true);
    try {
      const res = await fetch(`/api/exhibitions/${encodeURIComponent(exhibition.id)}/tickets`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptNumber: cleanReceipt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAppToast({ type: 'error', title: data?.error || (isFa ? 'ثبت درخواست بلیط ناموفق بود.' : 'Ticket request failed.') });
        return;
      }
      setReceiptNumber('');
      showAppToast({
        type: 'success',
        title: isFa
          ? 'درخواست بلیط با موفقیت ثبت شد و پس از تایید مدیریت فعال می‌گردد.'
          : 'Ticket submitted and awaiting approval.',
      });
      await loadExhibition();
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطای ارتباط با سرور.' : 'Network error.' });
    } finally {
      setSubmittingTicket(false);
    }
  };

  const viewerLabel = exhibition?.viewerTicketCode
    ? `${user?.displayName || user?.email || ''} · ${exhibition.viewerTicketCode}`
    : user?.displayName || user?.email || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/75 p-3 sm:p-6"
      dir={isFa ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#E2DBD0] bg-white/95 px-5 py-4 backdrop-blur">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-black text-[#1C1B18]">
              {exhibition?.titleFa || (isFa ? 'نمایشگاه' : 'Exhibition')}
            </h2>
            {exhibition && (
              <p className="mt-0.5 text-xs text-[#6E675F]">
                {exhibition.artStyle} · {exhibition.sellerName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#F0EBE2] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#6E675F]">
              {isFa ? 'در حال بارگذاری نمایشگاه...' : 'Loading exhibition...'}
            </div>
          ) : error || !exhibition ? (
            <div className="py-16 text-center text-sm font-bold text-[#9E3333]">{error || 'یافت نشد.'}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <ArtworkProtectionGuard
                    enableWatermark={exhibition.enableWatermark}
                    watermarkText={exhibition.watermarkText || exhibition.sellerName}
                    viewerLabel={viewerLabel}
                    className="aspect-[16/10] rounded-2xl border border-[#E2DBD0] bg-white"
                  >
                    <img
                      src={exhibition.coverUrl}
                      alt={exhibition.titleFa}
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </ArtworkProtectionGuard>
                </div>

                <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm leading-7 text-[#1C1B18]">{exhibition.summaryFa}</p>
                    <div className="grid grid-cols-1 gap-2 pt-2 text-xs text-[#6E675F] sm:grid-cols-2">
                      <div className="flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white p-2.5">
                        <Users className="h-4 w-4 text-[#9C7A54]" />
                        <span className="truncate">
                          {isFa ? 'صاحبان آثار: ' : 'Owners: '}
                          <strong className="text-[#1C1B18]">
                            {exhibition.owners && exhibition.owners.length > 0
                              ? exhibition.owners.join('، ')
                              : exhibition.sellerName}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white p-2.5">
                        <CalendarDays className="h-4 w-4 text-[#9C7A54]" />
                        <span className="tabular-nums">
                          {new Date(exhibition.startsAt).toLocaleDateString('fa-IR')} –{' '}
                          {new Date(exhibition.endsAt).toLocaleDateString('fa-IR')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DBD0] bg-white px-3 py-1.5 font-bold text-[#1C1B18]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#9C7A54]" />
                      {exhibition.enableWatermark
                        ? isFa
                          ? 'نمایش با واترمارک اختصاصی و محافظت بدون افت کیفیت'
                          : 'Watermarked full-resolution view'
                        : isFa
                        ? 'نمایش تمام‌کیفیت با غیرفعال‌سازی ذخیره مستقیم'
                        : 'Full-resolution protected view'}
                    </span>

                    {exhibition.viewerTicketExpiresAt && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 border border-emerald-200 tabular-nums">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isFa
                          ? `بلیط فعال تا ${new Date(exhibition.viewerTicketExpiresAt).toLocaleString('fa-IR')}`
                          : `Ticket active until ${new Date(exhibition.viewerTicketExpiresAt).toLocaleString()}`}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {exhibition.locked ? (
                <div className="rounded-2xl border border-[#D8C9B5] bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="flex items-center gap-2 text-base font-black text-[#1C1B18]">
                        <Lock className="h-4 w-4 text-[#9C7A54]" />
                        <span>{isFa ? 'این نمایشگاه دارای بلیط ورود است' : 'Paid Exhibition Entry'}</span>
                      </h3>
                      <p className="text-xs leading-6 text-[#6E675F]">
                        {isFa
                          ? 'برای دسترسی به آثار نمایشگاه، مبلغ بلیط را پرداخت کرده و شماره پیگیری را ثبت کنید.'
                          : 'Submit your payment reference to unlock the artworks in this exhibition.'}
                      </p>
                    </div>
                    <div className="text-start sm:text-end space-y-1">
                      <div className="text-lg font-black text-[#1C1B18] tabular-nums">
                        {exhibition.ticketPrice.toLocaleString('fa-IR')} {isFa ? 'تومان' : 'Toman'}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#7D5F3E]">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          {isFa
                            ? `مدت اعتبار: ${Math.max(3, exhibition.ticketValidityHours || 3).toLocaleString('fa-IR')} ساعت از زمان تایید`
                            : `Valid ${Math.max(3, exhibition.ticketValidityHours || 3)}h from approval`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {exhibition.viewerTicketPending ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900 flex items-center gap-2">
                      <Ticket className="h-4 w-4 shrink-0" />
                      <span>
                        {isFa
                          ? `درخواست بلیط شما (کد: ${exhibition.viewerTicketCode || '—'}) ثبت شده و در انتظار تایید مدیریت است.`
                          : `Your ticket request (${exhibition.viewerTicketCode || '—'}) is pending review.`}
                      </span>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitTicket} className="flex flex-col gap-3 sm:flex-row">
                      <input
                        type="text"
                        value={receiptNumber}
                        onChange={(e) => setReceiptNumber(e.target.value)}
                        placeholder={isFa ? 'شماره پیگیری / ارجاع پرداخت بلیط' : 'Payment reference / receipt number'}
                        className="min-h-11 flex-1 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 text-xs font-medium text-[#1C1B18] focus:border-[#2B2623] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingTicket}
                        className="min-h-11 rounded-xl bg-[#2B2623] px-5 text-xs font-bold text-[#FAF8F4] hover:bg-[#1C1B18] disabled:opacity-60 cursor-pointer"
                      >
                        {submittingTicket
                          ? isFa
                            ? 'در حال ثبت...'
                            : 'Submitting...'
                          : isFa
                          ? 'ثبت درخواست بلیط ورود'
                          : 'Submit Ticket Request'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DBD0] pb-2">
                    <h3 className="text-base font-black text-[#1C1B18]">
                      {isFa ? 'آثار ارائه‌شده در نمایشگاه' : 'Exhibition Artworks'}
                    </h3>
                    {isDesktop && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6E675F]">
                        <QrCode className="h-3.5 w-3.5 text-[#9C7A54]" />
                        {isFa
                          ? 'در کامپیوتر فقط نمایش پیش‌نمایش و اسکن QR کد برای اجرا روی موبایل فعال است.'
                          : 'On desktop, only preview and QR launch are available (no direct downloads).'}
                      </span>
                    )}
                  </div>

                  {exhibition.items.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2DBD0] bg-white py-10 text-center text-xs text-[#6E675F]">
                      {isFa ? 'هنوز اثری برای نمایش تایید نشده است.' : 'No approved artworks yet.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {exhibition.items.map((item: ExhibitionItemRecord) => (
                        <article
                          key={item.id}
                          className="overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white"
                        >
                          <ArtworkProtectionGuard
                            enableWatermark={exhibition.enableWatermark}
                            watermarkText={exhibition.watermarkText || exhibition.sellerName}
                            viewerLabel={viewerLabel}
                            className="aspect-[4/3] bg-[#EFEBE3]"
                          >
                            <img
                              src={item.imageUrl}
                              alt={item.titleFa}
                              draggable={false}
                              loading="lazy"
                              className="h-full w-full object-contain bg-[#FAF8F4]"
                            />
                          </ArtworkProtectionGuard>
                          <div className="space-y-1.5 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="truncate text-sm font-black text-[#1C1B18]">{item.titleFa}</h4>
                              <span className="shrink-0 rounded-md bg-[#FAF8F4] px-2 py-0.5 text-[10px] font-bold text-[#7D5F3E] border border-[#E2DBD0]">
                                {item.artworkType === 'sculpture'
                                  ? isFa
                                    ? 'مجسمه'
                                    : 'Sculpture'
                                  : isFa
                                  ? 'تابلو'
                                  : 'Painting'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6E675F]">
                              {isFa ? 'صاحب اثر: ' : 'Owner: '}
                              <strong className="text-[#1C1B18]">{item.ownerName}</strong>
                            </p>
                            {item.dimensionsText && (
                              <p className="text-[11px] text-[#6E675F] tabular-nums">{item.dimensionsText}</p>
                            )}
                            {item.priceAmount != null && item.priceAmount > 0 && (
                              <p className="pt-1 text-xs font-black text-[#1C1B18] tabular-nums">
                                {item.priceAmount.toLocaleString('fa-IR')} {isFa ? 'تومان' : 'Toman'}
                              </p>
                            )}
                            {item.artworkType === 'sculpture' && item.glbUrl && (
                              <div className="mt-2 rounded-lg border border-[#E2DBD0] bg-[#FAF8F4] px-2.5 py-2 text-[10px] font-bold text-[#6E675F]">
                                {isDesktop
                                  ? isFa
                                    ? 'مدل سه‌بعدی محافظت‌شده (دانلود مستقیم غیرفعال است؛ مشاهده در محیط فقط با اسکن QR کد موبایل).'
                                    : 'Protected 3D model (direct download disabled; AR via mobile QR only).'
                                  : isFa
                                  ? 'مدل سه‌بعدی آماده مشاهده زنده (دانلود مستقیم غیرفعال است).'
                                  : 'Protected 3D model ready for live viewing (direct download disabled).'}
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
