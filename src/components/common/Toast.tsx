/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
  Database,
  ChevronDown,
  ChevronUp,
  Clock,
  Terminal,
} from 'lucide-react';
import { DbLogEntry } from '../../utils/dbLogger';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  dbStatus?: {
    isSuccess: boolean;
    dbTarget?: string;
    durationMs?: number;
    recordId?: string;
    details?: Record<string, any>;
  };
  duration?: number; // in ms, default 4500
  logEntry?: DbLogEntry;
}

export interface AppConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  isFa?: boolean;
}

interface PendingConfirm extends AppConfirmOptions {
  id: string;
  resolve: (value: boolean) => void;
}

// ==========================================
// Global Unified Alert / Toast & Confirm Bus
// ==========================================

let globalToasts: ToastItem[] = [];
const toastListeners = new Set<(toasts: ToastItem[]) => void>();

let pendingConfirms: PendingConfirm[] = [];
const confirmListeners = new Set<(confirms: PendingConfirm[]) => void>();

const notifyToastListeners = () => {
  const snapshot = [...globalToasts];
  toastListeners.forEach((cb) => cb(snapshot));
};

const notifyConfirmListeners = () => {
  const snapshot = [...pendingConfirms];
  confirmListeners.forEach((cb) => cb(snapshot));
};

export type ShowAppToastInput =
  | string
  | (Omit<ToastItem, 'id' | 'type'> & { type?: ToastItem['type'] });

export function showAppToast(input: ShowAppToastInput): string {
  const normalized: Omit<ToastItem, 'id'> =
    typeof input === 'string'
      ? {
          type: 'info',
          title: input,
          duration: 4500,
        }
      : {
          type: input.type || 'info',
          title: input.title,
          message: input.message,
          actionLabel: input.actionLabel,
          onAction: input.onAction,
          dbStatus: input.dbStatus,
          duration: input.duration || 4500,
          logEntry: input.logEntry,
        };

  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: ToastItem = { ...normalized, id };

  // Deduplicate identical consecutive toast titles within 1.5s
  const duplicateIdx = globalToasts.findIndex(
    (t) => t.title === item.title && t.message === item.message
  );
  if (duplicateIdx !== -1) {
    globalToasts = globalToasts.filter((_, idx) => idx !== duplicateIdx);
  }

  globalToasts = [item, ...globalToasts.slice(0, 4)];
  notifyToastListeners();
  return id;
}

export function dismissAppToast(id: string): void {
  globalToasts = globalToasts.filter((t) => t.id !== id);
  notifyToastListeners();
}

