import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  Compass,
  Eye,
  Layers,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { resolveSiteLogo } from '../utils/siteSettings';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface AboutPageProps {
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function AboutPage({ language, onNavigate, onOpenCart }: AboutPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { allUserProfiles, allProducts, activeCategories, siteSettings } = useAuth();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const about = siteSettings.about;
  const brand = siteSettings.brand;
  const brandName = isFa ? brand.nameFa : brand.nameEn;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;

  const stats = useMemo(() => {
    const activeSellers = allUserProfiles.filter(
      (p) => p.role === 'seller' && !p.isSuspended
    );
    const suspendedIds = new Set<string>(
      allUserProfiles.filter((p) => p.role === 'seller' && p.isSuspended).map((p) => String(p.uid))
    );
    const visibleProducts = allProducts.filter((p) =>
      isProductPubliclyVisible(p, suspendedIds)
    );
    return {
      storesCount: activeSellers.length,
      productsCount: visibleProducts.length,
      categoriesCount: activeCategories.length,
    };
  }, [allUserProfiles, allProducts, activeCategories]);

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      <SEO
        title={
          isFa
            ? `${about.headlineFa || 'درباره ما'} | ${brandName}`
            : `${about.headlineEn || 'About Us'} | ${brandName}`
        }
        description={
          isFa
            ? (about.storyFa || '').slice(0, 160) ||
              `آشنایی با ${brandName}؛ نمایشگاه آثار هنری با پیش‌نمایش سه‌بعدی و مشاهده زنده در فضای واقعی.`
            : (about.storyEn || '').slice(0, 160) ||
              `Discover ${brandName} — interactive 3D and Mobile live space exhibition studio.`
        }
        keywords={
          isFa
            ? [`درباره ${brandName}`, 'گالری هنر آنلاین', 'مشاهده زنده آثار هنری', 'همکاری با هنرمندان']
            : [`About ${brandName}`, '3D art gallery', 'live artwork visualizer', 'artist ateliers']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه نخست' : 'Home', url: '/' },
          { name: isFa ? 'درباره گالری' : 'About Us', url: '/about' },
        ]}
      />

      {/* Sticky Editorial Header */}
      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3.5 py-3.5 sm:px-8 sm:py-4">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex min-w-0 items-center gap-2 sm:gap-2.5 text-xs sm:text-sm font-black"
          >
            <img
              src={activeLogo}
              alt={isFa ? `لوگوی ${brandName}` : `${brandName} Logo`}
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="truncate">
              {wordmark}
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#6E675F]">
            <a href="/dotgallery/artists" onClick={(e) => handleLinkClick('/dotgallery/artists', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'هنرمندان' : 'Artists'}
            </a>
            <a href="/blog" onClick={(e) => handleLinkClick('/blog', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'مجله هنر' : 'Journal'}
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'تماس' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/"
              onClick={(e) => handleLinkClick('/', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#2B2623] px-4 py-2 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
            >
              <span>{isFa ? 'گالری هنر' : 'Art Gallery'}</span>
              {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14 space-y-12">
        {/* Hero Overview */}
        <section className="rounded-[28px] border border-[#E2DBD0] bg-white p-7 sm:p-11">
          <div className="max-w-3xl space-y-5">
            <p className="text-xs font-bold tracking-wide text-[#9C7A54] flex items-center gap-2">
              <Sparkles size={15} />
              <span>{isFa ? about.eyebrowFa : about.eyebrowEn}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black leading-[1.4] text-[#1C1B18]">
              {isFa ? about.headlineFa : about.headlineEn}
            </h1>
            <p className="text-sm sm:text-base leading-8 text-[#6E675F] whitespace-pre-line">
              {isFa ? about.storyFa : about.storyEn}
            </p>
          </div>

          {/* Unboxed Metrics Row */}
          <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-[#E2DBD0] pt-8 sm:grid-cols-3 tabular-nums">
            <div>
              <dt className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'هنرمندان و نگارخانه‌های فعال' : 'Active Artists & Ateliers'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#1C1B18]">
                {stats.storesCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'آثار آماده پیش‌نمایش در آرشیو گالری' : 'Exhibitable Artworks'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#1C1B18]">
                {stats.productsCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'بخش‌های نمایشگاهی و موتورهای نمایش در فضا' : 'Curated Exhibition Wings'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#1C1B18]">
                {stats.categoriesCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Core Capabilities */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-bold text-[#9C7A54]">
              {isFa ? about.capabilitiesEyebrowFa : about.capabilitiesEyebrowEn}
            </p>
            <h2 className="mt-2 text-2xl font-black text-[#1C1B18]">
              {isFa ? about.capabilitiesTitleFa : about.capabilitiesTitleEn}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {about.capabilities.map((card, idx) => {
              const Icon = idx === 0 ? Layers : idx === 1 ? Eye : ShieldCheck;
              const iconBoxClass =
                idx === 0
                  ? 'bg-[#EFEAE0] text-[#2B2623]'
                  : idx === 1
                  ? 'bg-[#EFE5D8] text-[#7D5F3E]'
                  : 'bg-[#EFE5D8] text-[#9C7A54]';
              return (
                <article key={idx} className="rounded-[22px] border border-[#E2DBD0] bg-white p-6 space-y-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconBoxClass}`}>
                    <Icon size={21} />
                  </div>
                  <h3 className="text-base font-black text-[#1C1B18]">
                    {isFa ? card.titleFa : card.titleEn}
                  </h3>
                  <p className="text-xs leading-7 text-[#6E675F] whitespace-pre-line">
                    {isFa ? card.descriptionFa : card.descriptionEn}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Partner Ateliers & Ecosystem */}
        <section className="rounded-[24px] border border-[#E2DBD0] bg-[#EFEAE0] p-7 sm:p-9 grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-xl sm:text-2xl font-black text-[#1C1B18]">
              {isFa ? about.partnerTitleFa : about.partnerTitleEn}
            </h2>
            <p className="text-xs sm:text-sm leading-7 text-[#6E675F] whitespace-pre-line">
              {isFa ? about.partnerDescFa : about.partnerDescEn}
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#2B2623] px-5 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
            >
              <Phone size={15} />
              <span>{isFa ? 'ارتباط با تیم کیوریشن' : 'Contact Curatorial Team'}</span>
            </a>
            <a
              href="/dotgallery/studio/exhibition"
              onClick={(e) => handleLinkClick('/dotgallery/studio/exhibition', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#D6CEC1] bg-white px-5 py-2.5 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
            >
              <Compass size={15} />
              <span>{isFa ? 'نمایشگاه ۳بعدی' : '3D Exhibition'}</span>
            </a>
          </div>
        </section>

        {/* Quick Links Row */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex items-center justify-between rounded-2xl border border-[#E2DBD0] bg-white p-5 transition hover:border-[#9C7A54]"
          >
            <div className="flex items-center gap-3">
              <Store size={19} className="text-[#9C7A54]" />
              <div>
                <p className="text-sm font-black text-[#1C1B18]">{isFa ? 'گالری آثار هنری' : 'Art Gallery'}</p>
                <p className="text-[11px] text-[#6E675F] mt-0.5">{isFa ? 'گشت‌وگذار در بخش‌ها و هنرمندان' : 'Browse collections & artists'}</p>
              </div>
            </div>
            {isFa ? <ArrowUpLeft size={16} className="text-[#8A8177]" /> : <ArrowUpRight size={16} className="text-[#8A8177]" />}
          </a>

          <a
            href="/blog"
            onClick={(e) => handleLinkClick('/blog', e)}
            className="flex items-center justify-between rounded-2xl border border-[#E2DBD0] bg-white p-5 transition hover:border-[#9C7A54]"
          >
            <div className="flex items-center gap-3">
              <BookOpen size={19} className="text-[#9C7A54]" />
              <div>
                <p className="text-sm font-black text-[#1C1B18]">{isFa ? 'مجله هنر و کیوریشن' : 'dotVisionX Journal'}</p>
                <p className="text-[11px] text-[#6E675F] mt-0.5">{isFa ? 'یادداشت‌های هنری و راهنمای مجموعه‌داران' : 'Curatorial essays & guides'}</p>
              </div>
            </div>
            {isFa ? <ArrowUpLeft size={16} className="text-[#8A8177]" /> : <ArrowUpRight size={16} className="text-[#8A8177]" />}
          </a>

          <a
            href="/contact"
            onClick={(e) => handleLinkClick('/contact', e)}
            className="flex items-center justify-between rounded-2xl border border-[#E2DBD0] bg-white p-5 transition hover:border-[#9C7A54]"
          >
            <div className="flex items-center gap-3">
              <Mail size={19} className="text-[#9C7A54]" />
              <div>
                <p className="text-sm font-black text-[#1C1B18]">{isFa ? 'تماس و مشاوره' : 'Contact & Inquiry'}</p>
                <p className="text-[11px] text-[#6E675F] mt-0.5">{isFa ? 'ثبت پیام مستقیم و همکاری هنری' : 'Direct inquiry & gallery desk'}</p>
              </div>
            </div>
            {isFa ? <ArrowUpLeft size={16} className="text-[#8A8177]" /> : <ArrowUpRight size={16} className="text-[#8A8177]" />}
          </a>
        </section>

        <footer className="border-t border-[#E2DBD0] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6E675F]">
          <span className="font-bold text-[#1C1B18]">{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          <nav className="flex flex-wrap items-center gap-5 font-bold">
            <a href="/terms" onClick={(e) => handleLinkClick('/terms', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'قوانین و مقررات' : 'Terms'}
            </a>
            <a href="/privacy" onClick={(e) => handleLinkClick('/privacy', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'حریم خصوصی' : 'Privacy'}
            </a>
            <a href="/return-policy" onClick={(e) => handleLinkClick('/return-policy', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'شرایط مرجوعی' : 'Return Policy'}
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'تماس با ما' : 'Contact'}
            </a>
          </nav>
        </footer>
      </main>
    </div>
  );
}
