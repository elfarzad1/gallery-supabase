# محیط PostgreSQL و اجرای Docker (کاملاً مستقل از Supabase)

برنامه اکنون به‌صورت کامل به **PostgreSQL 16 + فضای فایل محلی (`/media` روی مسیر `APP_DATA_DIR/uploads`)** مهاجرت داده شده است و تمام وابستگی‌ها، کلیدها و مسیرهای Supabase از کد حذف شده‌اند.

## نکات مهم امنیتی پیش از اجرا

1. برای استقرار جدید، فایل `.env.postgres.example` را با نام `.env.postgres` کپی کنید و مقادیر زیر را با کلیدهای تصادفی یکتا (`openssl rand -hex 32`) تنظیم نمایید:
   - `KAFPOOSH_DB_PASSWORD`: گذرواژه طولانی و یکتا برای پایگاه داده
   - `APP_DATA_ENCRYPTION_KEY`: کلید ۳۲ بایتی (۶۴ کاراکتر hex) برای رمزنگاری `AES-256-GCM` فایل‌های دیسک سرور (تغییر آن پس از ذخیره داده باعث غیرقابل خواندن شدن فایل‌های رمزنگاری‌شده قبلی می‌شود)
   - `OTP_HASH_SECRET`: کلید ۳۲ بایتی یکتا برای هش امن کدهای OTP موبایل و ایمیل
2. `TRUST_PROXY` به‌طور پیش‌فرض `0` است؛ تنها زمانی آن را `1` کنید که برنامه پشت پراکسی معکوس مورد اعتماد (`compose.https.yml` و `Caddyfile`) اجرا می‌شود و دسترسی مستقیم به پورت `3000` مسدود است.
3. هنگام انتقال روی هاست نهایی با دامنه، مقدار `SITE_DOMAIN` و `ALLOWED_ORIGINS` (مثلاً `https://yourdomain.com,https://www.yourdomain.com`) را در `.env.postgres` تنظیم کنید و پورت‌های ۸۰ و ۴۴۳ را به سرویس Caddy هدایت نمایید.
4. در محیط عملیاتی همیشه `OTP_DEV_MODE=false` نگه دارید و تنظیمات درگاه پیامک (`SMS_*`) یا ایمیل (`RESEND_API_KEY` / `EMAIL_WEBHOOK_URL`) را وارد کنید.

## راه‌اندازی محلی با Docker

۱. پس از ساخت `.env.postgres`، برای راه‌اندازی PostgreSQL و اجرای کانتینر برنامه:

```bash
docker compose --env-file .env.postgres -f compose.postgres.yml --profile app up -d --build
docker compose --env-file .env.postgres -f compose.postgres.yml ps
```

۲. اگر دیتابیس قبلاً با نسخه قدیمی‌تر ساخته شده و حجم `npv_postgres_data` از پیش وجود دارد، فایل‌های مهاجرت جدید (از جمله `005_otp_and_sessions.sql`) را اعمال کنید:

```bash
npm run db:migrate
```

۳. ایجاد حساب مدیر کل اولیه (فقط زمانی که هیچ مدیری وجود ندارد):

```bash
npm run admin:create
```

۴. برای توقف بدون حذف داده‌ها:

```bash
docker compose --env-file .env.postgres -f compose.postgres.yml --profile app stop
```

## اجرای آزمایشی Node بدون کانتینر برنامه (فقط دیتابیس در Docker)

اگر فقط کانتینر `postgres` بالا باشد (`docker compose --env-file .env.postgres -f compose.postgres.yml up -d`):

```bash
npm run dev:local
```

برنامه روی `http://localhost:3000` با دیتابیس PostgreSQL و ذخیره فایل‌ها در `.local-data/uploads` اجرا می‌شود.

## پشتیبان‌گیری کامل و آزمایش بازیابی

برای تهیه نسخه پشتیبان کامل از دیتابیس (`database.dump` شامل `public.*` و `app_private.*`) همراه با فایل‌های رسانه:

```bash
npm run backup:local -- --docker
npm run backup:local -- --host
```

خروجی زیر پوشه `.local-data/backups` ذخیره می‌شود. برای اطمینان از سلامت فایل پشتیبان (تست بازیابی در پایگاه موقت بدون تغییر دیتابیس اصلی):

```bash
npm run backup:test-restore -- ".local-data/backups/<backup-folder>/database.dump"
```