export function requestAppConfirm(options: AppConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const id = `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    pendingConfirms = [...pendingConfirms, { ...options, id, resolve }];
    notifyConfirmListeners();
  });
}

function resolveAppConfirm(id: string, accepted: boolean) {
  const target = pendingConfirms.find((c) => c.id === id);
  pendingConfirms = pendingConfirms.filter((c) => c.id !== id);
  notifyConfirmListeners();
  if (target) {
    target.resolve(accepted);
  }
}

// ==========================================
// Toast UI Components (Clean Storefront-Consistent Surface)
// ==========================================

export interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  isFa?: boolean;
}

export function ToastContainer({ toasts, onDismiss, isFa = true }: ToastProps) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 left-5 z-[160] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-[calc(100vw-2.5rem)] pointer-events-none"
      dir={isFa ? 'rtl' : 'ltr'}
    >
      <AnimatePresence mode="sync">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} isFa={isFa} />
        ))}
      </AnimatePresence>
    </div>
  );
}

interface ToastCardProps {
  key?: React.Key;
  toast: ToastItem;
  onDismiss: (id: string) => void;
  isFa: boolean;
}

function ToastCard({ toast, onDismiss, isFa }: ToastCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const duration = toast.duration || 4500;

  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, duration);
    return () => clearTimeout(timer);
  }, [toast.id, duration, onDismiss]);

  const isSuccess = toast.type === 'success';
  const isError = toast.type === 'error';
  const isWarning = toast.type === 'warning';

  const themeStyles = {
    success: {
      border: 'border-[#2F684E]/30',
      bg: 'bg-[#FFFFFF]/95',
      iconBg: 'bg-[#E8F2EC] text-[#2F684E] border border-[#2F684E]/25',
      progressBar: 'bg-[#2F684E]',
      badgeText: 'text-[#2F684E]',
    },
    error: {
      border: 'border-[#9E3333]/30',
      bg: 'bg-[#FFFFFF]/95',
      iconBg: 'bg-[#FAEAEA] text-[#9E3333] border border-[#9E3333]/25',
      progressBar: 'bg-[#9E3333]',
      badgeText: 'text-[#9E3333]',
    },
    warning: {
      border: 'border-[#A66E24]/30',
      bg: 'bg-[#FFFFFF]/95',
      iconBg: 'bg-[#FAF1E2] text-[#A66E24] border border-[#A66E24]/25',
      progressBar: 'bg-[#A66E24]',
      badgeText: 'text-[#A66E24]',
    },
    info: {
      border: 'border-[#E2DBD0]',
      bg: 'bg-[#FFFFFF]/95',
      iconBg: 'bg-[#EFE5D8] text-[#9C7A54] border border-[#D6CEC1]',
      progressBar: 'bg-[#9C7A54]',
      badgeText: 'text-[#9C7A54]',
    },
  }[toast.type];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      className={`pointer-events-auto w-full rounded-2xl border backdrop-blur-xl p-3.5 overflow-hidden relative shadow-xl shadow-[#1C1B18]/10 ${themeStyles.bg} ${themeStyles.border}`}
    >
      {/* Top Countdown Progress Bar */}
      <motion.div
        initial={{ width: '100%' }}
        animate={{ width: '0%' }}
        transition={{ duration: duration / 1000, ease: 'linear' }}
        className={`absolute top-0 left-0 right-0 h-[3px] origin-left ${themeStyles.progressBar}`}
      />

      <div className="flex items-start gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${themeStyles.iconBg}`}>
          {isSuccess && <CheckCircle2 className="w-4 h-4" />}
          {isError && <AlertCircle className="w-4 h-4" />}
          {isWarning && <AlertTriangle className="w-4 h-4" />}
          {!isSuccess && !isError && !isWarning && <Info className="w-4 h-4" />}
        </div>

        <div className="flex-1 min-w-0 space-y-1 pt-0.5">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-xs font-extrabold text-[#1C1B18] leading-snug">
              {toast.title}
            </h4>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 rounded-lg text-[#8A8177] hover:text-[#1C1B18] hover:bg-[#EFEAE0] transition shrink-0 cursor-pointer"
              title={isFa ? 'بستن پیام' : 'Dismiss'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {toast.message && (
            <p className="text-[11px] text-[#6E675F] leading-relaxed">
              {toast.message}
            </p>
          )}

          {toast.actionLabel && toast.onAction && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B2623] px-3 py-1 text-[11px] font-bold text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            </div>
          )}

          {toast.dbStatus && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px]">
              <span className={`inline-flex items-center gap-1 font-bold ${themeStyles.badgeText}`}>
                <Database className="w-3 h-3" />
                <span>
                  {toast.dbStatus.isSuccess
                    ? isFa
                      ? 'ثبت شده در پایگاه‌داده'
                      : 'Database Synced'
                    : isFa
                    ? 'خطای همگام‌سازی'
                    : 'Sync Error'}
                </span>
              </span>

              {toast.dbStatus.durationMs !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-[#8A8177] tabular-nums">
                  <Clock className="w-2.5 h-2.5" />
                  <span>{toast.dbStatus.durationMs}ms</span>
                </span>
              )}

              {(toast.dbStatus.details || toast.logEntry) && (
                <button
                  type="button"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="inline-flex items-center gap-1 font-bold text-[#9C7A54] hover:text-[#7D5F3E] hover:underline transition cursor-pointer"
                >
                  <Terminal className="w-2.5 h-2.5" />
                  <span>
                    {isFa ? (isExpanded ? 'بستن جزئیات' : 'جزئیات') : isExpanded ? 'Hide Details' : 'Details'}
                  </span>
                  {isExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                </button>
              )}
            </div>
          )}

          {isExpanded && (toast.dbStatus?.details || toast.logEntry) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-[10px] font-mono space-y-1 text-[#1C1B18] max-h-36 overflow-y-auto"
              dir="ltr"
            >
              <div className="flex items-center justify-between text-[#8A8177] pb-1 border-b border-[#E2DBD0] text-[9px]">
                <span className="text-[#9C7A54] font-bold">TRANSACTION PAYLOAD</span>
                <span>{toast.logEntry?.isoTimestamp || new Date().toISOString()}</span>
              </div>
              {toast.dbStatus?.dbTarget && (
                <div>
                  <span className="text-[#8A8177]">target:</span> {toast.dbStatus.dbTarget}
                </div>
              )}
              {toast.dbStatus?.details &&
                Object.entries(toast.dbStatus.details).map(([key, val]) => (
                  <div key={key} className="truncate">
                    <span className="text-[#8A8177]">{key}:</span>{' '}
                    <span>{typeof val === 'object' ? JSON.stringify(val) : String(val)}</span>
                  </div>
                ))}
              {toast.logEntry?.errorMessage && (
                <div className="text-[#9E3333] font-bold">
                  <span>error:</span> {toast.logEntry.errorMessage}
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/**
 * Global Host component mounted once via React Portal to document.body.
 * Renders both all unified app toasts and unified confirmation dialogs.
 */
export function GlobalToastHost({ isFa = true }: { isFa?: boolean }) {
  const [toasts, setToasts] = useState<ToastItem[]>(() => [...globalToasts]);
  const [confirms, setConfirms] = useState<PendingConfirm[]>(() => [...pendingConfirms]);

  useEffect(() => {
    const tListener = (next: ToastItem[]) => setToasts(next);
    const cListener = (next: PendingConfirm[]) => setConfirms(next);
    toastListeners.add(tListener);
    confirmListeners.add(cListener);
    return () => {
      toastListeners.delete(tListener);
      confirmListeners.delete(cListener);
    };
  }, []);

  const handleDismiss = useCallback((id: string) => {
    dismissAppToast(id);
  }, []);

  if (typeof document === 'undefined') return null;

  const activeConfirm = confirms[0] || null;
  const confirmFa = activeConfirm?.isFa ?? isFa;

  return createPortal(
    <>
      <ToastContainer toasts={toasts} onDismiss={handleDismiss} isFa={isFa} />

      {activeConfirm && (
        <div
          className="fixed inset-0 z-[170] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          dir={confirmFa ? 'rtl' : 'ltr'}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2DBD0] bg-[#FFFFFF] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  activeConfirm.isDanger
                    ? 'bg-[#FAEAEA] text-[#9E3333] border border-[#9E3333]/25'
                    : 'bg-[#EFE5D8] text-[#9C7A54] border border-[#D6CEC1]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-black text-[#1C1B18]">{activeConfirm.title}</h3>
                <p className="mt-1.5 text-xs text-[#6E675F] leading-relaxed whitespace-pre-line">
                  {activeConfirm.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2DBD0]">
              <button
                type="button"
                onClick={() => resolveAppConfirm(activeConfirm.id, false)}
                className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-4 py-2 text-xs font-bold text-[#6E675F] hover:bg-[#EFEAE0] hover:text-[#1C1B18] transition cursor-pointer"
              >
                {activeConfirm.cancelLabel || (confirmFa ? 'انصراف' : 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => resolveAppConfirm(activeConfirm.id, true)}
                className={`rounded-xl px-5 py-2 text-xs font-bold text-[#F7F4EE] transition shadow-sm cursor-pointer ${
                  activeConfirm.isDanger
                    ? 'bg-[#9E3333] hover:bg-[#7D2626]'
                    : 'bg-[#2B2623] hover:bg-[#171412]'
                }`}
              >
                {activeConfirm.confirmLabel || (confirmFa ? 'تایید' : 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}

export function useToast() {
  const addToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    return showAppToast(toast);
  }, []);

  const removeToast = useCallback((id: string) => {
    dismissAppToast(id);
  }, []);

  const showDbSuccess = useCallback(
    ({
      title,
      message,
      details,
      durationMs,
      dbTarget = 'PostgreSQL',
    }: {
      title: string;
      message?: string;
      details?: Record<string, any>;
      durationMs?: number;
      dbTarget?: string;
      isFa?: boolean;
    }) => {
      return showAppToast({
        type: 'success',
        title,
        message,
        dbStatus: {
          isSuccess: true,
          dbTarget,
          durationMs,
          details,
        },
        duration: 5000,
      });
    },
    []
  );

  const showDbError = useCallback(
    ({
      title,
      message,
      errorMessage,
      details,
      dbTarget = 'PostgreSQL',
    }: {
      title: string;
      message?: string;
      errorMessage?: string;
      details?: Record<string, any>;
      dbTarget?: string;
      isFa?: boolean;
    }) => {
      return showAppToast({
        type: 'error',
        title,
        message: errorMessage || message,
        dbStatus: {
          isSuccess: false,
          dbTarget,
          details: { ...details, error: errorMessage },
        },
        duration: 6500,
      });
    },
    []
  );

  return {
    toasts: [] as ToastItem[],
    addToast,
    removeToast,
    showDbSuccess,
    showDbError,
  };
}
