import React, { useEffect, useState } from 'react';
import { OrderRecord } from '../../types/database';
import { TicketPercent, RotateCcw, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { showAppToast } from '../common/Toast';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';

export function LocalOrdersPanel({ isFa, canManage = false }: { isFa: boolean; canManage?: boolean }) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'returns'>('all');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (localAuthMode) {
      fetch('/api/local-orders')
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('Orders unavailable'))))
        .then((data) => {
          if (active) setOrders(Array.isArray(data.orders) ? data.orders : []);
        })
        .catch(() => {
          if (active) setError(isFa ? 'دریافت سفارش‌ها ناموفق بود.' : 'Could not load orders.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      secureGetItem<OrderRecord[]>('npv_orders', [])
        .then((stored) => {
          if (active) {
            setOrders(
              (Array.isArray(stored) ? stored : []).map((o) => ({
                ...o,
                items: Array.isArray(o.items) ? o.items : [],
              }))
            );
          }
        })
        .catch(() => {
          if (active) setError(isFa ? 'دریافت سفارش‌ها ناموفق بود.' : 'Could not load orders.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [isFa]);

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    setError('');
    try {
      if (localAuthMode) {
        const response = await fetch(`/api/local-orders/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        if (!response.ok) throw new Error('Status update failed');
        setOrders((current) => current.map((order) => (order.id === id ? { ...order, status } : order)));
      } else {
        const stored = await secureGetItem<OrderRecord[]>('npv_orders', []);
        const next = (Array.isArray(stored) ? stored : []).map((order) =>
          order.id === id ? { ...order, status } : order
        );
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders(next.map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] })));
      }
      showAppToast({ type: 'success', title: isFa ? 'وضعیت سفارش بروزرسانی شد' : 'Order status updated' });
    } catch {
      setError(isFa ? 'تغییر وضعیت سفارش ناموفق بود.' : 'Could not update the order status.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleReturnDecision = async (id: string, decision: 'approved' | 'rejected') => {
    setUpdatingId(id);
    try {
      const adminNote = (adminNotes[id] || '').trim();
      if (localAuthMode) {
        const response = await fetch(`/api/local-orders/${encodeURIComponent(id)}/return-request`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, adminNote }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Failed');
        setOrders((current) =>
          current.map((order) => (order.id === id ? { ...order, ...data.order } : order))
        );
      } else {
        const nowMs = Date.now();
        const stored = await secureGetItem<OrderRecord[]>('npv_orders', []);
        const next = (Array.isArray(stored) ? stored : []).map((order) => {
          if (order.id !== id) return order;
          return {
            ...order,
            return_request_status: decision,
            return_admin_note: adminNote || null,
            return_resolved_at: nowMs,
            ...(decision === 'approved' && order.return_request_type === 'cancel' ? { status: 'cancelled' } : {}),
          };
        });
        await secureSetItem('npv_orders', next, 'persistent');
        setOrders(next.map((o) => ({ ...o, items: Array.isArray(o.items) ? o.items : [] })));
      }
      showAppToast({
        type: 'success',
        title:
          decision === 'approved'
            ? isFa
              ? 'درخواست تایید شد'
              : 'Request approved'
            : isFa
            ? 'درخواست رد شد'
            : 'Request rejected',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بررسی درخواست' : 'Review failed',
        message: err?.message || '',
      });
    } finally {
      setUpdatingId('');
    }
  };

  const labels: Record<string, string> = isFa
    ? { submitted: 'ثبت‌شده', processing: 'در حال بررسی', completed: 'تکمیل‌شده', cancelled: 'لغوشده' }
    : { submitted: 'Submitted', processing: 'Processing', completed: 'Completed', cancelled: 'Cancelled' };

  const pendingReturnsCount = orders.filter((o) => o.return_request_status === 'pending').length;
  const displayedOrders =
    filterMode === 'returns' ? orders.filter((o) => Boolean(o.return_request_status)) : orders;

  return (
    <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-black text-[#1C1B18]">{isFa ? 'سفارش‌های ثبت‌شده' : 'Submitted orders'}</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-8 rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer tabular-nums ${
              filterMode === 'all'
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F]'
            }`}
          >
            {isFa ? `همه (${orders.length.toLocaleString('fa-IR')})` : `All (${orders.length})`}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('returns')}
            className={`min-h-8 rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer tabular-nums ${
              filterMode === 'returns'
                ? 'border-[#2B2623] bg-[#2B2623] text-white'
                : pendingReturnsCount > 0
                ? 'border-[#A66E24]/35 bg-[#FAF1E2] text-[#A66E24]'
                : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#6E675F]'
            }`}
          >
            {isFa
              ? `درخواست‌های مرجوعی/لغو (${pendingReturnsCount.toLocaleString('fa-IR')} جدید)`
              : `Returns/Cancels (${pendingReturnsCount} pending)`}
          </button>
        </div>
      </div>

      {loading && <p className="text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</p>}
      {error && (
        <p role="alert" className="text-sm text-[#9E3333]">
          {error}
        </p>
      )}
      {!loading && !error && displayedOrders.length === 0 && (
        <p className="text-xs text-[#6E675F]">{isFa ? 'سفارشی ثبت نشده است.' : 'No orders yet.'}</p>
      )}

      {displayedOrders.map((order) => {
        const couponDiscount = Number(order.coupon_discount_amount || 0);
        const subtotal = Number(order.subtotal_amount || order.total_amount || 0);
        return (
          <article key={order.id} className="rounded-xl border border-[#E2DBD0] p-4 text-xs sm:text-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold">
                {isFa ? 'شماره فاکتور:' : 'Invoice:'} <span dir="ltr">{order.invoice_number}</span>
              </div>
              {order.coupon_code && couponDiscount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#2F684E]/30 bg-[#E8F2EC] px-2 py-0.5 text-[11px] font-bold text-[#2F684E] tabular-nums">
                  <TicketPercent className="w-3.5 h-3.5" />
                  <span>
                    {order.coupon_code} (−{couponDiscount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'})
                  </span>
                </span>
              )}
            </div>
            <div>
              {order.customer_name} — <span dir="ltr">{order.customer_phone}</span>
            </div>
            <div className="text-xs text-[#6E675F]">{order.shipping_address}</div>
            <div className="text-xs text-[#8A8177] tabular-nums">
              {new Date(Number(order.created_at)).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </div>
            <div className="text-xs">
              {isFa ? 'وضعیت:' : 'Status:'}{' '}
              {canManage ? (
                <select
                  aria-label={isFa ? 'وضعیت سفارش' : 'Order status'}
                  value={order.status}
                  disabled={Boolean(updatingId)}
                  onChange={(event) => void updateStatus(order.id, event.target.value)}
                  className="rounded-lg border border-[#E2DBD0] p-1 text-xs"
                >
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                labels[order.status] || order.status
              )}
            </div>
            <ul className="space-y-1 text-xs text-[#1C1B18]">
              {order.items.map((item) => (
                <li key={item.id}>
                  {item.product_title}
                  {item.variant_label ? ` (${item.variant_label})` : ''} × {item.quantity} —{' '}
                  {Number(item.unit_price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                </li>
              ))}
            </ul>
            <div className="font-bold text-xs sm:text-sm tabular-nums space-y-0.5">
              {couponDiscount > 0 && canManage && (
                <div className="text-[11px] font-normal text-[#6E675F]">
                  {isFa ? 'جمع قبل از کد تخفیف:' : 'Subtotal:'} {subtotal.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                  {isFa ? 'تومان' : 'T'}
                </div>
              )}
              <div>
                {isFa ? 'جمع قابل پرداخت:' : 'Displayed total:'}{' '}
                {Number(order.total_amount).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
              </div>
            </div>
            {order.notes && (
              <div className="text-xs text-[#6E675F]" dir="auto">
                {order.notes}
              </div>
            )}

            {/* Buyer Return / Cancel Request Section */}
            {order.return_request_status && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  order.return_request_status === 'approved'
                    ? 'border-[#2F684E]/30 bg-[#E8F2EC]/80'
                    : order.return_request_status === 'rejected'
                    ? 'border-[#9E3333]/30 bg-[#FAEAEA]/80'
                    : 'border-[#A66E24]/30 bg-[#FAF1E2]/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-black">
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {order.return_request_type === 'cancel'
                        ? isFa
                          ? 'درخواست لغو مجموعه‌دار'
                          : 'Collector Cancellation Request'
                        : isFa
                        ? 'درخواست مرجوعی مجموعه‌دار'
                        : 'Collector Return Request'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {order.return_request_status === 'approved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2F684E]" />
                    ) : order.return_request_status === 'rejected' ? (
                      <XCircle className="w-3.5 h-3.5 text-[#9E3333]" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#A66E24]" />
                    )}
                    <span>
                      {order.return_request_status === 'pending'
                        ? isFa
                          ? 'در انتظار بررسی'
                          : 'Pending'
                        : order.return_request_status === 'approved'
                        ? isFa
                          ? 'تاییدشده'
                          : 'Approved'
                        : isFa
                        ? 'ردشده'
                        : 'Rejected'}
                    </span>
                  </span>
                </div>

                {order.return_reason && (
                  <p className="text-[#1C1B18]">
                    <strong>{isFa ? 'دلیل مجموعه‌دار: ' : 'Reason: '}</strong>
                    {order.return_reason}
                  </p>
                )}

                {order.return_admin_note && (
                  <p className="text-[#6E675F]">
                    <strong>{isFa ? 'پاسخ ادمین: ' : 'Admin note: '}</strong>
                    {order.return_admin_note}
                  </p>
                )}

                {canManage && order.return_request_status === 'pending' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={adminNotes[order.id] || ''}
                      onChange={(e) => setAdminNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      placeholder={isFa ? 'توضیح ادمین برای مجموعه‌دار (اختیاری)...' : 'Note for collector (optional)...'}
                      className="flex-1 min-w-[180px] rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handleReturnDecision(order.id, 'approved')}
                      className="min-h-8 rounded-lg bg-[#2F684E] px-3 py-1 text-xs font-bold text-white hover:bg-[#234F3B] disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'تایید درخواست' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => void handleReturnDecision(order.id, 'rejected')}
                      className="min-h-8 rounded-lg bg-[#9E3333] px-3 py-1 text-xs font-bold text-white hover:bg-[#7E2626] disabled:opacity-50 cursor-pointer"
                    >
                      {isFa ? 'رد درخواست' : 'Reject'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

