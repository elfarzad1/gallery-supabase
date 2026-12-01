import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Download, ImageOff, Maximize2, X } from 'lucide-react';

export const CHAT_ATTACHMENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface ChatAttachmentImageProps {
  attachmentUrl?: string;
  attachmentExpiresAt?: number;
  createdAt: number;
  isFa: boolean;
  inverted?: boolean;
  onPreview?: (url: string) => void;
}

function formatRemainingCountdown(remainingMs: number, isFa: boolean): string {
  if (remainingMs <= 0) {
    return isFa ? 'منقضی شده' : 'Expired';
  }
  const totalMinutes = Math.max(1, Math.floor(remainingMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (isFa) {
    if (days > 0) {
      return `${days.toLocaleString('fa-IR')} روز و ${hours.toLocaleString('fa-IR')} ساعت تا حذف خودکار`;
    }
    if (hours > 0) {
      return `${hours.toLocaleString('fa-IR')} ساعت و ${minutes.toLocaleString('fa-IR')} دقیقه تا حذف خودکار`;
    }
    return `${minutes.toLocaleString('fa-IR')} دقیقه تا حذف خودکار`;
  }

  if (days > 0) return `${days}d ${hours}h left before auto-delete`;
  if (hours > 0) return `${hours}h ${minutes}m left before auto-delete`;
  return `${minutes}m left before auto-delete`;
}

export default function ChatAttachmentImage({
  attachmentUrl,
  attachmentExpiresAt,
  createdAt,
  isFa,
  inverted = false,
  onPreview,
}: ChatAttachmentImageProps) {
  const [now, setNow] = useState<number>(() => Date.now());
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const expiresAt =
    typeof attachmentExpiresAt === 'number' && attachmentExpiresAt > 0
      ? attachmentExpiresAt
      : createdAt + CHAT_ATTACHMENT_TTL_MS;

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  useEffect(() => {
    setImgFailed(false);
  }, [attachmentUrl]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const remainingMs = expiresAt - now;
  const isExpired = !attachmentUrl || remainingMs <= 0 || imgFailed;

  if (isExpired) {
    return (
      <div
        className={`mb-2 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
          inverted
            ? 'border-white/20 bg-white/10 text-[#F7F4EE]/85'
            : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F]'
        }`}
      >
        <ImageOff className="h-3.5 w-3.5 shrink-0 opacity-80" />
        <span>
          {isFa
            ? 'این تصویر پس از پایان مهلت ۷ روزه به‌صورت خودکار حذف شد.'
            : 'This image was automatically deleted after 7 days.'}
        </span>
      </div>
    );
  }

  const countdownLabel = formatRemainingCountdown(remainingMs, isFa);

  const handleOpenPreview = () => {
    setLightboxOpen(true);
    onPreview?.(attachmentUrl);
  };

  const handleSaveImage = async () => {
    if (!attachmentUrl || downloading) return;
    setDownloading(true);
    try {
      const extMatch = attachmentUrl.match(/\.(png|jpe?g|webp|gif)(?:$|\?)/i);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
      const fileName = `dotvisionx-chat-${createdAt}.${ext}`;

      if (attachmentUrl.startsWith('data:') || attachmentUrl.startsWith('blob:')) {
        const a = document.createElement('a');
        a.href = attachmentUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }

      const response = await fetch(attachmentUrl);
      if (!response.ok) throw new Error('Fetch failed');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    } catch {
      const a = document.createElement('a');
      a.href = attachmentUrl;
      a.download = `dotvisionx-chat-${createdAt}.jpg`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className="mb-2 space-y-1.5">
        <div
          className="relative overflow-hidden rounded-xl group cursor-pointer"
          onClick={handleOpenPreview}
        >
          <img
            src={attachmentUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="max-h-48 w-full object-cover rounded-xl transition hover:opacity-95"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenPreview();
            }}
            aria-label={isFa ? 'بزرگ‌نمایی و ذخیره تصویر' : 'Zoom & save image'}
            className="absolute bottom-2 end-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[#141210]/70 text-[#F7F4EE] opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
          >
            <Maximize2 size={13} />
          </button>
        </div>

        <div
          className={`flex items-center gap-1.5 text-[10px] font-medium tabular-nums ${
            inverted ? 'text-[#F7F4EE]/80' : 'text-[#6E675F]'
          }`}
        >
          <Clock className="h-3 w-3 shrink-0 opacity-80" />
          <span>{countdownLabel}</span>
        </div>
      </div>

      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={isFa ? 'پیش‌نمایش تصویر چت' : 'Chat image preview'}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92vh] max-w-[94vw] flex-col items-center gap-3"
            >
              <div className="flex w-full items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleSaveImage}
                  disabled={downloading}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#2B2623] px-4 py-2 text-xs font-black text-[#F7F4EE] shadow-lg hover:bg-[#171412] disabled:opacity-60 transition cursor-pointer"
                >
                  <Download size={15} />
                  <span>
                    {downloading
                      ? isFa
                        ? 'در حال آماده‌سازی...'
                        : 'Preparing...'
                      : isFa
                      ? 'ذخیره / دانلود تصویر'
                      : 'Save / Download Image'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label={isFa ? 'بستن پیش‌نمایش' : 'Close preview'}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-[#F7F4EE] hover:bg-white/30 transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <img
                src={attachmentUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="max-h-[80vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl border border-white/10"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
