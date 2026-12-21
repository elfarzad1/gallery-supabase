import React, { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Landmark, Settings, Ticket, X } from 'lucide-react';
import {
  DEFAULT_EXHIBITION_CONFIG,
  type ExhibitionConfig,
  type ExhibitionHostingPaymentStatus,
  type ExhibitionRecord,
  type ExhibitionStatus,
} from '../../../utils/exhibitionRules';

interface AdminTicketItem {
  id: string;
  exhibitionId: string;
  userId: string;
  userName: string;
  ticketCode: string;
  amountPaid: number;
  receiptNumber: string | null;
  status: 'pending' | 'paid' | 'revoked';
  issuedAt: number;
  expiresAt: number;
}

interface AdminExhibitionsPanelProps {
  isFa: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
  onPendingCountChange?: (count: number) => void;
}

export default function AdminExhibitionsPanel({
  isFa,
  onNotify,
  onPendingCountChange,
}: AdminExhibitionsPanelProps) {
  const [subTab, setSubTab] = useState<'exhibitions' | 'tickets' | 'settings'>('exhibitions');
  const [loading, setLoading] = useState(true);
  const [exhibitions, setExhibitions] = useState<ExhibitionRecord[]>([]);
  const [tickets, setTickets] = useState<AdminTicketItem[]>([]);
  const [config, setConfig] = useState<ExhibitionConfig>(DEFAULT_EXHIBITION_CONFIG);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/exhibitions/admin/all', { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const list = Array.isArray(data?.exhibitions) ? data.exhibitions : [];
        const tList = Array.isArray(data?.tickets) ? data.tickets : [];
        setExhibitions(list);
        setTickets(tList);
        if (data?.config) setConfig(data.config);
        const pendingEx = list.filter((e: ExhibitionRecord) => e.status === 'pending_review').length;
        const pendingTk = tList.filter((t: AdminTicketItem) => t.status === 'pending').length;
        onPendingCountChange?.(pendingEx + pendingTk);
      } else if (res.status !== 404) {
        onNotify(data?.error || (isFa ? 'خطا در دریافت لیست نمایشگاه‌ها.' : 'Failed loading exhibitions.'), true);
      }
    } catch {
      onNotify(isFa ? 'خطای ارتباط با سرور.' : 'Network error.', true);
    } finally {
      setLoading(false);
    }
  }, [isFa, onNotify, onPendingCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleReviewExhibition = async (
    id: string,
    status: ExhibitionStatus,
    hostingPaymentStatus?: ExhibitionHostingPaymentStatus,
    approvePendingItems = false
  ) => {
    try {
      const res = await fetch(`/api/exhibitions/admin/${encodeURIComponent(id)}/review`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          hostingPaymentStatus,
          adminNote: adminNotes[id] ?? undefined,
          approvePendingItems,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || (isFa ? 'به‌روزرسانی وضعیت ناموفق بود.' : 'Update failed.'), true);
        return;
      }
      onNotify(isFa ? 'وضعیت نمایشگاه با موفقیت ذخیره شد.' : 'Exhibition updated.');
      await loadAll();
    } catch {
      onNotify(isFa ? 'خطای ارتباط با سرور.' : 'Network error.', true);
    }
  };

  const handleReviewItem = async (exId: string, itemId: string, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch(
        `/api/exhibitions/admin/${encodeURIComponent(exId)}/items/${encodeURIComponent(itemId)}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      );
      if (!res.ok) {
        onNotify(isFa ? 'تغییر وضعیت اثر ناموفق بود.' : 'Failed updating artwork.', true);
        return;
      }
      onNotify(isFa ? 'وضعیت اثر به‌روزرسانی شد.' : 'Artwork updated.');
      await loadAll();
    } catch {
      onNotify(isFa ? 'خطای ارتباط با سرور.' : 'Network error.', true);
    }
  };

  const handleTicketAction = async (ticketId: string, status: 'paid' | 'revoked') => {
    try {
      const res = await fetch(`/api/exhibitions/admin/tickets/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        onNotify(isFa ? 'تغییر وضعیت بلیط ناموفق بود.' : 'Ticket update failed.', true);
        return;
      }
      onNotify(
        status === 'paid'
          ? isFa
            ? 'بلیط تایید شد و بازه اعتبار آن از هم‌اکنون آغاز گردید.'
            : 'Ticket approved.'
          : isFa
          ? 'بلیط لغو شد.'
          : 'Ticket revoked.'
      );
      await loadAll();
    } catch {
      onNotify(isFa ? 'خطای ارتباط با سرور.' : 'Network error.', true);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch('/api/exhibitions/config', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data?.error || (isFa ? 'ذخیره تنظیمات ناموفق بود.' : 'Failed saving settings.'), true);
        return;
      }
      if (data?.config) setConfig(data.config);
      onNotify(isFa ? 'سقف آثار و تعرفه برگزاری نمایشگاه ذخیره شد.' : 'Settings saved.');
    } catch {
      onNotify(isFa ? 'خطای ارتباط با سرور.' : 'Network error.', true);
    } finally {
      setSavingConfig(false);
    }
  };

  const pendingExhibitions = exhibitions.filter((e) => e.status === 'pending_review').length;
  const pendingTickets = tickets.filter((t) => t.status === 'pending').length;

  return (
    <div className="space-y-4" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DBD0] bg-white p-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-[#1C1B18]">
            <Landmark className="h-5 w-5 text-[#9C7A54]" />
            <span>{isFa ? 'تایید نمایشگاه‌ها و آثار' : 'Exhibition & Artwork Approval'}</span>
          </h3>
          <p className="mt-1 text-xs text-[#6E675F]">
            {isFa
              ? 'مدیریت درخواست‌های نمایشگاه، بررسی تک‌تک آثار، تایید هزینه برگزاری، بلیط‌های ورود و تنظیم سقف و تعرفه‌ها.'
              : 'Review exhibition requests, individual artworks, hosting fees, visitor tickets, and quotas.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('exhibitions')}
            className={`min-h-9 rounded-xl px-3.5 text-xs font-bold cursor-pointer ${
              subTab === 'exhibitions'
                ? 'bg-[#2B2623] text-white'
                : 'border border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18]'
            }`}
          >
            {isFa ? 'نمایشگاه‌ها و آثار' : 'Exhibitions'}
            {pendingExhibitions > 0 && ` (${pendingExhibitions})`}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tickets')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer ${
              subTab === 'tickets'
                ? 'bg-[#2B2623] text-white'
                : 'border border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18]'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>
              {isFa ? 'تایید بلیط‌ها' : 'Tickets'}
              {pendingTickets > 0 && ` (${pendingTickets})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer ${
              subTab === 'settings'
                ? 'bg-[#2B2623] text-white'
                : 'border border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18]'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{isFa ? 'تنظیمات سقف و تعرفه' : 'Quotas & Fees'}</span>
          </button>
        </div>
      </div>

      {subTab === 'exhibitions' && (
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white py-12 text-center text-xs text-[#6E675F]">
              {isFa ? 'در حال بارگذاری...' : 'Loading...'}
            </div>
          ) : exhibitions.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DBD0] bg-white py-12 text-center text-xs text-[#6E675F]">
              {isFa ? 'هیچ درخواست نمایشگاهی ثبت نشده است.' : 'No exhibition requests found.'}
            </div>
          ) : (
            exhibitions.map((ex) => (
              <div key={ex.id} className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex gap-4 min-w-0">
                    <img
                      src={ex.coverUrl}
                      alt={ex.titleFa}
                      className="h-20 w-28 shrink-0 rounded-xl object-cover border border-[#E2DBD0]"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-black text-[#1C1B18]">{ex.titleFa}</h4>
                        <span className="rounded-md bg-[#FAF8F4] border border-[#E2DBD0] px-2 py-0.5 text-[10px] font-bold">
                          {ex.status === 'approved'
                            ? 'تاییدشده'
                            : ex.status === 'rejected'
                            ? 'رد شده'
                            : ex.status === 'archived'
                            ? 'بایگانی'
                            : 'در انتظار تایید'}
                        </span>
                        <span className="rounded-md bg-[#EFE5D8] px-2 py-0.5 text-[10px] font-bold text-[#7D5F3E]">
                          {ex.artStyle}
                        </span>
                      </div>
                      <p className="text-xs text-[#6E675F]">
                        {ex.sellerName} · اعلام‌شده: {ex.declaredTotalCount} اثر ({ex.declaredPaintingCount} تابلو /{' '}
                        {ex.declaredSculptureCount} مجسمه) · واترمارک:{' '}
                        <strong>{ex.enableWatermark ? 'فعال' : 'غیرفعال'}</strong>
                      </p>
                      <p className="text-xs text-[#1C1B18] tabular-nums">
                        هزینه برگزاری: <strong>{ex.hostingFeeAmount.toLocaleString('fa-IR')} تومان</strong> ({ex.hostingPaymentStatus})
                        {ex.hostingReceiptNumber ? ` · رسید: ${ex.hostingReceiptNumber}` : ''}
                        {' · '}
                        {ex.ticketPrice > 0
                          ? `بلیط: ${ex.ticketPrice.toLocaleString('fa-IR')} تومان (${ex.ticketValidityHours} ساعت)`
                          : 'ورود رایگان'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Individual artworks review */}
                {ex.items && ex.items.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 border-t border-[#F0EBE2] pt-3">
                    {ex.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={item.imageUrl}
                            alt={item.titleFa}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover border border-[#E2DBD0]"
                          />
                          <div className="min-w-0 text-[11px]">
                            <div className="truncate font-bold text-[#1C1B18]">{item.titleFa}</div>
                            <div className="truncate text-[#6E675F]">
                              {item.ownerName} · {item.artworkType === 'sculpture' ? 'مجسمه' : 'تابلو'}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => void handleReviewItem(ex.id, item.id, 'approved')}
                            title="تایید اثر"
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer ${
                              item.status === 'approved'
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-[#E2DBD0] bg-white text-emerald-700'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewItem(ex.id, item.id, 'rejected')}
                            title="رد اثر"
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer ${
                              item.status === 'rejected'
                                ? 'border-[#9E3333] bg-[#9E3333] text-white'
                                : 'border-[#E2DBD0] bg-white text-[#9E3333]'
                            }`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EBE2] pt-3">
                  <input
                    type="text"
                    value={adminNotes[ex.id] ?? ex.adminNote ?? ''}
                    onChange={(e) => setAdminNotes((prev) => ({ ...prev, [ex.id]: e.target.value }))}
                    placeholder={isFa ? 'یادداشت مدیر برای هنرمند (اختیاری)' : 'Optional admin note'}
                    className="min-h-9 flex-1 min-w-[200px] rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleReviewExhibition(ex.id, 'approved', 'paid', true)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isFa ? 'تایید نمایشگاه و آثار و پرداخت' : 'Approve All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewExhibition(ex.id, ex.status, 'waived', false)}
                    className="min-h-9 rounded-xl border border-[#9C7A54] bg-white px-3 text-xs font-bold text-[#7D5F3E] cursor-pointer"
                  >
                    {isFa ? 'معافیت هزینه' : 'Waive Fee'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewExhibition(ex.id, 'rejected')}
                    className="min-h-9 rounded-xl border border-[#9E3333]/40 bg-white px-3 text-xs font-bold text-[#9E3333] hover:bg-[#9E3333]/5 cursor-pointer"
                  >
                    {isFa ? 'رد نمایشگاه' : 'Reject'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'tickets' && (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4">
          {tickets.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#6E675F]">
              {isFa ? 'هیچ بلیطی ثبت نشده است.' : 'No tickets yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2DBD0] text-start text-[#6E675F]">
                    <th className="p-2.5 text-start">{isFa ? 'کد بلیط' : 'Code'}</th>
                    <th className="p-2.5 text-start">{isFa ? 'کاربر' : 'Visitor'}</th>
                    <th className="p-2.5 text-start">{isFa ? 'مبلغ' : 'Amount'}</th>
                    <th className="p-2.5 text-start">{isFa ? 'رسید' : 'Receipt'}</th>
                    <th className="p-2.5 text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                    <th className="p-2.5 text-start">{isFa ? 'اقدام' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id} className="border-b border-[#F0EBE2]">
                      <td className="p-2.5 font-mono font-bold">{t.ticketCode}</td>
                      <td className="p-2.5">{t.userName}</td>
                      <td className="p-2.5 tabular-nums">{t.amountPaid.toLocaleString('fa-IR')} تومان</td>
                      <td className="p-2.5 font-mono">{t.receiptNumber || '—'}</td>
                      <td className="p-2.5 font-bold">
                        {t.status === 'paid' ? 'فعال' : t.status === 'revoked' ? 'لغو شده' : 'در انتظار تایید'}
                      </td>
                      <td className="p-2.5">
                        <div className="flex gap-1.5">
                          {t.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => void handleTicketAction(t.id, 'paid')}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              {isFa ? 'تایید و فعال‌سازی' : 'Approve'}
                            </button>
                          )}
                          {t.status !== 'revoked' && (
                            <button
                              type="button"
                              onClick={() => void handleTicketAction(t.id, 'revoked')}
                              className="rounded-lg border border-[#9E3333]/40 px-2.5 py-1 text-[11px] font-bold text-[#9E3333] cursor-pointer"
                            >
                              {isFa ? 'لغو' : 'Revoke'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'settings' && (
        <form onSubmit={handleSaveConfig} className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4 max-w-2xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">{isFa ? 'حداکثر تعداد کل آثار در هر نمایشگاه' : 'Max Artworks per Exhibition'}</label>
              <input
                type="number"
                min={1}
                max={200}
                value={config.maxArtworksPerExhibition}
                onChange={(e) => setConfig((c) => ({ ...c, maxArtworksPerExhibition: Number(e.target.value) || 1 }))}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isFa ? 'حداکثر تعداد مجسمه در هر نمایشگاه' : 'Max Sculptures per Exhibition'}</label>
              <input
                type="number"
                min={0}
                max={50}
                value={config.maxSculpturesPerExhibition}
                onChange={(e) => setConfig((c) => ({ ...c, maxSculpturesPerExhibition: Number(e.target.value) || 0 }))}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isFa ? 'هزینه پایه برگزاری (تومان)' : 'Base Hosting Fee (Toman)'}</label>
              <input
                type="number"
                min={0}
                value={config.baseHostingFee}
                onChange={(e) => setConfig((c) => ({ ...c, baseHostingFee: Number(e.target.value) || 0 }))}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isFa ? 'تعرفه به ازای هر تابلو (تومان)' : 'Fee per Painting (Toman)'}</label>
              <input
                type="number"
                min={0}
                value={config.feePerPainting}
                onChange={(e) => setConfig((c) => ({ ...c, feePerPainting: Number(e.target.value) || 0 }))}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isFa ? 'تعرفه به ازای هر مجسمه (تومان)' : 'Fee per Sculpture (Toman)'}</label>
              <input
                type="number"
                min={0}
                value={config.feePerSculpture}
                onChange={(e) => setConfig((c) => ({ ...c, feePerSculpture: Number(e.target.value) || 0 }))}
                className="min-h-10 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingConfig}
            className="min-h-10 rounded-xl bg-[#2B2623] px-5 text-xs font-bold text-white hover:bg-[#1C1B18] disabled:opacity-60 cursor-pointer"
          >
            {savingConfig ? (isFa ? 'در حال ذخیره...' : 'Saving...') : isFa ? 'ذخیره تنظیمات نمایشگاه' : 'Save Settings'}
          </button>
        </form>
      )}
    </div>
  );
}
