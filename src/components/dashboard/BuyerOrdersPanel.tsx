import React, { useEffect, useState, useCallback } from 'react';
import {
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  MapPin,
  TicketPercent,
  Truck,
  Ban,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { OrderRecord } from '../../types/database';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast } from '../common/Toast';
import { INPUT_LIMITS, sanitizeTextInput } from '../../utils/inputSanitizer';

interface BuyerOrdersPanelProps {
  language: 'fa' | 'en';
}

const localAuthMode = import.meta.env.VITE_LOCAL_AUTH === 'true';

export default function BuyerOrdersPanel({ language }: BuyerOrdersPanelProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'completed' | 'returns'>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [requestingOrderId, setRequestingOrderId] = useState<string | null>(null);
  const [requestType, setRequestType] = useState<'cancel' | 'return'>('cancel');
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-orders/my');
        if (!res.ok) throw new Error('Orders unavailable');
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } else {
        const localOrders = await secureGetItem<any[]>('npv_orders', []);
        const filtered = (Array.isArray(localOrders) ? localOrders : [])
          .filter((o) => !o.user_id || o.user_id === user.uid)
          .map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] }));
        setOrders(filtered);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در دریافت سفارش‌ها' : 'Could not load orders',
      });
    } finally {
      setLoading(false);
    }
  }, [user, isFa]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleSubmitReturnRequest = async (orderId: string) => {
    const trimmed = requestReason.trim();
    if (trimmed.length < 4) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'دلیل درخواست کوتاه است' : 'Reason too short',
        message: isFa ? 'لطفاً توضیح دهید چرا درخواست لغو یا مرجوعی دارید (حداقل ۴ کاراکتر).' : 'Please enter a brief reason (min 4 chars).',
      });
      return;
    }

    setSubmittingRequest(true);
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-orders/${encodeURIComponent(orderId)}/return-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: requestType, reason: trimmed }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || (isFa ? 'ثبت درخواست ناموفق بود.' : 'Request failed.'));
        }
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  return_request_status: data.order?.return_request_status || 'pending',
                  return_request_type: data.order?.return_request_type || requestType,
                  return_reason: data.order?.return_reason || trimmed,
                  return_requested_at: data.order?.return_requested_at || Date.now(),
                  return_resolved_at: null,
                  return_admin_note: null,
                }
              : o
          )
        );
      } else {
        const now = Date.now();
        const patch = {
          return_request_status: 'pending' as const,
          return_request_type: requestType,
          return_reason: trimmed,
          return_requested_at: now,
          return_resolved_at: null,
          return_admin_note: null,
        };
        const existing = await secureGetItem<any[]>('npv_orders', []);
        const next = (Array.isArray(existing) ? existing : []).map((o) =>
          o.id === orderId ? { ...o, ...patch } : o
        );
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));
      }
      setRequestingOrderId(null);
      setRequestReason('');
      showAppToast({
        type: 'success',
        title:
          requestType === 'cancel'
            ? isFa
              ? 'درخواست لغو سفارش ثبت شد'
              : 'Cancellation request submitted'
            : isFa
            ? 'درخواست مرجوعی اثر ثبت شد'
            : 'Return request submitted',
        message: isFa
          ? 'پس از بررسی توسط پشتیبانی، نتیجه در همین بخش نمایش داده می‌شود.'
          : 'Support will review your request shortly.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ثبت درخواست' : 'Submission error',
        message: err?.message || '',
      });
    } finally {
      setSubmittingRequest(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-8 text-center space-y-3 text-[#1C1B18]">
        <Package className="w-10 h-10 mx-auto text-[#9C7A54]" />
        <h3 className="text-sm font-black">
          {isFa ? 'برای پیگیری سفارش‌ها وارد حساب کاربری شوید' : 'Sign in to track your orders'}
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa
            ? 'وضعیت ارسال، جزئیات فاکتور و درخواست مرجوعی یا لغو سفارش در حساب شما ثبت می‌شود.'
            : 'View delivery progress, invoices, and return/cancellation requests.'}
        </p>
        <button
          type="button"
          onClick={() => openAuthModal?.()}
          className="min-h-10 rounded-xl bg-[#2B2623] px-5 py-2 text-xs font-bold text-white hover:bg-[#171412] transition cursor-pointer"
        >
          {isFa ? 'ورود به حساب کاربری' : 'Sign In'}
        </button>
      </div>
    );
  }

  const filteredOrders = orders.filter((o) => {
    if (filterTab === 'active') return o.status === 'submitted' || o.status === 'processing';
    if (filterTab === 'completed') return o.status === 'completed';
    if (filterTab === 'returns') return o.status === 'cancelled' || Boolean(o.return_request_status);
    return true;
  });

  const statusMeta: Record<string, { fa: string; en: string; cls: string }> = {
    submitted: { fa: 'ثبت‌شده', en: 'Submitted', cls: 'bg-[#EFE5D8] text-[#7D5F3E] border-[#9C7A54]/35' },
    processing: { fa: 'در حال بررسی و آماده‌سازی', en: 'Processing', cls: 'bg-[#FAF1E2] text-[#A66E24] border-[#A66E24]/35' },
    completed: { fa: 'تکمیل و تحویل شده', en: 'Completed', cls: 'bg-[#E8F2EC] text-[#2F684E] border-[#2F684E]/35' },
    cancelled: { fa: 'لغوشده', en: 'Cancelled', cls: 'bg-[#FAEAEA] text-[#9E3333] border-[#9E3333]/35' },
  };

  return (
    <div className="space-y-4 text-[#1C1B18]" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#9C7A54]" />
            <span>{isFa ? 'پیگیری درخواست‌ها، شناسنامه سفارش و مرجوعی/لغو' : 'Artwork Order Tracking & Return Requests'}</span>
          </h3>
          <p className="text-xs text-[#6E675F] mt-0.5">
            {isFa
              ? 'وضعیت لحظه‌ای سفارش‌های ثبت‌شده، کدهای تخفیف اعمال‌شده و ثبت درخواست لغو یا مرجوعی'
              : 'Live status of your orders, applied coupons, and cancel/return requests'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 py-1.5 text-xs font-bold text-[#9C7A54] hover:bg-[#EFEAE0] transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', fa: 'همه سفارش‌ها', en: 'All', count: orders.length },
            {
              id: 'active',
              fa: 'جاری و در حال ارسال',
              en: 'Active',
              count: orders.filter((o) => o.status === 'submitted' || o.status === 'processing').length,
            },
            {
              id: 'completed',
              fa: 'تحویل‌شده',
              en: 'Completed',
              count: orders.filter((o) => o.status === 'completed').length,
            },
            {
              id: 'returns',
              fa: 'لغو یا مرجوعی',
              en: 'Returns / Cancelled',
              count: orders.filter((o) => o.status === 'cancelled' || Boolean(o.return_request_status)).length,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer tabular-nums ${
              filterTab === tab.id
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#2B2623]'
            }`}
          >
            <span>{isFa ? tab.fa : tab.en}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                filterTab === tab.id ? 'bg-white/20 text-white' : 'bg-[#EFEAE0] text-[#9C7A54]'
              }`}
            >
              {tab.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#6E675F]">
          {isFa ? 'در حال دریافت اطلاعات سفارش‌ها...' : 'Loading orders...'}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white p-10 text-center space-y-2">
          <Package className="w-8 h-8 mx-auto text-[#9C7A54]" />
          <p className="text-xs font-bold text-[#6E675F]">
            {isFa ? 'هنوز سفارشی در این بخش ثبت نشده است.' : 'No orders found in this category.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const meta = statusMeta[order.status] || {
              fa: order.status,
              en: order.status,
              cls: 'bg-[#EFEAE0] text-[#6E675F] border-[#E2DBD0]',
            };
            const isExpanded = expandedOrderId === order.id;
            const totalPayable = Number(order.total_amount || 0);
            const couponDiscount = Number(order.coupon_discount_amount || 0);
            const subtotal =
              order.subtotal_amount != null ? Number(order.subtotal_amount) : totalPayable + couponDiscount;
            const items = Array.isArray(order.items) ? order.items : [];
            const canCancel =
              (order.status === 'submitted' || order.status === 'processing') &&
              !order.return_request_status;
            const canReturn = order.status === 'completed' && !order.return_request_status;
            const stepIndex =
              order.status === 'completed' ? 3 : order.status === 'processing' ? 2 : order.status === 'submitted' ? 1 : 0;

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#E2DBD0] bg-white p-4 sm:p-5 space-y-3.5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DBD0] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs sm:text-sm font-black text-[#1C1B18]" dir="ltr">
                        {order.invoice_number}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                        {order.status === 'completed' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : order.status === 'cancelled' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{isFa ? meta.fa : meta.en}</span>
                      </span>
                      {order.coupon_code && couponDiscount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#2F684E]/30 bg-[#E8F2EC] px-2 py-0.5 text-[10px] font-bold text-[#2F684E]">
                          <TicketPercent className="w-3 h-3" />
                          <span>{order.coupon_code}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6E675F] tabular-nums">
                      {new Date(Number(order.created_at)).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </p>
                  </div>

                  <div className="text-end space-y-0.5 tabular-nums">
                    <span className="block text-[11px] text-[#6E675F]">
                      {isFa ? 'مبلغ نهایی پرداخت:' : 'Total Paid:'}
                    </span>
                    <span className="text-sm font-black text-[#9C7A54]">
                      {totalPayable.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                    </span>
                  </div>
                </div>

                {/* Progress Track (for non-cancelled orders) */}
                {order.status !== 'cancelled' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[
                      { step: 1, fa: '۱. ثبت سفارش', en: '1. Submitted' },
                      { step: 2, fa: '۲. بررسی و آماده‌سازی', en: '2. Processing' },
                      { step: 3, fa: '۳. تکمیل و تحویل', en: '3. Completed' },
                    ].map((s) => {
                      const active = stepIndex >= s.step;
                      return (
                        <div key={s.step} className="space-y-1">
                          <div className={`h-1.5 rounded-full ${active ? 'bg-[#2B2623]' : 'bg-[#E2DBD0]'}`} />
                          <span className={`block text-[10px] font-bold ${active ? 'text-[#1C1B18]' : 'text-[#8A8177]'}`}>
                            {isFa ? s.fa : s.en}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items Preview & Toggle */}
                {items.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#6E675F] tabular-nums">
                        {isFa
                          ? `${items.length.toLocaleString('fa-IR')} ردیف اثر در این فاکتور`
                          : `${items.length} item line(s)`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#9C7A54] hover:underline cursor-pointer"
                      >
                        <span>{isExpanded ? (isFa ? 'بستن جزئیات' : 'Hide Details') : isFa ? 'مشاهده جزئیات فاکتور' : 'View Invoice Details'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5 space-y-3 text-xs">
                        <div className="space-y-2">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 rounded-lg bg-white p-2.5 border border-[#E2DBD0]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {item.product_image_url && (
                                  <img
                                    src={item.product_image_url}
                                    alt={item.product_title}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#E2DBD0]"
                                  />
                                )}
                                <div className="min-w-0">
                                  <span className="block font-bold text-[#1C1B18] truncate">
                                    {item.product_title}
                                    {item.variant_label ? ` (${item.variant_label})` : ''}
                                  </span>
                                  <span className="text-[11px] text-[#6E675F] tabular-nums">
                                    {Number(item.quantity).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ×{' '}
                                    {Number(item.unit_price).toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                                    {isFa ? 'تومان' : 'T'}
                                  </span>
                                </div>
                              </div>
                              <span className="font-black text-[#9C7A54] shrink-0 tabular-nums">
                                {(Number(item.unit_price) * Number(item.quantity)).toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                                {isFa ? 'تومان' : 'T'}
                              </span>
                            </div>
                          ))}
                        </div>

                        {couponDiscount > 0 && (
                          <div className="border-t border-[#E2DBD0] pt-2 space-y-1 tabular-nums">
                            <div className="flex justify-between text-[#6E675F]">
                              <span>{isFa ? 'جمع اقلام:' : 'Subtotal:'}</span>
                              <span>
                                {subtotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                              </span>
                            </div>
                            <div className="flex justify-between font-bold text-[#2F684E]">
                              <span>
                                {isFa ? `کد تخفیف (${order.coupon_code || ''}):` : `Coupon (${order.coupon_code || ''}):`}
                              </span>
                              <span>
                                −{couponDiscount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="border-t border-[#E2DBD0] pt-2 space-y-1 text-[11px] text-[#6E675F]">
                          <div className="flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#9C7A54] shrink-0 mt-0.5" />
                            <span>
                              {order.customer_name} ({order.customer_phone}) — {order.shipping_address}
                            </span>
                          </div>
                          {order.receipt_number && (
                            <div className="tabular-nums">
                              {isFa ? 'کد پیگیری بانکی:' : 'Bank Reference:'}{' '}
                              <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                                {order.receipt_number}
                              </span>
                            </div>
                          )}
                          {typeof order.shipping_latitude === 'number' && typeof order.shipping_longitude === 'number' && (
                            <div>
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${order.shipping_latitude}&mlon=${order.shipping_longitude}#map=16/${order.shipping_latitude}/${order.shipping_longitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#9C7A54] hover:underline"
                              >
                                <MapPin className="w-3 h-3" />
                                <span>{isFa ? 'موقعیت ثبت‌شده روی نقشه' : 'Saved Map Location'}</span>
                              </a>
                            </div>
                          )}
                          {order.notes && <div className="text-[#6E675F]">{order.notes}</div>}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Existing Return / Cancellation Request Box */}
                {order.return_request_status && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      order.return_request_status === 'approved'
                        ? 'border-[#2F684E]/30 bg-[#E8F2EC]/80 text-[#2F684E]'
                        : order.return_request_status === 'rejected'
                        ? 'border-[#9E3333]/30 bg-[#FAEAEA]/80 text-[#9E3333]'
                        : 'border-[#A66E24]/30 bg-[#FAF1E2]/80 text-[#A66E24]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-black">
                      <span className="flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {order.return_request_type === 'cancel'
                            ? isFa
                              ? 'درخواست لغو سفارش'
                              : 'Cancellation Request'
                            : isFa
                            ? 'درخواست مرجوعی اثر'
                            : 'Return Request'}
                          {' · '}
                          {order.return_request_status === 'pending'
                            ? isFa
                              ? 'در انتظار بررسی پشتیبانی'
                              : 'Pending Review'
                            : order.return_request_status === 'approved'
                            ? isFa
                              ? 'تایید شد'
                              : 'Approved'
                            : isFa
                            ? 'رد شد'
                            : 'Rejected'}
                        </span>
                      </span>
                      {order.return_requested_at && (
                        <span className="text-[10px] font-medium tabular-nums">
                          {new Date(Number(order.return_requested_at)).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      )}
                    </div>
                    {order.return_reason && (
                      <p className="text-[11px] leading-relaxed">
                        <span className="font-bold">{isFa ? 'توضیح شما: ' : 'Your reason: '}</span>
                        {order.return_reason}
                      </p>
                    )}
                    {order.return_admin_note && (
                      <p className="text-[11px] leading-relaxed font-bold border-t border-black/10 pt-1 mt-1">
                        {isFa ? `پاسخ پشتیبانی: ${order.return_admin_note}` : `Support Note: ${order.return_admin_note}`}
                      </p>
                    )}
                  </div>
                )}

                {/* Action to submit return or cancellation */}
                {(canCancel || canReturn) && (
                  <div className="pt-1">
                    {requestingOrderId === order.id ? (
                      <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-[#1C1B18]">
                            {requestType === 'cancel'
                              ? isFa
                                ? 'ثبت درخواست لغو سفارش'
                                : 'Request Order Cancellation'
                              : isFa
                              ? 'ثبت درخواست مرجوعی اثر'
                              : 'Request Artwork Return'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRequestingOrderId(null);
                              setRequestReason('');
                            }}
                            className="text-[11px] font-bold text-[#6E675F] hover:text-[#1C1B18] cursor-pointer"
                          >
                            {isFa ? 'بستن' : 'Close'}
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          maxLength={INPUT_LIMITS.message}
                          value={requestReason}
                          onChange={(e) => setRequestReason(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.message, multiline: true }))}
                          placeholder={
                            requestType === 'cancel'
                              ? isFa
                                ? 'دلیل درخواست لغو سفارش را بنویسید...'
                                : 'Why do you want to cancel this order?'
                              : isFa
                              ? 'علت مرجوعی (مثلاً مغایرت سایز، ایراد ظاهری و...) را توضیح دهید...'
                              : 'Please describe the reason for returning...'
                          }
                          className="w-full rounded-xl border border-[#E2DBD0] bg-white p-2.5 text-xs outline-none focus:border-[#9C7A54]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={submittingRequest}
                            onClick={() => void handleSubmitReturnRequest(order.id)}
                            className="min-h-9 rounded-xl bg-[#2B2623] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
                          >
                            {submittingRequest
                              ? isFa
                                ? 'در حال ثبت...'
                                : 'Submitting...'
                              : isFa
                              ? 'ارسال درخواست'
                              : 'Submit Request'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setRequestingOrderId(order.id);
                              setRequestType('cancel');
                              setRequestReason('');
                            }}
                            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] px-3 py-1.5 text-xs font-bold text-[#9E3333] hover:bg-[#9E3333]/15 transition cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{isFa ? 'درخواست لغو سفارش' : 'Request Cancellation'}</span>
                          </button>
                        )}
                        {canReturn && (
                          <button
                            type="button"
                            onClick={() => {
                              setRequestingOrderId(order.id);
                              setRequestType('return');
                              setRequestReason('');
                            }}
                            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-[#A66E24]/30 bg-[#FAF1E2] px-3 py-1.5 text-xs font-bold text-[#A66E24] hover:bg-[#A66E24]/15 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isFa ? 'درخواست مرجوعی اثر' : 'Request Return'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
