# نقشه راه جامع امنیت، پایداری، سرعت، سئو و کیفیت (`dotVisionX`)

> **هدف این سند:** ممیزی دقیق کدهای فعلی مخزن بر اساس سند ۷بخشی ارسالی، مستندسازی کارهای انجام‌شده و موارد منسوخ‌شده، ثبت باگ‌های جدید کشف‌شده در ممیزی عمیق، و ارائه نقشه راه فازبندی‌شده (`فاز ۱` تا `فاز ۵`) برای اجرای مرحله‌به‌مرحله.
>
> **نکته معماری مهم:** پروژه نسبت به زمان نگارش سند اولیه از حالت صرفاً `Docker + Caddy + لوکال دیسک` توسعه یافته و اکنون از استقرار **`Vercel Serverless + Supabase Storage`** (`vercel.json`، `api/index.ts`، `backend/supabaseStorage.ts`) در کنار **`Docker + PostgreSQL + Caddy`** (`.postgres-hidden/`) نیز پشتیبانی می‌کند. بنابراین راهکارهای دیسکی و پروکسی باید متناسب با هر دو محیط طراحی شوند.

---

## بخش ۰: مراحل انجام‌شده / منسوخ‌شده نسبت به سند قبلی

این موارد پیش از این یا در به‌روزرسانی‌های اخیر در کد فعلی انجام شده و دیگر نیاز به اقدام (یا حداقل اقدام قبلی) ندارند:

### الف) کارهای تکمیل‌شده در سشن‌های اخیر
- [x] **محدودیت حجمی و نوار نمایش حجم آپلود GLB در پنل هنرمند:** پیاده‌سازی محاسبه، نمایش نوار پیشرفت سهمیه حجم و پیام محدودیت در `src/utils/sculptureHelpers.ts`، `src/components/dashboard/SellerPanel.tsx` و `src/components/dashboard/SculptureUploadSection.tsx`.
- [x] **حذف هنرمندان بدون اثر در بخش هنرمندان صفحه اصلی و دایرکتوری:** پیاده‌سازی فیلتر بر اساس آثار منتشرشده در `src/utils/artistDirectory.ts` و `src/components/ArtGallery.tsx`.
- [x] **حذف کامل بنرها، تصاویر و نوشته‌های پیش‌فرض (دیفالت) هیرو:** حذف `DEFAULT_HERO_SLIDES`، `HERO_PRESET_IMAGES` و ارجاعات `preset:*` در `src/utils/heroSlides.ts`، `src/contexts/AuthContext.tsx`، `src/components/DecorHero.tsx`، `src/components/Gateway.tsx` و `src/components/dashboard/AdminPanel.tsx`.

### ب) موارد برطرف‌شده یا تغییریافته در تاریخچه کد (نسبت به متن سند ارسالی)
- [x] **حذف فایل‌های سنگین و قدیمی در `public/`:** فایل‌های `public/AR Expo Rug.glb`، `public/AR Expo Rug.usdz`، `public/favicon.jpg`، `public/README.md` و فایل‌های متفرقه قدیمی `DotKala_Neon_3D_Shopping_Portal_66c23821.png` و `Paste_November_16...` دیگر در `public/` وجود ندارند (پوشه `public/` اکنون فقط `favicon.svg` و فایل موقت پیوست `assets/aistudio/` دارد).
- [x] **مهاجرت برند و مسیرها از `dotkala` / `npv-visualizer.ir` به `dotgallery` / `dotvisionx.com`:** در `src/`، `server.ts` و `src/components/SEOInspectorModal.tsx` نام دامنه و متن قدیمی `Gemini 3.6 Flash Powered` و `npv-visualizer.ir` حذف شده‌اند (تنها یک تست واحد قدیمی در `src/utils/productPath.test.ts:73` از مسیر `/dotkala/` برای تست ریدایرکت/پارس استفاده می‌کند).
- [x] **تست واقعی اتصال دیتابیس در `/api/health`:** برخلاف تصور سند قبلی، مسیر `GET /api/health` (`server.ts:1651-1680`) هم‌اکنون کوئری `SELECT 1` را با تایم‌اوت ۴ ثانیه روی PostgreSQL اجرا می‌کند *(اما همچنان در خط ۱۶۶۹ هنگام خطا HTTP `200` برمی‌گرداند که باید اصلاح شود)*.
- [x] **جداسازی `premadeDecorScenes.ts` از باندل ورود (`/`):** فایل `src/data/premadeDecorScenes.ts` (شامل ۶ تصویر `decor_room_*.webp` به حجم مجموع ۶.۵ مگابایت) اکنون در `AuthContext.tsx` ایمپورت نمی‌شود و فقط از طریق `SelectDecorSceneStep` و `PremadeDecorViewer` که در `src/App.tsx:40-41` به‌صورت `lazy()` لود می‌شوند استفاده می‌گردد *(البته کاهش حجم خود این ۶ تصویر همچنان توصیه می‌شود)*.
- [x] **پشتیبانی از Supabase Storage + Signed Upload:** زیرساخت آپلود مستقیم و حذف از مخزن ابری در `backend/supabaseStorage.ts`، `server.ts:1157-1300` و `src/utils/storageUploader.ts` اضافه شده است.
- [x] **قوانین و حریم خصوصی در مودال ثبت‌نام و ثبت‌نام مستقیم ایمیل:** چک‌باکس پذیرش قوانین و مودال متنی قوانین داخل `src/components/AuthPortal.tsx:824-959` پیاده‌سازی شده و ثبت‌نام ایمیل بدون نیاز به کد تایید فعال شده است *(اما همچنان صفحات مستقل `/terms`، `/privacy` و `/return-policy` برای سئو و دسترسی مستقیم وجود ندارند)*.

