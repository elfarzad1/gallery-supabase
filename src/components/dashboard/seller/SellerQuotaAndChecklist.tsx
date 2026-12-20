import React from 'react';
import { Box, CheckCircle2, Circle, FolderKanban, Image as ImageIcon, Layers } from 'lucide-react';

interface SellerQuotaAndChecklistProps {
  isFa: boolean;
  artworkCount: number;
  uploadLimit: number;
  collectionsCount: number;
  maxCollections: number;
  maxImageSizeMb: number;
  hasBrandLogo: boolean;
  hasBrandDescription: boolean;
  onQuickJump: (target: 'brand' | 'collections' | 'upload' | 'sculpture-upload') => void;
}

export default function SellerQuotaAndChecklist({
  isFa,
  artworkCount,
  uploadLimit,
  collectionsCount,
  maxCollections,
  maxImageSizeMb,
  hasBrandLogo,
  hasBrandDescription,
  onQuickJump,
}: SellerQuotaAndChecklistProps) {
  const artworkPct = uploadLimit > 0 ? Math.min(100, Math.round((artworkCount / uploadLimit) * 100)) : 0;
  const colPct = maxCollections > 0 ? Math.min(100, Math.round((collectionsCount / maxCollections) * 100)) : 0;

  const steps = [
    {
      done: hasBrandLogo && hasBrandDescription,
      label: isFa ? 'تکمیل لوگو و معرفی نگارخانه' : 'Add gallery logo & bio',
      action: () => onQuickJump('brand'),
    },
    {
      done: collectionsCount > 0,
      label: isFa ? 'ساخت اولین کالکشن آثار' : 'Create first collection',
      action: () => onQuickJump('collections'),
    },
    {
      done: artworkCount > 0,
      label: isFa ? 'ثبت اولین اثر هنری' : 'Publish first artwork',
      action: () => onQuickJump('upload'),
    },
  ];
  const showChecklist = steps.some((s) => !s.done);

  return (
    <div className="space-y-3" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Quota Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl border border-[#E2DBD0] bg-white p-3.5 sm:p-4 text-xs tabular-nums">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#6E675F]">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Layers size={14} className="text-[#9C7A54] shrink-0" />
              <span>{isFa ? 'سقف آثار' : 'Artworks Quota'}</span>
            </span>
            <span className="font-black text-[#1C1B18]">
              {artworkCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {uploadLimit.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
            <div
              className={`h-full rounded-full transition-all ${artworkPct >= 90 ? 'bg-[#9E3333]' : 'bg-[#2B2623]'}`}
              style={{ width: `${artworkPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[#6E675F]">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <FolderKanban size={14} className="text-[#9C7A54] shrink-0" />
              <span>{isFa ? 'کالکشن‌ها' : 'Collections'}</span>
            </span>
            <span className="font-black text-[#1C1B18]">
              {collectionsCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')} / {maxCollections.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
            <div
              className={`h-full rounded-full transition-all ${colPct >= 90 ? 'bg-[#9E3333]' : 'bg-[#9C7A54]'}`}
              style={{ width: `${colPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] px-3 py-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#6E675F]">
            <Box size={14} className="text-[#9C7A54] shrink-0" />
            <span>{isFa ? 'سقف مدل ۳بعدی' : '3D GLB Limit'}</span>
          </span>
          <span className="font-black text-[#1C1B18]">
            {isFa ? '۵۰ مگابایت' : '50 MB'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] px-3 py-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#6E675F]">
            <ImageIcon size={14} className="text-[#9C7A54] shrink-0" />
            <span>{isFa ? 'حجم هر تصویر' : 'Image Limit'}</span>
          </span>
          <span className="font-black text-[#1C1B18]">
            {maxImageSizeMb.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'MB' : 'MB'}
          </span>
        </div>
      </div>

      {/* Onboarding Checklist (shown only until setup is complete) */}
      {showChecklist && (
        <div className="rounded-2xl border border-[#D6CEC1] bg-[#EFE5D8]/65 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-black text-[#1C1B18]">
              {isFa ? 'راهنمای سریع راه‌اندازی نگارخانه شما' : 'Quick Studio Setup Checklist'}
            </p>
            <p className="text-[11px] text-[#6E675F]">
              {isFa
                ? 'با تکمیل این سه گام، صفحه هنرمند شما حرفه‌ای‌تر در گالری نمایش داده می‌شود.'
                : 'Complete these 3 steps to get the best gallery presentation.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {steps.map((step, idx) => (
              <button
                key={idx}
                type="button"
                onClick={step.action}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  step.done
                    ? 'border-[#2F684E]/30 bg-[#E8F2EC] text-[#2F684E]'
                    : 'border-[#D6CEC1] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                }`}
              >
                {step.done ? <CheckCircle2 size={13} /> : <Circle size={13} className="text-[#9C7A54]" />}
                <span>{step.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
