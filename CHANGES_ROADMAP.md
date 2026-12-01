# نقشه راه، تحلیل فنی و بازنویسی تغییرات درخواستی پروژه NPV

این سند شامل **نقد و تحلیل مهندسی** درباره ۲۱ تغییر درخواستی، **ملاحظات دیتابیس (Supabase)** و **بازنویسی ساختاریافته تغییرات به ترتیب اولویت اجرایی** بر اساس ساختار فعلی کدنویسی پروژه است.

---

## بخش اول: تحلیل مهندسی، هشدارهای فنی و پیشنهادهای بهبود

پیش از اجرای کدنویسی، بررسی کدهای فعلی نکات بسیار مهمی را نشان می‌دهد که رعایت آن‌ها از بروز باگ، قفل‌شدن دسترسی ادمین یا ناسازگاری در معماری شبیه‌ساز سه‌بعدی جلوگیری می‌کند:

### ۱. هشدار امنیتی درباره حذف پروفایل هاردکدشده ادمین (بند ۲)
* **وضعیت فعلی در کد:** ایمیل‌های `farzad@npv.ir` و `elfarzad1@gmail.com` در چند نقطه از لایه احراز هویت (`AuthContext`) و همچنین داخل تریگر دیتابیس (`handle_new_user` در `supabase_schema.sql`) به‌صورت مستقیم به عنوان `admin` شناسایی و محافظت شده‌اند.
* **ریسک:** اگر پیش از اطمینان از ثبت‌شدن رکورد `admin` در جدول `public.users` در Supabase این شرط‌ها را حذف کنید، ممکن است در ورود بعدی نقش کاربر به `visitor` تغییر کند و دسترسی به پنل ادمین از دست برود.
* **راه‌حل پیشنهادی:** پیش از حذف کد هاردکد، در دیتابیس واقعی Supabase مطمئن شوید کاربر مدیر دارای `role = 'admin'` است؛ همچنین برای جلوگیری از حذف تصادفی آخرین ادمین سیستم، یک قانون محافظتی در سرور/دیتابیس بگذارید که حداقل یک ادمین همیشه باقی بماند (به‌جای تکیه بر ایمیل خاص).

### ۲. پیوند معماری بین «۴ موتور شبیه‌سازی پایه» و «دسته‌بندی‌های پویا» (بند ۹)
* **تحلیل کد فعلی:** کل موتورهای AR، شبیه‌سازهای سه‌بعدی (`RugViewer`، `TableRugViewer`، `FloorCoveringViewer`، `WallCoveringViewer`)، انتخاب نهایی و دکور آماده، بر پایه ۴ رفتار فیزیکی بنا شده‌اند:
  1. کف‌پوش غیرتکرارپذیر (`rug`)
  2. دیوارپوش غیرتکرارپذیر (`table-rug`)
  3. کف‌پوش تکرارپذیر (`floor-covering`)
  4. دیوارپوش تکرارپذیر (`wall-covering`)
* **پیشنهاد معماری:** وب‌سایت نباید به نام این ۴ دسته محدود بماند؛ بلکه این ۴ مورد باید به عنوان **`base_type` (نوع موتور نمایش سه‌بعدی)** در نظر گرفته شوند. ادمین بتواند تعداد نامحدودی **دسته‌بندی مستقل** (مثلاً: موکت، گلیم، تابلو مدرن، سنگ اسلب، لمینت، آجرنما و...) تعریف کند و هر کدام را به یکی از آن ۴ `base_type` متصل کند، به همراه **فیلترها، متریال‌ها و هشتگ‌های اختصاصی** همان دسته. به این ترتیب سئو و URL هر دسته مستقل است و موتور AR بدون شکستگی کار می‌کند.

### ۳. تفکیک کامل «دسته‌بندی پلتفرم» از «کالکشن اختصاصی غرفه» (بند ۹ و ۱۴)
* **وضعیت فعلی در کد:** در حال حاضر نام کالکشن به‌صورت یک تگ متنی با پیشوند `collection:` داخل آرایه `tags` محصول ذخیره می‌شود که مدیریت سقف، تغییر نام کالکشن و تفکیک محصولات مختلف در یک کالکشن را شکننده می‌کند.
* **راه‌حل پیشنهادی:** ایجاد جدول مستقل `store_collections` در Supabase (متصل به `seller_id`) و ستون `collection_id` در جدول `products`. این مدل اجازه می‌دهد یک فروشنده در یک کالکشن واحد، محصولاتی از دسته‌بندی‌های مختلف (مثلاً فرش + تابلوفرش + دیوارپوش ست) را کنار هم بچیند و سقف پیش‌فرض ۵ کالکشن نیز به‌صورت دقیق کنترل شود.

### ۴. حذف Base64 و استثناهای فنی WebGL/USDZ و AI (بند ۶ و ۲۰)
* **وضعیت فعلی در کد:** هرچند آپلودر اصلی از Supabase Storage استفاده می‌کند، اما در چند نقطه همچنان داده به‌صورت Data URL / Base64 تبدیل یا جابه‌جا می‌شود (مثل `compressImage` در زمان پیش‌نمایش و ابزار مهاجرت Base64 در پنل ادمین). همچنین در موتور تولید فایل‌های سه بعدی (`glbUsdzEngine`)، ساخت فایل بافر باینری در مرورگر انجام می‌شود.
* **راه‌حل پیشنهادی:**
  * در بخش **محصولات، تصاویر، پروفایل‌ها و دیتابیس**، Base64 به‌طور کامل ممنوع و حذف شود؛ تمام پیش‌نمایش‌ها با `URL.createObjectURL(file)` و آپلودها مستقیماً با `Blob` به Supabase Storage انجام شوند.
  * برای فایل‌های ۳بعدی کلاینت (`glb/usdz`) به جای Data URI از `Blob URL` استفاده شود تا هیچ رشته Base64 در چرخه تصویر و دیتا باقی نماند.
  * برای **فشرده‌سازی خودکار (بند ۲۰):** تصویر بزرگ‌تر از `maxImageSizeMb` دیگر خطای مسدودکننده ندهد؛ ابتدا به‌صورت خودکار با Canvas به `Blob` زیر سقف مجاز فشرده شود و همزمان یک پیام راهنما مبنی بر امکان ثبت درخواست افزایش سقف حجم تصویر به ادمین نمایش داده شود.

### ۵. نکات امنیتی بکاپ ZIP در برابر حذف دکمه پاکسازی فرانت (بند ۷ و ۸)
* **وضعیت فعلی:** وجود دکمه `purgeAllProductsAndInteractions` در پنل فرانت خطر حذف تصادفی کل داده‌ها را دارد (بند ۸ کاملاً درست است).
* **نکته مهم درباره بکاپ/بازیابی ZIP (بند ۷):** دانلود یا آپلود ده‌ها تصویر باکیفیت و جداول کامل Supabase مستقیم از داخل مرورگر به دلیل محدودیت حافظه مرورگر و قوانین CORS ممکن است با شکست مواجه شود. بنابراین این بخش باید روی **سرور اختصاصی (`server.ts`)** با استفاده از کتابخانه ZIP و کلید مدیریتی/سرویس سرور پیاده‌سازی شود، در زمان بازیابی ابتدا فایل ZIP اعتبارسنجی شود، پیش‌نمایش آمار جداول را نشان دهد و با تأیید دو مرحله‌ای جایگزین شود.

### ۶. تکمیل منطق «اتمام موجودی قابل تمدید ۱ ماهه» (بند ۱۷)
* **پیشنهاد برای تکمیل رفتار پس از ۱ ماه:**
  * وضعیت موجودی محصول به ۳ حالت استاندارد تقسیم شود: `in_stock` (موجود)، `out_of_stock_renewable` (ناموجود قابل تمدید) و `out_of_stock_permanent` (ناموجود دائمی/غیرقابل تمدید).
  * حالت **غیرقابل تمدید** بلافاصله از دید مشتریان و جستجو مخفی شود (اما در پنل فروشنده و ادمین با برچسب واضح قابل مشاهده باشد).
  * حالت **قابل تمدید** یک تاریخ انقضای ۳۰ روزه (`renewal_deadline_at`) دریافت کند؛ در صورت تمدید/موجود شدن مجدد توسط فروشنده، **وارد کردن قیمت جدید الزامی باشد**. پس از اتمام ۳۰ روز، محصول به‌طور خودکار در ویترین مشتری مخفی (یا منقضی) شود و در صف بررسی ادمین قرار بگیرد تا ادمین بتواند آن را بررسی یا در صورت نیاز حذف کند.