---

## بخش ۱ تا ۷: راستی‌آزمایی عمیق سند ارسالی روی کد فعلی

راهنما:
- **✅ تاییدشده:** باگ یا ضعف دقیقاً در کد فعلی وجود دارد.
- **⚠️ جزئی / نیازمند تطبیق معماری:** وجود دارد اما با ساختار جدید `Vercel + Supabase` یا وضعیت فعلی کد تفاوت‌هایی دارد.
- **❌ منسوخ / برطرف‌شده:** دیگر در کد فعلی وجود ندارد.

### ۱) بهینه‌سازی، فشرده‌سازی و سرویس‌دهی تصاویر و رسانه
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| محدودیت غیرواقعی آپلود ۱۰MB و پیام متناقض `5.5 MB` | ✅ تاییدشده | `src/utils/imageCompressor.ts:6` برابر `10 MB`، `backend/localStorage.ts:10` برابر `10 MB`، و در `src/components/ARCamera.tsx:501-502` هنوز متن `۵.۵ مگابایت / 5.5 MB` نمایش داده می‌شود. |
| نداشتن پردازش سمت سرور (`sharp` / WebP / AVIF) و ریسایز داینامیک `?w=` | ⚠️ نیازمند تطبیق | برای آپلود لوکال (`/api/local-storage/*` در `backend/localStorage.ts`) وجود ندارد. اما در حالت **Supabase Signed Upload** (`src/utils/storageUploader.ts:442-458`) فایل مستقیم از مرورگر به Supabase PUT می‌شود و از سرور عبور نمی‌کند؛ بنابراین در حالت ابری یا باید از Supabase Image Transformation / پراکسی اختیاری یا بهینه‌سازی هدفمند سمت کلاینت + `sharp` برای مسیر سرور استفاده کرد. |
| کش یک‌ساله `immutable` برای `/media` | ✅ تاییدشده | در `server.ts:1331-1346` و `1439-1454` سرویس `/media` با `express.static` عادی است و `maxAge: '1y', immutable: true` ندارد. |
| حذف ناقص فایل‌های کش‌شده هنگام `DELETE` و پاکسازی چت | ✅ تاییدشده | `runChatExpiryPurge` (`server.ts:6027-6090`) و `DELETE /api/local-storage/:owner/:file` (`backend/localStorage.ts:506`) فقط فایل اصلی را پاک می‌کنند. اگر در آینده ریسایزکش اضافه شود باید هم‌زمان پاک شوند. |
| نبود `ResponsiveImage` و کمبود `loading="lazy"` | ✅ تاییدشده | از **۱۰۲ تگ `<img>`** در کل `src/` تنها **۲۰ مورد** دارای `loading="lazy"` هستند؛ کامپوننت `ResponsiveImage` و `fetchPriority="high"` برای تصویر اصلی محصول/هیرو وجود ندارد. |
| ناکامل بودن `.postgres-hidden/Caddyfile` (`encode zstd gzip`, HSTS, کش) | ✅ تاییدشده | فایل `/.postgres-hidden/Caddyfile` فقط ۴ خط دارد (`reverse_proxy 127.0.0.1:3000`). *(فقط برای استقرار VPS/Docker؛ در Vercel خود پلتفرم Brotli/Gzip و TLS را مدیریت می‌کند)*. |

### ۲) سیستم لاگ‌گیری، مانیتورینگ و خطایابی (Observability)
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| سکوت مطلق و `catch`های خالی در ماژول‌های `backend/*` و `server.ts` | ✅ تاییدشده | شمارش دقیق کد فعلی: `backend/localStorage.ts` (۲۷ `catch` / ۰ لاگ)، `localCatalog.ts` (۱۵ `catch` / ۰ لاگ / ۵ بلوک خالی)، `localAddresses.ts` (۱۳ `catch` / ۰ لاگ)، `localOrders.ts` (۱۱ `catch` / ۰ لاگ)، `localAuth.ts` (۱۰ `catch` / ۰ لاگ)، `localQuestions.ts` (۷ `catch` / ۰ لاگ)، `localReviews.ts` (۶ `catch` / ۰ لاگ)، `localCategories.ts` (۶ `catch` / ۰ لاگ / ۳ بلوک خالی)، `localCoupons.ts` (۵ `catch` / ۰ لاگ)، و در `server.ts` (۱۲ `catch` کاملاً خالی در خطوط ۱۵۶۶ تا ۵۱۷۸). |
| نبود `requestId`، لاگر ساختاریافته JSON و هندلرهای مرکزی کرش | ✅ تاییدشده | هیچ `Error` middleware چهارآرگومانی در Express، و هیچ `unhandledRejection` / `uncaughtException` یا `requestId` وجود ندارد. |
| باگ خطای ۲۳۵۰۵ در `backend/localOrders.ts` | ✅ تاییدشده | در `backend/localOrders.ts:582-584` هر نوع خطای `23505` (تکراری بودن `request_key_hash` یا `invoice_number` یا `coupon_redemptions`) پیام گمراه‌کننده `«شما قبلاً از این کد تخفیف استفاده کرده‌اید.»` برمی‌گرداند. |
| نوشتن هم‌زمان و رمزنگاری سنکرون تمام لاگ‌ها روی دیسک (`appendServerLog`) | ✅ تاییدشده | در `server.ts:128-147` و `432-447` همچنان با هر لاگ جدید تا ۲۰۰۰ رکورد روی دیسک به‌صورت سنکرون رمزنگاری و بازنویسی می‌شود و `ip` خام را نیز در رکورد ذخیره می‌کند. |
| وضعیت `200 OK` در `/api/health` هنگام قطع دیتابیس | ⚠️ جزئی | `/api/health` (`server.ts:1651-1680`) کوئری `SELECT 1` می‌زند، اما اگر `localAuthEnabled && !dbConnected` باشد همچنان HTTP `200` با `{ status: "ok", dbConnected: false }` برمی‌گرداند. برای `healthcheck` واقعی در سرور، هنگام `localAuthEnabled && !dbConnected` باید HTTP `503` برگردد (با حفظ وضعیت `200` در حالت `preview`). |
| نبود `ErrorBoundary` در فرانت‌اند و ثبت نشدن خطاهای کلاینت | ✅ تاییدشده | صفر `ErrorBoundary` در `src/`؛ خطاهای رندر یا جاوااسکریپت صفحه را سفید می‌کنند و به `POST /api/client-errors` گزارش نمی‌شوند. |
| نبود چرخش لاگ Docker و تست واحد برای رفتار خطاها | ✅ تاییدشده | در `/.postgres-hidden/compose.postgres.yml` تنظیم `logging: max-size / max-file` وجود ندارد. |

