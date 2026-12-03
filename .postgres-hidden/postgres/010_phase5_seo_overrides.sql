begin;

create table if not exists public.seo_overrides (
  entity_key text primary key,
  entity_type text not null default 'homepage',
  entity_id text not null default '',
  canonical_path text,
  title_fa text,
  title_en text,
  meta_description_fa text,
  meta_description_en text,
  og_title text,
  og_description text,
  focus_keywords jsonb not null default '[]'::jsonb,
  improvement_notes_fa jsonb not null default '[]'::jsonb,
  model text,
  updated_by text,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_seo_overrides_path
  on public.seo_overrides(canonical_path);

create table if not exists public.seo_settings (
  setting_key text primary key,
  setting_value jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

commit;
