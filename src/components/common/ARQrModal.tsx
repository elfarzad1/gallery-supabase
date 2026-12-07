import React, { useEffect, useState } from 'react';
import { Check, Copy, QrCode, Smartphone, Sparkles, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface ARQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  sellerName?: string;
  imageUrl?: string;
  qrUrl: string;
  language?: 'fa' | 'en';
  onOpenDirectAR?: () => void;
}

export default function ARQrModal({
  isOpen,
  onClose,
  title,
  sellerName,
  imageUrl,
  qrUrl,
  language = 'fa',
  onOpenDirectAR,
}: ARQrModalProps) {
  const [copied, setCopied] = useState(false);
  const isFa = language !== 'en';

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={
        isFa
          ? 'اسکن با موبایل یا تبلت برای مشاهده زنده در محیط'
          : 'Scan on phone or tablet for live space preview'
      }
      dir={isFa ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-[26px] border border-[#E2DBD0] bg-[#FAF8F4] p-5 sm:p-6 text-[#1C1B18] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2DBD0] pb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B2623] text-[#EFE5D8]">
              <QrCode size={19} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#1C1B18]">
                {isFa
                  ? 'مشاهده زنده اثر در محیط (با گوشی یا تبلت)'
                  : 'Open Live Space Preview on Phone or Tablet'}
              </h3>
              <p className="mt-0.5 text-[11px] text-[#6E675F]">
                {isFa
                  ? 'چون دوربین تعاملی در کامپیوتر در دسترس نیست، کد زیر را با موبایل اسکن کنید'
                  : 'Scan this code with your smartphone or tablet camera'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن پنجره' : 'Close dialog'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#1C1B18] hover:bg-[#EFEAE0] transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#E2DBD0] bg-white p-3">
          {imageUrl && (
            <img
              src={imageUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="h-12 w-12 shrink-0 rounded-xl border border-[#E2DBD0] object-cover bg-[#EFEAE0]"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-black text-[#1C1B18]">{title}</p>
            {sellerName && <p className="mt-0.5 truncate text-[11px] text-[#6E675F]">{sellerName}</p>}
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-[#E2DBD0] bg-white p-5 shadow-inner">
          <QRCodeSVG value={qrUrl} size={196} level="M" includeMargin={true} />
          <span dir="ltr" className="mt-2 font-mono text-[10px] font-bold tracking-wider text-[#8A8177]">
            DOTVISIONX LIVE SPACE LINK
          </span>
        </div>

        <div className="mt-4 space-y-2 rounded-2xl border border-[#E2DBD0] bg-[#EFEAE0]/60 p-3.5 text-[11px] leading-5 text-[#6E675F]">
          <div className="flex items-center gap-2">
            <Smartphone size={14} className="shrink-0 text-[#9C7A54]" />
            <span>
              {isFa
                ? 'دوربین گوشی یا تبلت را به سمت کد بگیرید و روی لینک بازشده بزنید تا اثر مستقیم در فضای واقعی شما نمایش داده شود.'
                : 'Point your phone or tablet camera at the code and tap the link to preview the artwork directly in your room.'}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#D6CEC1] bg-white px-4 text-xs font-bold text-[#1C1B18] hover:bg-[#EFEAE0] transition cursor-pointer"
          >
            {copied ? <Check size={15} className="text-[#2F684E]" /> : <Copy size={15} className="text-[#9C7A54]" />}
            <span>
              {copied
                ? isFa
                  ? 'لینک کپی شد'
                  : 'Link Copied'
                : isFa
                ? 'کپی لینک مستقیم صفحه'
                : 'Copy Direct Link'}
            </span>
          </button>
          {onOpenDirectAR && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDirectAR();
              }}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#2B2623] px-4 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer"
            >
              <Sparkles size={15} className="text-[#C4A47C]" />
              <span>{isFa ? 'مشاهده زنده در محیط' : 'Open Live View'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