### ۳) امنیت و سخت‌سازی سرور (Security Hardening)
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| اعتماد به هدرهای قابل جعل `cf-connecting-ip` + `cf-ray` | ✅ تاییدشده | هم در `server.ts:583-586` (`getClientIp`) و هم در `backend/localAuthRoutes.ts:99-102` (`getAuthClientIp`) هر کسی در `req.ip` با فرستادن این دو هدر می‌تواند Rate Limiter و لاگ IP را دور بزند. |
| نبود Rate Limiter روی ثبت سفارش و بررسی/ساخت کوپن | ✅ تاییدشده | در `server.ts:1109` و `1112` مسیرهای `/api/local-orders` و `/api/local-coupons` بدون هیچ Rate Limiter مانت شده‌اند. |
| نبود سقف روزانه OTP (هر شماره و کل سیستم) | ✅ تاییدشده | در `server.ts:1687` فقط `OTP_HOURLY_MAX = 5` هست؛ سقف روزانه شماره و سقف روزانه کل پیامک‌ها (`OTP_DAILY_GLOBAL_MAX`) وجود ندارد. *(نکته اضافی: کل UI موبایل OTP در `AuthPortal.tsx` حذف شده ولی اندپوینت `/api/auth/otp/*` هنوز باز است!)*. |
| پارس جهانی `express.json({ limit: "25mb" })` برای کل سرور | ✅ تاییدشده | `server.ts:1082-1083` همچنان بدنه ۲۵ مگابایتی را برای همه مسیرهای سبک JSON نیز باز گذاشته است. |
| نبود `CSP` روی صفحات HTML و نبود `HSTS` در Caddyfile | ✅ تاییدشده | `server.ts:455-471` هدر `Content-Security-Policy` روی پاسخ‌های HTML ست نمی‌کند؛ `Caddyfile` فاقد `Strict-Transport-Security` است. |
| نبود قفل حساب کاربری روی ورود ناموفق (`login` و `password-recovery`) | ✅ تاییدشده | `backend/localAuthRoutes.ts:189` فقط بر اساس IP محدودیت می‌گذارد (`credentialRateLimit` ۳۰ بار در ۱۵ دقیقه) و روی ایمیل حساب قفل ندارد. |
| پذیرش فایل خطرناک SVG در `fetchImageWithSsrfGuard` | ✅ تاییدشده | در `server.ts:786, 815` همچنان `image/svg+xml` و پسوند `.svg` مجاز است. |
| دوگانگی تابع بررسی Origin (`isOriginAllowed` vs `isLocalOriginAllowed`) | ✅ تاییدشده | دو پیاده‌سازی جداگانه در `server.ts:483` و `backend/localAuthRoutes.ts:126` وجود دارد. |
| پیش‌بارگذاری سنگین کل کاربران در میدل‌ور `/api/chat` پیش از Auth | ✅ تاییدشده | در `server.ts:1464-1518` برای **هر** درخواست `/api/chat*` بدون بررسی توکن ابتدا `SELECT uid, role, allow_direct_chat, is_suspended, ban_reason FROM public.users` و `chat_settings` اجرا می‌شود. |
| نبود `package-lock.json` و قرار گرفتن ابزارهای build و `@types/*` در `dependencies` | ✅ تاییدشده | `package.json` حاوی `vite`، `esbuild`، `@vitejs/plugin-react`، `@tailwindcss/vite` و `@types/*` داخل `dependencies` است و مخزن `bun.lock` دارد در حالی که `Dockerfile` از `npm install` استفاده می‌کند. |

