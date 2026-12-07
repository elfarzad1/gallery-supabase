import React, { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileArchive,
  HardDrive,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { ProductItem } from '../../../types/database';

interface AdminMaintenancePanelProps {
  isFa: boolean;
  products: ProductItem[];
  categoriesCount: number;
  storeCollectionsCount: number;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AdminMaintenancePanel({
  isFa,
  products,
  categoriesCount,
  storeCollectionsCount,
  onNotify,
}: AdminMaintenancePanelProps) {
  const [readinessData, setReadinessData] = useState<any | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [backupExporting, setBackupExporting] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedCmd(val);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  const handleCheckSecurityReadiness = async () => {
    setReadinessLoading(true);
    try {
      const res = await fetch('/api/admin/security-readiness', {
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'خطا در بررسی وضعیت امنیتی');
      setReadinessData(data);
    } catch (err: any) {
      onNotify(err?.message || 'خطا در بررسی آمادگی امنیت و مهاجرت.', true);
    } finally {
      setReadinessLoading(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setBackupExporting(true);
    try {
      const res = await fetch('/api/admin/backup/export', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Server returned ${res.status}`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const filename =
        filenameMatch?.[1] || `dotvisionx-postgres-snapshot-${new Date().toISOString().slice(0, 10)}.zip`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      onNotify(
        isFa
          ? 'فایل اسنپ‌شات ZIP (دیتابیس PostgreSQL + فایل‌های /media) با موفقیت دانلود شد.'
          : 'Full PostgreSQL & media ZIP snapshot downloaded successfully.'
      );
    } catch (err: any) {
      onNotify(
        err?.message || (isFa ? 'خطا در تهیه بکاپ کامل سرور.' : 'Backup export failed.'),
        true
      );
    } finally {
      setBackupExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-5">
        <div className="flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-[#9C7A54]" />
          <h3 className="text-sm font-black text-[#1C1B18]">
            {isFa
              ? 'سلامت پایگاه‌داده PostgreSQL و حافظه رسانه سرور'
              : 'PostgreSQL & Local Media Storage Health'}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <span className="text-xs text-[#6E675F] block">{isFa ? 'کل آثار:' : 'Total Artworks:'}</span>
            <span className="text-xl font-black text-[#1C1B18]">{products.length}</span>
          </div>
          <div className="p-4 rounded-xl bg-[#EFE5D8] border border-[#E2DBD0]">
            <span className="text-xs text-[#2F684E] block">{isFa ? 'تصاویر ذخیره شده در /media:' : 'Local /media Hosted:'}</span>
            <span className="text-xl font-black text-[#2F684E]">
              {products.filter((p) => p.imageUrl && p.imageUrl.startsWith('/media/')).length}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <span className="text-xs text-[#6E675F] block">{isFa ? 'دسته‌ها / کالکشن‌ها:' : 'Categories / Collections:'}</span>
            <span className="text-xl font-black text-[#1C1B18]">
              {categoriesCount} / {storeCollectionsCount}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1.5">
          <div className="text-xs font-black text-[#1C1B18] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#9C7A54]" />
            <span>
              {isFa
                ? 'ذخیره‌سازی استاندارد باینری روی دیسک سرور (بدون Base64)'
                : 'Direct Local Binary Media Pipeline (No Base64)'}
            </span>
          </div>
          <p className="text-xs text-[#6E675F] leading-relaxed">
            {isFa
              ? 'تمامی تصاویر آپلودشده با احراز هویت سرور، فشرده‌سازی شده و به‌صورت فایل باینری در مسیر محلی APP_DATA_DIR/uploads (آدرس /media/) ذخیره می‌شوند.'
              : 'All uploaded media files are compressed into binary files and saved directly in APP_DATA_DIR/uploads under /media/ without Base64 bloat.'}
          </p>
        </div>

        {/* Live Security & PostgreSQL Readiness Diagnostic */}
        <div className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-[#1C1B18]">
              <Shield className="w-4 h-4 text-[#9C7A54]" />
              <span>
                {isFa
                  ? 'چک‌لیست زنده امنیت و آمادگی سرور Docker / PostgreSQL'
                  : 'Live Security & Docker/PostgreSQL Readiness'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCheckSecurityReadiness}
              disabled={readinessLoading}
              className="px-3 py-1.5 rounded-lg bg-[#E2DBD0] hover:bg-[#E2DBD0] text-[#1C1B18] text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${readinessLoading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بررسی وضعیت فعلی' : 'Run Readiness Check'}</span>
            </button>
          </div>

          {readinessData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              {[
                {
                  label: isFa ? 'اتصال به دیتابیس PostgreSQL' : 'PostgreSQL Connection',
                  ok: Boolean(readinessData.dbStatus?.postgresConnected),
                },
                {
                  label: isFa ? 'جداول اصلی، نشست، OTP و سفارش' : 'Core, Auth, OTP & Orders Schema',
                  ok: Boolean(
                    readinessData.dbStatus?.coreTablesReady &&
                      readinessData.dbStatus?.authPrivateTablesReady &&
                      readinessData.dbStatus?.otpTableReady &&
                      readinessData.dbStatus?.orderIdempotencyReady
                  ),
                },
                {
                  label: isFa ? 'کلیدهای امنیتی (DB / AES / OTP)' : 'Security Secrets (.env)',
                  ok: Boolean(
                    readinessData.env?.hasDbPassword &&
                      readinessData.env?.hasAppEncryptionKey &&
                      readinessData.env?.hasOtpHashSecret
                  ),
                },
                {
                  label: isFa ? 'رمزنگاری فایل‌های دیسک (AES-256)' : 'AES-256-GCM Disk Galleries',
                  ok: Boolean(
                    readinessData.diskEncryption?.chatDb?.encrypted &&
                      readinessData.diskEncryption?.chatSettings?.encrypted &&
                      readinessData.diskEncryption?.serverLogs?.encrypted &&
                      readinessData.diskEncryption?.mobileUsers?.encrypted
                  ),
                },
                {
                  label: isFa ? 'پوشه ذخیره رسانه (/media)' : 'Media Uploads Folder',
                  ok: Boolean(readinessData.runtime?.mediaUploadsDirExists),
                },
                {
                  label: isFa ? 'درگاه پیامک OTP موبایل' : 'SMS OTP Provider',
                  ok: Boolean(readinessData.env?.hasSmsApiKey),
                },
                {
                  label: isFa ? 'سرویس ارسال ایمیل (Resend)' : 'Email Service (Resend)',
                  ok: Boolean(readinessData.env?.hasEmailSender ?? readinessData.env?.hasEmailOtpSender),
                },
                {
                  label: isFa ? 'محدودیت مبدا درخواست (Origins)' : 'Allowed Origins Set',
                  ok: Boolean(readinessData.env?.hasAllowedOrigins),
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                    item.ok
                      ? 'bg-[#EFE5D8] border-[#E2DBD0] text-[#2F684E]'
                      : 'bg-[#FAF1E2] border-[#A66E24]/30 text-[#7A4E16]'
                  }`}
                >
                  <span className="font-bold">{item.label}</span>
                  <span className="font-mono text-[10px]">
                    {item.ok ? (isFa ? 'فعال' : 'OK') : isFa ? 'نیازمند بررسی' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PostgreSQL ZIP Snapshot Export & CLI Binary Backup/Restore Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] text-[#2F684E] flex items-center justify-center shrink-0">
                  <FileArchive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#1C1B18]">
                    {isFa ? 'اسنپ‌شات کامل سرور (ZIP)' : 'PostgreSQL & Media ZIP Snapshot'}
                  </h3>
                  <p className="text-[11px] text-[#6E675F] mt-0.5">
                    {isFa
                      ? 'استخراج همزمان جداول PostgreSQL + فایل‌های باینری مسیر /media'
                      : 'Export PostgreSQL tables + /media uploads in one archive'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-xs text-[#6E675F] leading-relaxed space-y-1.5">
              <p className="font-bold text-[#1C1B18]">
                {isFa ? 'محتویات فایل npv-postgres-snapshot-YYYY-MM-DD.zip:' : 'Included in ZIP snapshot:'}
              </p>
              <ul className="space-y-1 list-disc list-inside text-[11px] text-[#6E675F]">
                <li>
                  {isFa
                    ? 'خروجی JSON کامل جداول PostgreSQL (کاربران، دسته‌ها، کالکشن‌ها، آثار، بنرها، سفارش‌ها، نظرات، مقالات)'
                    : 'JSON snapshots of PostgreSQL tables (users, categories, artworks, orders, reviews, articles)'}
                </li>
                <li>
                  {isFa
                    ? 'نسخه باینری تمامی تصاویر و فایل‌های ذخیره شده در مسیر سرور (/media) درون پوشه media/'
                    : 'Binary archive of all media assets stored in uploads/ under media/'}
                </li>
                <li>
                  {isFa
                    ? 'فایل manifest.json شامل متادیتا، تعداد رکوردها و تاریخ دقیق تهیه نسخه پشتیبان'
                    : 'manifest.json metadata with schema version and row counts'}
                </li>
              </ul>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-[11px] text-[#6E675F] leading-relaxed flex items-start gap-2">
              <Shield className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
              <span>
                {isFa
                  ? 'این عملیات روی سرور منحصراً با کوکی امن نشست مدیرکل (HttpOnly Cookie) اجرا می‌شود و هیچ‌گونه کلید محرمانه‌ای در مرورگر نگهداری نمی‌شود.'
                  : 'Executed server-side under authenticated admin HttpOnly session cookie verification.'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadFullBackup}
            disabled={backupExporting}
            className="w-full py-3 px-4 rounded-xl bg-[#2B2623] hover:bg-[#171412] disabled:opacity-60 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {backupExporting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {backupExporting
                ? isFa
                  ? 'در حال استخراج جداول و فشرده‌سازی ZIP...'
                  : 'Archiving tables & media...'
                : isFa
                  ? 'تهیه و دانلود اسنپ‌شات کامل (.zip)'
                  : 'Download Full Snapshot (.zip)'}
            </span>
          </button>
        </div>

        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] text-[#2F684E] flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#1C1B18]">
                  {isFa ? 'بکاپ باینری و بازیابی کامل (pg_dump)' : 'PostgreSQL pg_dump & Restore CLI'}
                </h3>
                <p className="text-[11px] text-[#6E675F] mt-0.5">
                  {isFa
                    ? 'انتقال بدون نقص به سرور نهایی و هاست با حفظ هش رمزها و جداول خصوصی'
                    : 'Full lossless database + Docker volume migration between PC and host'}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#6E675F] leading-relaxed">
              {isFa
                ? 'برای انتقال کامل از سیستم شخصی (Docker موقت) به هاست نهایی با حفظ جدول app_private.credentials و volume فایل‌ها، از دستورات زیر در پوشه پروژه استفاده کنید:'
                : 'Use these project scripts to create full binary PostgreSQL backups (including app_private.credentials) and verify restore integrity before moving to host:'}
            </p>

            <div className="space-y-2 text-[11px]">
              {[
                {
                  title: isFa ? '۱. بکاپ کامل Docker + دیتابیس:' : '1. Full Docker + Postgres Backup:',
                  cmd: 'npm run backup:local -- --docker',
                },
                {
                  title: isFa ? '۲. بکاپ محیط Node محلی:' : '2. Local Host + Postgres Backup:',
                  cmd: 'npm run backup:local -- --host',
                },
                {
                  title: isFa ? '۳. تست صحت بازیابی روی دیتابیس موقت:' : '3. Verify Dump Restore Integrity:',
                  cmd: 'npm run backup:test-restore -- ".local-data/backups/<dir>/database.dump"',
                },
                {
                  title: isFa ? '۴. اعمال مهاجرت‌های جدید اسکیما:' : '4. Apply Incremental Migrations:',
                  cmd: 'npm run db:migrate',
                },
              ].map((item) => (
                <div
                  key={item.cmd}
                  className="p-2.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] space-y-1"
                >
                  <div className="font-bold text-[#1C1B18]">{item.title}</div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#E2DBD0] rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-[#9C7A54]">
                    <span className="truncate dir-ltr">{item.cmd}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.cmd)}
                      className="p-1 rounded hover:bg-[#E2DBD0] text-[#6E675F] shrink-0 cursor-pointer"
                    >
                      {copiedCmd === item.cmd ? (
                        <Check className="w-3.5 h-3.5 text-[#2F684E]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
