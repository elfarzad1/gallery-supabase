# نقشه راه اولویت‌بندی‌شده امنیت، زیرساخت OTP و مهاجرت به سرور جدید (NPV)

این سند نقشه راه فنی برای **برطرف‌سازی حفره‌های امنیتی و بهینه‌سازی بارگذاری اولیه**، **راه‌اندازی ورود با شماره موبایل و کد یک‌بارمصرف (Mobile OTP)** و **مهاجرت ایمن به سرور و دیتابیس جدید (Supabase / PostgreSQL مستقل)** است. ترتیب فازها از **مخرب‌ترین ریسک‌ها** به سمت تکمیل زیرساخت و مهاجرت چیده شده است.

---

## بخش اول: ماتریس اولویت‌بندی ریسک‌های فعلی (از مخرب‌ترین به پایین‌ترین)

| اولویت | شدت ریسک | مشکل کشف‌شده در کد فعلی | فایل‌های درگیر | پیامد در صورت عدم اصلاح |
| :---: | :---: | :--- | :--- | :--- |
| **۱** | 🔴 بحرانی | سیاست‌های باز RLS (`using (true) with check (true)`) روی تمام جداول Supabase | `supabase_schema.sql` | دسترسی کامل عمومی به ایمیل/تلفن تمام کاربران، سفارش‌ها، پیام‌ها و امکان ارتقای نقش کاربر عادی به `admin` |
| **۲** | 🔴 بحرانی | واکشی تمام دیتابیس در صفحه اول (`/`) پیش از لاگین (`users.select('*')`, `interactions`, `contact_messages`, `product_reviews`, `products`) | `src/main.tsx`, `AuthContext.tsx`, `ContactMessagesContext.tsx`, `ReviewsContext.tsx` | لو رفتن اطلاعات شخصی مشتریان و فروشندگان در تب Network صفحه اول + افت شدید سرعت لود اولیه + Polling بی‌مورد هر ۸ ثانیه |
| **۳** | 🔴 بحرانی | نبود احراز هویت (JWT/Role Check) روی Routeهای حساس `server.ts` به جز بکاپ | `server.ts`, `ContactMessagesContext.tsx`, `ReviewsContext.tsx`, `AdminPanel.tsx` | امکان خواندن همه چت‌ها و لاگ‌ها، ارسال پاسخ و پیام همگانی جعلی با نام ادمین، مسدودسازی کاربران و مصرف سهمیه `GEMINI_API_KEY` توسط افراد ناشناس |
| **۴** | 🟠 بالا | آسیب‌پذیری SSRF در `/api/proxy-image`، CORS باز (`*`)، نبود Rate Limit و Security Headers | `server.ts` | امکان اسکن شبکه داخلی سرور (`127.0.0.1` / `169.254.169.254`)، سوءاستفاده از پراکسی تصویر و حملات Spam/Brute-force |
| **۵** | 🟠 بالا | زیرساخت ورود فقط با ایمیل/رمز عبور و نبود ورود امن موبایل (OTP) + استفاده از `window.open` | `AuthPortal.tsx`, `AuthContext.tsx`, `server.ts` | نبود احراز هویت سریع و بومی با شماره موبایل همراه با ریسک SMS Bombing در صورت پیاده‌سازی بدون Rate Limit |
| **۶** | 🟡 بالا/متوسط | ذخیره متن ساده (Plaintext) داده‌های حساس در `localStorage` و فایل‌های JSON دیسک سرور + عدم پاکسازی کش در `signOut` | `AuthContext.tsx`, `CartPage.tsx`, `ContactMessagesContext.tsx`, `ReviewsContext.tsx`, `server.ts`, `src/lib/supabase.ts` | لو رفتن اطلاعات سفارش/آدرس/تلفن/چت در مرورگر سیستم‌های مشترک یا با دسترسی به دیسک سرور |

---