### ۴) سبد خرید، پرداخت، نشانی، سفارش‌ها و صفحات حقوقی
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| امکان ثبت سفارش مهمان (`guest`) بدون ورود به حساب | ✅ تاییدشده | در `src/components/CartPage.tsx:1582-1657` مودال تسویه برای کاربر مهمان باز می‌شود و `backend/localOrders.ts:284-286, 541` سفارش با `user_id = null` می‌پذیرد. |
| نداشتن نقشه، مختصات (`latitude`/`longitude`) و اختیاری بودن کد پستی | ✅ تاییدشده | جدول `public.user_addresses` (`001_staging_schema.sql:396-409`) مختصات ندارد؛ `CartPage.tsx:1811` کد پستی را «اختیاری» نوشته و اعتبارسنجی موبایل ایران / کد پستی ۱۰ رقمی / حداقل طول نشانی در `localOrders.ts:255` و `localAddresses.ts` انجام نمی‌شود. |
| ذخیره غیرساخت‌یافته `receiptNumber` در `notes` و بدون یکتایی | ✅ تاییدشده | `backend/localOrders.ts:533` فقط داخل رشته `notes` می‌نویسد و برای `card_to_card` شماره پیگیری را اجباری یا یکتا نمی‌کند. |
| عدم کنترل چرخه وضعیت سفارش (State Machine) و باز نکردن کوپن پس از مرجوعی/لغو | ✅ تاییدشده | `PATCH /:id/status` در `localOrders.ts:116-128` هر تغییری را مجاز می‌داند و `PATCH /:id/return-request` (`218-237`) رکورد `public.coupon_redemptions` را آزاد نمی‌کند. |
| پیام خطای انگلیسی `409` در ثبت سفارش | ✅ تاییدشده | `backend/localOrders.ts:424, 449` پیام `'Product price or availability has changed.'` را برمی‌گرداند. |
| نبود ایمیل/پیامک تراکنشی سفارش و نبود مسیرهای `/terms`, `/privacy`, `/return-policy` | ✅ تاییدشده | `localOrders.ts` به `emailService`/`sms` متصل نیست؛ در `src/App.tsx` صفحات مستقل حقوقی تعریف نشده‌اند (متن قوانین فقط داخل مودال `AuthPortal.tsx:880` است). |

### ۵) سئو فنی، اسکیما و پنل سئو ادمین
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| رندر تماماً کلاینتی بدون SSR متا/JSON-LD و مشکل Soft 404 (کد `200`) | ✅ تاییدشده | `server.ts:6115` برای همه مسیرهای `GET *` یک `dist/index.html` ثابت می‌فرستد و روی Vercel هم `vercel.json:16` مستقیماً `/(.*) -> /index.html` را برمی‌گرداند! در نتیجه ربات‌های بدون JS عنوان یکسان می‌گیرند و صفحات ناموجود کد `404` نمی‌دهند. |
| نظرات و قیمت‌های جعلی هاردکدشده در `Schema.org` (`seo.ts`) | ✅ تاییدشده | در `src/utils/seo.ts:371-378, 395-396` همچنان دو نظر جعلی (`سارا احمدی`, `علی محمدی`) با امتیاز `4.9` و `'price': '0'`, `'InStock'` برای محصولاتی که `ratingStats` ندارند تزریق می‌شود! |
| استفاده از `/favicon.svg` به‌عنوان `og:image`, `twitter:image` و `logo` | ✅ تاییدشده | در `index.html:39, 45` و `src/utils/seo.ts:259, 350` استفاده می‌شود که بسیاری از شبکه‌های اجتماعی آن را نمی‌پذیرند. |
| دو تگ `<h1>` هم‌زمان و استفاده از `<meta name="keywords">` | ✅ تاییدشده | `CategorySelection.tsx` دو `<h1>` در خطوط `395` و `681` دارد؛ همچنین `index.html:29` و `seo.ts:279` هنوز متاتگ منسوخ `keywords` را تولید می‌کنند. |
| ساخت `canonical` با پارامترهای کوئری + ایرادات `/sitemap.xml` و `robots.txt` | ✅ تاییدشده | `seo.ts:305` مقدار `baseUrl.split('#')[0]` را می‌گذارد که شامل `?lang=` است؛ در `server.ts:3532-3621` برای همه URLها `<lastmod>${now}` گذاشته می‌شود، دسته‌بندی‌ها دوبار هم با `/dotgallery/dotvisionx/:cat` و هم `/:cat` تکرار می‌شوند، محدودیت ۵۰۰ اثر وجود دارد، `<image:image>` ندارد و `robots.txt` مسیرهای خصوصی `/cart` و `/dashboard` را نبسته است. |
| ذخیره نشدن خروجی `seo-optimize-meta` در دیتابیس + `autoScheduleDaily` نمایشی + عیب‌یابی پورت/`GEMINI_BASE_URL` | ✅ تاییدشده | در `AdminSeoPanel.tsx:540-570` متاهای پیشنهادی AI فقط در `useState` می‌مانند؛ در `SEOInspectorModal.tsx:50` گزینه `autoScheduleDaily` صرفاً استیت محلی بی‌اثر است؛ `GEMINI_BASE_URL` و ابزار تشخیص پورت در بک‌اند پیاده‌سازی نشده‌اند. *(تغییر مثبت قبلی: نام `Gemini 3.6` و `npv-visualizer.ir` قبلاً از مودال حذف شده‌اند)*. |

