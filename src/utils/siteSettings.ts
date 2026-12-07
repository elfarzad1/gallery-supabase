import type {
  AboutCapabilityCard,
  AboutPageSettings,
  ContactPageSettings,
  LegalPageCopy,
  LegalPagesSettings,
  LegalSection,
  SiteBrandSettings,
  SiteSettings,
} from '../types/database';
import {
  INPUT_LIMITS,
  sanitizeEmailInput,
  sanitizeTextInput,
} from './inputSanitizer';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brand: {
    logoUrl: '',
    nameFa: 'گالری هنر dotVisionX',
    nameEn: 'dotVisionX Art Gallery',
    wordmarkPrimary: 'DOTVISIONX',
    wordmarkAccent: 'ART',
    taglineFa: 'خانه هنر و هنرمندان',
    taglineEn: 'Art & Curated Studios',
    footerCaptionFa: 'گالری هنر dotVisionX · فضایی برای کشف هنر',
    footerCaptionEn: 'dotVisionX Art Gallery · A Space to Discover Art',
  },
  about: {
    eyebrowFa: 'بیانیه و داستان گالری هنر dotVisionX',
    eyebrowEn: 'The Story of dotVisionX Art Gallery',
    headlineFa: 'کشف و تجربه اصیل آثار هنری در فضای واقعی شما، پیش از انتخاب نهایی.',
    headlineEn: 'Experience curated artworks in your real space with confidence before collecting.',
    storyFa:
      'گالری هنر dotVisionX با هدف از میان برداشتن فاصله میان نمایشگاه‌های آنلاین و فضای زندگی شما شکل گرفته است. ما با ترکیب استودیوی نمایش سه‌بعدی تحت وب و مشاهده زنده در محیط بدون نیاز به نصب اپلیکیشن، امکان بررسی دقیق آثار هنری، تابلوها، هنرهای بافت‌محور و سطوح هنری را با مقیاس واقعی روی دیوار یا کف فضای شما فراهم کرده‌ایم.',
    storyEn:
      'dotVisionX bridges the gap between online exhibitions and your real living space using browser-based 3D curation and instant mobile camera space previews with physical centimeter accuracy.',
    capabilitiesEyebrowFa: 'ظرفیت‌های استودیو نمایش گالری',
    capabilitiesEyebrowEn: 'Studio & Exhibition Capabilities',
    capabilitiesTitleFa: 'چرا مجموعه‌داران و هنرمندان dotVisionX را برمی‌گزینند؟',
    capabilitiesTitleEn: 'Why Collectors & Artists Choose dotVisionX',
    capabilities: [
      {
        titleFa: 'دقت ابعادی و تناسب فضایی',
        titleEn: 'Centimeter Physical Precision',
        descriptionFa:
          'بررسی دقیق ابعاد واقعی اثر به سانتی‌متر، جزئیات بافت، قاب‌بندی و جلوه رنگ‌ها در نورپردازی روز، غروب و شب موزه.',
        descriptionEn:
          'True centimeter scaling, texture fidelity, and real-time day, dusk, and evening gallery lighting simulation.',
      },
      {
        titleFa: 'مشاهده زنده مستقیم روی دیوار و کف فضا',
        titleEn: 'Instant Browser Live Space View',
        descriptionFa:
          'بدون نصب هیچ نرم‌افزار جانبی، دوربین گوشی را بگشایید و اثر هنری مورد علاقه خود را مستقیماً روی دیوار یا کف فضای خود ببینید.',
        descriptionEn:
          'Launch your phone camera straight from the browser to project artworks and textured pieces onto your real walls and floors.',
      },
      {
        titleFa: 'نگارخانه‌های تاییدشده و کیوریشن اختصاصی',
        titleEn: 'Verified Artist Ateliers',
        descriptionFa:
          'هر هنرمند و نگارخانه دارای صفحه اختصاصی، کالکشن‌های موضوعی، شناسنامه اثر و بازبینی کیوریشن پیش از نمایش عمومی است.',
        descriptionEn:
          'Artists and galleries receive dedicated spaces, curated collections, provenance records, and quality-reviewed exhibitions.',
      },
    ],
    partnerTitleFa: 'آماده افتتاح صفحه اختصاصی آتلیه یا نگارخانه خود هستید؟',
    partnerTitleEn: 'Ready to launch your artist atelier on dotVisionX?',
    partnerDescFa:
      'هنرمندان، گالری‌داران و خالقان آثار تجسمی و دست‌باف می‌توانند آثار خود را با ابزارهای مقایسه آتلیه‌ای، پیش‌نمایش در فضاهای چیدمان‌شده و شناسنامه کامل در اختیار مجموعه‌داران سراسر کشور قرار دهند.',
    partnerDescEn:
      'Artists and galleries can exhibit curated works with interactive atelier comparisons, room previews, and live analytics.',
  },
  contact: {
    eyebrowFa: 'ارتباط مستقیم و مشاوره کیوریشن',
    eyebrowEn: 'Direct Support & Curatorial Desk',
    headlineFa: 'با گالری هنر dotVisionX در تماس باشید',
    headlineEn: 'Get in Touch with dotVisionX',
    subtitleFa:
      'برای مشاوره انتخاب اثر، درخواست همکاری هنرمندان و نگارخانه‌ها یا پیگیری سفارش‌ها می‌توانید از راه‌های زیر یا فرم آنلاین با ما ارتباط بگیرید.',
    subtitleEn: 'Reach out for curatorial guidance, artist onboarding, or collector assistance.',
    addressFa: 'پارک علم و فناوری البرز، ساختمان شهدای دانشگاهی، طبقه ۴، گالری dotVisionX',
    addressEn: 'Alborz Science & Technology Park, Shohada Bldg, 4th Floor, dotVisionX',
    phones: '09120630266 · 09124991451',
    email: 'neginpardisvira@gmail.com',
    hoursFa: 'شنبه تا چهارشنبه ۹:۰۰ تا ۱۸:۰۰ · پنجشنبه ۹:۰۰ تا ۱۳:۰۰',
    hoursEn: 'Sat – Wed 09:00–18:00 · Thu 09:00–13:00',
  },
  legal: {
    terms: {
      eyebrowFa: 'قوانین و مقررات استفاده از گالری',
      eyebrowEn: 'TERMS OF SERVICE',
      titleFa: 'قوانین و مقررات استفاده از گالری هنر dotVisionX',
      titleEn: 'dotVisionX Art Gallery Terms of Service',
      summaryFa:
        'استفاده از خدمات نمایش سه‌بعدی، مشاهده زنده در محیط و ثبت سفارش آثار در گالری dotVisionX تابع ضوابط شفاف زیر میان مجموعه‌داران، هنرمندان و تیم کیوریشن گالری است.',
      summaryEn:
        'Using 3D visualization, live space previews, and artwork acquisition services on dotVisionX Art Gallery is governed by these terms between collectors, artists, and the gallery.',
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
      eyebrowFa: 'سیاست حفظ حریم خصوصی و امنیت داده‌ها',
      eyebrowEn: 'PRIVACY POLICY',
      titleFa: 'حریم خصوصی و حفاظت از داده‌های کاربران در dotVisionX',
      titleEn: 'dotVisionX Art Gallery Privacy Policy',
      summaryFa:
        'حفاظت از هویت، نشانی‌های ارسال، موقعیت مکانی ثبت‌شده و سوابق سفارش مجموعه‌داران و هنرمندان، اصل بنیادین معماری امنیتی گالری هنر dotVisionX است.',
      summaryEn:
        'Protecting collector and artist identity, delivery addresses, optional map pin coordinates, and acquisition history is central to dotVisionX security practices.',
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
      eyebrowFa: 'شرایط لغو سفارش، مرجوعی و بازگشت وجه',
      eyebrowEn: 'RETURN & CANCELLATION POLICY',
      titleFa: 'شرایط لغو سفارش، بازگشت اثر و استرداد وجه',
      titleEn: 'dotVisionX Order Cancellation & Return Policy',
      summaryFa:
        'خرید آثار هنری نیازمند آرامش خاطر است. در این صفحه ضوابط دقیق لغو سفارش پیش از ارسال، مهلت ۷ روزه بررسی پس از تحویل و نحوه آزادسازی کدهای تخفیف تشریح شده است.',
      summaryEn:
        'Acquiring original and limited artworks should feel reassuring. Below are our clear guidelines for pre-dispatch cancellations, 7-day post-delivery returns, and refund processing.',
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
  },
};

