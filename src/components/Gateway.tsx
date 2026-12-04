import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Compass,
  Dumbbell,
  Gem,
  House,
  Layers,
  Palette,
  Smartphone,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { resolveHeroSlideImage } from '../utils/heroSlides';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface GatewayProps {
  onEnterStore: () => void;
  onNavigate?: (path: string) => void;
}

type VerticalId =
  | 'dotkala'
  | 'sport'
  | 'mobile'
  | 'mobile-service'
  | 'ar-jewelry'
  | 'art-gallery';

interface DotkalaSubCategory {
  slug: string;
  title: string;
  subtitle: string;
  path: string;
}

interface DepartmentSpec {
  id: Exclude<VerticalId, 'dotkala'>;
  name: string;
  english: string;
  icon: typeof Dumbbell;
  neonHex: string;
  glowRgba: string;
  borderGlowRgba: string;
  surfaceGradient: string;
  tagline: string;
  summary: string;
  subPages: {
    title: string;
    detail: string;
  }[];
  architectureNote: string;
}

const SLIDE_ACCENT_HEXES = ['#9C7A54', '#C4A47C', '#2F684E', '#7D5F3E'];

const DOTKALA_SUBCATEGORIES: DotkalaSubCategory[] = [
  {
    slug: 'rug',
    title: 'هنر کف و فرش دستباف',
    subtitle: 'آثار نفیس دستباف، کلاسیک و معاصر',
    path: '/dotgallery/dotvisionx/rug',
  },
  {
    slug: 'table-rug',
    title: 'تابلوهای کلکسیونی و قابی',
    subtitle: 'آثار یکتا، مینیاتور و دیوارکوب‌های هنری',
    path: '/dotgallery/dotvisionx/table-rug',
  },
  {
    slug: 'sculpture',
    title: 'مجسمه و آثار حجمی (AR)',
    subtitle: 'نمایش تعاملی سه‌بعدی GLB و واقعیت افزوده در فضا',
    path: '/dotgallery/dotvisionx/sculpture',
  },
];