### ۶) سرعت لود اولیه، باندلینگ فرانت‌اند و Three.js / model-viewer
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| نبود هدر کش `immutable` برای `/assets` و `no-cache` برای `index.html` | ✅ تاییدشده | `server.ts:6113` فقط `app.use(express.static(distPath))` دارد. *(در Vercel به صورت خودکار `/assets` کش می‌شود ولی برای سرور Node/Docker ضروری است)*. |
| لود جهانی اسکریپت `model-viewer` از CDN Google در کنار ایمپورت npm | ✅ تاییدشده | `index.html:51` نسخه `4.0.0` را از CDN بارگذاری می‌کند در حالی که ۴ کامپوننت در کد نسخه `4.3.1` (`@google/model-viewer`) را دینامیک ایمپورت می‌کنند (**لود هم‌زمان دو نسخه Three.js/Lit!**) و ۴ کامپوننت دیگر (`ProductDetailsPage`, `RugExpoViewer`, `FinalSelectionTest`, `AndroidAREngine`) بدون ایمپورت مستقیم، به اسکریپت جهانی وابسته‌اند. |
| فونت‌های بلاک‌کننده گوگل در `src/index.css` | ✅ تاییدشده | خط ۱ فایل `src/index.css` همچنان `@import url('https://fonts.googleapis.com/...')` با ۴ خانواده فونت دارد. |
| ایمپورت Eager کامپوننت‌های سنگین در `App.tsx`, `ProductDetailsPage.tsx` و `DashboardPanels.tsx` | ✅ تاییدشده | `src/App.tsx:8, 10-16` کامپوننت‌های `AuthPortal`, `IframeEmbedModal`, `ProductDetailsPage`, `Gateway`, `ArtGallery`, `DecorGateway`, `BestProducts`, `FloatingChatWidget` را Eager لود می‌کند؛ `ProductDetailsPage.tsx:36` ماژول `singleProductARExporter` (وابسته به `three`) را Eager می‌خواند؛ و `DashboardPanels.tsx:7-8` هم `SellerPanel` و هم `AdminPanel` را با هم وارد باندل می‌کند. |
| نبود `manualChunks` در `vite.config.ts` و وجود اسکریپت Vite WS در پروداکشن | ✅ تاییدشده | `vite.config.ts` فاقد `build.rollupOptions.output.manualChunks` است و `index.html:6-26` اسکریپت سرکوب خطای WebSocket Vite را در نسخه نهایی هم نگه می‌دارد. |

### ۷) سرعت بک‌اند، استارتاپ موازی و دیتابیس
| موضوع در سند | وضعیت | شواهد واقعی در کد فعلی و توضیح فنی |
|---|---|---|
| آبشار متوالی درخواست‌های بوت‌استرپ (Waterfall) در `AuthContext.tsx` | ✅ تاییدشده | در `src/contexts/AuthContext.tsx:1139-1181` پنج درخواست بوت (`session` -> `categories` -> `collections` -> `hero` -> `sellers` -> `products`) پشت‌سرهم و با `await` متوالی اجرا می‌شوند به جای `Promise.all` یا اندپوینت تجمیعی `/api/bootstrap`. |
| نبود `compression` (Gzip) در Express و نداشتن `ETag`/کش برای محصولات | ✅ تاییدشده | `server.ts` میدل‌ور فشرده‌سازی پاسخ ندارد و کاتالوگ عمومی را با `Cache-Control: no-store` می‌فرستد. |
| نداشتن `statement_timeout` در Pool PostgreSQL | ✅ تاییدشده | `backend/localAuthRoutes.ts:49-70` مقادیر `max`, `idleTimeoutMillis`, `connectionTimeoutMillis` را تنظیم کرده اما `statement_timeout` (مثلاً `15000`) ندارد. |
| کاهش اندازه ۶ فایل `decor_room_*.webp` (۶.۵ مگابایت) | ⚠️ جزئی | در `App.tsx` با `lazy()` از صفحه اول جدا شده‌اند اما خود ۶ فایل در `src/assets/images/` هرکدام ~۱.۱ مگابایت هستند و هنگام ورود به بخش دکور آماده دانلود سنگینی دارند. |

---

## بخش ۸: باگ‌ها و ایرادات جدید کشف‌شده (خارج از سند قبلی)

در ممیزی عمیق کل کدهای فعلی، **۱۱ باگ و ناهماهنگی جدی جدید** شناسایی شد که در سند قبلی نیامده بودند:

### 🔴 اولویت بحرانی (`P0`)
1. **دور زدن سهمیه حجمی و تعداد آپلود در Supabase Signed Upload + امکان آپلود بی‌احراز هویت در Preview Mode**
   - **مسیرها:** `server.ts:1167-1208`، `server.ts:1126-1155`، `backend/supabaseStorage.ts`
   - **شرح دقیق:**
     - اندپوینت `POST /api/storage/signed-upload` صرفاً `sculpture_ar_enabled` را برای GLB چک می‌کند اما **هیچ کنترلی** روی `max_image_size_mb`، `upload_limit` و `sculpture_ar_limit` کاربر فروشنده انجام نمی‌دهد.
     - پارامتر `sizeBytes` ارسالی از مرورگر بدون بررسی واقعی پس از آپلود به Supabase پذیرفته می‌شود (کاربر می‌تواند `sizeBytes: 100` بفرستد اما فایل ۵۰ مگابایتی آپلود کند).
     - در حالتی که `!localAuthEnabled` باشد، `resolveSupabaseStorageActor` مقدار `actor: null` برمی‌گرداند و امکان گرفتن Signed URL برای مسیر `gallery` را بدون لاگین باز می‌گذارد.
2. **باگ تعارض `vercel.json` با پیاده‌سازی SSR متاتگ‌ها و کد `404` در Vercel**
   - **مسیر:** `vercel.json:11-17`
   - **شرح دقیق:** خط `16` فایل `vercel.json` (`{ "source": "/(.*)", "destination": "/index.html" }`) تمام درخواست‌های صفحه وب را مستقیماً در لبه CDN Vercel به `index.html` استاتیک می‌فرستد و اصلاً به تابع سرور (`api/index.ts` -> `server.ts`) نمی‌رساند. بنابراین پیاده‌سازی SSR در `server.ts` به تنهایی روی Vercel کار نخواهد کرد مگر اینکه مسیرهای نیازمند SSR/404 به `/api/index.ts` روت شوند یا فایل استاتیک از طریق تابع سرو شود.