const SAFE_INTERNAL_MEDIA_RE = /^\/media\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const SAFE_INTERNAL_ASSET_RE = /^\/assets\/[A-Za-z0-9/._-]+$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates site asset URLs (e.g. site logo) so unsafe schemes like javascript:,
 * vbscript:, data:, blob:, or path traversal segments cannot persist or render.
 */
export function sanitizeSafeAssetUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>`"'\\]/g, '').trim();
  if (!cleaned || cleaned.length > 1500) return '';
  if (/\s/.test(cleaned)) return '';
  if (cleaned.includes('..')) return '';

  if (SAFE_INTERNAL_MEDIA_RE.test(cleaned) || SAFE_INTERNAL_ASSET_RE.test(cleaned)) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

function sanitizeLine(raw: unknown, fallback: string, maxLength: number): string {
  if (typeof raw !== 'string') return fallback;
  return sanitizeTextInput(raw, { maxLength, multiline: false });
}

function sanitizeMultiline(raw: unknown, fallback: string, maxLength: number): string {
  if (typeof raw !== 'string') return fallback;
  return sanitizeTextInput(raw, { maxLength, multiline: true });
}

function sanitizeBrandSettings(raw: unknown): SiteBrandSettings {
  const src = isPlainRecord(raw) ? raw : {};
  const def = DEFAULT_SITE_SETTINGS.brand;
  return {
    logoUrl: sanitizeSafeAssetUrl(src.logoUrl),
    nameFa: sanitizeLine(src.nameFa, def.nameFa, INPUT_LIMITS.title),
    nameEn: sanitizeLine(src.nameEn, def.nameEn, INPUT_LIMITS.title),
    wordmarkPrimary: sanitizeLine(src.wordmarkPrimary, def.wordmarkPrimary, 40),
    wordmarkAccent: sanitizeLine(src.wordmarkAccent, def.wordmarkAccent, 40),
    taglineFa: sanitizeLine(src.taglineFa, def.taglineFa, INPUT_LIMITS.shortText),
    taglineEn: sanitizeLine(src.taglineEn, def.taglineEn, INPUT_LIMITS.shortText),
    footerCaptionFa: sanitizeLine(src.footerCaptionFa, def.footerCaptionFa, INPUT_LIMITS.shortText),
    footerCaptionEn: sanitizeLine(src.footerCaptionEn, def.footerCaptionEn, INPUT_LIMITS.shortText),
  };
}

function sanitizeAboutCapabilities(raw: unknown): AboutCapabilityCard[] {
  const defCards = DEFAULT_SITE_SETTINGS.about.capabilities;
  if (!Array.isArray(raw) || raw.length === 0) {
    return defCards.map((c) => ({ ...c }));
  }
  return defCards.map((def, idx) => {
    const item = isPlainRecord(raw[idx]) ? raw[idx] : {};
    return {
      titleFa: sanitizeLine(item.titleFa, def.titleFa, INPUT_LIMITS.title),
      titleEn: sanitizeLine(item.titleEn, def.titleEn, INPUT_LIMITS.title),
      descriptionFa: sanitizeMultiline(item.descriptionFa, def.descriptionFa, 600),
      descriptionEn: sanitizeMultiline(item.descriptionEn, def.descriptionEn, 600),
    };
  });
}

function sanitizeAboutSettings(raw: unknown): AboutPageSettings {
  const src = isPlainRecord(raw) ? raw : {};
  const def = DEFAULT_SITE_SETTINGS.about;
  return {
    eyebrowFa: sanitizeLine(src.eyebrowFa, def.eyebrowFa, INPUT_LIMITS.shortText),
    eyebrowEn: sanitizeLine(src.eyebrowEn, def.eyebrowEn, INPUT_LIMITS.shortText),
    headlineFa: sanitizeLine(src.headlineFa, def.headlineFa, INPUT_LIMITS.address),
    headlineEn: sanitizeLine(src.headlineEn, def.headlineEn, INPUT_LIMITS.address),
    storyFa: sanitizeMultiline(src.storyFa, def.storyFa, INPUT_LIMITS.description),
    storyEn: sanitizeMultiline(src.storyEn, def.storyEn, INPUT_LIMITS.description),
    capabilitiesEyebrowFa: sanitizeLine(src.capabilitiesEyebrowFa, def.capabilitiesEyebrowFa, INPUT_LIMITS.shortText),
    capabilitiesEyebrowEn: sanitizeLine(src.capabilitiesEyebrowEn, def.capabilitiesEyebrowEn, INPUT_LIMITS.shortText),
    capabilitiesTitleFa: sanitizeLine(src.capabilitiesTitleFa, def.capabilitiesTitleFa, INPUT_LIMITS.shortText),
    capabilitiesTitleEn: sanitizeLine(src.capabilitiesTitleEn, def.capabilitiesTitleEn, INPUT_LIMITS.shortText),
    capabilities: sanitizeAboutCapabilities(src.capabilities),
    partnerTitleFa: sanitizeLine(src.partnerTitleFa, def.partnerTitleFa, INPUT_LIMITS.shortText),
    partnerTitleEn: sanitizeLine(src.partnerTitleEn, def.partnerTitleEn, INPUT_LIMITS.shortText),
    partnerDescFa: sanitizeMultiline(src.partnerDescFa, def.partnerDescFa, 800),
    partnerDescEn: sanitizeMultiline(src.partnerDescEn, def.partnerDescEn, 800),
  };
}

function sanitizeContactSettings(raw: unknown): ContactPageSettings {
  const src = isPlainRecord(raw) ? raw : {};
  const def = DEFAULT_SITE_SETTINGS.contact;
  return {
    eyebrowFa: sanitizeLine(src.eyebrowFa, def.eyebrowFa, INPUT_LIMITS.shortText),
    eyebrowEn: sanitizeLine(src.eyebrowEn, def.eyebrowEn, INPUT_LIMITS.shortText),
    headlineFa: sanitizeLine(src.headlineFa, def.headlineFa, INPUT_LIMITS.shortText),
    headlineEn: sanitizeLine(src.headlineEn, def.headlineEn, INPUT_LIMITS.shortText),
    subtitleFa: sanitizeMultiline(src.subtitleFa, def.subtitleFa, 600),
    subtitleEn: sanitizeMultiline(src.subtitleEn, def.subtitleEn, 600),
    addressFa: sanitizeMultiline(src.addressFa, def.addressFa, INPUT_LIMITS.address),
    addressEn: sanitizeMultiline(src.addressEn, def.addressEn, INPUT_LIMITS.address),
    phones: sanitizeLine(src.phones, def.phones, 120),
    email: typeof src.email === 'string' ? sanitizeEmailInput(src.email, INPUT_LIMITS.email) : def.email,
    hoursFa: sanitizeLine(src.hoursFa, def.hoursFa, INPUT_LIMITS.shortText),
    hoursEn: sanitizeLine(src.hoursEn, def.hoursEn, INPUT_LIMITS.shortText),
  };
}

function sanitizeParagraphList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  return raw
    .slice(0, 15)
    .map((entry) => sanitizeMultiline(typeof entry === 'string' ? entry : '', '', INPUT_LIMITS.description))
    .filter((_, idx, arr) => idx < arr.length);
}

function sanitizeLegalSection(raw: unknown, fallback?: LegalSection): LegalSection {
  const src = isPlainRecord(raw) ? raw : {};
  const def: LegalSection = fallback || {
    titleFa: '',
    titleEn: '',
    paragraphsFa: [''],
    paragraphsEn: [''],
  };
  return {
    titleFa: sanitizeLine(src.titleFa, def.titleFa, INPUT_LIMITS.shortText),
    titleEn: sanitizeLine(src.titleEn, def.titleEn, INPUT_LIMITS.shortText),
    paragraphsFa: sanitizeParagraphList(src.paragraphsFa, def.paragraphsFa),
    paragraphsEn: sanitizeParagraphList(src.paragraphsEn, def.paragraphsEn),
  };
}

function sanitizeLegalPage(raw: unknown, def: LegalPageCopy): LegalPageCopy {
  const src = isPlainRecord(raw) ? raw : {};
  const rawSections = Array.isArray(src.sections) ? src.sections : null;
  const sections: LegalSection[] =
    rawSections && rawSections.length > 0
      ? rawSections.slice(0, 20).map((sec, idx) => sanitizeLegalSection(sec, def.sections[idx]))
      : def.sections.map((sec) => ({
          ...sec,
          paragraphsFa: [...sec.paragraphsFa],
          paragraphsEn: [...sec.paragraphsEn],
        }));

  return {
    eyebrowFa: sanitizeLine(src.eyebrowFa, def.eyebrowFa, INPUT_LIMITS.shortText),
    eyebrowEn: sanitizeLine(src.eyebrowEn, def.eyebrowEn, INPUT_LIMITS.shortText),
    titleFa: sanitizeLine(src.titleFa, def.titleFa, INPUT_LIMITS.shortText),
    titleEn: sanitizeLine(src.titleEn, def.titleEn, INPUT_LIMITS.shortText),
    summaryFa: sanitizeMultiline(src.summaryFa, def.summaryFa, 800),
    summaryEn: sanitizeMultiline(src.summaryEn, def.summaryEn, 800),
    updatedFa: sanitizeLine(src.updatedFa, def.updatedFa, 120),
    updatedEn: sanitizeLine(src.updatedEn, def.updatedEn, 120),
    sections,
  };
}

function sanitizeLegalSettings(raw: unknown): LegalPagesSettings {
  const src = isPlainRecord(raw) ? raw : {};
  const def = DEFAULT_SITE_SETTINGS.legal;
  return {
    terms: sanitizeLegalPage(src.terms, def.terms),
    privacy: sanitizeLegalPage(src.privacy, def.privacy),
    'return-policy': sanitizeLegalPage(src['return-policy'], def['return-policy']),
  };
}

/**
 * Merges partial settings overrides from DB/API with full defaults and enforces
 * character caps and XSS/URL sanitization.
 */
export function sanitizeSiteSettings(input?: unknown): SiteSettings {
  const src = isPlainRecord(input) ? input : {};
  return {
    brand: sanitizeBrandSettings(src.brand),
    about: sanitizeAboutSettings(src.about),
    contact: sanitizeContactSettings(src.contact),
    legal: sanitizeLegalSettings(src.legal),
    ...(typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt)
      ? { updatedAt: src.updatedAt }
      : {}),
  };
}

export function mergeSiteSettings(partial?: unknown): SiteSettings {
  return sanitizeSiteSettings(partial);
}

/**
 * Resolves the active brand logo URL, returning a validated custom URL when configured
 * or the bundled asset fallback otherwise.
 */
export function resolveSiteLogo(
  settings: SiteSettings | null | undefined,
  fallbackUrl: string
): string {
  const safeCustom = sanitizeSafeAssetUrl(settings?.brand?.logoUrl);
  return safeCustom || fallbackUrl;
}
