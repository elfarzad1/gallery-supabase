import React, { useEffect, useState, useCallback } from 'react';
import {
  TicketPercent,
  Plus,
  Power,
  Trash2,
  Edit3,
  Check,
  CalendarClock,
  Sparkles,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { DiscountCoupon } from '../../types/database';
import { calculateCouponDiscount, isValidCouponCodeFormat, normalizeCouponCode } from '../../utils/coupon';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';

interface CouponManagementPanelProps {
  isFa: boolean;
}

function toDatetimeLocalValue(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): number | null {
  if (!val.trim()) return null;
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export default function CouponManagementPanel({ isFa }: CouponManagementPanelProps) {
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'expired'>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('15');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('700000');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [startsAtInput, setStartsAtInput] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [isActive, setIsActive] = useState(true);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-coupons');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setCoupons(Array.isArray(data.coupons) ? data.coupons : []);
      } else {
        const saved = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
        setCoupons(Array.isArray(saved) ? saved : []);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بارگذاری کدهای تخفیف' : 'Could not load coupons',
      });
    } finally {
      setLoading(false);
    }
  }, [isFa]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setTitle('');
    setDiscountType('percent');
    setDiscountValue('15');
    setMaxDiscountAmount('700000');
    setMinOrderAmount('0');
    setStartsAtInput('');
    setExpiresAtInput('');
    setIsActive(true);
  };

  const generateCode = () => {
    const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
    setCode(`DVX-${suffix}`);
  };

  const startEdit = (c: DiscountCoupon) => {
    setEditingId(c.id);
    setCode(c.code);
    setTitle(c.title || '');
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setMaxDiscountAmount(c.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '');
    setMinOrderAmount(String(c.minOrderAmount || 0));
    setStartsAtInput(toDatetimeLocalValue(c.startsAt));
    setExpiresAtInput(toDatetimeLocalValue(c.expiresAt));
    setIsActive(c.isActive);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericValue = Number(discountValue);
    if (!Number.isInteger(numericValue) || numericValue <= 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'مقدار تخفیف معتبر نیست' : 'Invalid discount value',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(editingId ? {} : { code: code.trim().toUpperCase() }),
        title: title.trim(),
        discountType,
        discountValue: numericValue,
        maxDiscountAmount:
          discountType === 'percent' && maxDiscountAmount.trim() !== '' ? Number(maxDiscountAmount) : null,
        minOrderAmount: minOrderAmount.trim() !== '' ? Number(minOrderAmount) : 0,
        startsAt: fromDatetimeLocalValue(startsAtInput),
        expiresAt: fromDatetimeLocalValue(expiresAtInput),
        isActive,
      };

      if (localAuthMode) {
        const res = await fetch(
          editingId ? `/api/local-coupons/${encodeURIComponent(editingId)}` : '/api/local-coupons',
          {
            method: editingId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed');
        await loadCoupons();
      } else {
        const normalizedCode = normalizeCouponCode(code);
        if (!editingId && !isValidCouponCodeFormat(normalizedCode)) {
          throw new Error(isFa ? 'فرمت کد تخفیف نامعتبر است.' : 'Invalid coupon code.');
        }
        const now = Date.now();
        let nextList: DiscountCoupon[];
        if (editingId) {
          nextList = coupons.map((c) =>
            c.id === editingId
              ? {
                  ...c,
                  title: payload.title || null,
                  discountType: payload.discountType,
                  discountValue: payload.discountValue,
                  maxDiscountAmount: payload.maxDiscountAmount,
                  minOrderAmount: payload.minOrderAmount,
                  startsAt: payload.startsAt,
                  expiresAt: payload.expiresAt,
                  isActive: payload.isActive,
                  updatedAt: now,
                }
              : c
          );
        } else {
          if (coupons.some((c) => c.code.toUpperCase() === normalizedCode)) {
            throw new Error(isFa ? 'این کد تخفیف قبلاً ثبت شده است.' : 'Coupon already exists.');
          }
          const created: DiscountCoupon = {
            id: `cpn-${now}`,
            code: normalizedCode,
            title: payload.title || null,
            discountType: payload.discountType,
            discountValue: payload.discountValue,
            maxDiscountAmount: payload.maxDiscountAmount,
            minOrderAmount: payload.minOrderAmount,
            isActive: payload.isActive,
            startsAt: payload.startsAt,
            expiresAt: payload.expiresAt,
            usedCount: 0,
            totalDiscounted: 0,
            createdAt: now,
            updatedAt: now,
          };
          nextList = [created, ...coupons];
        }
        await secureSetItem('npv_coupons', nextList, 'persistent');
        setCoupons(nextList);
      }

      resetForm();
      showAppToast({
        type: 'success',
        title: editingId
          ? isFa
            ? 'کد تخفیف بروزرسانی شد'
            : 'Coupon updated'
          : isFa
          ? 'کد تخفیف با موفقیت ایجاد شد'
          : 'Coupon created',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره کد تخفیف' : 'Could not save coupon',
        message: err?.message || '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: DiscountCoupon) => {
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-coupons/${encodeURIComponent(c.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !c.isActive }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Toggle failed');
        setCoupons((prev) => prev.map((item) => (item.id === c.id ? data.coupon : item)));
      } else {
        const nextList = coupons.map((item) =>
          item.id === c.id ? { ...item, isActive: !c.isActive, updatedAt: Date.now() } : item
        );
        await secureSetItem('npv_coupons', nextList, 'persistent');
        setCoupons(nextList);
      }
      showAppToast({
        type: 'success',
        title: !c.isActive
          ? isFa
            ? `کد ${c.code} فعال شد`
            : `${c.code} activated`
          : isFa
          ? `کد ${c.code} غیرفعال شد`
          : `${c.code} deactivated`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'تغییر وضعیت ناموفق بود' : 'Failed',
        message: err?.message || '',
      });
    }
  };

  const handleDelete = async (c: DiscountCoupon) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف کد تخفیف' : 'Delete Coupon',
      message: isFa
        ? `آیا از حذف کامل کد تخفیف «${c.code}» مطمئن هستید؟`
        : `Delete coupon "${c.code}"?`,
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-coupons/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
      } else {
        const nextList = coupons.filter((item) => item.id !== c.id);
        await secureSetItem('npv_coupons', nextList, 'persistent');
      }
      setCoupons((prev) => prev.filter((item) => item.id !== c.id));
      if (editingId === c.id) resetForm();
      showAppToast({ type: 'success', title: isFa ? 'کد تخفیف حذف شد' : 'Coupon deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف ناموفق بود' : 'Delete failed' });
    }
  };

  const previewSample = calculateCouponDiscount(
    {
      discountType,
      discountValue: Number(discountValue) || 0,
      maxDiscountAmount: discountType === 'percent' && maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null,
      minOrderAmount: Number(minOrderAmount) || 0,
    },
    10_000_000
  );

  const nowMs = Date.now();
  const filteredCoupons = coupons.filter((c) => {
    const isExpired = c.expiresAt != null && nowMs > c.expiresAt;
    if (statusFilter === 'active' && (!c.isActive || isExpired)) return false;
    if (statusFilter === 'inactive' && c.isActive) return false;
    if (statusFilter === 'expired' && !isExpired) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return c.code.toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5 text-[#1C1B18]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Create / Edit Coupon Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] pb-3">
          <div>
            <h3 className="text-sm font-black flex items-center gap-2">
              <TicketPercent className="w-5 h-5 text-[#9C7A54]" />
              <span>
                {editingId
                  ? isFa
                    ? `ویرایش کد تخفیف (${code})`
                    : `Edit Coupon (${code})`
                  : isFa
                  ? 'ساخت کد دعوت و تخفیف نمایشگاهی'
                  : 'Create Exhibition Discount Coupon'}
              </span>
            </h3>
            <p className="text-xs text-[#6E675F] mt-0.5">
              {isFa
                ? 'پشتیبانی از حالت درصدی با سقف مبلغ (مثلاً ۱۵٪ تا سقف ۷۰۰ هزار تومان) و مبلغ ثابت · محدودیت خودکار ۱ بار استفاده به ازای هر پروفایل مجموعه‌دار'
                : 'Supports capped percentage or fixed Toman discounts · Enforced once per collector profile'}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-[#E2DBD0] px-3 py-1.5 text-xs font-bold text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
            >
              {isFa ? 'انصراف از ویرایش' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {isFa ? 'کد تخفیف (حروف و اعداد انگلیسی) *' : 'Coupon Code *'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                required
                disabled={Boolean(editingId)}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="SPRING15"
                dir="ltr"
                className="flex-1 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 font-mono font-bold uppercase outline-none focus:border-[#2B2623] disabled:opacity-60"
              />
              {!editingId && (
                <button
                  type="button"
                  onClick={generateCode}
                  title={isFa ? 'تولید کد تصادفی' : 'Random code'}
                  className="rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] px-3 py-2 font-bold text-[#9C7A54] hover:bg-[#EFE5D8] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {isFa ? 'عنوان یا توضیح کمپین' : 'Campaign Title'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isFa ? 'مثلاً: تخفیف ویژه اولین انتخاب اثر' : 'First artwork welcome discount'}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">{isFa ? 'نوع تخفیف' : 'Discount Type'}</label>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-1">
              <button
                type="button"
                onClick={() => setDiscountType('percent')}
                className={`rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  discountType === 'percent' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F]'
                }`}
              >
                {isFa ? 'درصدی (٪)' : 'Percent (%)'}
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('fixed')}
                className={`rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  discountType === 'fixed' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F]'
                }`}
              >
                {isFa ? 'عددی (تومان)' : 'Fixed (Toman)'}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {discountType === 'percent'
                ? isFa
                  ? 'درصد تخفیف (۱ تا ۱۰۰) *'
                  : 'Percent (1-100) *'
                : isFa
                ? 'مبلغ تخفیف (تومان) *'
                : 'Fixed Amount (Toman) *'}
            </label>
            <input
              type="number"
              min={1}
              max={discountType === 'percent' ? 100 : undefined}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623] tabular-nums"
            />
          </div>

          {discountType === 'percent' && (
            <div>
              <label className="block font-bold text-[#9C7A54] mb-1">
                {isFa ? 'سقف کسر تخفیف (تومان — اختیاری)' : 'Max Discount Cap (Toman)'}
              </label>
              <input
                type="number"
                min={0}
                value={maxDiscountAmount}
                onChange={(e) => setMaxDiscountAmount(e.target.value)}
                placeholder={isFa ? 'مثلاً: 700000' : 'e.g. 700000'}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623] tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {isFa ? 'حداقل مبلغ سبد انتخاب آثار (تومان)' : 'Min Order Amount (Toman)'}
            </label>
            <input
              type="number"
              min={0}
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623] tabular-nums"
            />
          </div>

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {isFa ? 'شروع اعتبار (اختیاری)' : 'Starts At (Optional)'}
            </label>
            <input
              type="datetime-local"
              value={startsAtInput}
              onChange={(e) => setStartsAtInput(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623] tabular-nums"
            />
          </div>

          <div>
            <label className="block font-bold text-[#9C7A54] mb-1">
              {isFa ? 'پایان اعتبار / انقضا (اختیاری)' : 'Expires At (Optional)'}
            </label>
            <input
              type="datetime-local"
              value={expiresAtInput}
              onChange={(e) => setExpiresAtInput(e.target.value)}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 outline-none focus:border-[#2B2623] tabular-nums"
            />
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 font-bold text-[#9C7A54] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-[#E2DBD0]"
              />
              <span>{isFa ? 'کد تخفیف فعال باشد' : 'Coupon is Active'}</span>
            </label>
          </div>
        </div>

        {/* Live Calculation Simulator Box */}
        <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#9C7A54] font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isFa
                ? 'پیش‌نمایش روی سفارش ۱۰,۰۰۰,۰۰۰ تومانی:'
                : 'Preview on a 10,000,000 T order:'}
            </span>
          </div>
          <span className="font-black text-[#1C1B18] tabular-nums">
            {previewSample.valid
              ? isFa
                ? `مبلغ تخفیف: ${previewSample.discountAmount.toLocaleString('fa-IR')} تومان${
                    previewSample.cappedByMax ? ' (سقف تخفیف اعمال شد)' : ''
                  } · قابل پرداخت: ${previewSample.finalTotal.toLocaleString('fa-IR')} تومان`
                : `Discount: ${previewSample.discountAmount.toLocaleString('en-US')} T · Total: ${previewSample.finalTotal.toLocaleString('en-US')} T`
              : isFa
              ? 'مقدار تخفیف معتبر نیست یا حداقل سبد بیشتر از ۱۰ میلیون است'
              : 'Preview unavailable for current bounds'}
          </span>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-[#2B2623] px-5 py-2 text-xs font-bold text-white hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {saving
                ? isFa
                  ? 'در حال ذخیره...'
                  : 'Saving...'
                : editingId
                ? isFa
                  ? 'ذخیره تغییرات کد'
                  : 'Save Changes'
                : isFa
                ? 'ثبت و فعال‌سازی کد تخفیف'
                : 'Create Coupon'}
            </span>
          </button>
        </div>
      </form>

      {/* Coupons Toolbar */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', fa: 'همه', en: 'All' },
              { id: 'active', fa: 'فعال و معتبر', en: 'Active' },
              { id: 'inactive', fa: 'غیرفعال‌شده', en: 'Inactive' },
              { id: 'expired', fa: 'منقضی‌شده', en: 'Expired' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                statusFilter === tab.id
                  ? 'border-[#2B2623] bg-[#2B2623] text-white'
                  : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F]'
              }`}
            >
              {isFa ? tab.fa : tab.en}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isFa ? 'جستجوی کد یا عنوان...' : 'Search code or title...'}
            className="w-full min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] pr-9 pl-3 py-1.5 text-xs outline-none focus:border-[#2B2623]"
          />
        </div>
      </div>

      {/* Coupons List */}
      {loading ? (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#6E675F]">
          {isFa ? 'در حال بارگذاری کدهای تخفیف...' : 'Loading coupons...'}
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#6E675F]">
          {isFa ? 'کد تخفیفی با این مشخصات ثبت نشده است.' : 'No coupons found.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCoupons.map((c) => {
            const isExpired = c.expiresAt != null && nowMs > c.expiresAt;
            const notStarted = c.startsAt != null && nowMs < c.startsAt;
            return (
              <article
                key={c.id}
                className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  !c.isActive || isExpired ? 'border-[#E2DBD0] bg-[#FAF8F4] opacity-85' : 'border-[#E2DBD0] bg-white'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-black text-[#1C1B18] bg-[#EFEAE0] border border-[#E2DBD0] px-2.5 py-0.5 rounded-lg" dir="ltr">
                      {c.code}
                    </span>
                    <span className="rounded-lg bg-[#E8F2EC] border border-[#2F684E]/30 px-2.5 py-0.5 text-xs font-bold text-[#2F684E] tabular-nums">
                      {c.discountType === 'percent'
                        ? isFa
                          ? `${c.discountValue.toLocaleString('fa-IR')}٪${
                              c.maxDiscountAmount
                                ? ` (تا سقف ${c.maxDiscountAmount.toLocaleString('fa-IR')} تومان)`
                                : ''
                            }`
                          : `${c.discountValue}%${c.maxDiscountAmount ? ` (max ${c.maxDiscountAmount.toLocaleString('en-US')} T)` : ''}`
                        : isFa
                        ? `${c.discountValue.toLocaleString('fa-IR')} تومان ثابت`
                        : `${c.discountValue.toLocaleString('en-US')} T Fixed`}
                    </span>
                    {c.isActive ? (
                      isExpired ? (
                        <span className="rounded-lg bg-[#FAEAEA] px-2 py-0.5 text-[11px] font-bold text-[#9E3333]">
                          {isFa ? 'منقضی شده' : 'Expired'}
                        </span>
                      ) : notStarted ? (
                        <span className="rounded-lg bg-[#FAF1E2] px-2 py-0.5 text-[11px] font-bold text-[#A66E24]">
                          {isFa ? 'شروع نشده' : 'Scheduled'}
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#E8F2EC] px-2 py-0.5 text-[11px] font-bold text-[#2F684E]">
                          {isFa ? 'فعال' : 'Active'}
                        </span>
                      )
                    ) : (
                      <span className="rounded-lg bg-[#EFEAE0] px-2 py-0.5 text-[11px] font-bold text-[#6E675F]">
                        {isFa ? 'غیرفعال' : 'Disabled'}
                      </span>
                    )}
                  </div>

                  {c.title && <p className="text-xs font-bold text-[#1C1B18]">{c.title}</p>}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E675F] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {c.expiresAt
                        ? isFa
                          ? `اعتبار تا: ${new Date(c.expiresAt).toLocaleString('fa-IR')}`
                          : `Expires: ${new Date(c.expiresAt).toLocaleString('en-US')}`
                        : isFa
                        ? 'بدون محدودیت انقضا'
                        : 'No expiry'}
                    </span>
                    {c.minOrderAmount > 0 && (
                      <span>
                        {isFa
                          ? `حداقل سبد: ${c.minOrderAmount.toLocaleString('fa-IR')} تومان`
                          : `Min: ${c.minOrderAmount.toLocaleString('en-US')} T`}
                      </span>
                    )}
                    <span className="font-bold text-[#9C7A54]">
                      {isFa
                        ? `مصرف: ${(c.usedCount || 0).toLocaleString('fa-IR')} پروفایل (${(
                            c.totalDiscounted || 0
                          ).toLocaleString('fa-IR')} تومان تخفیف)`
                        : `Used: ${c.usedCount || 0} profiles`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(c)}
                    className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                      c.isActive
                        ? 'border-[#A66E24]/30 bg-[#FAF1E2] text-[#A66E24] hover:bg-[#EFE5D8]'
                        : 'border-[#2F684E]/30 bg-[#E8F2EC] text-[#2F684E] hover:bg-[#2F684E]/15'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{c.isActive ? (isFa ? 'غیرفعال کردن' : 'Disable') : isFa ? 'فعال کردن' : 'Enable'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    aria-label={isFa ? 'ویرایش' : 'Edit'}
                    className="min-h-9 inline-flex items-center justify-center rounded-xl border border-[#E2DBD0] bg-white px-2.5 text-[#9C7A54] hover:bg-[#EFEAE0] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c)}
                    aria-label={isFa ? 'حذف' : 'Delete'}
                    className="min-h-9 inline-flex items-center justify-center rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] px-2.5 text-[#9E3333] hover:bg-[#9E3333] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