### ۷. باگ فعلی نمایش محصولات تاییدنشده (بند ۱۶)
* **بررسی کد فعلی:** در متد `addProduct` وضعیت پیش‌فرض محصولات فروشنده `approved = false` ثبت می‌شود، اما در نمای پاساژ (`DecorGateway`)، کاتالوگ دسته‌بندی‌ها (`ProductSelectScreen` / `MarketplaceCatalog`)، صفحات غرفه (`App.tsx`) و برترین‌ها (`BestProducts`) فیلتر `approved !== false` اعمال نشده است! اصلاح این مورد باید بالاترین اولویت را داشته باشد.

---

## بخش دوم: تغییرات درخواستی بازنویسی‌شده بر اساس ساختار کد (به ترتیب اولویت)

---

### فاز ۱: ایمن‌سازی، رفع باگ‌های نمایش و پاکسازی هسته (اولویت ۱ — فوری) — ✅ تکمیل‌شده

#### ۱.۱. فیلتر سراسری محصولات تاییدنشده (معادل بند ۱۶)
* **شرح تغییر:** در لایه مرکزی `AuthContext` (تفکیک لیست عمومی مشتریان از لیست کامل مدیریتی) و در تمام صفحات عمومی شامل پاساژ دکور، کاتالوگ دسته‌بندی‌ها، صفحه اختصاصی فروشگاه‌ها، صفحه برترین‌ها، جزئیات محصول، سبد خرید و جستجوی منوی سراسری، فقط محصولاتی نمایش داده شوند که `approved === true` باشند (و شرایط موجودی و عدم تعلیق فروشگاه را هم داشته باشند).
* **استثنا:** فروشنده در داشبورد خودش و ادمین در بخش «بررسی و تایید محصولات» و «کاتالوگ کل» همچنان محصولات `در انتظار تایید` را می‌بینند.

#### ۱.۲. حذف حساب و ایمیل هاردکدشده ادمین (معادل بند ۲)
* **شرح تغییر:** حذف کامل بررسی ایمیل‌های ثابت (`farzad@npv.ir` و `elfarzad1@gmail.com`) از فرآیندهای ورود، ثبت‌نام، OAuth، ویرایش کاربر در `AuthContext`، مودال احراز هویت (`AuthPortal`) و تابع `handle_new_user` در فایل اسکیمای Supabase.
* **نتیجه:** نقش `admin` منحصراً از جدول `users` در دیتابیس خوانده و مدیریت می‌شود و هیچ کد ثابتی در سورس‌کد نقش ادمین را اعطا یا قفل نمی‌کند.

#### ۱.۳. حذف کامل ابزار خطرناک پاکسازی پایگاه داده از فرانت (معادل بند ۸)
* **شرح تغییر:** حذف بخش «پاکسازی کامل جدول‌های products و interactions» از تب نگهداری پنل ادمین (`AdminPanel`) و حذف متد مربوطه از `AuthContext` تا هیچ اکشن مخرب یک‌کلیکی در رابط کاربری وجود نداشته باشد.

#### ۱.۴. حذف کامل تنظیمات منوهای اختصاصی فروشگاه‌ها از پنل ادمین (معادل بند ۱)
* **شرح تغییر:** حذف کامل بخش ویرایش منوهای اختصاصی غرفه‌ها (`customMenuConfig` و ویرایش نام/فعال‌سازی منوهای غرفه) از بخش مدیریت فروشگاه‌ها در `AdminPanel` و پاکسازی وابستگی‌های نمایشی آن در `MarketplaceCatalog` تا ساختار تمام فروشگاه‌ها استاندارد و یکپارچه باشد.

#### ۱.۵. یکسان‌سازی سقف پیش‌فرض آپلود محصول روی ۱۰ عدد (معادل بند ۱۹)
* **شرح تغییر:** تغییر تمامی مقادیر پیش‌فرض پراکنده `uploadLimit` (از ۵ یا ۵۰) به عدد **۱۰** در:
  * اسکیمای دیتابیس (`supabase_schema.sql`: مقدار `default 10` برای ستون `upload_limit`)
  * `AuthContext` (هنگام ثبت‌نام یا ایجاد کاربر فروشنده و fallbackها)
  * `SellerPanel` و `AdminPanel` (تنظیم پیش‌فرض ۱۰ و حذف دکمه میان‌بر ثابت ۵۰ در صورت مغایرت با استاندارد یا تبدیل به کنترل عددی استاندارد).

#### ۱.۶. اصلاح عملکرد دکمه مشاهده (آیکون چشم) محصولات در داشبوردها (معادل بند ۱۸)
* **شرح تغییر:** در جدول/لیست محصولات داخل `SellerPanel` و `AdminPanel` (هم در بخش تایید محصولات و هم در کاتالوگ کل)، کلیک روی آیکون چشم (`Eye`) به‌جای هدایت به شبیه‌ساز سه‌بعدی (`onLaunchSim`)، صفحه کامل **جزئیات محصول (`ProductDetailsPage`)** را برای آن کالا باز کند.

#### ۱.۷. پاکسازی دکمه‌های تکراری هدر بالا و یکپارچه‌سازی لوگوی رسمی سایت (معادل بندهای ۱۰ و ۱۱)
* **شرح تغییر:**
  * حذف دکمه‌های «سبد انتخاب/خرید» و «ورود / ثبت‌نام / پنل من» از نوار بالای صفحاتی که نوار شناور پایین (`GlobalNavigation`) در آن‌ها فعال است (شامل `DecorGateway`، `MarketplaceCatalog`، `ProductSelectScreen` و بررسی تداخل در `Gateway` اصلی). در صفحه `Gateway` اصلی در صورت حذف دکمه بالا، دسترسی ورود/پنل باید در فوتر یا داک یا کارت مشخص حفظ شود.
  * جایگزینی لوگوی حرف `N` در هدر `Gateway` و `DecorGateway` و همچنین جایگزینی آیکون `Sparkles` در هدر مودال `AuthPortal` با تصویر رسمی لوگوی سایت (`logo_npv_1783594098143.jpg`).

> **خلاصه وضعیت اجرای فاز ۱ (`✅ تکمیل‌شده`):**
> * **بند ۱.۱:** لیست عمومی محصولات در `AuthContext` و تمامی صفحات نمایش (پاساژ دکور، کاتالوگ، صفحه غرفه‌ها، برترین‌ها، جزئیات محصول، سبد خرید، انتخاب ۵ فرش دکور آماده و دیپ‌لینک‌های `App.tsx`) به محصولات تاییدشده (`approved !== false`) و فروشگاه‌های غیرمعلق محدود شد، در حالی که دسترسی کامل `allProducts` برای پنل فروشنده و ادمین حفظ شده است.
> * **بند ۱.۲:** ایمیل‌ها و شرط‌های هاردکدشده ادمین از `supabase_schema.sql`، `AuthContext` و `AdminPanel` حذف شد و به‌جای آن محافظت در برابر تغییر/حذف حساب خود ادمین یا آخرین ادمین سیستم (`isSelf || isLastAdmin`) اعمال گردید.
> * **بند ۱.۳:** متد و بخش رابط کاربری پاکسازی کامل جدول‌های `products` و `interactions` از `AuthContext` و `AdminPanel` حذف شد.
> * **بند ۱.۴:** بخش تنظیمات منوهای اختصاصی (`customMenuConfig` و زبان پیش‌فرض غرفه) از `AdminPanel` و اعمال آن از `MarketplaceCatalog`، `CategorySelection` و `CompanyProductsScreen` حذف گردید (تغییر نام/اسلاگ فروشگاه توسط ادمین، تعلیق، سقف آپلود، حداکثر حجم تصویر، تاریخ عضویت و دسته‌بندی‌های مجاز حفظ شدند).
> * **بند ۱.۵:** سقف پیش‌فرض آپلود (`uploadLimit`) در اسکیما، `AuthContext`، `SellerPanel` و `AdminPanel` (دکمه «پیش‌فرض ۱۰») به **۱۰** یکسان‌سازی شد.
> * **بند ۱.۶:** دکمه آیکون چشم در `SellerPanel` و `AdminPanel` (صف تایید و کاتالوگ کل) به باز کردن صفحه کامل جزئیات محصول (`onOpenProduct`) متصل شد.
> * **بند ۱.۷:** دکمه‌های تکراری سبد خرید و ورود/حساب کاربری از هدر بالای `DecorGateway`، `MarketplaceCatalog` و `ProductSelectScreen` حذف و لوگوی رسمی سایت در `Gateway`، `DecorGateway` و `AuthPortal` جایگزین شد.
> * **نکته مهم Supabase پیش از اجرای اسکیمای جدید:** تغییرات SQL مربوط به فاز ۱ در فایل‌های `supabase_schema.sql` (اسکیمای کامل) و `migrations/phase1_security_and_defaults.sql` (اسکریپت مستقل فقط مخصوص فاز ۱) ذخیره شده‌اند. پیش از اجرای آن‌ها در SQL Editor، اطمینان حاصل کنید که رکورد کاربر `elfarzad1@gmail.com` در جدول `public.users` از قبل دارای `role = 'admin'` است (در صورت نیاز با `UPDATE public.users SET role = 'admin' WHERE lower(email) = 'elfarzad1@gmail.com';` تایید کنید).