const UPCOMING_DEPARTMENTS: DepartmentSpec[] = [
  {
    id: 'sport',
    name: 'آتلیه مجسمه و فرم',
    english: 'SCULPTURE',
    icon: Dumbbell,
    neonHex: '#2F684E',
    glowRgba: 'rgba(47, 104, 78, 0.22)',
    borderGlowRgba: 'rgba(156, 122, 84, 0.45)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(47, 104, 78, 0.16) 0%, rgba(43, 38, 35, 0.72) 45%, rgba(24, 22, 20, 0.94) 100%)',
    tagline: 'آثار حجمی، تندیس‌های معاصر و چیدمان سه بعدی فضا',
    summary:
      'بررسی دقیق تناسبات، مقیاس واقعی و سایه‌روشن مجسمه‌ها در متراژ تالار یا فضای شخصی پیش از انتخاب.',
    subPages: [
      { title: 'آثار حجمی سه‌بعدی', detail: 'جانمایی ابعاد واقعی در فضای گالری' },
      { title: 'متریال سنگ، برنز و چوب', detail: 'مقایسه بافت، پتینه و نورپردازی' },
      { title: 'چیدمان‌های اختصاصی فضا', detail: 'پکیج‌های کیوریشن‌شده برای لابی و سالن' },
      { title: 'گفت‌وگو با مجسمه‌سازان', detail: 'شناسنامه اثر و مشخصات فنی' },
    ],
    architectureNote: 'بخش مستقل · آرشیو تخصصی آثار حجمی',
  },
  {
    id: 'mobile',
    name: 'عکاسی هنری و پرینت فاین‌آرت',
    english: 'FINE ART PHOTOGRAPHY',
    icon: Smartphone,
    neonHex: '#9C7A54',
    glowRgba: 'rgba(156, 122, 84, 0.22)',
    borderGlowRgba: 'rgba(196, 164, 124, 0.45)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(156, 122, 84, 0.18) 0%, rgba(43, 38, 35, 0.72) 45%, rgba(24, 22, 20, 0.94) 100%)',
    tagline: 'ادیشن‌های محدود عکاسی هنری با گواهی اصالت و شبیه‌ساز قاب',
    summary:
      'مشاهده ظرافت بافت کاغذ آرشیوی، مقایسه ابعاد فریم‌ها و بررسی هارمونی اثر روی دیوار پیش از ثبت سفارش.',
    subPages: [
      { title: 'مقایسه ابعادی در مقیاس واقعی', detail: 'بررسی اندازه اثر در فضای دیوار' },
      { title: 'گالری کاغذ و متریال چاپ', detail: 'نمایش بازتاب نور روی شیشه موزه و مت' },
      { title: 'پرو قاب و پاسپارتو', detail: 'پیش‌نمایش انواع قاب چوبی و فلزی' },
      { title: 'آتلیه‌های تاییدشده عکاسی', detail: 'ادیشن محدود با امضای هنرمند' },
    ],
    architectureNote: 'بخش مستقل · کاتالوگ ادیشن محدود',
  },
  {
    id: 'mobile-service',
    name: 'مرمت و شناسنامه‌گذاری',
    english: 'CONSERVATION',
    icon: Wrench,
    neonHex: '#C4A47C',
    glowRgba: 'rgba(196, 164, 124, 0.2)',
    borderGlowRgba: 'rgba(196, 164, 124, 0.45)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(156, 122, 84, 0.14) 0%, rgba(43, 38, 35, 0.75) 45%, rgba(24, 22, 20, 0.94) 100%)',
    tagline: 'ارزیابی تخصصی، مرمت آثار کلکسیونی و صدور شناسنامه دیجیتال',
    summary:
      'ثبت وضعیت دقیق اثر، برآورد شفاف مراحل مرمت موزه-گرید و پیگیری مرحله‌به‌مرحله در آتلیه تخصصی.',
    subPages: [
      { title: 'مستندنگاری بصری اثر', detail: 'ثبت جزئیات بوم، رنگ‌دانه و چهارچوب' },
      { title: 'استعلام تخصصی مرمت', detail: 'برآورد شفاف متریال و زمان اجرا' },
      { title: 'بسته‌بندی و حمل ایمن آثار', detail: 'زمان‌بندی دریافت و تحویل موزه-گرید' },
      { title: 'پیگیری مرحله‌ای کارگاه', detail: 'گزارش تصویری وضعیت حفاظت و بازسازی' },
    ],
    architectureNote: 'بخش مستقل · آتلیه مرمت و حفاظت',
  },
  {
    id: 'ar-jewelry',
    name: 'آرایه‌ها و جواهرات هنری',
    english: 'ART JEWELRY AR',
    icon: Gem,
    neonHex: '#B8946B',
    glowRgba: 'rgba(184, 148, 107, 0.22)',
    borderGlowRgba: 'rgba(196, 164, 124, 0.45)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(184, 148, 107, 0.16) 0%, rgba(43, 38, 35, 0.75) 45%, rgba(24, 22, 20, 0.94) 100%)',
    tagline: 'پیش‌نمایش واقعیت افزوده زیورآلات دست‌ساز با شبیه‌سازی نور فلز و سنگ',
    summary:
      'آزمایش آنلاین آثار دست‌ساز طلا، نقره و سنگ‌های قیمتی، تغییر آلیاژ و بررسی ظرافت ساخت.',
    subPages: [
      { title: 'پرو واقعیت افزوده با دوربین', detail: 'تطبیق مقیاس واقعی و بازتاب نور' },
      { title: 'تغییر آلیاژ و سنگ‌های قیمتی', detail: 'طلای زرد، نقره، برنز و سنگ طبیعی' },
      { title: 'تنظیم دقیق اندازه', detail: 'کالیبراسیون آنلاین پیش از سفارش' },
      { title: 'نگارخانه‌های تاییدشده زیورآلات', detail: 'شناسنامه اصالت و امضای طراح' },
    ],
    architectureNote: 'بخش مستقل · نگارخانه‌های تاییدشده',
  },
];