## بخش دوم: فازهای اجرایی اصلاح و توسعه (به ترتیب اولویت)

---

### فاز A: بستن حفره‌های حیاتی دیتابیس (RLS) و حذف لود کامل دیتا در صفحه اول (اولویت ۱ — فوری)

هدف این فاز **قطع فوری نشت اطلاعات از دیتابیس** و **کاهش چشمگیر حجم داده در بارگذاری صفحه اول (`/`)** است.

#### A.1. سخت‌سازی Row Level Security در Supabase (`migrations/phase7_security_hardening_rls.sql`)
* جایگزینی کامل سیاست‌های `using (true)` با قوانین دقیق مبتنی بر نقش و مالکیت:
  1. **توابع کمکی امن دیتابیس (`SECURITY DEFINER`):**
     * `public.is_admin()`: بررسی `role = 'admin'` و `is_suspended = false` برای `auth.uid()::text`.
     * `public.is_active_seller()`: بررسی `role = 'seller'` و `is_suspended = false`.
  2. **ایجاد View عمومی امن `public.public_store_profiles`:**
     * ارائه صرفاً فیلدهای عمومی غرفه‌های فعال (`uid`, `display_name`, `display_name_en`, `company_logo`, `company_slogan`, `company_description`, `allow_direct_chat`, `location`) برای صفحات پاساژ و فروشگاه‌ها — **بدون افشای `email`, `phone_number`, `ban_reason`, `favorites`, `upload_limit`, `max_collections` و بدون افشای رکورد مشتریان/ادمین‌ها**.
  3. **محافظت از جدول `users`:**
     * خواندن (`SELECT`): فقط خود کاربر (`uid = auth.uid()::text`) یا `is_admin()`.
     * ویرایش (`UPDATE`): کاربر عادی فقط اجازه تغییر فیلدهای پروفایل شخصی/غرفه (مثل `display_name`, `favorites`, `company_*`) را دارد و با Trigger دیتابیس (`prevent_role_self_escalation`) تغییر `role`, `is_suspended`, `upload_limit`, `max_collections`, `ban_reason` توسط غیرادمین در سطح PostgreSQL مسدود می‌شود.
  4. **قوانین سایر جداول:**
     * `products`: عموم فقط محصولات `approved = true` و متعلق به غرفه غیرمعلق را می‌بینند؛ فروشنده محصولات خودش و ادمین همه موارد را می‌بیند/مدیریت می‌کند.
     * `orders` و `order_items`: خواندن و ثبت فقط توسط مالک (`user_id = auth.uid()::text`) یا `is_admin()` (و مشاهده اقلام مربوط به فروشنده).
     * `contact_messages`: درج با احراز هویت (یا Rate-limited سرور) و خواندن/ویرایش/حذف **فقط برای ادمین** (یا رکوردهای خود کاربر).
     * `chat_messages`, `chat_settings`, `server_logs`: محدودیت کامل خواندن و نوشتن (انتقال مدیریت آن‌ها به سرور امن در فاز B).
     * `categories`, `store_collections`, `hero_slides`, `magazine_articles`: خواندن عمومی؛ درج/ویرایش/حذف فقط با دسترسی ادمین (یا فروشنده برای کالکشن‌های خودش).
     * `storage.objects`: خواندن عمومی باکت `products`؛ آپلود/حذف فقط برای کاربران احراز هویت‌شده (فروشنده/ادمین) و نه کاربران ناشناس.

