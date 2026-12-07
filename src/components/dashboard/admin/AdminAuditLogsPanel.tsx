import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Search, Terminal, Trash2 } from 'lucide-react';
import { clearServerLogs, fetchServerLogs, ServerLogEntry } from '../../../utils/serverLogger';
import { requestAppConfirm } from '../../common/Toast';

interface AdminAuditLogsPanelProps {
  isFa: boolean;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AdminAuditLogsPanel({ isFa, onNotify }: AdminAuditLogsPanelProps) {
  const [serverLogs, setServerLogs] = useState<ServerLogEntry[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>('all');
  const [logLevelFilter, setLogLevelFilter] = useState<string>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');

  const loadServerLogsData = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await fetchServerLogs({
        category: logCategoryFilter,
        level: logLevelFilter,
        search: logSearchQuery.trim(),
        limit: 200,
      });
      setServerLogs(res.logs);
      setLogsTotal(res.total);
    } catch {
      // handled silently
    } finally {
      setLogsLoading(false);
    }
  }, [logCategoryFilter, logLevelFilter, logSearchQuery]);

  useEffect(() => {
    void loadServerLogsData();
  }, [logCategoryFilter, logLevelFilter]);

  return (
    <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
        <div>
          <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#9C7A54]" />
            <span>{isFa ? 'گزارش جامع رویدادها و لاگ‌های سرور' : 'Server-Side Audit Logs'}</span>
          </h3>
          <p className="text-xs text-[#6E675F] mt-0.5 tabular-nums">
            {isFa
              ? `ثبت وقایع حساس احراز هویت، کاتالوگ، چت، سفارش، استوریج و عملیات مدیریتی (${logsTotal.toLocaleString('fa-IR')} مورد)`
              : `Persistent server audit trail for auth, catalog, chat, orders, storage & admin (${logsTotal})`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadServerLogsData()}
            disabled={logsLoading}
            className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] text-xs font-bold text-[#9C7A54] hover:border-[#9C7A54] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const ok = await requestAppConfirm({
                title: isFa ? 'پاکسازی لاگ‌های سرور' : 'Clear Server Logs',
                message: isFa
                  ? 'آیا از حذف تاریخچه لاگ‌های ذخیره‌شده روی سرور اطمینان دارید؟'
                  : 'Are you sure you want to clear server audit logs?',
                confirmLabel: isFa ? 'پاکسازی' : 'Clear',
                cancelLabel: isFa ? 'انصراف' : 'Cancel',
                isDanger: true,
                isFa,
              });
              if (!ok) return;
              try {
                await clearServerLogs();
                await loadServerLogsData();
                onNotify(isFa ? 'تاریخچه لاگ‌های سرور پاکسازی شد.' : 'Server logs cleared.');
              } catch (err: any) {
                onNotify(err.message || 'Failed to clear logs', true);
              }
            }}
            className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] text-xs font-bold text-[#9E3333] hover:bg-[#9E3333]/15 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isFa ? 'پاکسازی تاریخچه' : 'Clear Logs'}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-[#8A8177] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={logSearchQuery}
            onChange={(e) => setLogSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadServerLogsData();
            }}
            placeholder={isFa ? 'جستجو در پیام، اکشن یا کاربر (Enter)...' : 'Search logs...'}
            className="w-full min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] ps-9 pe-3 text-xs text-[#1C1B18]"
          />
        </div>

        <select
          value={logCategoryFilter}
          onChange={(e) => setLogCategoryFilter(e.target.value)}
          className="min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
        >
          <option value="all">{isFa ? 'همه بخش‌ها' : 'All Categories'}</option>
          <option value="auth">{isFa ? 'احراز هویت (auth)' : 'Auth'}</option>
          <option value="catalog">{isFa ? 'کاتالوگ و آثار' : 'Catalog'}</option>
          <option value="admin">{isFa ? 'مدیریت (admin)' : 'Admin'}</option>
          <option value="chat">{isFa ? 'چت و پیام‌ها' : 'Chat'}</option>
          <option value="storage">{isFa ? 'استوریج تصاویر' : 'Storage'}</option>
          <option value="order">{isFa ? 'سفارش و فاکتور' : 'Orders'}</option>
          <option value="review">{isFa ? 'نظرات و امتیاز' : 'Reviews'}</option>
          <option value="system">{isFa ? 'سیستم و هوش مصنوعی' : 'System'}</option>
        </select>

        <select
          value={logLevelFilter}
          onChange={(e) => setLogLevelFilter(e.target.value)}
          className="min-h-10 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs font-bold text-[#1C1B18]"
        >
          <option value="all">{isFa ? 'همه سطوح' : 'All Levels'}</option>
          <option value="info">{isFa ? 'عادی (Info)' : 'Info'}</option>
          <option value="warn">{isFa ? 'هشدار (Warn)' : 'Warn'}</option>
          <option value="error">{isFa ? 'خطا (Error)' : 'Error'}</option>
        </select>
      </div>

      {/* Logs List */}
      <div className="space-y-2 max-h-[56vh] overflow-y-auto">
        {logsLoading ? (
          <div className="py-10 text-center text-xs text-[#6E675F]">
            {isFa ? 'در حال دریافت لاگ‌های سرور...' : 'Loading server logs...'}
          </div>
        ) : serverLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-2xl">
            {isFa ? 'رویدادی مطابق فیلتر انتخابی ثبت نشده است.' : 'No logs found for this filter.'}
          </div>
        ) : (
          serverLogs.map((entry) => {
            const isError = entry.level === 'error';
            const isWarn = entry.level === 'warn';
            return (
              <div
                key={entry.id}
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  isError
                    ? 'border-[#9E3333]/30 bg-[#FAEAEA]/60'
                    : isWarn
                    ? 'border-[#A66E24]/30 bg-[#FAF1E2]/60'
                    : 'border-[#E2DBD0] bg-[#FAF8F4]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-mono font-bold uppercase ${
                        isError ? 'text-[#9E3333]' : isWarn ? 'text-[#A66E24]' : 'text-[#9C7A54]'
                      }`}
                    >
                      [{entry.level}]
                    </span>
                    <span className="font-mono font-bold text-[#1C1B18]">{entry.category}</span>
                    <span className="font-mono text-[#6E675F]">{entry.action}</span>
                  </div>
                  <span className="font-mono text-[#6E675F] tabular-nums" dir="ltr">
                    {new Date(entry.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    {entry.durationMs != null ? ` · ${entry.durationMs}ms` : ''}
                  </span>
                </div>

                <p className="text-xs font-bold text-[#1C1B18] leading-relaxed">{entry.message}</p>

                {(entry.actorName || entry.actorId || entry.targetId) && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E675F]">
                    {(entry.actorName || entry.actorId) && (
                      <span>
                        {isFa ? 'عامل:' : 'Actor:'} {entry.actorName || entry.actorId}
                        {entry.actorRole ? ` (${entry.actorRole})` : ''}
                      </span>
                    )}
                    {entry.targetId && (
                      <span className="font-mono">
                        {isFa ? 'هدف:' : 'Target:'} {entry.targetType ? `${entry.targetType}:` : ''}
                        {entry.targetId}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
