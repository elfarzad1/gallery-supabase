/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DbActionType = 
  | 'PRODUCT_INSERT' 
  | 'PRODUCT_BULK_INSERT' 
  | 'PRODUCT_UPDATE' 
  | 'PRODUCT_DELETE' 
  | 'BRAND_UPDATE' 
  | 'LOGO_UPLOAD';

export type DbLogStatus = 'success' | 'error' | 'pending';

export interface DbLogEntry {
  id: string;
  timestamp: string;
  isoTimestamp: string;
  action: DbActionType;
  actionLabelFa: string;
  actionLabelEn: string;
  status: DbLogStatus;
  title: string;
  dbTarget: string;
  durationMs?: number;
  details?: Record<string, any>;
  errorMessage?: string;
}

type LogListener = (logs: DbLogEntry[]) => void;

class DatabaseLogger {
  private logs: DbLogEntry[] = [];
  private listeners: Set<LogListener> = new Set();
  private maxLogs: number = 100;

  private formatPersianTime(date: Date): string {
    try {
      return new Intl.DateTimeFormat('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(date);
    } catch {
      return date.toLocaleTimeString();
    }
  }

  private getActionLabels(action: DbActionType): { fa: string; en: string } {
    switch (action) {
      case 'PRODUCT_INSERT':
        return { fa: 'ثبت کالای جدید در دیتابیس', en: 'Insert Product' };
      case 'PRODUCT_BULK_INSERT':
        return { fa: 'ثبت کالای گروهی در دیتابیس', en: 'Bulk Insert Product' };
      case 'PRODUCT_UPDATE':
        return { fa: 'ویرایش کالا در دیتابیس', en: 'Update Product' };
      case 'PRODUCT_DELETE':
        return { fa: 'حذف کالا از دیتابیس', en: 'Delete Product' };
      case 'BRAND_UPDATE':
        return { fa: 'بروزرسانی اطلاعات برند در دیتابیس', en: 'Update Brand Profile' };
      case 'LOGO_UPLOAD':
        return { fa: 'آپلود لوگوی برند در استوریج', en: 'Upload Brand Logo' };
      default:
        return { fa: 'عملیات دیتابیس', en: 'Database Operation' };
    }
  }

  public log(entry: {
    action: DbActionType;
    status: DbLogStatus;
    title: string;
    dbTarget?: string;
    durationMs?: number;
    details?: Record<string, any>;
    errorMessage?: string;
  }): DbLogEntry {
    const now = new Date();
    const { fa, en } = this.getActionLabels(entry.action);
    const newEntry: DbLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      timestamp: this.formatPersianTime(now),
      isoTimestamp: now.toISOString(),
      action: entry.action,
      actionLabelFa: fa,
      actionLabelEn: en,
      status: entry.status,
      title: entry.title,
      dbTarget: entry.dbTarget || 'PostgreSQL',
      durationMs: entry.durationMs,
      details: entry.details,
      errorMessage: entry.errorMessage
    };

    // Keep bounded history
    this.logs = [newEntry, ...this.logs].slice(0, this.maxLogs);
    this.notify();

    // Styled Console Output for Developers & Auditing
    const isSuccess = entry.status === 'success';
    const isError = entry.status === 'error';
    const badgeColor = isSuccess ? '#10b981' : isError ? '#ef4444' : '#f59e0b';
    const badgeText = isSuccess ? 'DB_SUCCESS' : isError ? 'DB_ERROR' : 'DB_PENDING';

    const groupTitle = `%c[DATABASE SYNC]%c %c${badgeText}%c ${entry.action} - ${entry.title} (${newEntry.durationMs ? newEntry.durationMs + 'ms' : '0ms'})`;
    
    if (isError) {
      console.groupCollapsed(
        groupTitle,
        'background: #1e293b; color: #38bdf8; font-weight: bold; padding: 2px 6px; border-radius: 4px;',
        '',
        `background: ${badgeColor}; color: #ffffff; font-weight: bold; padding: 2px 6px; border-radius: 4px;`,
        'color: #f87171; font-weight: bold;'
      );
      console.error('❌ Error Message:', entry.errorMessage);
      console.info('📊 Transaction Details:', entry.details);
      console.info('⏱️ Duration:', `${entry.durationMs || 0}ms`);
      console.info('📅 Timestamp:', newEntry.isoTimestamp);
      console.info('🎯 Database Target:', newEntry.dbTarget);
      console.groupEnd();
    } else {
      console.groupCollapsed(
        groupTitle,
        'background: #1e293b; color: #38bdf8; font-weight: bold; padding: 2px 6px; border-radius: 4px;',
        '',
        `background: ${badgeColor}; color: #022c22; font-weight: bold; padding: 2px 6px; border-radius: 4px;`,
        'color: #cbd5e1; font-weight: normal;'
      );
      console.info('✅ Action:', fa, `(${en})`);
      console.info('📊 Transaction Details:', entry.details);
      console.info('⏱️ Duration:', `${entry.durationMs || 0}ms`);
      console.info('📅 Timestamp:', newEntry.isoTimestamp);
      console.info('🎯 Database Target:', newEntry.dbTarget);
      console.groupEnd();
    }

    return newEntry;
  }

  public getLogs(): DbLogEntry[] {
    return [...this.logs];
  }

  public clearLogs(): void {
    this.logs = [];
    this.notify();
  }

  public subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    listener(this.getLogs());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const current = this.getLogs();
    this.listeners.forEach(fn => {
      try {
        fn(current);
      } catch (err) {
        console.error('DbLogger subscriber error:', err);
      }
    });
  }
}

export const dbLogger = new DatabaseLogger();
