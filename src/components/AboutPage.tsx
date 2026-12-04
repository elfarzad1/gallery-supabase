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
  const { allUserProfiles, allProducts, activeCategories } = useAuth();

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
        title={isFa ? 'درباره گالری هنر dotVisionX | استودیو سه‌بعدی و واقعیت افزوده' : 'About dotVisionX Art Gallery | 3D & AR Exhibition Studio'}
        description={
          isFa
            ? 'آشنایی با گالری هنر و نگارخانه آنلاین dotVisionX؛ نمایشگاه آثار هنری، تابلوفرش‌ها و دیوارنگاره‌ها با پیش‌نمایش سه‌بعدی و واقعیت افزوده (AR) در فضای واقعی.'
            : 'Discover dotVisionX Art Gallery — interactive 3D and Mobile Augmented Reality exhibition platform for artworks, tapestries, and curated surface art.'
        }
        keywords={
          isFa
            ? ['درباره گالری dotVisionX', 'گالری هنر آنلاین', 'واقعیت افزوده آثار هنری', 'همکاری با هنرمندان']
            : ['About dotVisionX Gallery', '3D art gallery', 'AR artwork visualizer', 'artist ateliers']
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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
          >
            <img
              src={dotVisionXLogo}
              alt="لوگوی گالری هنر dotVisionX"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span>
              dotVisionX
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
              href="/dotgallery"
              onClick={(e) => handleLinkClick('/dotgallery', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#2B2623] px-4 py-2 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
            >
              <span>{isFa ? 'دات‌گالری' : 'Dotgallery'}</span>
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
              <span>{isFa ? 'بیانیه و داستان گالری هنر dotVisionX' : 'The Story of dotVisionX Art Gallery'}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black leading-[1.4] text-[#1C1B18]">
              {isFa
                ? 'کشف و تجربه اصیل آثار هنری در فضای واقعی شما، پیش از انتخاب نهایی.'
                : 'Experience curated artworks in your real space with confidence before collecting.'}
            </h1>
            <p className="text-sm sm:text-base leading-8 text-[#6E675F]">
              {isFa
                ? 'گالری هنر dotVisionX با هدف از میان برداشتن فاصله میان نمایشگاه‌های آنلاین و فضای زندگی شما شکل گرفته است. ما با ترکیب استودیوی نمایش سه‌بعدی تحت وب و واقعیت افزوده (AR) بدون نیاز به نصب اپلیکیشن، امکان مشاهده دقیق آثار هنری، تابلوها، هنرهای بافت‌محور و سطوح هنری را با مقیاس واقعی روی دیوار یا کف فضای شما فراهم کرده‌ایم.'
                : 'dotVisionX bridges the gap between online exhibitions and your real living space using browser-based 3D curation and instant mobile AR with physical centimeter accuracy.'}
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
                {isFa ? 'بخش‌های نمایشگاهی و موتورهای AR' : 'Curated AR Wings'}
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
              {isFa ? 'ظرفیت‌های استودیو نمایش گالری' : 'Studio & Exhibition Capabilities'}
            </p>
            <h2 className="mt-2 text-2xl font-black text-[#1C1B18]">
              {isFa ? 'چرا مجموعه‌داران و هنرمندان dotVisionX را برمی‌گزینند؟' : 'Why Collectors & Artists Choose dotVisionX'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article className="rounded-[22px] border border-[#E2DBD0] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#2B2623]">
                <Layers size={21} />
              </div>
              <h3 className="text-base font-black text-[#1C1B18]">
                {isFa ? 'دقت ابعادی و تناسب فضایی' : 'Centimeter Physical Precision'}
              </h3>
              <p className="text-xs leading-7 text-[#6E675F]">
                {isFa
                  ? 'بررسی دقیق ابعاد واقعی اثر به سانتی‌متر، جزئیات بافت، قاب‌بندی و جلوه رنگ‌ها در نورپردازی روز، غروب و شب موزه.'
                  : 'True centimeter scaling, texture fidelity, and real-time day, dusk, and evening gallery lighting simulation.'}
              </p>
            </article>

            <article className="rounded-[22px] border border-[#E2DBD0] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFE5D8] text-[#7D5F3E]">
                <Eye size={21} />
              </div>
              <h3 className="text-base font-black text-[#1C1B18]">
                {isFa ? 'واقعیت افزوده مستقیم روی دیوار و فضا (AR)' : 'Instant Browser Augmented Reality'}
              </h3>
              <p className="text-xs leading-7 text-[#6E675F]">
                {isFa
                  ? 'بدون نصب هیچ نرم‌افزار جانبی، دوربین گوشی را بگشایید و اثر هنری مورد علاقه خود را مستقیماً روی دیوار یا کف فضای خود ببینید.'
                  : 'Launch your phone camera straight from the browser to project artworks and textured pieces onto your real walls and floors.'}
              </p>
            </article>

            <article className="rounded-[22px] border border-[#E2DBD0] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFE5D8] text-[#9C7A54]">
                <ShieldCheck size={21} />
              </div>
              <h3 className="text-base font-black text-[#1C1B18]">
                {isFa ? 'نگارخانه‌های تاییدشده و کیوریشن اختصاصی' : 'Verified Artist Ateliers'}
              </h3>
              <p className="text-xs leading-7 text-[#6E675F]">
                {isFa
                  ? 'هر هنرمند و نگارخانه دارای صفحه اختصاصی، کالکشن‌های موضوعی، شناسنامه اثر و بازبینی کیوریشن پیش از نمایش عمومی است.'
                  : 'Artists and galleries receive dedicated spaces, curated collections, provenance records, and quality-reviewed exhibitions.'}
              </p>
            </article>
          </div>
        </section>

        {/* Partner Ateliers & Ecosystem */}
        <section className="rounded-[24px] border border-[#E2DBD0] bg-[#EFEAE0] p-7 sm:p-9 grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-xl sm:text-2xl font-black text-[#1C1B18]">
              {isFa
                ? 'آماده افتتاح صفحه اختصاصی آتلیه یا نگارخانه خود هستید؟'
                : 'Ready to launch your artist atelier on dotVisionX?'}
            </h2>
            <p className="text-xs sm:text-sm leading-7 text-[#6E675F]">
              {isFa
                ? 'هنرمندان، گالری‌داران و خالقان آثار تجسمی و دست‌باف می‌توانند آثار خود را با ابزارهای مقایسه آتلیه‌ای، پیش‌نمایش در فضاهای چیدمان‌شده و شناسنامه کامل در اختیار مجموعه‌داران سراسر کشور قرار دهند.'
                : 'Artists and galleries can exhibit curated works with interactive atelier comparisons, room previews, and live analytics.'}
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
              href="/dotgallery/studio"
              onClick={(e) => handleLinkClick('/dotgallery/studio', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#D6CEC1] bg-white px-5 py-2.5 text-xs font-bold text-[#1C1B18] transition hover:border-[#9C7A54]"
            >
              <Compass size={15} />
              <span>{isFa ? 'ورود به استودیو' : 'Open Studio'}</span>
            </a>
          </div>
        </section>

        {/* Quick Links Row */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <a
            href="/dotgallery"
            onClick={(e) => handleLinkClick('/dotgallery', e)}
            className="flex items-center justify-between rounded-2xl border border-[#E2DBD0] bg-white p-5 transition hover:border-[#9C7A54]"
          >
            <div className="flex items-center gap-3">
              <Store size={19} className="text-[#9C7A54]" />
              <div>
                <p className="text-sm font-black text-[#1C1B18]">{isFa ? 'دات‌گالری · کاتالوگ آثار' : 'Dotgallery Catalog'}</p>
                <p className="text-[11px] text-[#6E675F] mt-0.5">{isFa ? 'گشت‌وگذار در بخش‌ها و هنرمندان' : 'Browse wings & artists'}</p>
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
          <span className="font-bold text-[#1C1B18]">dotVisionX Art Gallery</span>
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
