import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  FileText,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Language } from '../types';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { useAuth } from '../contexts/AuthContext';
import { resolveSiteLogo } from '../utils/siteSettings';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

export type LegalPageKind = 'terms' | 'privacy' | 'return-policy';

interface LegalPageProps {
  page: LegalPageKind;
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

interface LegalSection {
  titleFa: string;
  titleEn: string;
  paragraphsFa: string[];
  paragraphsEn: string[];
}

interface LegalCopy {
  path: `/${LegalPageKind}`;
  eyebrowEn: string;
  eyebrowFa: string;
  titleFa: string;
  titleEn: string;
  summaryFa: string;
  summaryEn: string;
  seoTitleFa: string;
  seoTitleEn: string;
  seoDescFa: string;
  seoDescEn: string;
  keywordsFa: string[];
  keywordsEn: string[];
  updatedFa: string;
  updatedEn: string;
  sections: LegalSection[];
}

const LEGAL_CONTENT: Record<LegalPageKind, LegalCopy> = {
  terms: {
    path: '/terms',
    eyebrowEn: 'TERMS OF SERVICE',
    eyebrowFa: 'قوانین و مقررات استفاده از گالری',
    titleFa: 'قوانین و مقررات استفاده از گالری هنر dotVisionX',
    titleEn: 'dotVisionX Art Gallery Terms of Service',
    summaryFa:
      'استفاده از خدمات نمایش سه‌بعدی، مشاهده زنده در محیط و ثبت سفارش آثار در گالری dotVisionX تابع ضوابط شفاف زیر میان مجموعه‌داران، هنرمندان و تیم کیوریشن گالری است.',
    summaryEn:
      'Using 3D visualization, live space previews, and artwork acquisition services on dotVisionX Art Gallery is governed by these terms between collectors, artists, and the gallery.',
    seoTitleFa: 'قوانین و مقررات | گالری هنر dotVisionX',
    seoTitleEn: 'Terms of Service | dotVisionX Art Gallery',
    seoDescFa:
      'شرایط عضویت، احراز هویت پیش از ثبت سفارش، پرداخت بانکی، اصالت آثار هنری و مسئولیت‌های پیش‌نمایش زنده در محیط در گالری هنر dotVisionX.',
    seoDescEn:
      'Terms governing collector accounts, checkout authentication, bank transfer references, artwork authenticity, and AR preview disclaimers on dotVisionX.',
    keywordsFa: ['قوانین و مقررات dotVisionX', 'شرایط خرید اثر هنری', 'اصالت اثر گالری'],
    keywordsEn: ['dotVisionX terms', 'art gallery rules', 'collector terms'],
    updatedFa: 'آخرین به‌روزرسانی: پاییز ۱۴۰۵',
    updatedEn: 'Last updated: Autumn 2026',
    sections: [
      {
        titleFa: '۱. حساب کاربری و احراز هویت پیش از ثبت سفارش',
        titleEn: '1. Collector Accounts & Mandatory Sign-In Before Checkout',
        paragraphsFa: [
          'برای ثبت نهایی سفارش، استفاده از کدهای تخفیف یک‌بارمصرف، مدیریت دفترچه نشانی و پیگیری وضعیت بسته‌بندی و ارسال، ورود به حساب کاربری معتبر الزامی است.',
          'کاربر متعهد می‌شود مشخصات واقعی شامل نام تحویل‌گیرنده، شماره تلفن همراه معتبر ایران و نشانی دقیق پستی همراه با کد پستی ۱۰ رقمی را وارد کند. ثبت اطلاعات نادرست یا متعلق به اشخاص دیگر می‌تواند منجر به تعلیق سفارش یا حساب کاربری شود.',
        ],
        paragraphsEn: [
          'Signing into a verified account is required prior to placing an order, redeeming single-use promotional codes, managing saved addresses, and tracking order status.',
          'Collectors agree to provide accurate delivery information including recipient name, valid mobile number, street address, and 10-digit postal code.',
        ],
      },
      {
        titleFa: '۲. اصالت آثار و نمایش سه‌بعدی / مشاهده زنده در محیط',
        titleEn: '2. Artwork Provenance & 3D / Live Space Previews',
        paragraphsFa: [
          'تمامی آثار نمایش‌داده‌شده در دات‌گالری پس از بررسی مشخصات شناسنامه و تایید نگارخانه یا هنرمند همکار منتشر می‌شوند. شناسنامه اثر، ابعاد دقیق و قیمت اعلامی توسط هنرمند یا گالری ملاک نهایی توافق است.',
          'استودیو سه‌بعدی و پیش‌نمایش زنده در محیط dotVisionX با دقت سانتی‌متری برای ارزیابی تناسب ابعاد اثر با فضا طراحی شده است؛ با این حال تفاوت جزئی روشنایی محیط، تنظیمات نمایشگر یا بافت طبیعی کار دست ممکن است اختلاف اندکی با خروجی صفحه نمایش داشته باشد.',
        ],
        paragraphsEn: [
          'All artworks presented in Dotgallery undergo provenance and curatorial review with partner artists and galleries. Recorded artwork metadata and pricing govern the final acquisition.',
          'The 3D and AR studio assists with spatial and centimeter-scale evaluation; minor color or texture differences due to ambient lighting and screen calibration may occur relative to physical pieces.',
        ],
      },
      {
        titleFa: '۳. فرآیند پرداخت، کد رهگیری یکتا و وضعیت سفارش',
        titleEn: '3. Payment Methods, Unique Bank Receipts & Order Lifecycle',
        paragraphsFa: [
          'در سفارش‌های با روش پرداخت «کارت به کارت»، درج شماره پیگیری یا کد ارجاع بانکی معتبر الزامی است و هر کد پیگیری تنها یک‌بار در سامانه پذیرفته می‌شود. ثبت سفارش با رسید تکراری یا نامعتبر توسط سامانه مسدود می‌گردد.',
          'سفارش‌ها پس از ثبت به ترتیب وارد مراحل «ثبت‌شده»، «در حال بررسی و آماده‌سازی» و «تکمیل و تحویل شده» می‌شوند و تغییر وضعیت‌های خارج از توالی مجاز توسط سیستم پشتیبانی نمی‌شود.',
        ],
        paragraphsEn: [
          'Orders placed via bank transfer require a valid reference number, and each receipt code is strictly unique across the platform to prevent duplicate submissions.',
          'Confirmed orders progress through controlled lifecycle transitions: Submitted, Processing, and Completed (or Cancelled prior to completion).',
        ],
      },
      {
        titleFa: '۴. مالکیت معنوی و رفتار حرفه‌ای',
        titleEn: '4. Intellectual Property & Community Conduct',
        paragraphsFa: [
          'تمامی حقوق مادی و معنوی آثار هنری، تصاویر با کیفیت بالا، مدل‌های سه‌بعدی (GLB) و یادداشت‌های مجله هنر متعلق به پدیدآورندگان و گالری dotVisionX است و هرگونه بازنشر تجاری بدون مجوز کتبی ممنوع است.',
          'ارسال پیام‌های تبلیغاتی، توهین‌آمیز یا آپلود فایل‌های غیرمجاز در بخش گفت‌وگو و نقد آثار ممنوع بوده و با مسدودسازی حساب برخورد خواهد شد.',
        ],
        paragraphsEn: [
          'All artwork imagery, 3D GLB assets, and curatorial essays remain the intellectual property of their creators and dotVisionX Art Gallery.',
          'Abusive messages, spam, or unauthorized file uploads in chat or reviews are strictly prohibited and may result in account suspension.',
        ],
      },
    ],
  },
  privacy: {
    path: '/privacy',
    eyebrowEn: 'PRIVACY POLICY',
    eyebrowFa: 'سیاست حفظ حریم خصوصی و امنیت داده‌ها',
    titleFa: 'حریم خصوصی و حفاظت از داده‌های کاربران در dotVisionX',
    titleEn: 'dotVisionX Art Gallery Privacy Policy',
    summaryFa:
      'حفاظت از هویت، نشانی‌های ارسال، موقعیت مکانی ثبت‌شده و سوابق سفارش مجموعه‌داران و هنرمندان، اصل بنیادین معماری امنیتی گالری هنر dotVisionX است.',
    summaryEn:
      'Protecting collector and artist identity, delivery addresses, optional map pin coordinates, and acquisition history is central to dotVisionX security practices.',
    seoTitleFa: 'حریم خصوصی | گالری هنر dotVisionX',
    seoTitleEn: 'Privacy Policy | dotVisionX Art Gallery',
    seoDescFa:
      'نحوه جمع‌آوری، نگهداری امن و استفاده از اطلاعات تماس، نشانی پستی، موقعیت نقشه و سوابق سفارش در گالری هنر dotVisionX.',
    seoDescEn:
      'Learn how dotVisionX Art Gallery collects, protects, and uses account details, postal addresses, map pins, and order records.',
    keywordsFa: ['حریم خصوصی dotVisionX', 'امنیت اطلاعات کاربران', 'محرمانگی نشانی سفارش'],
    keywordsEn: ['dotVisionX privacy policy', 'data protection', 'collector privacy'],
    updatedFa: 'آخرین به‌روزرسانی: پاییز ۱۴۰۵',
    updatedEn: 'Last updated: Autumn 2026',
    sections: [
      {
        titleFa: '۱. داده‌هایی که جمع‌آوری می‌کنیم',
        titleEn: '1. Information We Collect',
        paragraphsFa: [
          'هنگام عضویت یا ثبت سفارش، اطلاعات ضروری شامل نام، ایمیل، شماره تماس، استان و شهر، نشانی پستی، کد پستی و در صورت انتخاب اختیاری شما مختصات جغرافیایی (طول و عرض) روی نقشه ثبت می‌شود.',
          'در استودیو مشاهده زنده در فضا، دسترسی به دوربین مرورگر صرفاً به‌صورت زنده روی دستگاه شما پردازش می‌شود و تصویر فضای منزل یا محل کار شما بدون ارسال فایل عکس در سرور ذخیره نمی‌گردد.',
        ],
        paragraphsEn: [
          'When creating an account or placing an order, we collect necessary contact details, postal address, postal code, and—if pinned by you—geographic latitude and longitude coordinates.',
          'Camera feeds used inside browser-based AR preview tools remain local to your device and are never recorded or uploaded automatically.',
        ],
      },
      {
        titleFa: '۲. هدف استفاده از اطلاعات و اطلاع‌رسانی‌ها',
        titleEn: '2. How Your Data Is Used',
        paragraphsFa: [
          'اطلاعات تماس و نشانی پستی منحصراً برای صدور شناسنامه سفارش، ارسال بسته‌های بیمه‌شده آثار هنری و ارسال اعلان‌های تایید ثبت سفارش و تغییر وضعیت از طریق ایمیل یا پیامک استفاده می‌شود.',
          'گالری dotVisionX اطلاعات شخصی، شماره تلفن یا نشانی مجموعه‌داران را به هیچ شخص ثالث تبلیغاتی نمی‌فروشد و تنها در حدود ضروری تحویل کالا در اختیار شرکت‌های حمل‌ونقل معتبر قرار می‌دهد.',
        ],
        paragraphsEn: [
          'Contact and shipping records are used solely to issue order receipts, coordinate insured courier delivery, and send essential email or SMS order status notifications.',
          'We never sell collector personal data to third parties and share delivery information only as needed with trusted logistics partners.',
        ],
      },
      {
        titleFa: '۳. امنیت نشست‌ها و نگهداری داده‌ها',
        titleEn: '3. Session Security & Storage Protection',
        paragraphsFa: [
          'دسترسی به پنل حساب کاربری، سابقه سفارش‌ها و دفترچه نشانی از طریق نشست‌های امن رمزگذاری‌شده و کنترل دسترسی سمت سرور محافظت می‌شود تا هر کاربر تنها به داده‌های خود دسترسی داشته باشد.',
          'برای پیگیری مالی و گارانتی اصالت آثار، سوابق فاکتورها در پایگاه داده محافظت‌شده نگهداری می‌شوند.',
        ],
        paragraphsEn: [
          'Account sessions, saved address books, and order records are protected by server-side access controls and encrypted session cookies.',
          'Order records are retained safely to support warranty verification, financial auditing, and return handling.',
        ],
      },
      {
        titleFa: '۴. حقوق شما برای ویرایش یا حذف اطلاعات',
        titleEn: '4. Your Rights to Update or Remove Data',
        paragraphsFa: [
          'شما می‌توانید در هر زمان از طریق بخش «دفترچه آدرس‌ها» در پنل کاربری نشانی‌ها و مختصات ثبت‌شده خود را ویرایش یا حذف کنید و یا از طریق صفحه «تماس با ما» درخواست بررسی اطلاعات حساب خود را ثبت نمایید.',
        ],
        paragraphsEn: [
          'You may update or delete saved delivery addresses and coordinates anytime in your dashboard Address Book, or reach out via Contact Us for account data requests.',
        ],
      },
    ],
  },
  'return-policy': {
    path: '/return-policy',
    eyebrowEn: 'RETURN & CANCELLATION POLICY',
    eyebrowFa: 'شرایط لغو سفارش، مرجوعی و بازگشت وجه',
    titleFa: 'شرایط لغو سفارش، بازگشت اثر و استرداد وجه',
    titleEn: 'dotVisionX Order Cancellation & Return Policy',
    summaryFa:
      'خرید آثار هنری نیازمند آرامش خاطر است. در این صفحه ضوابط دقیق لغو سفارش پیش از ارسال، مهلت ۷ روزه بررسی پس از تحویل و نحوه آزادسازی کدهای تخفیف تشریح شده است.',
    summaryEn:
      'Acquiring original and limited artworks should feel reassuring. Below are our clear guidelines for pre-dispatch cancellations, 7-day post-delivery returns, and refund processing.',
    seoTitleFa: 'شرایط مرجوعی و لغو سفارش | گالری هنر dotVisionX',
    seoTitleEn: 'Return & Cancellation Policy | dotVisionX Art Gallery',
    seoDescFa:
      'ضوابط لغو سفارش پیش از ارسال، مهلت ۷ روزه مرجوعی آثار هنری، شرایط بسته‌بندی ایمن، آزادسازی کد تخفیف و بازگشت وجه در dotVisionX.',
    seoDescEn:
      'Policy for cancelling pending orders, returning delivered artworks within 7 days, coupon restoration, and refund timelines at dotVisionX.',
    keywordsFa: ['شرایط مرجوعی گالری dotVisionX', 'لغو سفارش اثر هنری', 'بازگشت وجه'],
    keywordsEn: ['dotVisionX return policy', 'art order cancellation', 'artwork refund'],
    updatedFa: 'آخرین به‌روزرسانی: پاییز ۱۴۰۵',
    updatedEn: 'Last updated: Autumn 2026',
    sections: [
      {
        titleFa: '۱. لغو سفارش پیش از ارسال',
        titleEn: '1. Pre-Dispatch Order Cancellation',
        paragraphsFa: [
          'تا زمانی که وضعیت سفارش در حالت «ثبت‌شده» یا «در حال بررسی و آماده‌سازی» قرار دارد، می‌توانید از بخش «پیگیری سفارش‌ها» در پنل کاربری درخواست لغو سفارش را به همراه توضیح ثبت کنید.',
          'بلافاصله پس از تایید لغو توسط تیم پشتیبانی یا تغییر وضعیت سفارش به «لغوشده»، وضعیت سفارش نهایی شده و در صورت استفاده از کد تخفیف روی آن فاکتور، سهمیه کد تخفیف به‌صورت خودکار به حساب شما بازگردانده می‌شود.',
        ],
        paragraphsEn: [
          'While an order remains in Submitted or Processing status, collectors can request cancellation directly from the Order Tracking panel.',
          'Once a cancellation is approved or marked Cancelled, any single-use discount coupon redeemed on that order is automatically released back to the collector profile.',
        ],
      },
      {
        titleFa: '۲. مهلت ۷ روزه بررسی و شرایط مرجوعی پس از تحویل',
        titleEn: '2. 7-Day Inspection & Return Eligibility',
        paragraphsFa: [
          'پس از تحویل فیزیکی و تغییر وضعیت سفارش به «تکمیل و تحویل شده»، تا ۷ روز تقویمی امکان ثبت درخواست مرجوعی از داخل پنل کاربری در موارد زیر وجود دارد:',
          '• مغایرت اثر ارسالی با شناسنامه ثبت‌شده (عنوان، ابعاد، قاب یا هنرمند سازنده)؛\n• آسیب‌دیدگی فیزیکی حین حمل‌ونقل (ارائه تصویر بسته‌بندی و اثر هنگام تحویل الزامی است)؛\n• عدم تطابق کیفی مشهود با توضیحات تاییدشده اثر.',
        ],
        paragraphsEn: [
          'Collectors have 7 calendar days after delivery completion to submit a return request via the dashboard if:',
          '• The delivered artwork does not match its documented specifications (dimensions, frame, artist, or title);\n• Physical transit damage occurred (photos of packaging and artwork upon receipt are required);\n• There is a verified defect inconsistent with the gallery listing.',
        ],
      },
      {
        titleFa: '۳. آثار سفارشی و ضوابط بسته‌بندی بازگشت',
        titleEn: '3. Custom Commissions & Packaging Condition',
        paragraphsFa: [
          'آثار کاملاً سفارشی که منحصراً در ابعاد یا ترکیب‌بندی اختصاصی بنا بر سفارش مستقیم مشتری تولید شده‌اند، تنها در صورت آسیب حمل‌ونقل یا مغایرت مشخص با ابعاد توافق‌شده قابل مرجوع خواهند بود.',
          'برای پذیرش مرجوعی، اثر باید بدون آثار آسیب جدید و ترجیحاً در بسته‌بندی محافظ اصلی همراه با گواهی یا شناسنامه کاغذی ارسال‌شده عودت داده شود.',
        ],
        paragraphsEn: [
          'Bespoke artworks commissioned to custom dimensions are returnable only in cases of shipping damage or mismatch against approved specifications.',
          'Returned pieces must include original protective packaging and accompanying gallery certificates without additional post-delivery wear.',
        ],
      },
      {
        titleFa: '۴. بازگشت وجه و زمان‌بندی تسویه',
        titleEn: '4. Refund Process & Settlement Timeline',
        paragraphsFa: [
          'پس از دریافت اثر در انبار کیوریشن و تایید سلامت فیزیکی توسط کارشناس گالری، مبلغ پرداخت‌شده ظرف ۲۴ تا ۷۲ ساعت کاری به شماره کارت یا شبای اعلامی صاحب حساب عودت داده می‌شود و تاییدیه آن از طریق پیامک و ایمیل اطلاع‌رسانی خواهد شد.',
        ],
        paragraphsEn: [
          'Following receipt and inspection at our curatorial hub, approved refunds are transferred within 24 to 72 business hours to the collector bank account with email and SMS confirmation.',
        ],
      },
    ],
  },
};

const TABS: Array<{ kind: LegalPageKind; fa: string; en: string; icon: typeof FileText }> = [
  { kind: 'terms', fa: 'قوانین و مقررات', en: 'Terms of Service', icon: FileText },
  { kind: 'privacy', fa: 'حریم خصوصی', en: 'Privacy Policy', icon: Lock },
  { kind: 'return-policy', fa: 'شرایط مرجوعی و لغو', en: 'Returns & Refunds', icon: RotateCcw },
];

export default function LegalPage({ page, language, onNavigate, onOpenCart }: LegalPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { siteSettings } = useAuth();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const brand = siteSettings.brand;
  const brandName = isFa ? brand.nameFa : brand.nameEn;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;
  const seoBase = LEGAL_CONTENT[page];
  const dynamicLegal = siteSettings.legal[page];
  const copy = {
    ...seoBase,
    eyebrowFa: dynamicLegal.eyebrowFa || seoBase.eyebrowFa,
    eyebrowEn: dynamicLegal.eyebrowEn || seoBase.eyebrowEn,
    titleFa: dynamicLegal.titleFa || seoBase.titleFa,
    titleEn: dynamicLegal.titleEn || seoBase.titleEn,
    summaryFa: dynamicLegal.summaryFa || seoBase.summaryFa,
    summaryEn: dynamicLegal.summaryEn || seoBase.summaryEn,
    updatedFa: dynamicLegal.updatedFa || seoBase.updatedFa,
    updatedEn: dynamicLegal.updatedEn || seoBase.updatedEn,
    sections: dynamicLegal.sections.length > 0 ? dynamicLegal.sections : seoBase.sections,
  };

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      <SEO
        title={`${isFa ? copy.titleFa : copy.titleEn} | ${brandName}`}
        description={isFa ? copy.summaryFa || seoBase.seoDescFa : copy.summaryEn || seoBase.seoDescEn}
        keywords={isFa ? seoBase.keywordsFa : seoBase.keywordsEn}
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه نخست' : 'Home', url: '/' },
          { name: isFa ? copy.titleFa : copy.titleEn, url: seoBase.path },
        ]}
      />

      <header
        className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(
          isHeaderVisible
        )}`}
      >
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
            <span className="truncate">{wordmark}</span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#6E675F]">
            <a href="/about" onClick={(e) => handleLinkClick('/about', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'درباره ما' : 'About'}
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

      <main className="mx-auto max-w-4xl px-5 pt-10 sm:px-8 sm:pt-14 space-y-10">
        {/* Legal Section Switcher */}
        <nav
          aria-label={isFa ? 'صفحات ضوابط و قوانین گالری' : 'Gallery Legal Pages'}
          className="flex flex-wrap items-center gap-2 border-b border-[#E2DBD0] pb-4"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = page === tab.kind;
            return (
              <a
                key={tab.kind}
                href={`/${tab.kind}`}
                onClick={(e) => handleLinkClick(`/${tab.kind}`, e)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                    : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54] hover:text-[#1C1B18]'
                }`}
              >
                <Icon size={14} />
                <span>{isFa ? tab.fa : tab.en}</span>
              </a>
            );
          })}
        </nav>

        {/* Document Header */}
        <section className="space-y-4">
          <p dir={isFa ? 'rtl' : 'ltr'} className="text-start text-[11px] font-bold tracking-[0.14em] text-[#9C7A54]">
            {isFa ? `${copy.eyebrowFa} · ${copy.eyebrowEn}` : copy.eyebrowEn}
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black leading-[1.45] text-[#1C1B18]">
            {isFa ? copy.titleFa : copy.titleEn}
          </h1>
          <p className="max-w-3xl text-sm sm:text-base leading-8 text-[#6E675F]">
            {isFa ? copy.summaryFa : copy.summaryEn}
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-[#8A8177]">
            <span className="inline-flex items-center gap-1.5 text-[#7D5F3E]">
              <ShieldCheck size={15} />
              <span>{isFa ? copy.updatedFa : copy.updatedEn}</span>
            </span>
          </div>
        </section>

        {/* Long-form Legal Clauses */}
        <article className="rounded-[26px] border border-[#E2DBD0] bg-white divide-y divide-[#E2DBD0]">
          {copy.sections.map((section, idx) => (
            <section key={idx} className="p-6 sm:p-8 space-y-3.5">
              <h2 className="text-base sm:text-lg font-black text-[#1C1B18]">
                {isFa ? section.titleFa : section.titleEn}
              </h2>
              <div className="max-w-3xl space-y-3 text-xs sm:text-sm leading-8 text-[#4F4A44] whitespace-pre-line">
                {(isFa ? section.paragraphsFa : section.paragraphsEn).map((para, pIdx) => (
                  <p key={pIdx}>{para}</p>
                ))}
              </div>
            </section>
          ))}
        </article>

        {/* Support & Cross Navigation */}
        <section className="rounded-[24px] border border-[#E2DBD0] bg-[#EFEAE0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-base font-black text-[#1C1B18]">
              {isFa ? 'پرسش درباره سفارش، مرجوعی یا حفظ اطلاعات؟' : 'Questions regarding orders, returns, or privacy?'}
            </h2>
            <p className="text-xs leading-7 text-[#6E675F]">
              {isFa
                ? 'تیم پشتیبانی و کیوریشن گالری dotVisionX آماده پاسخ‌گویی به درخواست‌های ثبت‌شده شما از طریق فرم تماس است.'
                : 'The dotVisionX curatorial support desk is available through our direct inquiry page.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#2B2623] px-5 py-2 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] transition"
            >
              <Mail size={14} />
              <span>{isFa ? 'تماس با پشتیبانی گالری' : 'Contact Support'}</span>
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#D6CEC1] bg-white px-5 py-2 text-xs font-bold text-[#1C1B18] hover:border-[#9C7A54] transition"
            >
              <span>{isFa ? 'درباره گالری' : 'About Us'}</span>
              {isFa ? <ArrowUpLeft size={14} /> : <ArrowUpRight size={14} />}
            </a>
          </div>
        </section>

        <footer className="border-t border-[#E2DBD0] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6E675F]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1B18]">
            <Phone size={13} className="text-[#9C7A54]" />
            <span>{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          </span>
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
            <a href="/about" onClick={(e) => handleLinkClick('/about', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'درباره ما' : 'About'}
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