3. **باگ پذیرش کورکورانه `glb_file_size_bytes` کلاینت برای آدرس‌های `https://...glb` (Supabase)**
   - **مسیر:** `backend/localCatalog.ts:38-40`
   - **شرح دقیق:** تابع `resolveAuthoritativeGlbSizeBytes` برای مسیر `/media/` اندازه واقعی فایل روی دیسک را می‌خواند، اما برای فایل‌های آپلودشده در Supabase (`https://...`) مستقیماً عدد ارسالی کلاینت (`clientSize`) را بدون استعلام `HEAD` یا چک کردن Content-Length واقعی از Supabase می‌پذیرد. این موضوع دقت محاسبه سهمیه حجمی GLB هنرمند را زیر سوال می‌برد.

### 🟠 اولویت بالا (`P1`)
4. **ناهماهنگی `DATA_DIR` بین `server.ts` و `backend/localCatalog.ts` در محیط Vercel / فاقد `APP_DATA_DIR`**
   - **مسیرها:** `server.ts:84` در برابر `backend/localCatalog.ts:17`
   - **شرح دقیق:** در `server.ts` وقتی `process.env.VERCEL` فعال باشد `DATA_DIR` روی `/tmp/npv-data` تنظیم می‌شود، اما `backend/localCatalog.ts:17` بدون چک کردن `VERCEL` مسیر را `path.join(process.cwd(), '.local-data')` می‌گیرد. در نتیجه هنگام استعلام حجم `/media/*.glb` ممکن است فایل یافت نشود.
5. **سقوط خاموش `localPool` به Mock خالی هنگام خطای اتصال اولیه PostgreSQL**
   - **مسیر:** `backend/localAuthRoutes.ts:72-81`
   - **شرح دقیق:** اگر در ابتدای راه‌اندازی `new pg.Pool(...)` خطا بدهد، در بلوک `catch` یک شیء جعلی برمی‌گرداند که همه کوئری‌ها را `{ rows: [], rowCount: 0 }` نشان می‌دهد؛ این کار باعث می‌شود سیستم به جای گزارش `503 Database Unavailable`، رفتار غلط مثل «کاربر یافت نشد / محصول نیست» نشان دهد.
6. **انتشار عمومی فایل پیوست متنی داخل `public/assets/aistudio/` در خروجی بیلد**
   - **مسیر:** `public/assets/aistudio/Paste_December_02__2026_-_5_54PM_26b92429` (۹۱ کیلوبایت)
   - **شرح دقیق:** هر فایل داخل `public/` مستقیماً در خروجی `dist/` کپی و به‌صورت عمومی روی دامنه سایت در دسترس خواهد بود. پس از اتمام بررسی و تایید شما، بهتر است با تصمیم شما از `public/` خارج یا پاک‌سازی شود.
7. **اندپوینت‌های رهاشده `/api/auth/otp/*` و رجیستری JSON موبایل با وجود حذف UI ورود با موبایل**
   - **مسیرها:** `server.ts:2080-2250`، `src/contexts/AuthContext.tsx:1413, 1453` در برابر `src/components/AuthPortal.tsx`
   - **شرح دقیق:** رابط کاربری ورود با OTP پیامکی از `AuthPortal.tsx` حذف شده و کل جریان به ایمیل منتقل شده، اما اندپوینت‌های `POST /api/auth/otp/request` و `verify` هنوز روی سرور فعال هستند و ریسک سوءاستفاده از درگاه SMS را حفظ کرده‌اند (یا باید در صورت عدم نیاز بسته شوند، یا سقف روزانه/سخت‌سازی کامل رویشان اعمال شود).
8. **ناسازگاری کامل `sitemap.xml` و `/api/admin/seo-overview` با ساختار فعلی مسیرها و هنرمندان**
   - **مسیر:** `server.ts:3536-3611` و `server.ts:3736-3806`
   - **شرح دقیق:**
     - مسیرهای قدیمی/اشتباه `/rug-expo`، `/final-selection-test` و `/:cat` را داخل سایت‌مپ قرار می‌دهد اما مسیرهای واقعی مهم مانند `/dotgallery/artists` و `/dotgallery/studio` در سایت‌مپ نیستند.
     - فروشندگان بدون اثر را برخلاف رفتار صفحه اصلی (`artistDirectory.ts`) وارد `sitemap.xml` می‌کند (صفحات خالی/کم‌محتوا).
9. **خطای پنهان در ۴ کامپوننت AR/3D هنگام حذف اسکریپت CDN `model-viewer` + مدل پیش‌فرض غیرمعتبر SEO AI**
   - **مسیرها:** `ProductDetailsPage.tsx:525`، `RugExpoViewer.tsx:486`، `FinalSelectionTest.tsx:1960`، `AndroidAREngine.tsx` و همچنین `server.ts:77`
   - **شرح دقیق:**
     - اگر CDN `model-viewer` در `index.html:51` را بدون افزودن `import('@google/model-viewer')` به این ۴ کامپوننت حذف کنیم، تگ `<model-viewer>` در آن‌ها کار نخواهد کرد.
     - در `server.ts:77` مدل پیش‌فرض سئو `"gemini-4-hydrogen"` تنظیم شده که در صورت تنظیم نشدن `.env` ممکن است با خطای API مواجه شود و نیاز به نام مدل پایدار و استاندارد Gemini دارد.

### 🟡 اولویت متوسط (`P2`)
10. **وجود چند تگ `<h1>` در صفحات داخلی (`ProductSelectScreen.tsx` و `ArtGallery.tsx`)**
    - **مسیرها:** `src/components/ProductSelectScreen.tsx:435, 510, 522` و `src/components/ArtGallery.tsx:144, 220`
    - **شرح دقیق:** علاوه بر `CategorySelection.tsx`، باید بررسی شود در حالت‌های رندر هم‌زمان هیچ دو `<h1>` هم‌زمانی در DOM رندر نشوند.