#### A.2. بازطراحی بارگذاری اولیه صفحه اول (Lazy / Scoped Data Fetching)
* **حذف بارگذاری کورکورانه از `src/main.tsx` و `AuthContext.tsx`:**
  * در بارگذاری اولیه (`/`):
    * **حذف کامل `supabase.from('users').select('*')`:** به‌جای دریافت کل کاربران، فقط از `public_store_profiles` (یا کوئری محدودشده فروشندگان بدون فیلدهای PII) استفاده شود. لیست کامل کاربران (`fetchUsers`) **فقط** در لحظه باز کردن پنل مدیریت توسط ادمین واکشی شود.
    * **حذف واکشی اولیه `interactions`:** جدول `interactions` در صفحه اول لود نشود؛ فقط زمانی که کاربر لاگین کرد (برای پیشنهادها) یا ادمین تب آنالیتیکس را باز کرد واکشی شود.
    * **فیلتر در کوئری محصولات:** برای بازدیدکننده عادی، کوئری `products` مستقیماً با `.eq('approved', true)` و انتخاب ستون‌های لازم اجرا شود (نه دریافت همه محصولات تاییدنشده و فیلتر در کلاینت).
* **واکشی درخواستی در `ContactMessagesContext.tsx` و `ReviewsContext.tsx`:**
  * **توقف واکشی `contact_messages` در صفحه اول:** این پیام‌ها فقط وقتی `user?.role === 'admin'` است و تب پیام‌ها/داشبورد ادمین باز شده لود شوند.
  * **توقف واکشی کل `product_reviews` در صفحه اول:** دریافت نظرات به‌صورت On-Demand صرفاً برای `productId` صفحه‌ای که کاربر باز کرده (بدون دریافت `user_email` برای عموم)، یا دریافت کامل فقط در پنل مدیریت نظرات ادمین/فروشنده.
  * **توقف Polling چت در حالت بسته:** تایمر ۸ ثانیه‌ای چت (`setInterval`) فقط زمانی فعال باشد که ویجت چت باز شده یا مدیر/فروشنده در تب چت داشبورد باشد.
  * **حذف فراخوانی خودکار `syncChatPoliciesToServer` از کلاینت مهمان:** همگام‌سازی سیاست چت فقط پس از عملیات ادمین در سرور و با توکن ادمین انجام شود.

---

### فاز B: قفل‌گذاری Endpointهای `server.ts` و سخت‌سازی شبکه (اولویت ۲ — بحرانی)

هدف این فاز **ایمن‌سازی ۱۰۰٪ APIهای Express** است به‌طوری که سرور به کلیدهای مرورگر یا پارامترهای جعلی کلاینت اعتماد نکند (و این امنیت در مهاجرت به PostgreSQL غیر از Supabase نیز مستقل و پابرجا بماند).

#### B.1. میدل‌ورهای یکپارچه احراز هویت و نقش در `server.ts`
* استخراج الگوی بررسی JWT که در فاز ۶ ساخته شد به میدل‌ورهای عمومی:
  * `requireAuth`: اعتبارسنجی `Authorization: Bearer <access_token>`، بررسی وجود پروفایل و نبود تعلیق (`!is_suspended`)، تزریق `req.authUser`.
  * `requireAdmin`: اطمینان از `req.authUser.role === 'admin'`.
  * `requireSellerOrAdmin`: اطمینان از `role === 'seller' || role === 'admin'`.
* **قفل‌گذاری Routeهای باز فعلی:**
  * `GET /api/chat/admin/conversations`، `POST /api/chat/admin/reply`، `POST /api/chat/admin/broadcast`، `POST /api/chat/settings`، `POST /api/chat/sync-policies` ← **`requireAdmin`**
  * `GET /api/chat/seller/conversations` و `POST /api/chat/seller/reply` ← **`requireSellerOrAdmin`** (استخراج و تطبیق اجباری `sellerId` از `req.authUser.uid` به‌جای اعتماد به `req.body.sellerId`)
  * `GET /api/chat/messages` و `POST /api/chat/messages` و `POST /api/chat/mark-read` ← اعتبارسنجی مالکیت `threadId` و تطبیق `viewerRole` با توکن واقعی (جلوگیری از ارسال `?viewerRole=admin` جعلی!)
  * `GET /api/logs` و `DELETE /api/logs` ← **`requireAdmin`** (و محدودسازی `POST /api/logs` به ثبت رویدادهای معتبر با Rate Limit یا تزریق `actorId` از توکن)
  * `POST /api/articles`، `DELETE /api/articles/:id`، `POST /api/generate-seo-article`، `POST /api/seo-audit`، `POST /api/moderate-reviews` ← **`requireAdmin`**
