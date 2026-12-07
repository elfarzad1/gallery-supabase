import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  Globe,
  Laptop,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  Users,
} from 'lucide-react';
import { getAuthHeaders } from '../../../utils/authHeaders';

type VisitorRole = 'guest' | 'visitor' | 'seller' | 'admin';
type DeviceType = 'mobile' | 'tablet' | 'desktop';

interface VisitorLogItem {
  id: string;
  sessionId: string;
  userId: string | null;
  userDisplayName: string | null;
  role: VisitorRole;
  deviceType: DeviceType;
  os: string;
  browser: string;
  viewportWidth: number | null;
  path: string;
  productId: string | null;
  durationSec: number;
  hourOfDay: number;
  referrerHost: string | null;
  createdAt: number;
}

interface VisitorAnalyticsReport {
  days: number;
  summary: {
    totalVisits: number;
    uniqueSessions: number;
    authenticatedVisits: number;
    guestVisits: number;
    avgDurationSec: number;
    totalDurationSec: number;
    peakHour: number | null;
  };
  roleBreakdown: Array<{ role: VisitorRole; visits: number; avgDurationSec: number }>;
  hourlyUsage: Array<{ hour: number; visits: number; avgDurationSec: number }>;
  deviceBreakdown: Array<{ deviceType: DeviceType; visits: number; sharePct: number }>;
  osBreakdown: Array<{ os: string; visits: number }>;
  browserBreakdown: Array<{ browser: string; visits: number }>;
  topPaths: Array<{ path: string; visits: number; avgDurationSec: number }>;
  recentLogs: VisitorLogItem[];
}

interface AdminVisitorAnalyticsPanelProps {
  isFa: boolean;
  onNotify?: (msg: string, isError?: boolean) => void;
}