11. **خطای تایپ‌اسکریپت و مصرف گسترده `any` (`۳۵۲` مورد در کد)**
    - **مسیرها:** کل `src/`، `backend/` و `server.ts` (`352` مورد `any`)
    - **شرح دقیق:** نبود تایپ دقیق در ریسپانس‌های دیتابیس و API احتمال باگ‌های خاموش در تغییرات بعدی را بالا می‌برد.

---

## برنامه فازبندی اجرایی (گام‌به‌گام)

> پس از تایید شما، هر فاز را به‌صورت مجزا اجرا کرده و پس از تست (`compile`, `lint`, تست واحد و بررسی مرورگر) تیک `[x]` می‌زنیم.

### فاز ۱: امنیت بحرانی، استابیلیتی آپلود و یکپارچگی سفارش/داده (`P0`) — تکمیل‌شده ✅
- [x] **اصلاح باگ‌های Supabase Storage & GLB Verification:** کنترل `max_image_size_mb`، `upload_limit` و `sculpture_ar_limit` (به‌همراه تفکیک کاور مجسمه، لوگوی گالری و ویرایش اثر) در `/api/storage/signed-upload` و `/api/storage/upload`، بستن آپلود بدون احراز هویت در حالت `localAuth`، پروداکشن یا فعال‌بودن Supabase، و اعتبارسنجی هدر glTF v2 + حجم واقعی فایل GLB (`Content-Range`) روی آدرس‌های `https://` Supabase در `backend/localCatalog.ts` و `backend/supabaseStorage.ts`.
- [x] **یکسان‌سازی `DATA_DIR`:** همگام‌سازی مسیر دیتای موقت Vercel (`/tmp/npv-data`) و `APP_DATA_DIR` بین `server.ts` و `backend/localCatalog.ts` از طریق `resolveAppDataDir` در `backend/securityHelpers.ts`.
- [x] **رفع جعل IP و قفل حساب:** حذف اعتماد به هدرهای `cf-connecting-ip` / `cf-ray` در `server.ts` و `backend/localAuthRoutes.ts`، یکسان‌سازی `isOriginAllowed`، و افزودن قفل موقت حساب روی خطای رمز در `/login` (`AccountLockoutTracker`؛ ۵ خطا / ۱۵ دقیقه) همراه با ریست خودکار پس از بازیابی تاییدشده رمز عبور.
- [x] **Rate Limiterهای گمشده و محدودیت JSON:** افزودن Rate Limit روی عملیات نوشتن `/api/local-orders`، `/api/local-coupons` و `/api/storage/*`، کاهش سقف `express.json()` / `urlencoded()` عمومی به `1mb` و محدود کردن `15mb` صرفاً به مسیر `/api/detect-furniture-masks`.
- [x] **حذف `mock` خاموش PostgreSQL و سخت‌سازی `health`:** حذف fallback جعلی `pg.Pool` در `backend/localAuthRoutes.ts`، بازگرداندن HTTP `503` (`status: "degraded"`) در `/api/health` هنگام قطعی دیتابیس در حالت `postgres`، و افزودن `statement_timeout` (`PG_STATEMENT_TIMEOUT_MS`، پیش‌فرض `15000`) در Pool.
- [x] **حذف خطر XSS از SVG:** مسدودسازی `image/svg+xml` و `.svg`/`.svgz` در `fetchImageWithSsrfGuard` (`HTTP 415`).
- [x] **بستن یا سقف‌گذاری سخت‌گیرانه OTP:** افزودن کلید کنترل `PHONE_OTP_ENABLED` (غیرفعال در پیش‌فرض تا زمان نیاز واقعی در UI) به‌همراه سقف روزانه شماره (`OTP_DAILY_PHONE_MAX`) و سقف روزانه کل سیستم (`OTP_DAILY_GLOBAL_MAX`) روی `/api/auth/otp/*` و ثبت در `.env.example`.

### فاز ۲: لاگ‌گیری استاندارد، خطایابی و قابلیت اطمینان (`Observability`) — تکمیل‌شده ✅
- [x] **لاگر ساختاریافته + `requestId`:** ایجاد ماژول `backend/logger.ts`، افزودن `requestId` به تمام درخواست‌ها، ثبت خطای دقیق در بلوک‌های `catch` در `backend/*` و `server.ts` (حذف `catch`های خالی).
- [x] **رفع گلوگاه دیسک و حریم خصوصی لاگ‌ها:** تغییر `appendServerLog` به صف بافری غیرسنکرون (یا ذخیره مستقیم در جدول `server_logs` با حذف ذخیره‌سازی متن خام IP و کنترل چرخش).
- [x] **هندلینگ خطای مرکزی و `ErrorBoundary`:** افزودن Error Middleware چهارآرگومانی Express + هندلرهای `unhandledRejection` / `uncaughtException`، افزودن کامپوننت `ErrorBoundary` به `src/App.tsx` و اندپوینت `POST /api/client-errors` (با نرخ‌محدودیت).
- [x] **رفع دقیق خطای `23505` در `backend/localOrders.ts`:** تفکیک `err.constraint` بین تکرار کد تخفیف (`coupon_redemptions`)، شماره فاکتور و کلید Idempotency؛ فارسی‌سازی خطای `409` قیمت محصول.
- [x] **بهبود چرخش لاگ Docker و پیش‌نیازهای `npm`:** افزودن `logging` rotation در `compose.postgres.yml` و انتقال ابزارهای dev/types به `devDependencies` + ایجاد `package-lock.json` هماهنگ.