---

### فاز ۲: مدل داده پویا برای دسته‌بندی‌ها، فیلترها و کالکشن‌ها (اولویت ۲) — ✅ تکمیل‌شده

#### ۲.۱. سیستم دسته‌بندی پویا با کنترل ادمین و اتصال به ۴ موتور پایه AR (معادل بند ۹)
* **تغییرات دیتابیس (Supabase):**
  * ایجاد جدول `public.categories` شامل: `id`, `slug`, `name_fa`, `name_en`, `description_fa`, `description_en`, `base_type` (`rug` | `table-rug` | `floor-covering` | `wall-covering`), `filters_config` (آرایه فیلترهای فعال هر دسته مثل `color`, `material`, `size`, `price`, `collection`), `hashtags` (لیست هشتگ‌های پیشنهادی/تخصصی هر دسته), `materials_config` (متریال‌های مجاز و پیش‌فرض دسته), `cover_image`, `sort_order`, `is_active`, `created_at`.
  * ثبت ۴ دسته فعلی (`rug`, `table-rug`, `floor-covering`, `wall-covering`) به‌صورت داده اولیه (Seed) با `on conflict (slug) do nothing` تا هیچ محصول قدیمی از کار نیفتد.
  * افزودن ستون `category_slug text` به جدول `public.products` و پر کردن خودکار مقادیر قدیمی (`update public.products set category_slug = category where category_slug is null`).
* **تغییرات کد و رابط کاربری:**
  * در `AuthContext` و `src/types/database.ts`: تعریف مدل `CategoryDefinition` و `StoreCollection`، بارگذاری لیست `categories` و `storeCollections` از Supabase، و CRUD کامل برای ادمین و فروشنده با ثبت لاگ سرور.
  * در `AdminPanel`: افزودن تب/بخش **«مدیریت دسته‌بندی‌ها، فیلترها و هشتگ‌ها»** (ساخت/ویرایش/غیرفعال‌سازی دسته، انتخاب یکی از ۴ موتور پایه `base_type`، تعیین متریال‌های مجاز، انتخاب فیلترهای نمایشی آن دسته، و مدیریت تگ‌ها/هشتگ‌های اختصاصی دسته).
  * در بخش **«فروشگاه‌ها و غرفه‌ها» (`AdminPanel`)**: بروزرسانی چک‌باکس‌های `allowedCategories` به‌جای لیست ثابت ۴تایی، بر اساس دسته‌بندی‌های پویای ثبت‌شده در جدول `categories`.
  * در `DecorGateway`، `GlobalNavigation`، `MarketplaceCatalog`، `ProductSelectScreen`، `CategorySelection`، `SellerPanel` و `App.tsx`:
    * نمایش تمام دسته‌های فعال با URL/Slug مستقل (مثلاً `/category/:slug` یا `?category=...`).
    * اتصال خودکار هر دسته‌بندی به یکی از ۴ شبیه‌ساز پایه (`base_type`) هنگام باز کردن AR/3D.
    * نمایش **فقط فیلترها، متریال‌ها و هشتگ‌های تعریف‌شده برای همان دسته** در کاتالوگ و فرم ثبت محصول فروشنده.

#### ۲.۲. بازطراحی سیستم کالکشن‌های غرفه با سقف ۵ کالکشن (معادل بند ۱۴)
* **تغییرات دیتابیس (Supabase):**
  * ایجاد جدول `public.store_collections` شامل: `id`, `seller_id`, `name_fa`, `name_en`, `slug`, `description`, `sort_order`, `created_at`.
  * افزودن ستون `max_collections integer not null default 5` به جدول `public.users` (قابل ویرایش در پنل ادمین برای هر فروشنده).
  * افزودن ستون `collection_id text` به جدول `public.products` (و حفظ تطابق نرم با تگ‌های قدیمی `collection:` و ستون `collection_name`).
* **تغییرات کد و رابط کاربری:**
  * در `SellerPanel`: افزودن بخش **«مدیریت کالکشن‌های غرفه»** با نمایش شمارنده سهمیه (مثلاً `۲ از ۵ کالکشن ساخته‌شده`)، امکان ساخت، تغییر نام (فارسی/انگلیسی)، توضیح کوتاه و حذف کالکشن.
  * در فرم ثبت و ویرایش محصول (`SellerPanel` و `EditProductModal`): حذف ورودی متنی آزاد نام کالکشن و جایگزینی با **منوی کشویی (`Select`)** شامل کالکشن‌های ساخته‌شده همان فروشنده (همراه با دکمه میان‌بر ساخت سریع در صورت خالی بودن لیست).
  * در ویترین غرفه (`MarketplaceCatalog` و `CompanyProductsScreen`): نمایش تب/فهرست کالکشن‌های رسمی فروشنده؛ کلیک روی هر کالکشن **همه محصولات تاییدشده متصل به آن کالکشن را صرف‌نظر از نوع دسته/موتور پایه (`rug`, `table-rug`, ...)** کنار هم نمایش دهد.

#### ۲.۳. اسکریپت SQL مورد نیاز برای فاز ۲ (قابل اجرا در Supabase SQL Editor)
```sql
-- Phase 2 SQL Blueprint (Categories, Dynamic Filters/Hashtags & 5-Collection Storefront System)

-- 1) Dynamic Categories Table
create table if not exists public.categories (
  id text primary key,
  slug text unique not null,
  name_fa text not null,
  name_en text not null,
  description_fa text,
  description_en text,
  base_type text not null check (base_type in ('rug', 'table-rug', 'floor-covering', 'wall-covering')),
  filters_config jsonb not null default '["color","material","price","collection"]'::jsonb,
  hashtags jsonb not null default '[]'::jsonb,
  materials_config jsonb not null default '[]'::jsonb,
  cover_image text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_base_type on public.categories(base_type);

alter table public.categories enable row level security;
drop policy if exists "Allow public read categories" on public.categories;
drop policy if exists "Allow all operations for categories" on public.categories;
create policy "Allow public read categories" on public.categories for select using (true);
create policy "Allow all operations for categories" on public.categories for all using (true) with check (true);

-- Seed 4 core categories so existing products keep working seamlessly
insert into public.categories (id, slug, name_fa, name_en, base_type, sort_order, is_active)
values
  ('rug', 'rug', 'فرش و کفپوش غیرتکرارپذیر', 'Rugs & Non-Repeating Floors', 'rug', 1, true),
  ('table-rug', 'table-rug', 'تابلوفرش و دیوارکوب', 'Wall Rugs & Framed Art', 'table-rug', 2, true),
  ('floor-covering', 'floor-covering', 'کفپوش تکرارپذیر (پارکت و سرامیک)', 'Repeating Floor Coverings', 'floor-covering', 3, true),
  ('wall-covering', 'wall-covering', 'دیوارپوش تکرارپذیر (کاغذدیواری و آجرنما)', 'Repeating Wall Coverings', 'wall-covering', 4, true)
on conflict (slug) do nothing;

-- 2) Store Collections Table (Default Max 5 per Seller)
create table if not exists public.store_collections (
  id text primary key,
  seller_id text not null references public.users(uid) on delete cascade,
  name_fa text not null,
  name_en text,
  slug text not null,
  description text,
  sort_order integer not null default 0,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (seller_id, slug)
);

create index if not exists idx_store_collections_seller_id on public.store_collections(seller_id);

alter table public.store_collections enable row level security;
drop policy if exists "Allow public read store_collections" on public.store_collections;
drop policy if exists "Allow all operations for store_collections" on public.store_collections;
create policy "Allow public read store_collections" on public.store_collections for select using (true);
create policy "Allow all operations for store_collections" on public.store_collections for all using (true) with check (true);

-- 3) Extend users & products columns for Phase 2
alter table if exists public.users
  add column if not exists max_collections integer not null default 5;

alter table if exists public.products
  add column if not exists category_slug text,
  add column if not exists collection_id text;

update public.products
set category_slug = category
where category_slug is null;

create index if not exists idx_products_category_slug on public.products(category_slug);
create index if not exists idx_products_collection_id on public.products(collection_id);
```

