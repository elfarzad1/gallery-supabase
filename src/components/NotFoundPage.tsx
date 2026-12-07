import React from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Compass, Home, Store } from 'lucide-react';
import { Language } from '../types';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { useAuth } from '../contexts/AuthContext';
import { resolveSiteLogo } from '../utils/siteSettings';
import SEO from './SEO';

export type NotFoundReason = 'page' | 'product' | 'store' | 'category' | 'article';

interface NotFoundPageProps {
  language: Language;
  reason?: NotFoundReason;
  onNavigate: (path: string) => void;
}

export default function NotFoundPage({
  language,
  reason = 'page',
  onNavigate,
}: NotFoundPageProps) {
  const isFa = language === 'fa';
  const { siteSettings } = useAuth();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const brand = siteSettings.brand;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;

  const copyMap: Record<NotFoundReason, { titleFa: string; descFa: string; titleEn: string; descEn: string }> = {
    page: {
      titleFa: '۴۰۴ — صفحه یا مسیر مورد نظر یافت نشد',
      descFa: 'آدرس واردشده در گالری هنر dotVisionX وجود ندارد یا جابجا شده است. می‌توانید از مسیرهای زیر به صفحه نخست گالری یا کاتالوگ آثار برگردید.',
      titleEn: '404 — Page Not Found',
      descEn: 'The requested URL does not exist on dotVisionX Art Gallery or may have moved.',
    },
    product: {
      titleFa: '۴۰۴ — اثر هنری مورد نظر یافت نشد',
      descFa: 'این اثر ممکن است برداشته شده، هنوز تایید نهایی نشده یا صفحه هنرمند آن در حال حاضر غیرفعال باشد.',
      titleEn: '404 — Artwork Not Available',
      descEn: 'This artwork was removed, is awaiting approval, or its artist page is currently unavailable.',
    },
    store: {
      titleFa: '۴۰۴ — هنرمند یا نگارخانه یافت نشد',
      descFa: 'صفحه هنرمند یا نگارخانه مورد نظر نامعتبر است یا فعالیت آن موقتاً معلق شده است.',
      titleEn: '404 — Artist Gallery Not Found',
      descEn: 'This artist gallery could not be found or is currently suspended.',
    },
    category: {
      titleFa: '۴۰۴ — بخش یا کالکشن مورد نظر یافت نشد',
      descFa: 'شناسه بخش واردشده معتبر نیست یا غیرفعال شده است.',
      titleEn: '404 — Collection Not Found',
      descEn: 'The requested collection does not exist or is inactive.',
    },
    article: {
      titleFa: '۴۰۴ — مقاله مورد نظر یافت نشد',
      descFa: 'این یادداشت یا مقاله در مجله هنری dotVisionX یافت نشد یا حذف شده است.',
      titleEn: '404 — Article Not Found',
      descEn: 'The requested editorial article could not be found.',
    },
  };

  const copy = copyMap[reason] || copyMap.page;

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] flex flex-col pb-28">
      <SEO
        title={`${isFa ? copy.titleFa : copy.titleEn} | dotVisionX`}
        description={isFa ? copy.descFa : copy.descEn}
        noIndex={true}
        language={language}
      />

      <header className="border-b border-[#E2DBD0] bg-[#F7F4EE]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex items-center gap-2.5 text-sm font-black"
          >
            <img
              src={activeLogo}
              alt={isFa ? `لوگوی ${brand.nameFa}` : `${brand.nameEn} Logo`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#E2DBD0]"
            />
            <span>{wordmark}</span>
          </a>

          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#2B2623] px-4 py-2 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
          >
            <span>{isFa ? 'صفحه نخست گالری' : 'Home'}</span>
            {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
          </a>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-14">
        <div className="w-full max-w-xl rounded-[28px] border border-[#E2DBD0] bg-white p-8 sm:p-11 text-center space-y-6">
          <p className="text-5xl sm:text-6xl font-black tracking-tight text-[#9C7A54] tabular-nums" dir="ltr">
            404
          </p>
          <div className="space-y-2.5">
            <h1 className="text-xl sm:text-2xl font-black text-[#1C1B18]">
              {isFa ? copy.titleFa : copy.titleEn}
            </h1>
            <p className="text-xs sm:text-sm leading-7 text-[#6E675F]">
              {isFa ? copy.descFa : copy.descEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="/"
              onClick={(e) => handleLinkClick('/', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#2B2623] px-5 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
            >
              <Home size={15} />
              <span>{isFa ? 'صفحه نخست گالری' : 'Home'}</span>
            </a>

            <a
              href="/dotgallery/artists"
              onClick={(e) => handleLinkClick('/dotgallery/artists', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] px-5 py-2.5 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
            >
              <Store size={15} />
              <span>{isFa ? 'هنرمندان و نگارخانه‌ها' : 'Artists & Galleries'}</span>
            </a>

            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white px-5 py-2.5 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
            >
              <BookOpen size={15} />
              <span>{isFa ? 'مجله هنر و کیوریشن' : 'Editorial'}</span>
            </a>

            <a
              href="/dotgallery/studio/exhibition"
              onClick={(e) => handleLinkClick('/dotgallery/studio/exhibition', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E2DBD0] bg-white px-5 py-2.5 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
            >
              <Compass size={15} />
              <span>{isFa ? 'نمایشگاه ۳بعدی' : '3D Exhibition'}</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
