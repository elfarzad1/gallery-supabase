-- Standalone PostgreSQL staging schema: tables and indexes only.
-- No Supabase Auth, RLS, application permissions, or data are included.
-- Keep this database private; do not use it for production yet.

begin;

create table if not exists public.users (
  uid text primary key,
  email text default '',
  display_name text,
  display_name_en text,
  role text not null default 'visitor',
  favorites text[] not null default '{}',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  upload_limit integer not null default 10,
  membership_expires_at bigint,
  is_suspended boolean not null default false,
  phone_number text,
  phone_verified boolean not null default false,
  phone_verified_at bigint,
  location text,
  company_logo text,
  company_slogan text,
  company_description text,
  allowed_categories text[] not null default '{}',
  max_image_size_mb numeric not null default 2.5,
  custom_menu_config jsonb not null default '{}'::jsonb,
  default_language text not null default 'fa',
  max_collections integer not null default 5,
  allow_direct_chat boolean not null default false,
  ban_reason text,
  store_sort_order integer not null default 1000,
  sculpture_ar_enabled boolean not null default false,
  sculpture_ar_limit integer not null default 0
);

create table if not exists public.categories (
  id text primary key,
  slug text unique not null,
  name_fa text not null,
  name_en text not null,
  description_fa text,
  description_en text,
  base_type text not null check (base_type in ('rug', 'table-rug', 'sculpture')),
  filters_config jsonb not null default '["color","material","weave","size","price","collection","hashtags"]'::jsonb,
  hashtags jsonb not null default '[]'::jsonb,
  materials_config jsonb not null default '[]'::jsonb,
  cover_image text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  has_size_variants boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.store_collections (
  id text primary key,
  seller_id text not null references public.users(uid) on delete cascade,
  name_fa text not null,
  name_en text,
  slug text not null,
  description text,
  sort_order integer not null default 0,
  discount_percent integer,
  discount_starts_at bigint,
  discount_ends_at bigint,
  discount_updated_at bigint,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (seller_id, slug)
);

create table if not exists public.products (
  id text primary key,
  seller_id text references public.users(uid) on delete set null,
  seller_name text,
  seller_name_en text,
  title_fa text not null,
  title_en text not null,
  description_fa text,
  description_en text,
  image_url text not null,
  category text not null,
  category_slug text,
  collection_id text,
  collection_name text,
  tags text[] not null default '{}',
  color text not null,
  material text not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  approved boolean not null default true,
  has_nudity boolean not null default false,
  width numeric,
  height numeric,
  price numeric,
  stock_status text not null default 'in_stock'
    check (stock_status in ('in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent')),
  out_of_stock_at bigint,
  renewal_deadline_at bigint,
  discount_percent integer,
  discount_starts_at bigint,
  discount_ends_at bigint,
  discount_updated_at bigint,
  size_variants jsonb not null default '[]'::jsonb,
  glb_file_url text,
  glb_file_size_bytes bigint
);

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

create table if not exists public.interactions (
  id text primary key,
  user_id text,
  product_id text,
  product_title text,
  category text,
  tags text[] not null default '{}',
  action text not null,
  timestamp bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.product_reviews (
  id text primary key,
  product_id text not null,
  product_title text,
  seller_id text,
  seller_name text,
  user_id text not null,
  user_name text,
  user_email text,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null,
  is_flagged_by_ai boolean not null default false,
  ai_moderation_reason text,
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.contact_messages (
  id text primary key,
  user_id text,
  user_name text,
  user_email text,
  sender_name text not null,
  sender_phone text,
  sender_email text,
  message text not null,
  type text not null default 'contact',
  product_ref jsonb,
  status text not null default 'unread',
  reply text,
  replied_at bigint,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.chat_settings (
  id text primary key default 'default',
  allow_seller_chat boolean not null default true,
  cc_seller_chats_to_admin boolean not null default true,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.chat_messages (
  id text primary key,
  thread_id text not null,
  user_id text not null,
  user_name text,
  user_email text,
  sender_role text not null,
  sender_name text,
  target_role text not null default 'admin',
  seller_id text,
  seller_name text,
  routed_to_admin boolean not null default true,
  text text not null default '',
  type text not null default 'chat',
  product_ref jsonb,
  attachment_url text,
  attachment_expires_at bigint,
  broadcast_scope text check (broadcast_scope is null or broadcast_scope in ('sellers', 'customers', 'all')),
  broadcast_title text,
  read_by_admin boolean not null default false,
  read_by_user boolean not null default false,
  read_by_seller boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.cart_items (
  id text primary key,
  user_id text not null,
  product_id text not null,
  quantity integer not null default 1 check (quantity > 0 and quantity <= 99),
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (user_id, product_id)
);

create table if not exists public.orders (
  id text primary key,
  invoice_number text unique not null,
  user_id text,
  customer_name text not null,
  customer_phone text not null,
  shipping_address text not null,
  notes text,
  total_amount numeric not null default 0,
  status text not null default 'submitted',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.order_items (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null,
  seller_id text,
  product_title text,
  quantity integer not null default 1,
  unit_price numeric,
  variant_id text,
  variant_label text
);

create table if not exists public.magazine_articles (
  id text primary key,
  slug text unique not null,
  title_fa text not null,
  title_en text,
  category_fa text,
  read_time_fa text,
  target_keywords text[] not null default '{}',
  seo_score integer default 95,
  estimated_monthly_traffic integer default 0,
  summary_fa text,
  content_fa text not null,
  author text,
  cover_image text,
  is_ai_generated boolean not null default false,
  published_at text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.virtual_exhibitions (
  id text primary key,
  owner_user_id text,
  seller_id text,
  title text not null,
  booth_layout_config jsonb not null default '{}'::jsonb,
  product_ids text[] not null default '{}',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.decor_scene_calibrations (
  id text primary key,
  scene_id text not null,
  updated_by text,
  quad_points jsonb not null,
  lighting_preset text,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.server_logs (
  id text primary key,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  iso_timestamp text not null,
  level text not null default 'info',
  category text not null,
  action text not null,
  message text not null,
  actor_id text,
  actor_name text,
  actor_role text,
  target_id text,
  target_type text,
  duration_ms integer,
  ip text,
  metadata jsonb
);

create table if not exists public.otp_challenges (
  id text primary key,
  phone_e164 text not null,
  code_hash text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  expires_at bigint not null,
  consumed_at bigint,
  request_ip text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table if exists public.users add column if not exists display_name_en text;
alter table if exists public.users add column if not exists phone_number text;
alter table if exists public.users add column if not exists phone_verified boolean not null default false;
alter table if exists public.users add column if not exists phone_verified_at bigint;
alter table if exists public.users add column if not exists location text;
alter table if exists public.users add column if not exists company_logo text;
alter table if exists public.users add column if not exists company_slogan text;
alter table if exists public.users add column if not exists company_description text;
alter table if exists public.users add column if not exists allowed_categories text[] default '{}';
alter table if exists public.users add column if not exists max_image_size_mb numeric default 2.5;
alter table if exists public.users add column if not exists custom_menu_config jsonb default '{}'::jsonb;
alter table if exists public.users add column if not exists default_language text default 'fa';
alter table if exists public.users add column if not exists max_collections integer not null default 5;
alter table if exists public.users add column if not exists allow_direct_chat boolean not null default false;
alter table if exists public.users add column if not exists ban_reason text;
alter table if exists public.users add column if not exists store_sort_order integer not null default 1000;
alter table if exists public.users add column if not exists sculpture_ar_enabled boolean not null default false;
alter table if exists public.users add column if not exists sculpture_ar_limit integer not null default 0;
alter table if exists public.categories add column if not exists has_size_variants boolean not null default false;
alter table if exists public.products add column if not exists size_variants jsonb not null default '[]'::jsonb;
alter table if exists public.products add column if not exists glb_file_url text;
alter table if exists public.products add column if not exists glb_file_size_bytes bigint;
alter table if exists public.order_items add column if not exists variant_id text;
alter table if exists public.order_items add column if not exists variant_label text;
alter table if exists public.products add column if not exists seller_name_en text;
alter table if exists public.products add column if not exists category_slug text;
alter table if exists public.products add column if not exists collection_id text;
alter table if exists public.products add column if not exists collection_name text;
alter table if exists public.products add column if not exists width numeric;
alter table if exists public.products add column if not exists height numeric;
alter table if exists public.products add column if not exists price numeric;
alter table if exists public.products add column if not exists has_nudity boolean default false;
alter table if exists public.products add column if not exists stock_status text not null default 'in_stock';
alter table if exists public.products add column if not exists out_of_stock_at bigint;
alter table if exists public.products add column if not exists renewal_deadline_at bigint;
alter table if exists public.products add column if not exists discount_percent integer;
alter table if exists public.products add column if not exists discount_starts_at bigint;
alter table if exists public.products add column if not exists discount_ends_at bigint;
alter table if exists public.products add column if not exists discount_updated_at bigint;
alter table if exists public.store_collections add column if not exists discount_percent integer;
alter table if exists public.store_collections add column if not exists discount_starts_at bigint;
alter table if exists public.store_collections add column if not exists discount_ends_at bigint;
alter table if exists public.store_collections add column if not exists discount_updated_at bigint;
alter table if exists public.chat_messages add column if not exists broadcast_scope text;
alter table if exists public.chat_messages add column if not exists broadcast_title text;
alter table if exists public.chat_messages add column if not exists attachment_expires_at bigint;
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'product_reviews' and column_name = 'moderation_status'
  ) then
    alter table public.product_reviews add column moderation_status text not null default 'approved';
    alter table public.product_reviews alter column moderation_status set default 'pending';
  end if;
end $$;

create index if not exists idx_users_role on public.users(role);
create index if not exists idx_users_email on public.users(email);
create unique index if not exists idx_users_phone_number_unique
  on public.users(phone_number)
  where phone_number is not null and btrim(phone_number) <> '';
create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_base_type on public.categories(base_type);
create index if not exists idx_store_collections_seller_id on public.store_collections(seller_id);
create index if not exists idx_products_seller_id on public.products(seller_id);
create index if not exists idx_products_category on public.products(category);
create index if not exists idx_products_category_slug on public.products(category_slug);
create index if not exists idx_products_collection_id on public.products(collection_id);
create index if not exists idx_products_stock_status on public.products(stock_status);
create index if not exists idx_products_created_at on public.products(created_at desc);
create index if not exists idx_hero_slides_sort_order on public.hero_slides(sort_order asc);
create index if not exists idx_interactions_product_id on public.interactions(product_id);
create index if not exists idx_interactions_user_id on public.interactions(user_id);
create index if not exists idx_product_reviews_product_id on public.product_reviews(product_id);
create index if not exists idx_product_reviews_seller_id on public.product_reviews(seller_id);
create index if not exists idx_product_reviews_created_at on public.product_reviews(created_at desc);
create index if not exists idx_contact_messages_created_at on public.contact_messages(created_at desc);
create index if not exists idx_contact_messages_status on public.contact_messages(status);
create index if not exists idx_chat_messages_thread_id on public.chat_messages(thread_id);
create index if not exists idx_chat_messages_seller_id on public.chat_messages(seller_id);
create index if not exists idx_chat_messages_created_at on public.chat_messages(created_at asc);
create index if not exists idx_chat_messages_broadcast_scope on public.chat_messages(broadcast_scope);
create index if not exists idx_cart_items_user_id on public.cart_items(user_id);
create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_server_logs_created_at on public.server_logs(created_at desc);
create index if not exists idx_server_logs_category on public.server_logs(category);
create index if not exists idx_server_logs_level on public.server_logs(level);
create index if not exists idx_otp_challenges_phone_created on public.otp_challenges(phone_e164, created_at desc);
create index if not exists idx_otp_challenges_expires on public.otp_challenges(expires_at);

create table if not exists public.user_addresses (
  id text primary key,
  user_id text not null,
  label text not null default 'خانه',
  recipient_name text not null,
  recipient_phone text not null,
  province text not null default 'تهران',
  city text not null default 'تهران',
  address text not null,
  postal_code text,
  latitude double precision,
  longitude double precision,
  is_default boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table if exists public.user_addresses add column if not exists latitude double precision;
alter table if exists public.user_addresses add column if not exists longitude double precision;
create index if not exists idx_user_addresses_user_id on public.user_addresses(user_id, is_default desc, updated_at desc);

create table if not exists public.coupons (
  id text primary key,
  code text unique not null,
  title text,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric not null check (discount_value > 0),
  max_discount_amount numeric check (max_discount_amount is null or max_discount_amount >= 0),
  min_order_amount numeric not null default 0 check (min_order_amount >= 0),
  is_active boolean not null default true,
  starts_at bigint,
  expires_at bigint,
  created_by text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists idx_coupons_active_expires on public.coupons(is_active, expires_at);

create table if not exists public.coupon_redemptions (
  id text primary key,
  coupon_id text not null references public.coupons(id) on delete cascade,
  user_id text not null,
  order_id text references public.orders(id) on delete set null,
  discount_amount numeric not null default 0,
  redeemed_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (coupon_id, user_id)
);
create index if not exists idx_coupon_redemptions_user on public.coupon_redemptions(user_id, coupon_id);

create table if not exists public.product_questions (
  id text primary key,
  product_id text not null,
  product_title text not null,
  seller_id text,
  user_id text not null,
  user_name text not null,
  question text not null,
  answer text,
  answered_by_id text,
  answered_by_name text,
  answered_by_role text,
  moderation_status text not null default 'pending',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  answered_at bigint
);
create index if not exists idx_product_questions_product on public.product_questions(product_id, created_at desc);
create index if not exists idx_product_questions_seller on public.product_questions(seller_id, created_at desc);

alter table if exists public.orders add column if not exists request_key_hash text unique;
alter table if exists public.orders add column if not exists request_fingerprint text;
alter table if exists public.orders add column if not exists subtotal_amount numeric;
alter table if exists public.orders add column if not exists coupon_code text;
alter table if exists public.orders add column if not exists coupon_discount_amount numeric not null default 0;
alter table if exists public.orders add column if not exists return_request_status text;
alter table if exists public.orders add column if not exists return_request_type text;
alter table if exists public.orders add column if not exists return_reason text;
alter table if exists public.orders add column if not exists return_admin_note text;
alter table if exists public.orders add column if not exists return_requested_at bigint;
alter table if exists public.orders add column if not exists return_resolved_at bigint;
alter table if exists public.orders add column if not exists payment_method text;
alter table if exists public.orders add column if not exists receipt_number text;
alter table if exists public.orders add column if not exists shipping_latitude double precision;
alter table if exists public.orders add column if not exists shipping_longitude double precision;
create unique index if not exists idx_orders_receipt_number_unique
  on public.orders(receipt_number)
  where receipt_number is not null and btrim(receipt_number) <> '';

commit;