> **خلاصه وضعیت اجرای فاز ۲ (`✅ تکمیل‌شده`):**
> * **بند ۲.۱ (دسته‌بندی‌های پویا، فیلترها، هشتگ‌ها و اتصال به ۴ موتور AR):** جداول و انواع داده `CategoryDefinition` (`public.categories`) و ستون `products.category_slug` پیاده‌سازی شد. ادمین در بخش جدید «مدیریت دسته‌بندی‌ها، فیلترها و هشتگ‌ها» (`AdminPanel`) می‌تواند دسته جدید بسازد/ویرایش/غیرفعال کند، یکی از ۴ موتور پایه AR (`base_type`) را انتخاب کند، فیلترهای مجاز (`color`، `material`، `weave`، `size`، `price`، `collection`)، متریال‌ها و هشتگ‌های پیشنهادی همان دسته را تعیین کند. تمام صفحات ویترین (`DecorGateway`، `MarketplaceCatalog`، `ProductSelectScreen`، `CategorySelection`، `BestProducts`، `GlobalNavigation`، `CartPage`، `ProductDetailsPage`، `CompanyProductsScreen`، `DashboardPanels`، `SEO` و `App.tsx`) از دسته‌بندی‌های پویا با URL مستقل (`/decor/npv/:slug`) و اتصال خودکار به شبیه‌ساز سه‌بعدی متناظر با `base_type` پشتیبانی می‌کنند.
> * **بند ۲.۲ (بازطراحی کالکشن‌های غرفه با سقف پیش‌فرض ۵ کالکشن):** جدول `public.store_collections` و ستون‌های `users.max_collections` (پیش‌فرض ۵ و قابل تنظیم توسط ادمین) و `products.collection_id` اضافه شدند. فروشنده در `SellerPanel` بخش اختصاصی مدیریت کالکشن‌ها (ایجاد/ویرایش/حذف همراه با شمارنده سهمیه) را دارد و در فرم ثبت/ویرایش محصول (`SellerPanel` و `EditProductModal`) کالکشن را از منوی کشویی رسمی انتخاب می‌کند. در ویترین غرفه (`MarketplaceCatalog` و `CompanyProductsScreen`) با انتخاب هر کالکشن، تمام محصولات مرتبط صرف‌نظر از دسته/موتور پایه نمایش داده می‌شوند.
> * **اسکریپت SQL فاز ۲:** اسکریپت کامل و مستقل اجرای فاز ۲ در فایل `migrations/phase2_categories_collections.sql` و همچنین در `supabase_schema.sql` آماده اجرا در SQL Editor پروژه Supabase ذخیره شده است.

---

### فاز ۳: بهینه‌سازی زیرساخت رسانه، حذف Base64 و آپلود گروهی جدید (اولویت ۳) — ✅ تکمیل‌شده

> **وضعیت Supabase در فاز ۳:** این فاز **نیاز به تغییر ساختاری یا جدول جدید در SQL ندارد** (به‌جز یک Check Constraint اختیاری برای ممنوعیت ذخیره رشته `data:` در دیتابیس) و تمرکز آن روی کلاینت و آپلود مستقیم به Supabase Storage است.

#### ۳.۱. حذف کامل Base64 در ذخیره و انتقال تصاویر (معادل بند ۶)
* **تغییرات کد و رابط کاربری:**
  * حذف کامل کارت آمار، اسکن و ابزار مهاجرت Base64 از تب نگهداری `AdminPanel` و حذف متدهای مرتبط در `AuthContext`.
  * بازنویسی `imageCompressor.ts` و `storageUploader.ts`: خروجی فشرده‌سازی به‌صورت مستقیم **`Blob` / `File`** از طریق `canvas.toBlob(...)` تولید شود و به Supabase Storage آپلود گردد.
  * در فرم‌های پیش‌نمایش و ابزار برش/ساخت بافت از `URL.createObjectURL(file)` به جای `FileReader.readAsDataURL` استفاده شود و در زمان unmount با `URL.revokeObjectURL` آزادسازی حافظه انجام شود.
  * اعمال اعتبارسنجی در `addProduct`، `updateProduct` و `updateUserProfile` که هرگونه مقدار `data:` را مسدود کند.

#### ۳.۲. فشرده‌سازی خودکار تصاویر بزرگ و پیام راهنمای ارتقای سقف (معادل بند ۲۰)
* **تغییرات کد و رابط کاربری:**
  * در `SellerPanel`: حذف خطای مسدودکننده زمانی که تصویر انتخاب‌شده از `maxImageSizeMb` فروشنده بزرگ‌تر است.
  * فشرده‌سازی چندمرحله‌ای خودکار (کاهش تدریجی کیفیت/ابعاد با حفظ نسبت تصویر) تا رسیدن حجم `Blob` به زیر سقف مجاز فروشنده.
  * نمایش پیام اطلاع‌رسانی غیرمسدودکننده (Toast/Banner): «تصویر انتخاب‌شده از سقف مجاز غرفه بزرگ‌تر بود و به‌صورت خودکار بهینه‌سازی شد؛ برای آپلود تصاویر با حجم بالاتر از ادمین درخواست افزایش سقف دهید.»

#### ۳.۳. بازطراحی فرم آپلود گروهی تا ۱۰ تصویر (معادل بند ۲۱)
* **تغییرات کد و رابط کاربری (`SellerPanel`):**
  1. **محاسبه سهمیه باقی‌مانده:** بررسی تعداد محصولات فعلی در برابر `uploadLimit` پیش از انتخاب فایل‌ها (مثلاً اگر از سقف ۱۰، ۸ محصول ثبت شده، حداکثر ۲ تصویر در آپلود گروهی قابل ثبت است و با پیام درخواست افزایش سقف به ادمین اطلاع داده می‌شود).
  2. **تنظیمات مشترک بالای فرم:** انتخاب یک‌باره **دسته‌بندی** (از دسته‌های مجاز غرفه) و **کالکشن** (از کشویی کالکشن‌های ساخته‌شده در فاز ۲).
  3. **لیست یکپارچه ۱۰ ردیفه:** چیدمان همزمان تا ۱۰ کارت/ردیف کنار یا زیر هم با فیلدهای **عنوان فارسی، عنوان انگلیسی (تضمین حروف لاتین)، قیمت (تومان)، متریال، عرض و ارتفاع (سانتی‌متر)** + دکمه ترجمه سریع و یک دکمه نهایی «ثبت یک‌جای لیست».

#### ۳.۴. اسکریپت SQL اختیاری برای فاز ۳ (جلوگیری از ورود Base64 در سطح دیتابیس)
```sql
-- Optional safety check (after cleaning any legacy base64 rows in DB)
-- alter table public.products add constraint chk_products_no_base64 check (image_url not like 'data:%');
-- alter table public.users add constraint chk_users_logo_no_base64 check (company_logo is null or company_logo not like 'data:%');
```

