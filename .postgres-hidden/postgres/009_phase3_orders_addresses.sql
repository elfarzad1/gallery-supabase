begin;

-- 1. Add optional map coordinates (latitude, longitude) to user addresses
alter table if exists public.user_addresses
  add column if not exists latitude double precision;
alter table if exists public.user_addresses
  add column if not exists longitude double precision;

-- 2. Add structured payment method, unique card-to-card receipt number, and shipping coordinates to orders
alter table if exists public.orders
  add column if not exists payment_method text;
alter table if exists public.orders
  add column if not exists receipt_number text;
alter table if exists public.orders
  add column if not exists shipping_latitude double precision;
alter table if exists public.orders
  add column if not exists shipping_longitude double precision;

create unique index if not exists idx_orders_receipt_number_unique
  on public.orders(receipt_number)
  where receipt_number is not null and btrim(receipt_number) <> '';

commit;