const EXTRA_ART_DEPARTMENT: DepartmentSpec = {
  id: 'art-gallery',
  name: 'گالری هنرهای تجسمی',
  english: 'FINE ART GALLERY',
  icon: Palette,
  neonHex: '#9C7A54',
  glowRgba: 'rgba(156, 122, 84, 0.24)',
  borderGlowRgba: 'rgba(196, 164, 124, 0.48)',
  surfaceGradient:
    'linear-gradient(105deg, rgba(156, 122, 84, 0.20) 0%, rgba(43, 38, 35, 0.78) 45%, rgba(24, 22, 20, 0.94) 100%)',
  tagline: 'نمایش آثار نقاشی، مجسمه و کلکسیون با شبیه‌ساز نور گالری',
  summary:
    'بررسی مقیاس واقعی اثر روی دیوار فضا، انتخاب قاب و پاسپارتو و ارتباط مستقیم با هنرمندان و نگارخانه‌ها.',
  subPages: [
    { title: 'پرو تابلو روی دیوار فضا', detail: 'تنظیم فاصله، ارتفاع و تناسب چیدمان' },
    { title: 'شبیه‌ساز قاب و پاسپارتو', detail: 'انواع قاب چوبی، برنزی و مینیمال' },
    { title: 'آثار حجمی و مجسمه‌ها', detail: 'نمایش زاویه‌دار در نورپردازی موزه' },
    { title: 'آتلیه‌های اختصاصی هنرمندان', detail: 'گواهی اصالت دیجیتال هر اثر' },
  ],
  architectureNote: 'بخش مستقل · پنل کیوریشن و گالری',
};

function BrandEmblemMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 532.99 532.99"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="266.5"
        cy="266.23"
        r="80.24"
        fill="none"
        stroke="#9C7A54"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="314.09 461.93 461.97 376.56 461.97 154.3 333.11 81.11"
        fill="none"
        stroke="#F7F4EE"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="251.3 46.55 71.03 150.63 71.03 309.85"
        fill="none"
        stroke="#F7F4EE"
        strokeWidth="33"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="90.84"
        y1="390.41"
        x2="235.05"
        y2="472.81"
        fill="none"
        stroke="#C4A47C"
        strokeWidth="32"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Gateway({ onEnterStore, onNavigate }: GatewayProps) {
  const { activeHeroSlides } = useAuth();
  const isHeaderVisible = useScrollHeaderVisible();
  const reducedMotion = useReducedMotion();

  const slides = activeHeroSlides;

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [dotkalaExpanded, setDotkalaExpanded] = useState(true);
  const [expandedDepartments, setExpandedDepartments] = useState<Record<string, boolean>>({});
  const [showMoreDepartments, setShowMoreDepartments] = useState(false);

  const safeIdx = slides.length > 0 ? heroSlideIdx % slides.length : 0;

  useEffect(() => {
    if (reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((current) => (current + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length]);

  const currentSlide = slides[safeIdx] || null;
  const leftSlide = slides.length > 0 ? slides[(safeIdx + 1) % slides.length] || currentSlide : null;
  const rightSlide = slides.length > 0 ? slides[(safeIdx + 2) % slides.length] || leftSlide : null;

  const currentImageSrc = currentSlide ? resolveHeroSlideImage(currentSlide.imageUrl) : '';
  const leftImageSrc = leftSlide ? resolveHeroSlideImage(leftSlide.imageUrl) : '';
  const rightImageSrc = rightSlide ? resolveHeroSlideImage(rightSlide.imageUrl) : '';
  const dotkalaThumbSrc = slides[0] ? resolveHeroSlideImage(slides[0].imageUrl) : '';
  const activeAccentHex = SLIDE_ACCENT_HEXES[safeIdx % SLIDE_ACCENT_HEXES.length];

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const toggleDepartment = (id: string) => {
    setExpandedDepartments((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const openCount =
    (dotkalaExpanded ? 1 : 0) +
    UPCOMING_DEPARTMENTS.filter((d) => expandedDepartments[d.id]).length +
    (showMoreDepartments && expandedDepartments[EXTRA_ART_DEPARTMENT.id] ? 1 : 0);

  const renderDepartmentRow = (dept: DepartmentSpec) => {
    const Icon = dept.icon;
    const isOpen = Boolean(expandedDepartments[dept.id]);

    return (
      <article
        key={dept.id}
        className="group relative overflow-hidden rounded-3xl border backdrop-blur-2xl transition-all duration-300"
        style={{
          background: dept.surfaceGradient,
          borderColor: isOpen ? dept.borderGlowRgba : 'rgba(255, 255, 255, 0.14)',
          boxShadow: isOpen
            ? `0 20px 50px -20px ${dept.glowRgba}, inset 0 1px 0 rgba(255, 255, 255, 0.18)`
            : `0 12px 32px -22px ${dept.glowRgba}, inset 0 1px 0 rgba(255, 255, 255, 0.12)`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 top-1/2 h-40 w-64 -translate-y-1/2 rounded-full opacity-55 blur-3xl transition-opacity duration-300 group-hover:opacity-85"
          style={{ backgroundColor: dept.neonHex }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-72 opacity-30"
          style={{
            background: `radial-gradient(circle at 18% 50%, ${dept.neonHex} 0%, transparent 68%)`,
          }}
        />

        <button
          type="button"
          onClick={() => toggleDepartment(dept.id)}
          aria-expanded={isOpen}
          className="relative z-10 flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <div
              className="relative flex h-13 w-13 sm:h-15 sm:w-15 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-xl shadow-inner transition-transform duration-300 group-hover:scale-105"
              style={{
                boxShadow: `0 0 28px -6px ${dept.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                color: '#ffffff',
              }}
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl opacity-35"
                style={{
                  background: `radial-gradient(circle at 30% 25%, ${dept.neonHex}, transparent 70%)`,
                }}
              />
              <Icon className="relative h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base sm:text-lg font-black text-[#F7F4EE] tracking-tight">
                  {dept.name}
                </h3>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span
                  dir="ltr"
                  className="text-[11px] font-bold tracking-[0.18em] text-[#D6CEC1]"
                >
                  {dept.english}
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-white/25">
                  ·
                </span>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C4A47C]"
                >
                  به‌زودی
                </span>
              </div>

              <p className="truncate text-xs sm:text-[13px] font-medium text-[#D6CEC1]">
                {dept.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-block text-[11px] font-bold text-[#D6CEC1]">
              {isOpen ? 'بستن منو' : 'باز کردن منو'}
            </span>
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] text-[#F7F4EE] backdrop-blur-md transition-all duration-200 group-hover:border-[#9C7A54]/60 group-hover:bg-white/[0.14]"
              style={
                isOpen
                  ? {
                      borderColor: dept.borderGlowRgba,
                      boxShadow: `0 0 18px -2px ${dept.glowRgba}`,
                    }
                  : undefined
              }
            >
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </div>
        </button>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 overflow-hidden"
            >
              <div className="border-t border-white/10 bg-[#141210]/75 px-5 pb-6 pt-5 sm:px-7 space-y-5 backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-2xl text-xs sm:text-sm leading-7 text-[#D6CEC1]">
                    {dept.summary}
                  </p>
                  <span className="text-[11px] font-bold text-[#A59B90]">
                    {dept.architectureNote}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {dept.subPages.map((sub, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 backdrop-blur-md transition-colors hover:border-[#9C7A54]/50 hover:bg-white/[0.07]"
                    >
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-black text-[#F7F4EE]">{sub.title}</h4>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-6 text-[#D6CEC1]">
                        {sub.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    );
  };

  return (
    <main
      dir="rtl"
      className="lang-fa relative min-h-screen flex flex-col overflow-x-hidden bg-[#181614] text-[#F7F4EE] selection:bg-[#9C7A54]/40 selection:text-white"
    >
      {/* Warm Atelier Ambient Background Layer */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-44 right-[-10%] h-[520px] w-[520px] rounded-full opacity-25 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #9C7A54 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-28 left-[-8%] h-[460px] w-[460px] rounded-full opacity-20 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #7D5F3E 0%, transparent 70%)' }}
        />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(226,219,208,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,219,208,0.35) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse at 50% 25%, black 15%, transparent 78%)',
          }}
        />
      </div>

      {/* Top Frosted Glass Navigation Bar */}
      <header
        className={`sticky top-0 z-30 w-full border-b border-white/10 bg-[#181614]/85 backdrop-blur-2xl ${getScrollHeaderClass(isHeaderVisible)}`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            aria-label="صفحه اصلی DOTVISIONX"
            className="flex items-center gap-2.5 shrink-0"
          >
            <BrandEmblemMark className="h-9 w-9 shrink-0" />
            <span
              dir="ltr"
              className="text-sm sm:text-base font-bold tracking-wider text-[#F7F4EE]"
              style={{ fontFamily: "'Anta', sans-serif" }}
            >
              <span className="text-[#C4A47C]">DOT</span>VISIONX
            </span>
          </a>

          <p className="hidden md:flex items-center gap-2 text-xs font-medium text-[#D6CEC1]">
            <Compass className="h-4 w-4 text-[#9C7A54]" aria-hidden="true" />
            <span>پلتفرم نمایشگاه‌های آنلاین هنر و تجربه واقعی در فضا پیش از انتخاب</span>
          </p>

          <nav aria-label="لینک‌های اصلی" className="flex items-center gap-5 text-xs font-bold text-[#D6CEC1]">
            <a
              href="/dotgallery/artists"
              onClick={(e) => handleLinkClick('/dotgallery/artists', e)}
              className="hidden sm:inline-flex min-h-9 items-center hover:text-white transition-colors whitespace-nowrap"
            >
              هنرمندان
            </a>
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="min-h-9 inline-flex items-center hover:text-white transition-colors whitespace-nowrap"
            >
              مجله هنر
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="hidden sm:inline-flex min-h-9 items-center hover:text-white transition-colors whitespace-nowrap"
            >
              درباره ما
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="min-h-9 inline-flex items-center hover:text-white transition-colors whitespace-nowrap"
            >
              تماس
            </a>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 py-7 sm:px-8 sm:py-10 space-y-8">
        {/* Section 1: Atelier Showcase Hero */}
        <section
          aria-label="پورتال اصلی گالری هنر DOTVISIONX"
          className="relative overflow-hidden rounded-[32px] border border-white/15 bg-[#2B2623]/55 backdrop-blur-2xl shadow-[0_32px_90px_-30px_rgba(156,122,84,0.35),inset_0_1px_0_rgba(255,255,255,0.14)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-12 h-72 w-72 rounded-full opacity-25 blur-3xl transition-colors duration-500"
            style={{ backgroundColor: activeAccentHex }}
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-12">
            {/* Right Column in RTL: Brand Typography & Single Primary CTA Button */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <div
                  dir="ltr"
                  className="inline-flex items-baseline gap-1.5 text-3xl sm:text-4xl font-black tracking-tight"
                  style={{ fontFamily: "'Anta', sans-serif" }}
                >
                  <span className="text-[#F7F4EE]">DOT</span>
                  <span className="text-[#C4A47C]">
                    GALLERY
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="mt-1 block text-[11px] font-bold tracking-[0.28em] text-[#A59B90]"
                >
                  ART &amp; SPATIAL CURATION · DOTVISIONX
                </span>
              </div>

              <h1 className="text-2xl sm:text-[32px] font-black leading-[1.45] text-[#F7F4EE] [text-wrap:balance]">
                انتخاب هنرمندانه، پیش‌نمایش واقعی در فضای شما
              </h1>

              <p className="text-sm leading-7 text-[#D6CEC1]">
                تالار اصلی <strong className="font-black text-[#F7F4EE]">دات‌گالری</strong> هم‌اکنون فعال است؛ منوی هر زیرشاخه در پایین صفحه باز می‌شود تا تالارها و امکانات نمایشگاهی آن را پیش از ورود ببینید.
              </p>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onEnterStore}
                  className="min-h-12 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#9C7A54] px-7 py-3 text-sm font-black text-[#F7F4EE] shadow-[0_12px_32px_-8px_rgba(156,122,84,0.6)] transition-all hover:bg-[#7D5F3E] active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ورود به دات‌گالری</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Left Column in RTL: Non-Interactive Layered Showcase */}
            <div className="lg:col-span-7">
              <div className="relative mx-auto max-w-2xl">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-4 left-1/2 h-14 w-[88%] -translate-x-1/2 rounded-full opacity-55 blur-xl transition-colors duration-500"
                  style={{
                    background: `radial-gradient(ellipse at center, ${activeAccentHex} 0%, rgba(196, 164, 124, 0.25) 55%, transparent 75%)`,
                  }}
                />

                <div className="relative grid grid-cols-12 items-center gap-3 py-3">
                  {/* Side Visual Frame 1 */}
                  <div className="relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-white/15 bg-white/[0.04] p-1.5 backdrop-blur-xl shadow-lg">
                    <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[#221F1C]">
                      {leftImageSrc && (
                        <img
                          src={leftImageSrc}
                          alt={leftSlide?.label || leftSlide?.title || 'پیش‌نمایش دات‌گالری'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  </div>

                  {/* Center Main Visual Frame */}
                  <div className="col-span-12 sm:col-span-6">
                    <div
                      className="relative overflow-hidden rounded-[24px] border border-[#9C7A54]/45 bg-[#181614]/85 p-2 backdrop-blur-2xl"
                      style={{
                        boxShadow: `0 22px 60px -18px ${activeAccentHex}, inset 0 1px 0 rgba(255,255,255,0.22)`,
                      }}
                    >
                      <div className="relative aspect-[16/11] overflow-hidden rounded-[18px] bg-[#221F1C]">
                        {currentImageSrc && currentSlide && (
                          <AnimatePresence mode="wait">
                            <motion.img
                              key={currentSlide.id + currentImageSrc}
                              src={currentImageSrc}
                              alt={currentSlide.title || currentSlide.label || 'نمای دات‌گالری'}
                              referrerPolicy="no-referrer"
                              initial={reducedMotion ? { opacity: 1 } : { opacity: 0.35, scale: 1.03 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reducedMotion ? { opacity: 1 } : { opacity: 0.35 }}
                              transition={{ duration: reducedMotion ? 0 : 0.35 }}
                              className="h-full w-full object-cover"
                            />
                          </AnimatePresence>
                        )}

                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#181614]/90 via-[#181614]/20 to-transparent"
                        />

                        {currentSlide && (
                          <div className="absolute inset-x-3 bottom-3 min-w-0">
                            <span className="block truncate text-xs sm:text-sm font-black text-[#F7F4EE]">
                              {currentSlide.title || currentSlide.label}
                            </span>
                            {currentSlide.description && (
                              <span className="mt-0.5 block truncate text-[11px] text-[#D6CEC1]">
                                {currentSlide.description}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Side Visual Frame 2 */}
                  <div className="relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-white/15 bg-white/[0.04] p-1.5 backdrop-blur-xl shadow-lg">
                    <div className="aspect-[3/4] overflow-hidden rounded-xl bg-[#221F1C]">
                      {rightImageSrc && (
                        <img
                          src={rightImageSrc}
                          alt={rightSlide?.label || rightSlide?.title || 'پیش‌نمایش دات‌گالری'}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {slides.length > 1 && (
                  <div className="mt-3 flex items-center justify-center gap-2" aria-hidden="true">
                    {slides.map((slide, idx) => {
                      const isActive = idx === safeIdx;
                      return (
                        <span
                          key={slide.id}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'w-7 bg-[#C4A47C]'
                              : 'w-2 bg-white/25'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Stacked Atelier Expandable Gallery Portals */}
        <section aria-labelledby="departments-portal-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2 id="departments-portal-heading" className="text-sm font-black text-[#F7F4EE]">
                بخش‌های تخصصی و منوی بازدید تالارها
              </h2>
              <p className="mt-1 text-xs text-[#A59B90]">
                روی هر ردیف کلیک کنید تا منوی اختصاصی و مسیرهای بازدید آن بخش باز شود ({openCount} بخش باز)
              </p>
            </div>
          </div>

          {/* Row 1 (Primary Active Portal): DotGallery */}
          <article
            className="relative overflow-hidden rounded-3xl border backdrop-blur-2xl transition-all duration-300"
            style={{
              background:
                'linear-gradient(105deg, rgba(156, 122, 84, 0.24) 0%, rgba(43, 38, 35, 0.85) 45%, rgba(24, 22, 20, 0.96) 100%)',
              borderColor: dotkalaExpanded
                ? 'rgba(196, 164, 124, 0.55)'
                : 'rgba(255, 255, 255, 0.16)',
              boxShadow: dotkalaExpanded
                ? '0 24px 64px -22px rgba(156, 122, 84, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.18)'
                : '0 14px 36px -22px rgba(156, 122, 84, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 top-0 h-52 w-80 rounded-full bg-[#9C7A54]/20 blur-3xl"
            />

            {/* Header Bar of DotGallery Row */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5">
              <button
                type="button"
                onClick={() => setDotkalaExpanded((v) => !v)}
                aria-expanded={dotkalaExpanded}
                className="flex min-w-0 flex-1 items-center gap-4 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C4A47C]"
              >
                <div className="relative h-14 w-14 sm:h-16 sm:w-20 shrink-0 overflow-hidden rounded-2xl border border-white/25 bg-[#221F1C] shadow-md">
                  {dotkalaThumbSrc && (
                    <img
                      src={dotkalaThumbSrc}
                      alt="دات‌گالری"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#181614]/65 via-transparent to-transparent"
                  />
                  <House
                    className="absolute bottom-1.5 right-1.5 h-4 w-4 text-white drop-shadow"
                    aria-hidden="true"
                  />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base sm:text-xl font-black text-[#F7F4EE]">
                      دات‌گالری · گالری هنر و معماری فضا
                    </h3>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#95C7AC]">
                      فعال · آماده بازدید
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-[#D6CEC1]">
                    مشاهده و مقایسه صدها اثر هنری، نقاشی، مجسمه سه‌بعدی و هنر دستباف با آزمایش زنده در فضای شما
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onEnterStore}
                  className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-[#9C7A54] px-4 py-2 text-xs font-black text-[#F7F4EE] shadow-md transition-all hover:bg-[#7D5F3E] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ورود</span>
                  <ArrowLeft size={14} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setDotkalaExpanded((v) => !v)}
                  aria-expanded={dotkalaExpanded}
                  aria-label={dotkalaExpanded ? 'بستن منوی دات‌گالری' : 'باز کردن منوی دات‌گالری'}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#C4A47C]/45 bg-[#9C7A54]/25 text-[#F7F4EE] backdrop-blur-md transition-colors hover:bg-[#9C7A54]/45 cursor-pointer"
                >
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`transition-transform duration-200 ${dotkalaExpanded ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Expandable Sub-Menu of DotGallery */}
            <AnimatePresence initial={false}>
              {dotkalaExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 overflow-hidden"
                >
                  <div className="border-t border-white/12 bg-[#141210]/70 px-5 pb-6 pt-5 sm:px-7 backdrop-blur-xl">
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-8">
                        {DOTKALA_SUBCATEGORIES.map((cat, idx) => {
                          const slideForTile = slides.length > 0 ? slides[idx % slides.length] || currentSlide : null;
                          const tileImageSrc = slideForTile ? resolveHeroSlideImage(slideForTile.imageUrl) : '';
                          return (
                            <a
                              key={cat.slug}
                              href={cat.path}
                              onClick={(e) => handleLinkClick(cat.path, e)}
                              className="group relative overflow-hidden rounded-2xl border border-white/15 bg-white/[0.05] p-2 text-right backdrop-blur-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C4A47C]/65 hover:bg-white/[0.1]"
                            >
                              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#221F1C]">
                                {tileImageSrc && (
                                  <img
                                    src={tileImageSrc}
                                    alt={cat.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  />
                                )}
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0 bg-gradient-to-t from-[#181614]/70 via-transparent to-transparent"
                                />
                              </div>
                              <div className="px-1 pb-1 pt-2.5">
                                <span className="block text-xs font-black text-[#F7F4EE]">
                                  {cat.title}
                                </span>
                                <span className="mt-0.5 block truncate text-[11px] text-[#D6CEC1]">
                                  {cat.subtitle}
                                </span>
                              </div>
                            </a>
                          );
                        })}
                      </div>

                      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4 lg:col-span-4">
                        <div className="space-y-1.5">
                          <span className="flex items-center gap-1.5 text-xs font-black text-[#C4A47C]">
                            <Layers size={14} aria-hidden="true" />
                            امکانات فعال دات‌گالری
                          </span>
                          <p className="text-xs leading-6 text-[#D6CEC1]">
                            پس از ورود به دات‌گالری می‌توانید آثار را در فضای واقعی و چیدمان آماده امتحان کنید.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                          <div className="min-h-10 inline-flex items-center justify-between gap-2 rounded-xl border border-[#9C7A54]/45 bg-[#9C7A54]/20 px-3.5 py-2 text-xs font-bold text-[#F7F4EE] whitespace-nowrap">
                            <span>آتلیه پرو روی عکس فضا</span>
                            <Sparkles size={14} className="text-[#C4A47C] shrink-0" aria-hidden="true" />
                          </div>
                          <div className="min-h-10 inline-flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-[#E2DBD0] whitespace-nowrap">
                            <span>آثار برگزیده گالری</span>
                            <Layers size={14} className="text-[#D6CEC1] shrink-0" aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </article>

          {/* Rows 2–5 */}
          <div className="space-y-3.5">
            {UPCOMING_DEPARTMENTS.map((dept) => renderDepartmentRow(dept))}
          </div>

          <AnimatePresence initial={false}>
            {showMoreDepartments && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden space-y-3.5"
              >
                {renderDepartmentRow(EXTRA_ART_DEPARTMENT)}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-3xl border border-white/12 bg-white/[0.03] p-4 backdrop-blur-xl">
                  <a
                    href="/about"
                    onClick={(e) => handleLinkClick('/about', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-[#E2DBD0] transition-colors hover:border-[#9C7A54]/60 hover:text-white"
                  >
                    <span>درباره پلتفرم DOTVISIONX</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                  <a
                    href="/blog"
                    onClick={(e) => handleLinkClick('/blog', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-[#E2DBD0] transition-colors hover:border-[#9C7A54]/60 hover:text-white"
                  >
                    <span>مجله و کیوریشن فضا</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                  <a
                    href="/contact"
                    onClick={(e) => handleLinkClick('/contact', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-[#E2DBD0] transition-colors hover:border-[#9C7A54]/60 hover:text-white"
                  >
                    <span>ارتباط و همکاری هنرمندان</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom Centered Toggle Bar */}
          <div className="relative flex items-center justify-center pt-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[#9C7A54]/45 to-transparent"
            />
            <button
              type="button"
              onClick={() => setShowMoreDepartments((v) => !v)}
              aria-expanded={showMoreDepartments}
              className="relative z-10 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/18 bg-[#2B2623]/90 px-6 py-2 text-xs font-bold text-[#E2DBD0] backdrop-blur-xl transition-all hover:border-[#C4A47C]/60 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {showMoreDepartments ? 'بستن بخش‌های بیشتر' : 'و تالارهای بیشتر...'}
              </span>
              {showMoreDepartments ? (
                <ChevronUp size={15} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} aria-hidden="true" />
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#141210]/90 backdrop-blur-xl pb-28">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#A59B90] sm:px-8">
          <span className="font-bold text-[#E2DBD0]" dir="ltr">
            DOTVISIONX · Art Gallery &amp; Spatial Exhibition Platform
          </span>
          <nav className="flex flex-wrap items-center gap-5 font-bold">
            <a
              href="/dotgallery"
              onClick={(e) => {
                e.preventDefault();
                onEnterStore();
              }}
              className="text-[#C4A47C] hover:text-[#F7F4EE] transition-colors"
            >
              دات‌گالری (گالری هنر)
            </a>
            <a
              href="/dotgallery/artists"
              onClick={(e) => handleLinkClick('/dotgallery/artists', e)}
              className="hover:text-white transition-colors"
            >
              هنرمندان و نگارخانه‌ها
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="hover:text-white transition-colors"
            >
              درباره ما
            </a>
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="hover:text-white transition-colors"
            >
              مجله هنر
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="hover:text-white transition-colors"
            >
              تماس با ما
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick('/terms', e)}
              className="hover:text-white transition-colors"
            >
              قوانین و مقررات
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick('/privacy', e)}
              className="hover:text-white transition-colors"
            >
              حریم خصوصی
            </a>
            <a
              href="/return-policy"
              onClick={(e) => handleLinkClick('/return-policy', e)}
              className="hover:text-white transition-colors"
            >
              شرایط مرجوعی
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