function formatDuration(sec: number, isFa: boolean): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return isFa ? `${s.toLocaleString('fa-IR')} ثانیه` : `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return isFa
    ? `${m.toLocaleString('fa-IR')} دقیقه${rem > 0 ? ` و ${rem.toLocaleString('fa-IR')} ثانیه` : ''}`
    : `${m}m ${rem}s`;
}

function formatRoleLabel(role: VisitorRole, isFa: boolean): string {
  switch (role) {
    case 'admin':
      return isFa ? 'مدیر کل' : 'Admin';
    case 'seller':
      return isFa ? 'هنرمند / نگارخانه' : 'Artist / Gallery';
    case 'visitor':
      return isFa ? 'کاربر عضو / مجموعه‌دار' : 'Registered Collector';
    default:
      return isFa ? 'مهمان (بدون ورود)' : 'Guest';
  }
}

function formatDeviceLabel(device: DeviceType, isFa: boolean): string {
  if (device === 'mobile') return isFa ? 'موبایل' : 'Mobile';
  if (device === 'tablet') return isFa ? 'تبلت' : 'Tablet';
  return isFa ? 'کامپیوتر' : 'Desktop';
}

export default function AdminVisitorAnalyticsPanel({
  isFa,
  onNotify,
}: AdminVisitorAnalyticsPanelProps) {
  const [days, setDays] = useState<number>(7);
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<VisitorAnalyticsReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        days: String(days),
        role: roleFilter,
        deviceType: deviceFilter,
        limit: '100',
      });
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/visitor-analytics?${qs.toString()}`, { headers });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || (isFa ? 'خطا در دریافت آمار بازدیدکنندگان' : 'Failed loading analytics'));
      }
      const data = (await res.json()) as VisitorAnalyticsReport;
      setReport(data);
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'خطا در دریافت گزارش' : 'Error fetching report');
      setError(msg);
      onNotify?.(msg, true);
    } finally {
      setLoading(false);
    }
  }, [days, roleFilter, deviceFilter, isFa, onNotify]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const maxHourlyVisits = Math.max(
    1,
    ...(report?.hourlyUsage || []).map((item) => item.visits)
  );

  return (
    <div className="space-y-5" data-testid="admin-visitor-analytics-panel">
      {/* Header & Filter Controls */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
          <div>
            <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#9C7A54]" />
              <span>
                {isFa
                  ? 'لاگ جامع و تحلیل رفتار بازدیدکنندگان'
                  : 'Visitor Behavioral Logs & Traffic Analytics'}
              </span>
            </h3>
            <p className="text-xs text-[#6E675F] mt-0.5">
              {isFa
                ? 'پایش نقش کاربران، ساعات اوج مصرف (به وقت تهران)، نوع دیوایس، مرورگر و میزان ماندگاری در صفحات'
                : 'Track visitor roles, hourly Tehran usage patterns, devices, browsers, and active dwell duration'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={isFa ? 'بازه زمانی' : 'Time range'}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
            >
              <option value={1}>{isFa ? '۲۴ ساعت اخیر' : 'Last 24h'}</option>
              <option value={7}>{isFa ? '۷ روز گذشته' : 'Last 7 days'}</option>
              <option value={30}>{isFa ? '۳۰ روز گذشته' : 'Last 30 days'}</option>
              <option value={90}>{isFa ? '۹۰ روز گذشته' : 'Last 90 days'}</option>
            </select>

            <select
              aria-label={isFa ? 'فیلتر نقش بازدیدکننده' : 'Filter by role'}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
            >
              <option value="all">{isFa ? 'همه نقش‌ها' : 'All Roles'}</option>
              <option value="guest">{isFa ? 'مهمان (بدون ورود)' : 'Guest'}</option>
              <option value="visitor">{isFa ? 'کاربر عضو' : 'Collector'}</option>
              <option value="seller">{isFa ? 'هنرمند / نگارخانه' : 'Artist'}</option>
              <option value="admin">{isFa ? 'مدیر کل' : 'Admin'}</option>
            </select>

            <select
              aria-label={isFa ? 'فیلتر نوع دستگاه' : 'Filter by device'}
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="min-h-9 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
            >
              <option value="all">{isFa ? 'همه دستگاه‌ها' : 'All Devices'}</option>
              <option value="mobile">{isFa ? 'موبایل' : 'Mobile'}</option>
              <option value="tablet">{isFa ? 'تبلت' : 'Tablet'}</option>
              <option value="desktop">{isFa ? 'کامپیوتر' : 'Desktop'}</option>
            </select>

            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] text-xs font-bold text-[#9C7A54] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] p-3 text-xs font-bold text-[#9E3333]">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
            <p className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1.5">
              <Users size={14} className="text-[#9C7A54]" />
              <span>{isFa ? 'کل بازدیدهای ثبت‌شده' : 'Total Visits'}</span>
            </p>
            <p className="mt-1.5 text-xl font-black text-[#1C1B18] tabular-nums">
              {(report?.summary.totalVisits ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </p>
            <p className="mt-0.5 text-[10px] text-[#8A8177] tabular-nums">
              {isFa
                ? `${(report?.summary.uniqueSessions ?? 0).toLocaleString('fa-IR')} نشست یکتا`
                : `${report?.summary.uniqueSessions ?? 0} unique sessions`}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
            <p className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1.5">
              <Clock size={14} className="text-[#9C7A54]" />
              <span>{isFa ? 'میانگین ماندگاری در صفحه' : 'Avg. Active Dwell'}</span>
            </p>
            <p className="mt-1.5 text-xl font-black text-[#1C1B18] tabular-nums">
              {formatDuration(report?.summary.avgDurationSec ?? 0, isFa)}
            </p>
            <p className="mt-0.5 text-[10px] text-[#8A8177] tabular-nums">
              {isFa
                ? `مجموع: ${formatDuration(report?.summary.totalDurationSec ?? 0, true)}`
                : `Total: ${formatDuration(report?.summary.totalDurationSec ?? 0, false)}`}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
            <p className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1.5">
              <Activity size={14} className="text-[#9C7A54]" />
              <span>{isFa ? 'ساعت اوج مصرف (تهران)' : 'Peak Usage Hour'}</span>
            </p>
            <p className="mt-1.5 text-xl font-black text-[#1C1B18] tabular-nums">
              {report?.summary.peakHour != null
                ? isFa
                  ? `ساعت ${report.summary.peakHour.toLocaleString('fa-IR')}`
                  : `${String(report.summary.peakHour).padStart(2, '0')}:00`
                : '—'}
            </p>
            <p className="mt-0.5 text-[10px] text-[#8A8177]">
              {isFa ? 'بیشترین تراکم ورود کاربران' : 'Highest traffic hour'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5">
            <p className="text-[11px] font-bold text-[#6E675F] flex items-center gap-1.5">
              <Globe size={14} className="text-[#9C7A54]" />
              <span>{isFa ? 'کاربران عضو در برابر مهمان' : 'Signed-In vs Guest'}</span>
            </p>
            <p className="mt-1.5 text-xl font-black text-[#1C1B18] tabular-nums">
              {(report?.summary.authenticatedVisits ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')} /{' '}
              {(report?.summary.guestVisits ?? 0).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </p>
            <p className="mt-0.5 text-[10px] text-[#8A8177]">
              {isFa ? 'بازدید عضو / بازدید مهمان' : 'Member / Guest'}
            </p>
          </div>
        </div>
      </div>

      {/* 24-Hour Usage Distribution + Role & Device Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-[#E2DBD0] bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h4 className="text-xs font-black text-[#1C1B18]">
              {isFa ? 'نمودار ساعات مصرف شبانه‌روز (ساعت ۰ تا ۲۳ به وقت تهران)' : '24-Hour Usage Distribution (Tehran Time)'}
            </h4>
            <span className="text-[10px] font-bold text-[#8A8177]">
              {isFa ? 'بر حسب تعداد بازدید' : 'Visits per hour'}
            </span>
          </div>
          <div className="flex items-end gap-1 h-40 pt-4 border-b border-[#E2DBD0]">
            {(report?.hourlyUsage || Array.from({ length: 24 }, (_, hour) => ({ hour, visits: 0, avgDurationSec: 0 }))).map(
              (bucket) => {
                const heightPct = bucket.visits > 0 ? Math.max(8, Math.round((bucket.visits / maxHourlyVisits) * 100)) : 3;
                const isPeak = report?.summary.peakHour === bucket.hour && bucket.visits > 0;
                return (
                  <div
                    key={bucket.hour}
                    title={
                      isFa
                        ? `ساعت ${bucket.hour}: ${bucket.visits} بازدید (میانگین ${formatDuration(bucket.avgDurationSec, true)})`
                        : `${bucket.hour}:00 — ${bucket.visits} visits`
                    }
                    className="flex-1 flex flex-col items-center justify-end h-full group"
                  >
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition-all ${
                        isPeak
                          ? 'bg-[#9C7A54]'
                          : bucket.visits > 0
                          ? 'bg-[#2B2623] group-hover:bg-[#9C7A54]'
                          : 'bg-[#EFEAE0]'
                      }`}
                    />
                  </div>
                );
              }
            )}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] font-bold text-[#8A8177] tabular-nums" dir="ltr">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>23</span>
          </div>
        </div>

        {/* Devices & Roles */}
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-5">
          <div>
            <h4 className="text-xs font-black text-[#1C1B18] mb-3">
              {isFa ? 'تفکیک دیوایس‌های ورود' : 'Device Breakdown'}
            </h4>
            <div className="space-y-2.5">
              {(report?.deviceBreakdown || []).map((dev) => {
                const Icon = dev.deviceType === 'mobile' ? Smartphone : dev.deviceType === 'tablet' ? Tablet : Monitor;
                return (
                  <div key={dev.deviceType} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-bold text-[#1C1B18]">
                        <Icon size={14} className="text-[#9C7A54]" />
                        <span>{formatDeviceLabel(dev.deviceType, isFa)}</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#6E675F] tabular-nums">
                        {dev.visits.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ({dev.sharePct.toLocaleString(isFa ? 'fa-IR' : 'en-US')}٪)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFEAE0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#9C7A54]"
                        style={{ width: `${Math.min(100, Math.max(dev.visits > 0 ? 4 : 0, dev.sharePct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#E2DBD0] pt-4">
            <h4 className="text-xs font-black text-[#1C1B18] mb-2.5">
              {isFa ? 'نقش‌های بازدیدکننده و میانگین زمان' : 'Role Breakdown'}
            </h4>
            <div className="space-y-2">
              {(report?.roleBreakdown || []).map((r) => (
                <div key={r.role} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1C1B18]">{formatRoleLabel(r.role, isFa)}</span>
                  <span className="text-[11px] text-[#6E675F] tabular-nums">
                    {r.visits.toLocaleString(isFa ? 'fa-IR' : 'en-US')} · {formatDuration(r.avgDurationSec, isFa)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* OS / Browser / Top Paths */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-xs font-black text-[#1C1B18] flex items-center gap-1.5">
            <Laptop size={14} className="text-[#9C7A54]" />
            <span>{isFa ? 'سیستم‌عامل و مرورگرهای پرتکرار' : 'Top OS & Browsers'}</span>
          </h4>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <p className="text-[10px] font-black text-[#8A8177]">{isFa ? 'سیستم‌عامل' : 'OS'}</p>
              {(report?.osBreakdown || []).map((o) => (
                <div key={o.os} className="flex items-center justify-between rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                  <span className="font-bold text-[#1C1B18]">{o.os}</span>
                  <span className="text-[11px] text-[#6E675F] tabular-nums">{o.visits.toLocaleString(isFa ? 'fa-IR' : 'en-US')}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <p className="text-[10px] font-black text-[#8A8177]">{isFa ? 'مرورگر' : 'Browser'}</p>
              {(report?.browserBreakdown || []).map((b) => (
                <div key={b.browser} className="flex items-center justify-between rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                  <span className="font-bold text-[#1C1B18]">{b.browser}</span>
                  <span className="text-[11px] text-[#6E675F] tabular-nums">{b.visits.toLocaleString(isFa ? 'fa-IR' : 'en-US')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-xs font-black text-[#1C1B18]">
            {isFa ? 'پربازدیدترین مسیرهای گالری' : 'Top Visited Paths'}
          </h4>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {(report?.topPaths || []).length === 0 ? (
              <p className="py-6 text-center text-xs text-[#8A8177]">
                {isFa ? 'هنوز مسیری در این بازه ثبت نشده است.' : 'No paths recorded yet.'}
              </p>
            ) : (
              report!.topPaths.map((tp) => (
                <div
                  key={tp.path}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF8F4] px-3 py-2 text-xs"
                >
                  <span dir="ltr" className="truncate font-bold text-[#1C1B18]">
                    {tp.path}
                  </span>
                  <span className="shrink-0 text-[11px] text-[#6E675F] tabular-nums">
                    {tp.visits.toLocaleString(isFa ? 'fa-IR' : 'en-US')} · {formatDuration(tp.avgDurationSec, isFa)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Detailed Recent Logs Table */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-black text-[#1C1B18]">
            {isFa ? 'گزارش جزئیات ورود و رفتار کاربران (جدیدترین رویدادها)' : 'Detailed Visitor Activity Log'}
          </h4>
          <span className="text-[11px] font-bold text-[#6E675F] tabular-nums">
            {isFa
              ? `${(report?.recentLogs.length ?? 0).toLocaleString('fa-IR')} مورد نمایش داده‌شده`
              : `${report?.recentLogs.length ?? 0} records`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-[#E2DBD0] text-[11px] font-black text-[#6E675F]">
                <th className="py-2.5 px-2 text-start">{isFa ? 'زمان و ساعت مصرف' : 'Timestamp & Hour'}</th>
                <th className="py-2.5 px-2 text-start">{isFa ? 'نقش / کاربر' : 'Role / User'}</th>
                <th className="py-2.5 px-2 text-start">{isFa ? 'دیوایس و مرورگر' : 'Device & Browser'}</th>
                <th className="py-2.5 px-2 text-start">{isFa ? 'مسیر بازدیدشده' : 'Path'}</th>
                <th className="py-2.5 px-2 text-start">{isFa ? 'مدت ماندگاری' : 'Dwell'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {(report?.recentLogs || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-[#8A8177]">
                    {loading
                      ? isFa
                        ? 'در حال بارگذاری گزارش بازدیدکنندگان...'
                        : 'Loading visitor logs...'
                      : isFa
                      ? 'لاگ بازدیدکننده‌ای با این فیلتر یافت نشد.'
                      : 'No visitor logs matched current filters.'}
                  </td>
                </tr>
              ) : (
                report!.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-2.5 px-2 whitespace-nowrap text-[#1C1B18] tabular-nums">
                      <span className="block font-bold">
                        {new Date(log.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                      <span className="text-[10px] text-[#8A8177]">
                        {isFa ? `ساعت ${log.hourOfDay.toLocaleString('fa-IR')}` : `Hour ${log.hourOfDay}`}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className="inline-block rounded-lg bg-[#EFEAE0] px-2 py-0.5 text-[10px] font-black text-[#1C1B18]">
                        {formatRoleLabel(log.role, isFa)}
                      </span>
                      {log.userDisplayName && (
                        <span className="mt-0.5 block truncate max-w-[140px] text-[11px] font-bold text-[#6E675F]">
                          {log.userDisplayName}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap text-[#1C1B18]">
                      <span className="block font-bold">
                        {formatDeviceLabel(log.deviceType, isFa)} · {log.os}
                      </span>
                      <span className="text-[10px] text-[#8A8177] tabular-nums">
                        {log.browser}
                        {log.viewportWidth ? ` (${log.viewportWidth}px)` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 max-w-[220px]">
                      <span dir="ltr" className="block truncate font-medium text-[#1C1B18]" title={log.path}>
                        {log.path}
                      </span>
                      {log.referrerHost && (
                        <span dir="ltr" className="block truncate text-[10px] text-[#8A8177]">
                          from {log.referrerHost}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap font-bold text-[#7D5F3E] tabular-nums">
                      {formatDuration(log.durationSec, isFa)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