> **خلاصه وضعیت اجرای فاز ۳ (`✅ تکمیل‌شده`):**
> * **بند ۳.۱ (حذف کامل Base64 و Data URL در تصاویر و پروفایل‌ها):** `imageCompressor.ts` و `storageUploader.ts` بازنویسی شدند تا خروجی فشرده‌سازی منحصراً به‌صورت باینری (`Blob`) و بدون تبدیل Base64 مستقیم به Supabase Storage آپلود شود. پیش‌نمایش فایل‌ها در `SellerPanel`، `AdminPanel`، `FloatingChatWidget` و `CompanyProductsScreen` به `URL.createObjectURL` همراه با پاک‌سازی خودکار حافظه (`URL.revokeObjectURL`) تغییر یافت و ابزارهای قدیمی مهاجرت/آمار Base64 از `AdminPanel` و `AuthContext` حذف شدند. همچنین اعتبارسنجی `AuthContext` (`addProduct`، `updateProduct`، `updateSellerProfile`، `updateUserProfileAdmin`) هرگونه رشته `data:` یا `blob:` را قبل از ذخیره در دیتابیس مسدود می‌کند.
> * **بند ۳.۲ (فشرده‌سازی خودکار غیرمسدودکننده):** خطای مسدودکننده `maxImageSizeMb` در `SellerPanel` و `EditProductModal` حذف شد. تصاویر بزرگ‌تر از سقف حساب فروشنده به‌صورت خودکار و چندمرحله‌ای زیر سقف `maxImageSizeMb` فشرده می‌شوند و پیام راهنمای غیرمسدودکننده برای امکان درخواست افزایش سقف به ادمین نمایش داده می‌شود.
> * **بند ۳.۳ (فرم یکپارچه ۱۰ ردیفه آپلود گروهی):** در `SellerPanel` ابتدا سهمیه باقی‌مانده فروشنده (`uploadLimit - تعداد محصولات فعلی`، حداکثر ۱۰ ردیف) محاسبه و کنترل می‌شود؛ در بالای فرم دسته‌بندی مشترک و کالکشن غرفه انتخاب شده و تا ۱۰ ردیف به‌صورت همزمان (همراه با پیش‌نمایش، عنوان فارسی/انگلیسی با دکمه ترجمه، قیمت به تومان، متریال، عرض و ارتفاع با حفظ نسبت تصویر و کپی سریع قیمت/متریال ردیف اول) نمایش داده می‌شوند و با دکمه نهایی «ثبت یک‌جای لیست» ذخیره می‌گردند.
> * **اسکریپت SQL اختیاری فاز ۳:** فایل `migrations/phase3_no_base64_optional.sql` برای اعمال محدودیت `CHECK` در Supabase (صرفاً در صورت اطمینان از پاک بودن رکوردهای قدیمی از `data:`) ایجاد شد.

---

### فاز ۴: موجودی کالا، ویرایش سریع قیمت و داینامیک‌سازی بنرها (اولویت ۴) — ✅ تکمیل‌شده

#### ۴.۱. مدیریت وضعیت موجودی «ناموجود قابل تمدید / غیرقابل تمدید» (معادل بند ۱۷)
* **منطق و رابط کاربری:**
  * سه وضعیت استاندارد برای هر محصول:
    1. `in_stock` (موجود)
    2. `out_of_stock_renewable` (ناموجود قابل تمدید — شروع مهلت ۳۰ روزه از زمان ثبت)
    3. `out_of_stock_permanent` (ناموجود دائمی / غیرقابل تمدید — مخفی فوری از ویترین مشتریان و جستجو)
  * **بازگشت به موجودی:** هنگام تغییر وضعیت از ناموجود به «موجود»، فروشنده **ملزم به وارد کردن و تایید قیمت جدید** است.
  * **انقضای مهلت ۱ ماهه:** اگر `renewal_deadline_at < now()` و هنوز تمدید نشده باشد، کالا از دید مشتری مخفی شده و در لیست «محصولات منقضی‌شده / نیازمند بررسی» در پنل ادمین برای تصمیم‌گیری (تمدید یا حذف) ظاهر می‌شود.

#### ۴.۲. ویرایش سریع و لحظه‌ای قیمت در لیست محصولات فروشنده (معادل بند ۱۵)
* **تغییرات کد:** افزودن کنترل ویرایش عددی مستقیم (`Inline Price Edit`) روی ردیف/کارت هر محصول در `SellerPanel` با دکمه ذخیره فوری، اعتبارسنجی عدد غیرمنفی و ثبت لاگ سرور بدون باز کردن مودال کامل ویرایش.

#### ۴.۳. مدیریت داینامیک اسلایدها و گرادیانت بنر پاساژ `DecorHero` (معادل بند ۱۲)
* **تغییرات کد:**
  * حذف اسلایدها و گرادیانت سبز هاردکدشده در `DecorHero.tsx` و بارگذاری از جدول `hero_slides` (همراه با تنظیم رنگ گرادیانت متناسب با هر اسلاید و امکان روشن/خاموش کردن لایه گرادیانت).
  * افزودن بخش مدیریت اسلایدر در `AdminPanel` (افزودن/ویرایش/حذف اسلاید، ترتیب نمایش، لینک مقصد، انتخاب رنگ گرادیانت، پیش‌نمایش زنده و آپلود مستقیم تصویر به Supabase Storage).

#### ۴.۴. اسکریپت SQL مورد نیاز برای فاز ۴ (فایل آماده: `migrations/phase4_stock_and_hero_slides.sql`)
```sql
-- Phase 4 SQL Blueprint (Stock Lifecycle & Dynamic Hero Slider)

-- 1) Stock Lifecycle Columns on Products
alter table if exists public.products
  add column if not exists stock_status text not null default 'in_stock',
  add column if not exists out_of_stock_at bigint,
  add column if not exists renewal_deadline_at bigint;

alter table if exists public.products
  drop constraint if exists products_stock_status_check;

alter table if exists public.products
  add constraint products_stock_status_check
  check (stock_status in ('in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent'));

update public.products
set stock_status = 'in_stock'
where stock_status is null;

create index if not exists idx_products_stock_status on public.products(stock_status);

-- 2) Dynamic Hero Slides Table (DecorHero Slider + Per-Banner Gradient Control)
create table if not exists public.hero_slides (
  id text primary key,
  label text,
  title text not null,
  description text,
  action_label text not null default 'مشاهده',
  target_type text not null default 'category'
    check (target_type in ('category', 'studio', 'premade-decor', 'url')),
  target_value text not null default 'categories',
  image_url text not null,
  overlay_enabled boolean not null default true,
  overlay_color text not null default '#14271e',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_hero_slides_sort_order on public.hero_slides(sort_order asc);

alter table public.hero_slides enable row level security;
drop policy if exists "Allow public read hero_slides" on public.hero_slides;
drop policy if exists "Allow all operations for hero_slides" on public.hero_slides;
create policy "Allow public read hero_slides" on public.hero_slides for select using (true);
create policy "Allow all operations for hero_slides" on public.hero_slides for all using (true) with check (true);
```

> **خلاصه وضعیت اجرای فاز ۴ (`✅ تکمیل‌شده`):**
> * **بند ۴.۱ (چرخه عمر موجودی کالا و مهلت ۳۰ روزه):** سه وضعیت `in_stock`، `out_of_stock_renewable` (با محاسبه خودکار `renewal_deadline_at` ۳۰ روزه) و `out_of_stock_permanent` (مخفی‌سازی فوری) در `AuthContext`، `productVisibility.ts` و تمام صفحات ویترین/جستجو/شبیه‌ساز پیاده‌سازی شد. در صفحه جزئیات کالا (`ProductDetailsPage`) برای کالاهای ناموجود پیام وضعیت نمایش داده شده و دکمه افزودن به سبد غیرفعال می‌گردد. بازگشت هر محصول از وضعیت ناموجود به «موجود» در `SellerPanel`، `EditProductModal`، `AdminPanel` و `AuthContext.updateProduct` **ملزم به وارد کردن و تایید قیمت جدید معتبر** است. همچنین در `AdminPanel` تب جدید «ناموجود و منقضی» برای بررسی کالاهای منقضی‌شده، تمدید +۳۰ روزه یا موجود کردن با قیمت جدید اضافه شد.
> * **بند ۴.۲ (ویرایش سریع و لحظه‌ای قیمت در `SellerPanel`):** روی ردیف هر محصول در تب «محصولات غرفه من»، کنترل `Inline Price Edit` همراه با کلید ذخیره (`Enter`)، اعتبارسنجی عدد صحیح غیرمنفی و ثبت خودکار لاگ `PRODUCT_PRICE_UPDATED` در سرور اضافه شد.
> * **بند ۴.۳ (اسلایدر داینامیک `DecorHero` و گرادیانت اختصاصی هر بنر):** جدول `hero_slides` به همراه ستون‌های `overlay_enabled` و `overlay_color` اضافه و در `DecorHero.tsx` جایگزین اسلایدها و گرادیانت سبز ثابت شد. در بخش ۲ `AdminPanel` تب «بنرهای صفحه دکور» با امکانات کامل CRUD، انتخاب گرادیانت رنگی هر بنر، پیش‌نمایش زنده، انتخاب مقصد و آپلود مستقیم تصویر باینری (`Blob`) به Supabase Storage ایجاد شد.
> * **اسکریپت SQL فاز ۴:** اسکریپت کامل و تکرارپذیر (`idempotent`) در فایل `migrations/phase4_stock_and_hero_slides.sql` و همچنین در `supabase_schema.sql` آماده اجرا در SQL Editor پروژه Supabase ذخیره شده است.