### فاز ۳: تکمیل منطق سفارش، نشانی، پرداخت و قوانین حقوقی — تکمیل‌شده ✅
- [x] **الزام ورود کاربر پیش از ثبت سفارش واقعی:** هدایت کاربر مهمان به ورود هنگام کلیک روی «ثبت سفارش» در `CartPage.tsx` و الزام `user` معتبر در `POST /api/local-orders`.
- [x] **اعتبارسنجی دقیق نشانی و افزودن نقشه (Leaflet/Neshan/OSM):** اجباری کردن کد پستی ۱۰ رقمی، اعتبارسنجی موبایل ایران و طول نشانی در بک‌اند و فرانت‌اند، و افزودن فیلدهای `latitude` / `longitude` به `public.user_addresses` و فرم آدرس.
- [x] **ساخت‌یافته‌سازی شماره پیگیری کارت‌به‌کارت و State Machine سفارش:** الزامی و یکتاکردن `receiptNumber` در `card_to_card`، تعریف نقشه انتقال وضعیت‌های مجاز سفارش، و آزادسازی رکورد `coupon_redemptions` هنگام لغو/تایید مرجوعی.
- [x] **ایمیل/پیامک تایید و تغییر وضعیت سفارش + صفحات حقوقی مستقل:** ارسال اعلان تایید و تغییر وضعیت از `localOrders.ts`، افزودن صفحات مستقل و قابل ایندکس `/terms`، `/privacy` و `/return-policy` در `App.tsx` و فوتر.

### فاز ۴: سرعت فرانت‌اند، کش مدیا و کارایی سرور (`Performance`) — تکمیل‌شده ✅
- [x] **حل مشکل دو نسخه `model-viewer` / `Three.js`:** حذف تگ `<script>` CDN از `index.html:51` و افزودن بارگذاری پویای `import('@google/model-viewer')` به `ProductDetailsPage`, `RugExpoViewer`, `FinalSelectionTest` و `AndroidAREngine`.
- [x] **تقسیم باندل (Code Splitting) و اصلاح لود اولیه:** افزودن `lazy()` به صفحات/مدال‌های اصلی در `App.tsx`، جداسازی `SellerPanel` و `AdminPanel` در `DashboardPanels.tsx`، لود پویای `singleProductARExporter` در `ProductDetailsPage` (به‌همراه جداسازی `triggerAppleQuickLook` در `quickLook.ts`)، تنظیم `manualChunks` در `vite.config.ts` و حذف اسکریپت Vite WS از خروجی پروداکشن.
- [x] **رفع آبشار استارتاپ و فونت‌های بلاک‌کننده:** پیاده‌سازی `/api/bootstrap` و لود موازی در `AuthContext.tsx`، بومی‌سازی و لوکال‌سازی فونت‌ها با `@fontsource` (حذف Google Fonts از `index.css`) و کاهش حجم ۶ تصویر `decor_room_*.webp` از ۶.۵ مگابایت به ۶۱۷ کیلوبایت.
- [x] **سرویس بهینه تصاویر، کش و بهینه‌سازی بک‌اند:** کش `immutable` یک‌ساله برای `/assets` و `/media`، بهینه‌سازی/تبدیل WebP در کلاینت (`imageCompressor.ts`) و سرور (`backend/imageOptimizer.ts` برای Supabase و لوکال/پیش‌نمایش)، حذف کوئری پیش از Auth در میدل‌ور `/api/chat`، افزودن `compression` و `ETag`/`304` روی `/api/local-catalog/products`، و تنظیم `Caddyfile` (`encode zstd gzip`, HSTS, ریدایرکت `www`).

### فاز ۵: سئو فنی، SSR، اسکیما و پنل سئو ادمین (`SEO & Growth`) — تکمیل‌شده ✅
- [x] **مسیریابی SSR متاتگ‌ها و رفع Soft 404 (سازگار با Vercel + VPS):** تزریق `<title>`، `<meta>` و JSON-LD سمت سرور در `server.ts` و برگرداندن HTTP `404` واقعی برای محصول/فروشگاه/مقاله ناموجود، همراه با به‌روزرسانی `vercel.json` تا صفحات غیرفایلی از طریق تابع SSR عبور کنند.
- [x] **پاک‌سازی اسکیما و متاهای فرانت‌اند:** حذف نظرات و قیمت جعلی `0` از `src/utils/seo.ts`، تولید/انتخاب تصویر PNG/JPG واقعی (`1200×630`) به جای `/favicon.svg` در `og:image`/`logo`، حذف `<meta name="keywords">`، اصلاح `canonical` (حذف `?lang=`/`?sort=`) و یکتاسازی `<h1>` در `CategorySelection`, `ProductSelectScreen`, `ArtGallery`.
- [x] **اصلاح کامل `/sitemap.xml` و `robots.txt`:** حذف URLهای قدیمی/تکراری (`/rug-expo`, `/:cat`)، حذف فروشندگان بدون اثر، افزودن `/dotgallery/artists` و `/dotgallery/studio` و `<image:image>`، حذف محدودیت ۵۰۰ محصول، بستن `/cart` و `/dashboard` در `robots.txt`.
- [x] **ذخیره پایدار متاهای AI و عیب‌یابی در پنل ادمین:** ایجاد جدول `seo_overrides` برای ذخیره خروجی `seo-optimize-meta`، اتصال واقعی یا شفاف‌سازی `autoScheduleDaily` در `SEOInspectorModal.tsx`، اصلاح مدل پیش‌فرض `GEMINI_SEO_MODEL` و افزودن پشتیبانی `GEMINI_BASE_URL` و ابزار تست پورت.
- [x] **بهداشت نهایی مخزن و حذف هدرهای امنیتی:** افزودن هدرهای `CSP` در `server.ts` و حذف فایل موقت پیوست `public/assets/aistudio/*` با تایید شما.
