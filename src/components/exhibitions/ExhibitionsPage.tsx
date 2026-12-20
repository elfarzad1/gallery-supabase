import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Language } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { resolveSiteLogo } from '../../utils/siteSettings';
import dotVisionXLogo from '../../assets/images/dotvisionx_logo_1795531797318.jpg';
import TopHeaderTools from '../TopHeaderTools';
import SiteFooter from '../common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../../utils/useScrollHeaderVisible';
import ExhibitionAnnouncementsSection from './ExhibitionAnnouncementsSection';

interface ExhibitionsPageProps {
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function ExhibitionsPage({ language, onNavigate, onOpenCart }: ExhibitionsPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { siteSettings } = useAuth();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const brand = siteSettings.brand;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] flex flex-col">
      <header
        className={`sticky top-0 z-40 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur transition-transform duration-300 ${getScrollHeaderClass(
          isHeaderVisible
        )}`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-10">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-start cursor-pointer"
          >
            <img
              src={activeLogo}
              alt={isFa ? brand.nameFa : brand.nameEn}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-[#E2DBD0] bg-white object-contain"
            />
            <span className="hidden sm:block text-sm font-black tracking-[0.14em]" dir="ltr">
              {wordmark}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#E2DBD0] bg-white px-3 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] transition cursor-pointer"
          >
            {isFa ? <ArrowRight className="h-3.5 w-3.5 text-[#9C7A54]" /> : <ArrowLeft className="h-3.5 w-3.5 text-[#9C7A54]" />}
            <span>{isFa ? 'بازگشت به گالری' : 'Back to Gallery'}</span>
          </button>

          <TopHeaderTools language={language} onOpenCart={onOpenCart} />
        </div>
      </header>

      <main className="flex-1 pb-24">
        <ExhibitionAnnouncementsSection language={language} standalone />
      </main>

      <SiteFooter language={language} onNavigate={onNavigate} />
    </div>
  );
}