---

### فاز ۵: سیستم ارتباطات مجزای فروشندگان، مدیریت مشتریان و پیام همگانی (اولویت ۵) — ✅ تکمیل‌شده

> **گزارش تکمیل فاز ۵:**
> * **بند ۵.۱ (کلید مجوز چت مستقیم روی پروفایل تک‌تک فروشندگان):** سوییچ سراسری `allowSellerChat` از پنل پیام‌ها حذف و در بخش ۱ پنل ادمین (کارت هر فروشنده) کلید مستقل **«اجازه گفتگوی مستقیم مشتری با این فروشنده» (`allowDirectChat`)** اضافه شد. در `FloatingChatWidget`، `ProductDetailsPage`، `ContactMessagesContext` و `server.ts` مسیریابی پیام‌ها بر اساس مجوز هر غرفه انجام می‌شود (در صورت غیرفعال بودن، استعلام‌ها خودکار به پشتیبانی ادمین هدایت می‌شوند). در `SellerPanel` تاریخچه تردهای قبلی همچنان قابل مشاهده بوده و هنگام بسته بودن دسترسی، بنر اطلاع‌رسانی و قفل پاسخ نمایش داده می‌شود.
> * **بند ۵.۲ (مدیریت مشتریان و اعمال مسدودیت):** تب **«مشتریان و خریداران» (`customers`)** به بخش ۱ `AdminPanel` همراه با جستجو، فیلتر وضعیت (`همه`/`فعال`/`مسدودشده`)، آمار سفارش‌ها و مبلغ کل خرید از `orders` (`CartPage` نیز سفارش‌های نهایی را در Supabase و `localStorage` ذخیره می‌کند)، مسدودسازی/رفع مسدودیت با ثبت `banReason` و ارسال پیام مستقیم به مشتری اضافه شد. مسدودیت کاربران در ورود و بازیابی نشست (`AuthContext`) و ثبت نظر/چت/پیام تماس/سفارش اعمال گردید.
> * **بند ۵.۳ (پیام همگانی هدفمند ادمین):** تب **«پیام همگانی»** به `ContactMessagesPanel` با امکان انتخاب مخاطب (`sellers` | `customers` | `all`)، عنوان اختیاری، تاریخچه پیام‌های ارسال‌شده و ثبت لاگ `ADMIN_BROADCAST_SENT` اضافه شد. نمایش اعلانات مدیریت در `SellerPanel` و `FloatingChatWidget` (با شمارنده خوانده‌نشده) پیاده‌سازی شد.
> * **اسکریپت SQL فاز ۵:** اسکریپت کامل و تکرارپذیر (`idempotent`) در فایل `migrations/phase5_communications_customers_broadcast.sql` و همچنین در `supabase_schema.sql` آماده اجرا در SQL Editor پروژه Supabase ذخیره شده است.

هدف فاز ۵ **انتقال کنترل دسترسی چت مستقیم به سطح تک‌تک فروشندگان**، **مدیریت و مسدودسازی متمرکز مشتریان/خریداران** و **ارسال پیام‌های همگانی هدفمند (Broadcast) از سوی ادمین** است.

#### ۵.۱. انتقال کلید اجازه چت مستقیم به پروفایل هر فروشنده (معادل بند ۳)
* **تغییرات دیتابیس و مدل داده:**
  * افزودن ستون `allow_direct_chat boolean not null default false` به جدول `public.users`.
  * افزودن فیلد اختیاری `allowDirectChat?: boolean` به `UserProfile` در `src/types/database.ts` و نگاشت آن در `AuthContext` (`mapSupaProfileToUser` و `mapUserToSupa`).
* **تغییرات پنل ادمین (`AdminPanel` و `ContactMessagesPanel`):**
  * **حذف سوییچ سراسری** «اجازه گفتگوی مستقیم مشتریان با فروشندگان (`allowSellerChat`)» از بالای `ContactMessagesPanel` (سوییچ `ccSellerChatsToAdmin` و نظارت کامل ادمین روی همه مکالمات همچنان حفظ می‌شود).
  * **افزودن کنترل مستقل روی کارت هر فروشنده** در بخش ۱ پنل ادمین (`فروشگاه‌ها و غرفه‌ها`): یک کلید/تنظیم مجزا با عنوان **«اجازه گفتگوی مستقیم مشتری با این فروشنده» (`allowDirectChat`)** که ادمین می‌تواند برای هر غرفه به‌طور مستقل روشن یا خاموش کند و تغییر آن در لاگ سرور (`ADMIN_SELLER_CHAT_PERMISSION_UPDATED`) ثبت می‌شود.
* **تغییرات سمت مشتری و فروشنده (`ContactMessagesContext`، `FloatingChatWidget`، `ProductDetailsPage`، `SellerPanel`، `server.ts`):**
  * در `FloatingChatWidget`: در فهرست انتخاب مخاطب گفتگو (`activeSellers`) فقط فروشندگانی به عنوان مقصد گفتگوی مستقیم قابل انتخاب باشند که علاوه بر فعال بودن (`!isSuspended`)، مقدار `allowDirectChat === true` داشته باشند.
  * در `ProductDetailsPage` و `ContactMessagesContext.startProductInquiryChat`: پیش از هدایت استعلام به غرفه، وضعیت `seller.allowDirectChat` بررسی شود؛ اگر `true` باشد پیام در ترد مستقیم مشتری با آن فروشنده ثبت و برای هر دو طرف نمایش داده می‌شود (با نظارت ادمین)، و اگر `false` باشد پیام و استعلام به‌صورت خودکار به **پشتیبانی ادمین** هدایت گردد تا هیچ پیامی بی‌پاسخ نماند.
  * در `SellerPanel` (بخش ۲ ← تب گفتگوی مشتریان): اگر `user.allowDirectChat !== true` باشد، بنر واضح اطلاع‌رسانی نمایش داده شود که دسترسی چت مستقیم این غرفه توسط مدیرکل غیرفعال است (اما تاریخچه گفتگوهای قبلی و پیام‌های همگانی ادمین همچنان قابل مشاهده باشند).
  * در `server.ts`: پشتیبانی از مسیریابی تردها با اعتبارسنجی مجوز هر فروشنده (عدم ارسال پیام مستقیم جدید به فروشنده‌ای که دسترسی او بسته است و هدایت امن به ادمین).

#### ۵.۲. بخش مدیریت و مسدودسازی مشتریان در پنل ادمین (معادل بند ۴)
* **تغییرات دیتابیس و مدل داده:**
  * افزودن ستون `ban_reason text` به جدول `public.users` (در کنار `is_suspended boolean` موجود) و فیلدهای `banReason?: string` و آمار مرتبط در پنل مدیریت.
