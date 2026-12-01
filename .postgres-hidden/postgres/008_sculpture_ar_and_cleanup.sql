begin;

-- 1. Sculpture AR permission & quota columns on users
alter table if exists public.users
  add column if not exists sculpture_ar_enabled boolean not null default false;
alter table if exists public.users
  add column if not exists sculpture_ar_limit integer not null default 0;

-- 2. GLB model URL & byte size columns on products
alter table if exists public.products
  add column if not exists glb_file_url text;
alter table if exists public.products
  add column if not exists glb_file_size_bytes bigint;

-- 3. Remove legacy repeatable floor-covering / wall-covering categories & normalize any legacy rows safely
delete from public.products where category in ('floor-covering', 'wall-covering');
delete from public.categories where id in ('floor-covering', 'wall-covering') or base_type in ('floor-covering', 'wall-covering');

update public.users
set allowed_categories = array_remove(array_remove(allowed_categories, 'floor-covering'), 'wall-covering')
where 'floor-covering' = any(allowed_categories) or 'wall-covering' = any(allowed_categories);

-- 4. Update base_type check constraint on categories
alter table if exists public.categories drop constraint if exists categories_base_type_check;
alter table if exists public.categories
  add constraint categories_base_type_check check (base_type in ('rug', 'table-rug', 'sculpture'));

-- 5. Seed core Sculpture category if missing
insert into public.categories (
  id, slug, name_fa, name_en, description_fa, description_en, base_type,
  filters_config, hashtags, materials_config, sort_order, is_active, has_size_variants
)
values (
  'sculpture',
  'sculpture',
  'مجسمه و آثار حجمی',
  'Sculpture & 3D Works',
  'آثار حجمی، تندیس‌ها و مجسمه‌های هنری با نمایشگر تعاملی سه‌بعدی و واقعیت افزوده (GLB).',
  'Three-dimensional sculptures & spatial art with interactive GLB viewer and live AR.',
  'sculpture',
  '["color","material","price","collection","hashtags"]'::jsonb,
  '[{"fa":"مجسمه","en":"sculpture"},{"fa":"آثار_حجمی","en":"3d_art"},{"fa":"واقعیت_افزوده","en":"ar_sculpture"}]'::jsonb,
  '[{"value":"bronze","labelFa":"برنز","labelEn":"Bronze"},{"value":"stone","labelFa":"سنگ طبیعی","labelEn":"Natural Stone"},{"value":"ceramic","labelFa":"سرامیک و سفال","labelEn":"Ceramic"},{"value":"wood","labelFa":"چوب","labelEn":"Wood"},{"value":"mixed-media","labelFa":"میکسدمدیا","labelEn":"Mixed Media"}]'::jsonb,
  3,
  true,
  false
)
on conflict (id) do update
set base_type = 'sculpture',
    is_active = true;

commit;
