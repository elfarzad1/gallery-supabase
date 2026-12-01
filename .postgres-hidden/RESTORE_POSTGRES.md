# راهنمای بازگشت به PostgreSQL (Restore Guide)

فایل‌های اتصال، اسکریپت‌ها و تنظیمات Docker مربوط به PostgreSQL به‌صورت موقت در پوشه `.postgres-hidden/` نگهداری شده‌اند تا پروژه بدون وابستگی به PostgreSQL روی Vercel و Supabase اجرا و تست شود.

## فایل‌های نگهداری‌شده در این پوشه
- `.postgres-hidden/postgres/` (مهاجرت‌های SQL، ابزارهای بکاپ و اسکریپت‌های تست)
- `.postgres-hidden/backend/` (`localAuth.ts`, `localAuthRoutes.ts`, `localCatalog.ts`, `localCategories.ts`, `localOrders.ts`, `localReviews.ts`, `localAddresses.ts`, `localCoupons.ts`, `localQuestions.ts`, `localStorage.ts`)
- `.postgres-hidden/compose.postgres.yml`, `compose.https.yml`, `Caddyfile`, `Dockerfile`

## مراحل بازگردانی به PostgreSQL
1. فایل‌های داخل `.postgres-hidden/backend/*` را به `backend/` برگردانید.
2. پوشه `.postgres-hidden/postgres` را به ریشه پروژه (`/postgres`) برگردانید.
3. فایل‌های `compose.postgres.yml`، `compose.https.yml`، `Caddyfile` و `Dockerfile` را به ریشه پروژه برگردانید.
4. در ابتدای `server.ts`، ایمپورت `./backend/localPostgresStub` را با ایمپورت‌های اصلی از `./backend/localAuthRoutes`، `./backend/localAuth` و سایر ماژول‌های `backend/local*` جایگزین کنید.
5. متغیرهای `LOCAL_AUTH_MODE=true`، `VITE_LOCAL_AUTH=true` و تنظیمات `KAFPOOSH_DB_*` را در `.env` فعال کنید.