* **تغییرات پنل ادمین (`AdminPanel` بخش ۱):**
  * افزودن تب مستقل **«مشتریان و خریداران» (`customers`)** در بخش ۱ پنل ادمین (جدای از تب «فروشگاه‌ها و غرفه‌ها» و «تغییر نقش کل کاربران»).
  * در این تب فهرست همه کاربران با نقش `visitor` همراه با جستجو (نام، ایمیل، تلفن)، فیلتر وضعیت (`همه` / `فعال` / `مسدودشده`) و اطلاعات هر مشتری نمایش داده می‌شود:
    * نام، ایمیل، شماره تماس (`phoneNumber`)، شهر/موقعیت (`location`)، تاریخ عضویت، تعداد سفارش‌ها و مجموع مبلغ سفارش‌های ثبت‌شده (خوانده‌شده از جدول `orders`).
  * **اقدامات ادمین روی هر مشتری:**
    1. **مسدودسازی / رفع مسدودیت (`Ban / Unban`):** با قابلیت ثبت دلیل مسدودیت (`banReason`) و تایید امن (`requestAppConfirm`)؛ وضعیت بلافاصله در جدول `public.users` ذخیره شده و لاگ `USER_BANNED` / `USER_UNBANNED` در سرور ثبت می‌گردد.
    2. **ارسال پیام مستقیم از ادمین به مشتری:** باز کردن سریع ترد پشتیبانی یا ارسال پیام مستقیم برای آن مشتری از داخل همان ردیف (متصل به `ContactMessagesContext` / `ContactMessagesPanel`).
* **اعمال محدودیت روی حساب مسدودشده (Client + Security Guards):**
  * در `AuthContext`: اگر کاربری پس از ورود یا هنگام بازیابی نشست دارای `isSuspended === true` باشد، نشست او مسدود شده و پیام خطای حاوی دلیل مسدودیت (در صورت ثبت `banReason`) نمایش داده می‌شود.
  * جلوگیری از ثبت نظر (`ProductReviewsModal` / `addReview`)، ارسال پیام چت (`sendChatMessage` / `ContactMessagesContext`)، ثبت پیام تماس (`submitContactMessage`) و ثبت سفارش (`orders`) توسط کاربران مسدودشده با چک سمت کلاینت و بررسی در API سرور (`server.ts`).

#### ۵.۳. ارسال پیام همگانی (Broadcast) توسط ادمین (معادل بند ۵)
* **تغییرات دیتابیس و مدل داده:**
  * افزودن ستون `broadcast_scope text check (broadcast_scope in ('sellers', 'customers', 'all'))` و در صورت نیاز `broadcast_title text` روی جدول `public.chat_messages` (و پشتیبانی از ایندکس `idx_chat_messages_broadcast_scope`).
  * پشتیبانی از فیلد `broadcastScope?: 'sellers' | 'customers' | 'all'` در تایپ `ChatMessage` و `server.ts`.
* **تغییرات پنل ادمین (`ContactMessagesPanel`):**
  * افزودن بخش/مودال یا پنل اختصاصی **«ارسال پیام همگانی (Broadcast)»** در پنل ارتباطات ادمین.
  * انتخاب هدف ارسال از بین ۳ گزینه دقیق:
    1. **فقط همه فروشندگان (`sellers`)**
    2. **فقط همه مشتریان (`customers`)**
    3. **هر دو گروه — فروشندگان و مشتریان (`all`)**
  * وارد کردن متن پیام (و عنوان کوتاه اختیاری) + دکمه ارسال با تایید نهایی (`requestAppConfirm`) و نمایش تاریخچه پیام‌های همگانی ارسال‌شده برای ادمین همراه با ثبت لاگ سرور (`ADMIN_BROADCAST_SENT`).
* **نمایش پیام‌های همگانی برای دریافت‌کنندگان:**
  * در **`SellerPanel`** (بخش ۲ ← تب گفتگوی مشتریان / صندوق اعلانات): نمایش بخش ویژه **«اطلاعیه‌ها و پیام‌های مدیریت»** شامل پیام‌های دارای `broadcast_scope in ('sellers', 'all')` با نشانگر پیام خوانده‌نشده.
  * در **`FloatingChatWidget`** (برای مشتریان و بازدیدکنندگان لاگین‌شده یا مهمان): نمایش بنر یا کارت اعلانات مدیریت برای پیام‌های `broadcast_scope in ('customers', 'all')` در بالای لیست گفتگوی پشتیبانی تا تمام اطلاعیه‌ها بدون نیاز به ایجاد ترد جداگانه به دست کاربران برسد.

#### ۵.۴. اسکریپت SQL مورد نیاز برای فاز ۵ (در اجرای فاز ۵ به فایل `migrations/phase5_communications_customers_broadcast.sql` منتقل می‌شود)
```sql
-- Phase 5 SQL Blueprint (Per-Seller Chat Permission, Customer Ban Reason & Broadcast Messages)

-- 1) Per-seller direct chat permission & optional ban reason on users
alter table if exists public.users
  add column if not exists allow_direct_chat boolean not null default false,
  add column if not exists ban_reason text;

-- 2) Broadcast support on chat_messages
alter table if exists public.chat_messages
  add column if not exists broadcast_scope text,
  add column if not exists broadcast_title text;

alter table if exists public.chat_messages
  drop constraint if exists chat_messages_broadcast_scope_check;

alter table if exists public.chat_messages
  add constraint chat_messages_broadcast_scope_check
  check (broadcast_scope is null or broadcast_scope in ('sellers', 'customers', 'all'));

create index if not exists idx_chat_messages_broadcast_scope on public.chat_messages(broadcast_scope);
```

---

### فاز ۶: صفحات مستقل وب‌سایت، خطای ۴۰۴ و سیستم بکاپ/بازیابی ZIP (اولویت ۶) — ✅ تکمیل‌شده

> **وضعیت اجرا:** فاز ۶ به‌طور کامل پیاده‌سازی شد: صفحات تمام‌صفحه سئومحور `/about` (`AboutPage.tsx`)، `/contact` (`ContactPage.tsx`)، `/blog` و `/blog/:slug` (`BlogPage.tsx` با اسکیمای JSON-LD نوع `Article`)، صفحه اختصاصی `NotFoundPage` (`404` با `noindex`) و لینک‌دهی در `GlobalNavigation` / `Gateway` / `DecorGateway` / `CategorySelection` / `sitemap.xml`، به‌علاوه سیستم کامل خروجی و بازیابی دوعاملی ZIP روی سرور (`server.ts`: `/api/admin/backup/export`, `/preview`, `/restore`) و کارت‌های عملیاتی تب «نگهداری پایگاه‌داده» در `AdminPanel.tsx`. (برای اجرای عملیات بکاپ/بازیابی، تنظیم `SUPABASE_SERVICE_ROLE_KEY` در `.env` سرور ضروری است.)

هدف فاز ۶ **تبدیل بخش‌های محتوایی به صفحات کامل و سئوپذیر با آدرس مستقل**، **مدیریت حرفه‌ای مسیرهای نامعتبر (۴۰۴)** و **راه‌اندازی سیستم امن و کامل بکاپ‌گیری و بازیابی ZIP روی سرور** است.

> **وضعیت Supabase در فاز ۶:** تغییر جدول جدیدی در SQL نیاز نیست، اما برای عملیات استخراج و بازیابی کامل بکاپ روی سرور (`server.ts`) نیاز به تنظیم متغیر محیطی کلید سرویس **`SUPABASE_SERVICE_ROLE_KEY`** در فایل `.env` سرور خواهد بود (این کلید منحصراً روی سرور باقی می‌ماند و هرگز در فرانت‌اند یا `VITE_*` قرار نمی‌گیرد).

#### ۶.۱. صفحات مستقل درباره ما، تماس با ما، وبلاگ و صفحه اختصاصی ۴۰۴ (معادل بند ۱۳)
* **تغییرات مسیریابی (`App.tsx` و `SEO.tsx`):**
  * استخراج کامل صفحات از مودال `AboutAndContactModal.tsx` به صفحات تمام‌صفحه با طراحی هماهنگ با پاساژ دکور و نوار ناوبری سراسری (`GlobalNavigation`):
    * **`/about` (صفحه درباره ما):** معرفی پلتفرم NPV، قابلیت‌های AR و شبیه‌سازی سه‌بعدی، مزایای همکاری با غرفه‌ها، آمار و مسیرهای دسترسی سریع + تگ‌های سئو (`title`, `description`, `og:*`, `BreadcrumbList`).
    * **`/contact` (صفحه تماس با ما):** اطلاعات تماس رسمی، فرم ثبت پیام تماس متصل به `ContactMessagesContext` (با مسدودیت حساب‌های Ban شده از فاز ۵)، دسترسی سریع به چت آنلاین و ساعات پاسخگویی.
    * **`/blog` و `/blog/:slug` (صفحه مجله تخصصی و صفحه مستقل هر مقاله):** فهرست قابل فیلتر و جستجوی مقالات `magazine_articles` در `/blog` و نمایش تمام‌صفحه مقاله با URL اختصاصی `/blog/:slug`، متاتگ‌های پویا، تصویر کاور، زمان مطالعه، کلمات کلیدی و اسکیمای JSON-LD نوع `Article` در `SEO.tsx`.
  * **لینک‌دهی در ناوبری و فوتر:** اتصال دکمه‌ها و لینک‌های فوتر/منوی `Gateway`، `DecorGateway`، `CategorySelection` و `GlobalNavigation` به مسیرهای واقعی `/about`، `/contact` و `/blog` با `history.pushState` (و حفظ سازگاری نرم در صورت باز کردن مستقیم آدرس‌ها).
