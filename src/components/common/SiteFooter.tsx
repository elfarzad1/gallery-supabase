import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import type { Language } from '../../types';

interface SiteFooterProps {
  language: Language;
  onNavigate?: (path: string) => void;
  className?: string;
}

export default function SiteFooter({ language, onNavigate, className = '' }: SiteFooterProps) {
  const isFa = language !== 'en';
  const { siteSettings } = useAuth();
  const brand = siteSettings.brand;

  const handleNav = (path: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (onNavigate) {
      onNavigate(path);
      return;
    }
    if (typeof window === 'undefined') return;
    const hashIdx = path.indexOf('#');
    const hashId = hashIdx >= 0 ? path.slice(hashIdx + 1) : '';
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (current !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    if (hashId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(hashId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <footer
      dir={isFa ? 'rtl' : 'ltr'}
      className={`border-t border-[#E2DBD0] bg-[#FAF8F4] px-5 py-10 text-xs text-[#6E675F] ${className}`}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-1 space-y-2.5">
            <p className="text-sm font-black text-[#1C1B18]">
              {brand.wordmarkPrimary}
              {brand.wordmarkAccent ? (
                <>
                  {' '}
                  <span className="text-[#9C7A54]">{brand.wordmarkAccent}</span>
                </>
              ) : null}
            </p>
            <p className="leading-6 text-[#6E675F]">
              {isFa ? brand.taglineFa : brand.taglineEn}
            </p>
          </div>

          <nav aria-label={isFa ? 'کاوش در گالری' : 'Explore Gallery'} className="space-y-2.5">
            <h3 className="font-black text-[#1C1B18]">{isFa ? 'کاوش در گالری' : 'Explore'}</h3>
            <ul className="space-y-2">
              <li><a href="/" onClick={(e) => handleNav('/', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'صفحه نخست' : 'Gallery Home'}</a></li>
              <li><a href="/dotgallery/artists" onClick={(e) => handleNav('/dotgallery/artists', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'هنرمندان و نگارخانه‌ها' : 'Artists & Galleries'}</a></li>
              <li><a href="/#sculptures-ar" onClick={(e) => handleNav('/#sculptures-ar', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'مجسمه‌های سه‌بعدی' : '3D Sculptures'}</a></li>
              <li><a href="/#artworks" onClick={(e) => handleNav('/#artworks', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'آثار هنری' : 'Artworks'}</a></li>
            </ul>
          </nav>

          <nav aria-label={isFa ? 'ابزارهای نمایش و استودیو' : 'Spatial Studios'} className="space-y-2.5">
            <h3 className="font-black text-[#1C1B18]">{isFa ? 'ابزارهای نمایش در فضا' : 'Spatial Tools'}</h3>
            <ul className="space-y-2">
              <li><a href="/dotgallery/studio/compare" onClick={(e) => handleNav('/dotgallery/studio/compare', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'مقایسه آثار در فضا' : 'Compare in Space'}</a></li>
              <li><a href="/dotgallery/exhibitions" onClick={(e) => handleNav('/dotgallery/exhibitions', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'نمایشگاه‌های زمان‌بندی‌شده' : 'Scheduled Exhibitions'}</a></li>
              <li><a href="/dotgallery/studio/exhibition" onClick={(e) => handleNav('/dotgallery/studio/exhibition', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'تالار نمایش سه‌بعدی' : '3D Showroom'}</a></li>
              <li><a href="/blog" onClick={(e) => handleNav('/blog', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'مجله هنر' : 'Art Journal'}</a></li>
            </ul>
          </nav>

          <nav aria-label={isFa ? 'درباره و قوانین' : 'Info & Legal'} className="space-y-2.5">
            <h3 className="font-black text-[#1C1B18]">{isFa ? 'راهنما و قوانین' : 'Info & Legal'}</h3>
            <ul className="space-y-2">
              <li><a href="/about" onClick={(e) => handleNav('/about', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'درباره گالری' : 'About Gallery'}</a></li>
              <li><a href="/contact" onClick={(e) => handleNav('/contact', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'تماس با ما' : 'Contact Us'}</a></li>
              <li><a href="/terms" onClick={(e) => handleNav('/terms', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'قوانین و مقررات' : 'Terms'}</a></li>
              <li><a href="/privacy" onClick={(e) => handleNav('/privacy', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'حریم خصوصی' : 'Privacy'}</a></li>
              <li><a href="/return-policy" onClick={(e) => handleNav('/return-policy', e)} className="hover:text-[#9C7A54] transition">{isFa ? 'شرایط مرجوعی' : 'Return Policy'}</a></li>
            </ul>
          </nav>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E2DBD0] pt-5 sm:flex-row">
          <span className="font-bold text-[#1C1B18]">{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          <span className="text-[11px] text-[#8A8177]">
            {isFa ? 'نمایش در فضا با مقیاس واقعی سانتی‌متری' : 'True centimeter-scale spatial preview'}
          </span>
        </div>
      </div>
    </footer>
  );
}
