-- AI Travel Content Studio schema baseline.
-- Apply only to the Supabase project explicitly configured for this application.
-- All user-owned rows are isolated by owner_id and RLS.

create extension if not exists pgcrypto;
create schema if not exists extensions;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.brand_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  brand_name text not null,
  tagline text,
  website_url text,
  logo_url text,
  primary_color text not null default '#0F766E',
  secondary_color text not null default '#0F172A',
  default_language text not null default 'id',
  brand_guidelines jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id)
);

create table if not exists public.content_pillars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(owner_id, name)
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  summary text not null,
  country text not null,
  country_code char(2),
  region text,
  starts_at date,
  ends_at date,
  event_type text,
  source_urls jsonb not null default '[]'::jsonb,
  source_evidence jsonb not null default '[]'::jsonb,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','verified','rejected')),
  discovered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(owner_id, title, starts_at, country)
);

create table if not exists public.destinations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  country text not null,
  country_code char(2),
  name text not null,
  region text,
  description text,
  relevance_reason text,
  created_at timestamptz not null default now(),
  unique(owner_id, country, name)
);

create table if not exists public.landmarks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  destination_id uuid not null references public.destinations(id) on delete cascade,
  name text not null,
  description text,
  authenticity_notes text,
  source_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique(owner_id, destination_id, name)
);

create table if not exists public.content_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  trigger_type text not null default 'manual'
    check (trigger_type in ('manual','scheduled','retry')),
  status text not null default 'queued'
    check (status in ('queued','researching','copywriting','generating','completed','failed')),
  started_at timestamptz,
  finished_at timestamptz,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(owner_id, idempotency_key)
);

create table if not exists public.prompt_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  version integer not null default 1 check (version > 0),
  template text not null,
  required_variables text[] not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner_id, name, version)
);

create table if not exists public.travel_contents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  content_run_id uuid references public.content_runs(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  destination_id uuid references public.destinations(id) on delete set null,
  landmark_id uuid references public.landmarks(id) on delete set null,
  content_pillar_id uuid references public.content_pillars(id) on delete set null,
  prompt_template_id uuid references public.prompt_templates(id) on delete set null,
  headline text not null,
  subheadline text not null,
  feature_items text[] not null default '{}',
  cta text not null,
  subject text not null,
  visual_concept text not null,
  visual_description text not null,
  composition text not null,
  layout text not null,
  style text not null,
  color text not null,
  typography text not null,
  lighting text not null,
  mood text not null,
  branding text not null,
  quality text not null default 'high',
  ratio text not null default '4:5',
  negative_prompt text not null default '',
  prompt_final text,
  country text not null,
  destination text not null,
  landmark text not null,
  event_title text not null,
  content_pillar text not null,
  source_urls jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','generated','ready','published','failed')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.generated_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  travel_content_id uuid not null references public.travel_contents(id) on delete cascade,
  asset_type text not null check (asset_type in ('background','final-poster')),
  storage_path text not null,
  mime_type text not null,
  width integer,
  height integer,
  model text not null,
  prompt text not null,
  generation_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(owner_id, storage_path)
);

create table if not exists public.automation_settings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  timezone text not null default 'Asia/Makassar',
  daily_time time not null default '08:00',
  max_runs_per_day integer not null default 1 check (max_runs_per_day between 1 and 10),
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id)
);

create index if not exists events_owner_date_idx on public.events(owner_id, starts_at);
create index if not exists content_runs_owner_created_idx on public.content_runs(owner_id, created_at desc);
create index if not exists travel_contents_owner_created_idx on public.travel_contents(owner_id, created_at desc);
create index if not exists travel_contents_status_idx on public.travel_contents(owner_id, status);
create index if not exists generated_assets_content_idx on public.generated_assets(travel_content_id);

do $$
declare t text;
begin
  foreach t in array array['brand_profiles','content_pillars','automation_settings','travel_contents'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

alter table public.brand_profiles enable row level security;
alter table public.content_pillars enable row level security;
alter table public.events enable row level security;
alter table public.destinations enable row level security;
alter table public.landmarks enable row level security;
alter table public.content_runs enable row level security;
alter table public.prompt_templates enable row level security;
alter table public.travel_contents enable row level security;
alter table public.generated_assets enable row level security;
alter table public.automation_settings enable row level security;

do $$
declare t text;
begin
  foreach t in array array['brand_profiles','content_pillars','events','destinations','landmarks','content_runs','prompt_templates','travel_contents','generated_assets','automation_settings'] loop
    execute format('drop policy if exists %I_owner_select on public.%I', t, t);
    execute format('create policy %I_owner_select on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t, t);
    execute format('drop policy if exists %I_owner_insert on public.%I', t, t);
    execute format('create policy %I_owner_insert on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', t, t);
    execute format('drop policy if exists %I_owner_update on public.%I', t, t);
    execute format('create policy %I_owner_update on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t, t);
    execute format('drop policy if exists %I_owner_delete on public.%I', t, t);
    execute format('create policy %I_owner_delete on public.%I for delete to authenticated using ((select auth.uid()) = owner_id)', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('travel-posters', 'travel-posters', false, 15728640, array['image/png','image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = 15728640,
  allowed_mime_types = array['image/png','image/svg+xml'];

drop policy if exists "travel poster owner read" on storage.objects;
create policy "travel poster owner read" on storage.objects
for select to authenticated using (
  bucket_id = 'travel-posters' and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "travel poster owner insert" on storage.objects;
create policy "travel poster owner insert" on storage.objects
for insert to authenticated with check (
  bucket_id = 'travel-posters' and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "travel poster owner update" on storage.objects;
create policy "travel poster owner update" on storage.objects
for update to authenticated using (
  bucket_id = 'travel-posters' and (storage.foldername(name))[1] = (select auth.uid())::text
) with check (
  bucket_id = 'travel-posters' and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "travel poster owner delete" on storage.objects;
create policy "travel poster owner delete" on storage.objects
for delete to authenticated using (
  bucket_id = 'travel-posters' and (storage.foldername(name))[1] = (select auth.uid())::text
);

comment on schema public is 'AI Travel Content Studio data schema; all application rows are owner-scoped.';