* **صفحه اختصاصی ۴۰۴ و موارد یافت‌نشده (`NotFoundPage`):**
  * به‌جای بازگشت مبهم به صفحه اصلی برای مسیرهای اشتباه، در حالت‌های زیر صفحه استاندارد و زیبا **`۴۰۴ — صفحه یا مورد نظر یافت نشد`** نمایش داده شود:
    1. آدرس‌های نامعتبر و تعریف‌نشده (`window.location.pathname` ناشناس)
    2. محصول ناموجود، حذف‌شده یا دارای شناسه نامعتبر (`/product/:id`)
    3. غرفه نامعتبر یا معلق (`/store/:slug`)
    4. دسته نامعتبر (`/decor/npv/:slug`) یا مقاله ناموجود (`/blog/:slug`)
  * شامل دکمه‌های بازگشت به صفحه اصلی، پاساژ دکوراسیون و جستجوی محصولات (همراه با `<meta name="robots" content="noindex" />` برای مسیرهای خطا).

#### ۶.۲. سیستم بکاپ‌گیری کامل ZIP و بازیابی جایگزین در پنل ادمین (معادل بند ۷)
* **پکیج‌های سرور مورد نیاز:** نصب `archiver` (ساخت فایل ZIP استریم‌شده)، `adm-zip` (باز کردن و خواندن فایل ZIP در بازیابی)، `multer` (دریافت فایل آپلودی `.zip` روی Express) و تایپ‌های `@types/archiver`, `@types/adm-zip`, `@types/multer`.
* **معماری امنیتی و Endpointهای سمت سرور (`server.ts`):**
  * احراز هویت ادمین در هر دو روت با بررسی توکن Supabase (`Authorization: Bearer <access_token>`) و تایید `role === 'admin'` در جدول `public.users`.
  * **۱) خروجی کامل بکاپ (`POST /api/admin/backup/export`):**
    * اتصال با `SUPABASE_SERVICE_ROLE_KEY` در سرور.
    * استخراج داده‌های تمام جداول اصلی به صورت JSON مرتب و استاندارد:
      `users`, `categories`, `store_collections`, `products`, `hero_slides`, `product_reviews`, `contact_messages`, `chat_messages`, `chat_settings`, `cart_items`, `orders`, `order_items`, `magazine_articles`, `virtual_exhibitions`, `decor_scene_calibrations`, `interactions`, `server_logs`.
    * اسکن تمام آدرس‌های تصویر متعلق به باکت‌های Supabase Storage (`products` و موارد مرتبط) و دانلود باینری آن‌ها درون پوشه `storage/` داخل فایل ZIP (همراه با نگاشت مسیر اصلی به مسیر داخل ZIP).
    * تولید فایل `manifest.json` حاوی تاریخ بکاپ، نسخه اسکیما، تعداد رکوردهای هر جدول و تعداد فایل‌های رسانه.
    * ارسال فایل نهایی با نام `npv-full-backup-YYYY-MM-DD.zip` و ثبت لاگ سرور (`ADMIN_BACKUP_EXPORTED`).
  * **۲) بازبینی و بازیابی کامل (`POST /api/admin/backup/preview` و `POST /api/admin/backup/restore`):**
    * مرحله اول (`preview`): آپلود `.zip` ← اعتبارسنجی ساختار و `manifest.json` ← بازگرداندن خلاصه آماری دقیق (تعداد کاربران، محصولات، دسته‌ها، سفارش‌ها، پیام‌ها و تصاویر داخل بکاپ) برای تایید صریح و دو مرحله‌ای ادمین.
    * مرحله دوم (`restore`):
      * آپلود مجدد فایل‌های رسانه داخل `storage/` به باکت `products` در Supabase Storage و به‌روزرسانی لینک‌ها در رکوردها (در صورت تغییر دامنه پروژه).
      * جایگزینی امن و تراکنشی/ترتیبی جداول بر اساس وابستگی کلیدهای خارجی:
        1. پاکسازی جداول فرزند به ترتیب معکوس وابستگی (`order_items` ← `orders` ← `cart_items` ← `product_reviews` ← `products` ← `store_collections` ← `categories` ← سایر جداول مستقل).
        2. درج/به‌روزرسانی (`upsert`) جدول `users` (با محافظت از حفظ حداقل یک ادمین فعال) ← `categories` ← `store_collections` ← `products` ← `hero_slides` ← `orders` ← `order_items` ← `product_reviews` ← `chat_messages` ← `contact_messages` ← `magazine_articles` و سایر جداول.
      * ثبت گزارش کامل نتیجه بازیابی و لاگ سرور (`ADMIN_BACKUP_RESTORED`).
* **رابط کاربری در `AdminPanel` (تب «نگهداری پایگاه‌داده»):**
  * جایگزینی پیام موقت فاز ۶ در تب `maintenance` با ۲ کارت حرفه‌ای:
    1. **کارت دانلود بکاپ کامل (`.zip`):** دکمه تهیه و دانلود مستقیم آرشیو کامل دیتابیس + تصاویر Storage.
    2. **کارت بازیابی از فایل بکاپ (`.zip`):** انتخاب فایل `.zip` ← نمایش پیش‌نمایش دقیق آمار `manifest.json` و هشدار جایگزینی ← تایید دو مرحله‌ای (تایپ عبارت تایید یا `requestAppConfirm`) و نمایش گزارش عملیات پس از اتمام.

---

## بخش سوم: جدول جمع‌بندی تغییرات Supabase به تفکیک فاز

| فاز | وضعیت | جدول‌ها / ستون‌های درگیر | نیاز به اجرای SQL؟ |
| :--- | :---: | :--- | :--- |
| **فاز ۱** | ✅ اجرا و تکمیل‌شده | `users.upload_limit` (پیش‌فرض `10`) و تریگر `handle_new_user` بدون ایمیل هاردکدشده (`migrations/phase1_security_and_defaults.sql`) | بله (انجام شده) |
| **فاز ۲** | ✅ اجرا و تکمیل‌شده | ایجاد `categories` و `store_collections`؛ افزودن `users.max_collections`، `products.category_slug` و `products.collection_id` (`migrations/phase2_categories_collections.sql`) | بله |
| **فاز ۳** | ✅ اجرا و تکمیل‌شده | حذف کامل Base64 و Data URL در کلاینت، فشرده‌سازی خودکار و فرم یکپارچه ۱۰ ردیفه (`migrations/phase3_no_base64_optional.sql`) | اختیاری |
| **فاز ۴** | ✅ اجرا و تکمیل‌شده | افزودن `stock_status`، `out_of_stock_at`، `renewal_deadline_at` به `products`؛ ایجاد جدول `hero_slides` (`migrations/phase4_stock_and_hero_slides.sql`) | بله |
| **فاز ۵** | ✅ اجرا و تکمیل‌شده | افزودن `allow_direct_chat` و `ban_reason` به `users`؛ افزودن `broadcast_scope` و `broadcast_title` به `chat_messages` (`migrations/phase5_communications_customers_broadcast.sql`) | بله |
| **فاز ۶** | ✅ اجرا و تکمیل‌شده | صفحات مستقل `/about`، `/contact`، `/blog`، `/blog/:slug` و `404` + بکاپ/بازیابی کامل ZIP روی سرور (نیازمند `SUPABASE_SERVICE_ROLE_KEY` در `.env`) | خیر |
