/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Database, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Trash2, 
  RefreshCw, 
  Terminal, 
  Filter, 
  Copy, 
  Check, 
  Search 
} from 'lucide-react';
import { dbLogger, DbLogEntry } from '../../utils/dbLogger';

interface DbLogViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isFa: boolean;
}

export function DbLogViewerModal({ isOpen, onClose, isFa }: DbLogViewerModalProps) {
  const [logs, setLogs] = useState<DbLogEntry[]>([]);
  const [filter, setFilter] = useState<'all' | 'success' | 'error'>('all');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const unsub = dbLogger.subscribe(setLogs);
      return () => unsub();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredLogs = logs.filter(l => {
    if (filter === 'success' && l.status !== 'success') return false;
    if (filter === 'error' && l.status !== 'error') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.actionLabelFa.toLowerCase().includes(q) ||
        (l.errorMessage && l.errorMessage.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleCopy = (log: DbLogEntry) => {
    const text = JSON.stringify(log, null, 2);
    navigator.clipboard.writeText(text);
    setCopiedId(log.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-2xl bg-[#141210] border border-[#2E2924] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#2E2924] flex items-center justify-between bg-[#181614]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#221F1C] border border-[#9C7A54]/30 flex items-center justify-center text-[#C4A47C]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#F7F4EE] flex items-center gap-2">
                <span>{isFa ? 'گزارش و لاگ تراکنش‌های پایگاه‌داده' : 'Database Transaction Audit Logs'}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#221F1C] text-[#C4A47C] border border-[#9C7A54]/35">
                  {logs.length} {isFa ? 'رکورد' : 'events'}
                </span>
              </h3>
              <p className="text-[10px] text-[#8A8177]">
                {isFa ? 'رهگیری وضعیت ثبت آثار و به‌روزرسانی اطلاعات گالری در دیتابیس' : 'Real-time tracking of artwork & gallery database synchronization'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => dbLogger.clearLogs()}
              className="p-2 rounded-xl bg-[#221F1C] border border-[#2E2924] hover:bg-[#9E3333]/20 hover:text-[#F7F4EE] hover:border-[#9E3333]/40 text-[#D6CEC1] transition-all text-xs cursor-pointer"
              title={isFa ? 'پاک کردن تاریخچه لاگ' : 'Clear Logs'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="p-2 rounded-xl bg-[#221F1C] border border-[#2E2924] hover:bg-[#2B2623] text-[#F7F4EE] transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="p-3 bg-[#181614] border-b border-[#2E2924] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          {/* Search */}
          <div className="relative flex-1 min-w-[160px]">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8A8177]" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={isFa ? 'جستجو در لاگ‌ها...' : 'Search logs...'}
              className="w-full bg-[#141210] border border-[#2E2924] rounded-xl ps-8 pe-3 py-1.5 text-xs text-[#F7F4EE] placeholder:text-[#8A8177] focus:outline-none focus:border-[#C4A47C]"
            />
          </div>

          {/* Filter Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#9C7A54] text-[#F7F4EE] border-[#9C7A54] shadow-sm'
                  : 'bg-[#221F1C] text-[#D6CEC1] border-[#2E2924] hover:text-[#F7F4EE]'
              }`}
            >
              {isFa ? 'همه' : 'All'}
            </button>
            <button
              onClick={() => setFilter('success')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'success'
                  ? 'bg-[#2F684E]/30 text-[#E8F2EC] border-[#2F684E]/60'
                  : 'bg-[#221F1C] text-[#D6CEC1] border-[#2E2924] hover:text-[#F7F4EE]'
              }`}
            >
              {isFa ? 'موفق' : 'Success'}
            </button>
            <button
              onClick={() => setFilter('error')}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                filter === 'error'
                  ? 'bg-[#9E3333]/30 text-[#FAEAEA] border-[#9E3333]/60'
                  : 'bg-[#221F1C] text-[#D6CEC1] border-[#2E2924] hover:text-[#F7F4EE]'
              }`}
            >
              {isFa ? 'خطاها' : 'Errors'}
            </button>
          </div>
        </div>

        {/* Logs List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
          {filteredLogs.length > 0 ? (
            filteredLogs.map(log => {
              const isSuccess = log.status === 'success';
              const isError = log.status === 'error';
              return (
                <div
                  key={log.id}
                  className={`p-3.5 rounded-2xl border transition-all space-y-2 ${
                    isSuccess 
                      ? 'bg-[#2F684E]/15 border-[#2F684E]/35 hover:border-[#2F684E]/60' 
                      : isError 
                        ? 'bg-[#9E3333]/15 border-[#9E3333]/40 hover:border-[#9E3333]/60' 
                        : 'bg-[#181614] border-[#2E2924]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isSuccess ? 'bg-[#2F684E]/25 text-[#E8F2EC]' : 'bg-[#9E3333]/25 text-[#FAEAEA]'
                      }`}>
                        {isSuccess ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-[#F7F4EE] flex items-center gap-2">
                          <span>{log.title}</span>
                          <span className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold uppercase ${
                            isSuccess ? 'bg-[#2F684E]/25 text-[#E8F2EC]' : 'bg-[#9E3333]/25 text-[#FAEAEA]'
                          }`}>
                            {log.action}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#8A8177] flex items-center gap-2">
                          <span>{isFa ? log.actionLabelFa : log.actionLabelEn}</span>
                          <span>•</span>
                          <span className="font-mono">{log.timestamp}</span>
                          {log.durationMs !== undefined && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-[#C4A47C]">{log.durationMs}ms</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleCopy(log)}
                      className="p-1.5 rounded-lg bg-[#221F1C] border border-[#2E2924] hover:bg-[#2B2623] text-[#D6CEC1] hover:text-[#F7F4EE] transition-all cursor-pointer shrink-0"
                      title={isFa ? 'کپی مشخصات لاگ' : 'Copy log JSON'}
                    >
                      {copiedId === log.id ? <Check className="w-3.5 h-3.5 text-[#E8F2EC]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {log.errorMessage && (
                    <div className="p-2 rounded-xl bg-[#9E3333]/20 border border-[#9E3333]/35 text-[11px] text-[#FAEAEA] font-mono">
                      ❌ {log.errorMessage}
                    </div>
                  )}

                  {log.details && (
                    <div className="p-2 rounded-xl bg-[#181614] border border-[#2E2924] text-[10px] font-mono text-[#D6CEC1] space-y-0.5" dir="ltr">
                      {Object.entries(log.details).map(([k, v]) => (
                        <div key={k} className="truncate">
                          <span className="text-[#8A8177]">{k}:</span>{' '}
                          <span className="text-[#F7F4EE]">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="py-16 text-center space-y-2">
              <Terminal className="w-8 h-8 text-[#8A8177] mx-auto" />
              <p className="text-xs text-[#8A8177]">
                {isFa ? 'هنوز تراکنشی در لاگ ثبت نشده است.' : 'No database transactions logged yet in this session.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-[#181614] border-t border-[#2E2924] flex items-center justify-between text-[11px] text-[#D6CEC1]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#2F684E]" />
            <span>{isFa ? 'سیستم ثبت لاگ زنده فعال است' : 'Live DB Sync Logger active'}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#221F1C] hover:bg-[#2B2623] border border-[#2E2924] text-[#F7F4EE] rounded-xl font-bold transition-all cursor-pointer"
          >
            {isFa ? 'بستن' : 'Close'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