* **به‌روزرسانی فرانت‌اند برای ارسال هدر `Authorization: Bearer <token>`** در تمام درخواست‌های بالا (`ContactMessagesContext`, `ReviewsContext`, `AdminPanel`, `serverLogger`).

#### B.2. بستن SSRF، CORS باز، Rate Limiting و هدرهای امنیتی
1. **رفع SSRF در `GET /api/proxy-image`:**
   * بررسی DNS و بلاک کردن قطعی آدرس‌های لوکال و خصوصی (`localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`).
   * تایید `Content-Type` خروجی (`image/*`)، غیرفعال کردن Redirectهای خطرناک و اعمال سقف حجم (مثلاً ۱۰ مگابایت).
2. **CORS کنترل‌شده:**
   * جایگزینی `Access-Control-Allow-Origin: *` با لیست دامنه‌های مجاز (`ALLOWED_ORIGINS` در `.env` + Origin خود اپلیکیشن).
3. **هدرهای امنیتی HTTP:**
   * تنظیم `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, و `X-Frame-Options` / `CSP` متناسب با محیط پیش‌نمایش و دامنه تولید.
4. **Rate Limiter سمت سرور:**
   * محدودسازی نرخ درخواست (Sliding Window در حافظه/سرور) برای مسیرهای `/api/auth/otp/*`، `/api/chat/messages`، `/api/logs`، `/api/proxy-image` و روت‌های Gemini AI.

---

### فاز C: پیاده‌سازی ورود با موبایل و کد یک‌بارمصرف (Mobile OTP Login) + امنیت کامل آن (اولویت ۳ — بالا)

هدف این فاز افزودن روش ورود و ثبت‌نام سریع با **شماره موبایل + کد تایید پیامکی (OTP)** به `AuthPortal.tsx` و تکمیل زیرساخت دیتابیس و سرور آن به‌گونه‌ای است که هیچ شکاف امنیتی (مثل SMS Bombing، حدس کد یا جعل شماره) ایجاد نشود.

#### C.1. تغییرات دیتابیس (`migrations/phase8_mobile_otp_auth.sql`)
* **نرمال‌سازی و یکتایی شماره موبایل در `public.users`:**
  * اضافه کردن ستون `phone_verified boolean not null default false` و `phone_verified_at bigint`.
  * ایجاد ایندکس یکتا روی شماره موبایل‌های ثبت‌شده (`create unique index if not exists idx_users_phone_number_unique on public.users(phone_number) where phone_number is not null and phone_number <> ''`).
* **جدول `public.otp_challenges` (دسترسی کاملاً بسته — فقط قابل دسترس برای `service_role` در سرور):**
  * ستون‌ها: `id`, `phone_e164` (مثل `+98912...`), `code_hash` (SHA-256 با Salt)، `attempts` (شمارنده خطا)، `max_attempts` (`5`), `expires_at`, `consumed_at`, `request_ip`, `created_at`.
  * فعال‌سازی RLS با قفل کامل (هیچ سیاستی برای `anon` یا `authenticated` تعریف نشود تا فقط بک‌اند `server.ts` به آن دسترسی داشته باشد).

#### C.2. معماری سرور OTP (`server.ts` + `.env.example`)
پشتیبانی از دو حالت استاندارد قابل انتخاب از طریق متغیر `OTP_PROVIDER` در `.env`:
1. **حالت استاندارد پنل پیامکی ایران (`custom-sms` — کاوه‌نگار، SMS.ir، ملی‌پیامک و... از طریق API سمت سرور):**
   * **`POST /api/auth/otp/request`:**
     * نرمال‌سازی و اعتبارسنجی دقیق شماره موبایل (`09xxxxxxxxx` ← `+989xxxxxxxxx`).
     * بررسی Cooldown ۶۰ ثانیه‌ای برای همان شماره + Rate Limit بر اساس IP (حداکثر ۵ پیامک در ۱۵ دقیقه).
     * تولید کد ۶ رقمی تصادفی با `crypto.randomInt(100000, 1000000)`.
     * ذخیره **فقط هش کد (`SHA-256 + Server Salt`)** با زمان انقضای ۱۲۰ ثانیه (هرگز کد OTP در لاگ سرور چاپ یا ذخیره نمی‌شود).
     * ارسال پیامک از طریق کلید سمت سرور (`SMS_API_KEY`, `SMS_SENDER_OR_TEMPLATE`). در حالت توسعه/تست لوکال (بدون کلید SMS واقعی)، رفتار امن `OTP_DEV_MODE` با هشدار مشخص کنترل می‌شود و در محیط Production هرگز کد در پاسخ HTTP برگردانده نمی‌شود.
   * **`POST /api/auth/otp/verify`:**
     * بررسی انقضا، تعداد تلاش‌های ناموفق (با ۵ بار خطا کد باطل و قفل موقت اعمال می‌شود) و مقایسه زمان‌ثابت (`crypto.timingSafeEqual`) روی هش کد.
     * کنترل وضعیت کاربر در `public.users`: اگر کاربر با این شماره موجود بود و `is_suspended = true` داشت، ورود با پیام دلیل مسدودیت رد می‌شود؛ در غیر این صورت حساب Auth ایجاد/بازیابی شده و نشست معتبر (Session/Magic-Token یا JWT) به کلاینت تحویل داده می‌شود تا `supabase.auth.verifyOtp` / `setSession` تکمیل شود.
2. **حالت ابری (`supabase-phone`):**
   * استفاده مستقیم از `supabase.auth.signInWithOtp({ phone })` و `supabase.auth.verifyOtp({ phone, token, type: 'sms' })` با حفظ همان کنترل Rate Limit و همگام‌سازی `phone_number` و `phone_verified` در `public.users`.

#### C.3. رابط کاربری ورود با OTP (`AuthPortal.tsx` و `AuthContext.tsx`)
* افزودن سوییچ تمیز در مودال ورود (`AuthPortal.tsx`):
  * **ورود با موبایل (کد تایید OTP)** | **ورود با ایمیل و رمز عبور**
* مراحل روان ورود موبایلی:
  1. ورود شماره موبایل (با اعتبارسنجی پیش‌شماره و اعداد فارسی/انگلیسی).
  2. دریافت کد ۶ رقمی + تایمر معکوس ارسال مجدد (`01:59`) + دکمه ویرایش شماره.
  3. در صورت ثبت‌نام کاربر جدید با موبایل: دریافت اختیاری/الزامی نام نمایشی و ایجاد پروفایل با نقش امن پیش‌فرض `visitor` (بدون امکان انتخاب نقش `admin`).
* **تطبیق امنیتی احراز هویت:**
  * همگام‌سازی خودکار `phoneNumber` کاربر در فرم تسویه `CartPage.tsx`.
  * ثبت رویدادهای امن `OTP_REQUESTED`, `OTP_VERIFIED`, `OTP_FAILED_ATTEMPT`, `OTP_RATE_LIMITED` در لاگ‌های سرور (بدون ذخیره کد ۶ رقمی یا رمز).

---

### فاز D: رمزنگاری داده‌های حساس در سرور و کلاینت و پاکسازی `localStorage` (اولویت ۴ — بالا)

هدف این فاز **رفع مشکل ذخیره داده‌ها به شکل متن ساده (Plaintext)** روی دیسک سرور و مرورگر کاربر است.

#### D.1. رمزنگاری فایل‌های حساس سمت سرور (`AES-256-GCM`)
* ساخت ماژول کمکی در `server.ts` با `node:crypto`:
  * کلید رمزنگاری از `APP_DATA_ENCRYPTION_KEY` در `.env` سرور خوانده می‌شود (در `.env.example` مستند می‌شود).
  * رمزنگاری تمام محتوای `chat-db.json`، `chat-settings.json` و `server-logs.json` هنگام نوشتن روی دیسک و رمزگشایی هنگام خواندن (با پشتیبانی خودکار از تبدیل فایل‌های قدیمی Plaintext در اولین اجرا).

#### D.2. رمزنگاری و پاکسازی `localStorage` سمت کلاینت (`src/utils/secureStorage.ts`)
* **توقف ذخیره داده‌های PII حساس در `localStorage` هنگام اتصال واقعی (Live Supabase):**
  * حذف ذخیره `npv_contact_messages`، کل `npv_product_reviews` (به‌خصوص `userEmail`)، تاریخچه سفارش‌های سایر نشست‌ها (`npv_orders`) و رشته‌های چت در حالت Live.
* **کدگذاری `AES-GCM` (`Web Crypto API`) برای داده‌های موقت ضروری سمت کلاینت** (مثل سبد خرید مهمان یا کش موقت حالت دمو/جلسه چت مهمان با کلید غیرثابت مبتنی بر نشست).
* **پاکسازی کامل در `signOut()`:** پاک کردن قطعی تمام کلیدهای `npv_*` حساس (`npv_orders`, `npv_contact_messages`, `npv_chat_thread_*`, `npv_broadcast_messages`, `npv_product_reviews`, `npv_demo_user`, `npv_demo_users_list`) هنگام خروج کاربر.
* **تمیزسازی `src/lib/supabase.ts`:** خواندن کلیدها از متغیرهای محیطی `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` (و حذف کامل کلیدهای پیش‌فرض هاردکدشده پس از تنظیم `.env` در محیط اجرا، طبق تایید شما).

---

### فاز E: نقشه راه کامل مهاجرت به سرور و دیتابیس جدید (پس از تکمیل فازهای A تا D)

پس از اجرای فازهای A تا D، پروژه هم از نظر دیتابیس، هم API سرور و هم کد فرانت‌اند آماده انتقال تمیز و بدون ریسک به سرور جدید است. دو سناریوی مهاجرت در ادامه آمده است:

#### پیش‌نیاز اجباری پیش از مهاجرت:
1. تکمیل و تست کامل فازهای **A تا D** روی پروژه فعلی.
2. ورود به پنل ادمین ← تب «نگهداری پایگاه‌داده» ← گرفتن **بکاپ کامل ZIP (`npv-full-backup-YYYY-MM-DD.zip`)** شامل ۱۷ جدول دیتابیس + تمام فایل‌های باینری Supabase Storage.
3. ذخیره ایمن نسخه `.env` فعلی (شامل کلیدهای سرویس، رمزنگاری، Gemini و پنل پیامک).

---

#### سناریو ۱: مهاجرت به Supabase جدید یا Self-Hosted Supabase (توصیه‌شده — سریع‌ترین و با کمترین تغییر)
در این حالت تمام قوانین RLS (فاز A)، باکت‌های Storage و سیستم Auth/OTP عیناً روی مقصد اجرا می‌شوند:
1. **ساخت دیتابیس و اسکیما در مقصد:**
   * اجرای فایل یکپارچه `migrations/000_complete_schema_all_in_one.sql` در SQL Editor پروژه جدید (شامل تمام ۱۸ جدول، Viewها، Triggerها، سیاست‌های امنیتی RLS، زیرساخت OTP و باکت Storage در یک فایل؛ بدون نیاز به اجرای تک‌تک فایل‌های قبلی).
   * اطمینان از فعال بودن باکت `products` با دسترسی Public Read و محدودیت نوشتن.
2. **تنظیم متغیرهای محیطی سرور جدید (`.env`):**
   * `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` (مقصد جدید)
   * `SUPABASE_SERVICE_ROLE_KEY` (کلید سرویس مقصد جدید — صرفاً روی سرور)
   * `APP_DATA_ENCRYPTION_KEY` (کلید ۳۲ بایتی رمزنگاری دیسک سرور)
   * `GEMINI_API_KEY`، `ALLOWED_ORIGINS`، و تنظیمات پیامک `OTP_PROVIDER` / `SMS_API_KEY`.
3. **بازگردانی داده‌ها و تصاویر (Restore):**
   * ساخت یک حساب ادمین اولیه در مقصد و تنظیم `role = 'admin'` در جدول `public.users`.
   * ورود به پنل مدیریت سایت جدید ← تب «نگهداری پایگاه‌داده» ← آپلود فایل ZIP بکاپ و تایید دو مرحله‌ای بازیابی.
   * فایل‌های رسانه مجدداً روی Storage جدید آپلود شده و تمام URLهای محصولات و پروفایل‌ها **به‌صورت خودکار به دامنه جدید بازنویسی می‌شوند**.
4. **تنظیمات نهایی Auth و دامنه:**
   * ثبت دامنه جدید در بخش **Authentication → URL Configuration (Site URL & Redirect URLs)** و تنظیمات Google OAuth / Phone Provider.

---

#### سناریو ۲: مهاجرت به PostgreSQL خام و سرور اختصاصی (VPS / Node.js — بدون وابستگی به Supabase Cloud)
اگر بخواهید به‌طور کامل از Supabase جدا شوید و روی سرور اختصاصی (Ubuntu/Docker + PostgreSQL + Nginx) مستقر شوید:
1. **انتقال دیتابیس PostgreSQL:**
   * استفاده از جدول‌بندی استاندارد `supabase_schema.sql` (به‌جز اسکیمای `auth.users` اختصاصی Supabase) یا ایجاد جدول `auth_credentials` اختصاصی برای ذخیره هش رمز عبور (`scrypt`/`argon2id`) و شماره موبایل تاییدشده.
   * وارد کردن داده‌های JSON داخل فایل بکاپ ZIP (پوشه `data/*.json`) یا `pg_dump` به PostgreSQL مقصد.
2. **انتقال فایل‌های رسانه (Storage):**
   * انتقال پوشه `storage/products/*` داخل فایل ZIP بکاپ به یک سرویس **MinIO / S3-compatible** یا پوشه امن روی سرور (`Nginx Static / CDN`) و بازنویسی آدرس تصاویر در جدول `products` و `users`.
3. **لایه احراز هویت و دسترسی مستقل در `server.ts`:**
   * به‌جای وابستگی به `auth.uid()` در RLS، تمام میدل‌ورهای امنیتی **فاز B** (`requireAuth`, `requireAdmin`, `requireSellerOrAdmin`) و سرویس **OTP اختصاصی (فاز C)** از قبل روی Express پیاده‌سازی شده‌اند؛ در این مرحله کافی است توکن‌های JWT با کلید خصوصی خود سرور (`JWT_SECRET`) صادر و بررسی شوند و فرانت‌اند به‌جای درخواست مستقیم به `supabase.from(...)` از Routeهای امن `/api/*` استفاده کند.

---

#### چک‌لیست تست و راستی‌آزمایی پس از اجرا و مهاجرت (Verification Checklist)
* [ ] در صفحه اول (`/`) در حالت مهمان (Network Tab)، هیچ درخواست کامل به `users`، `interactions`، `contact_messages` یا کل `product_reviews` ارسال نشود و هیچ ایمیل/شماره تلفنی در پاسخ‌ها دیده نشود.
* [ ] تلاش مستقیم با `anon key` برای خواندن `orders`، `contact_messages`، `users` دیگران یا تغییر `role` به `admin` با خطای دسترسی (`401`/`403` / RLS Policy Violation) رد شود.
* [ ] درخواست به `/api/chat/admin/*`، `/api/logs`، `/api/admin/backup/*` و `/api/articles` (POST/DELETE) بدون توکن معتبر ادمین رد (`401`/`403`) شود.
* [ ] درخواست SSRF به `/api/proxy-image?url=http://127.0.0.1:3000` یا `169.254.169.254` مسدود (`400`/`403`) شود.
* [ ] ورود با شماره موبایل و کد OTP شش‌رقمی، شمارنده انقضا، محدودیت ۵ تلاش اشتباه و Cooldown ارسال مجدد پیامک به‌درستی کار کند و حساب‌های مسدودشده (`isSuspended`) با OTP هم اجازه ورود نداشته باشند.
* [ ] در `localStorage` هیچ داده حساسی به‌صورت متن ساده ذخیره نشود و پس از خروج (`signOut`) تمام کش‌های نشست پاک شوند.
* [x] **بررسی و پیاده‌سازی نهایی OTP ایمیل (Email OTP):** گزینه ورود با کد یک‌بارمصرف ایمیل در `AuthPortal.tsx` (در کنار ورود با ایمیل/رمز عبور و ورود با موبایل OTP) با Rate Limit، هش HMAC-SHA256، انقضای ۱۲۰ ثانیه‌ای و قفل ۵ تلاش اشتباه پیاده‌سازی شد.
* [x] **ابزار بررسی زنده آمادگی مهاجرت و امنیت (`/api/admin/security-readiness`):** در پنل مدیریت (تب نگهداری پایگاه‌داده) اضافه شد تا پیش از انتقال به سرور جدید، وضعیت اسکریپت‌های SQL و متغیرهای `.env` به‌صورت خودکار بررسی شود.
* [x] دستورهای `npm run build` و `npm run lint` بدون خطا اجرا شوند.

---

## خلاصه وضعیت فازهای نقشه راه جدید

| فاز | عنوان | اولویت | وضعیت |
| :---: | :--- | :---: | :---: |
| **فاز A** | بستن RLSهای باز در Supabase + حذف واکشی همه‌دیتا از صفحه اول (Lazy Loading) | 🔴 فوری (۱) | ✅ کد پیاده‌سازی شد (اجرای `migrations/phase7_security_hardening_rls.sql` در Supabase الزامی) |
| **فاز B** | احراز هویت JWT روی تمام Endpointهای `server.ts` + رفع SSRF، CORS و Rate Limit | 🔴 فوری (۲) | ✅ تکمیل‌شده (قفل‌گذاری APIها + SSRF + CORS + Rate Limit + توکن کلاینت) |
| **فاز C** | ورود با شماره موبایل و OTP (رابط کاربری + سرور/دیتابیس امن + ضد SMS Bombing) | 🟠 بالا (۳) | ✅ تکمیل‌شده (فرانت‌اند + اندپوینت‌های سرور + مایگریشن `phase8_mobile_otp_auth.sql` با حفظ ورود ایمیل) |
| **فاز D** | رمزنگاری AES-256-GCM فایل‌های سرور و کش مرورگر + پاکسازی خروج و کلیدهای Fallback | 🟡 بالا/متوسط (۴) | ✅ تکمیل‌شده (رمزنگاری دیسک سرور، `secureStorage` مبتنی بر AES-GCM، توقف کش PII در حالت Live و پاکسازی کامل `signOut`) |
| **فاز E** | اجرای مهاجرت نهایی به سرور جدید (Supabase جدید یا PostgreSQL مستقل)، بررسی Email OTP و تست امنیتی | 🟢 پایانی (۵) | ✅ پیاده‌سازی کدها تکمیل شد (Email OTP + ابزار بررسی آمادگی مهاجرت و بکاپ کامل ZIP؛ آماده انتقال به سرور مقصد) |
