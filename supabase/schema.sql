-- Affiliate Money Machine — Supabase schema (Phase 1)
-- Jalankan di Supabase SQL Editor pada project BARU.
-- RLS menggunakan auth.uid(); tidak ada policy publik/anon.
-- Jangan pernah menaruh service_role key di frontend.

create extension if not exists pgcrypto;

-- Profil pemilik: satu baris per akun Auth.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.affiliate_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null check (platform in ('shopee', 'tiktok')),
  account_label text not null,
  account_handle text,
  status text not null default 'active' check (status in ('active', 'paused', 'disconnected')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  product_url text,
  image_url text,
  category text,
  merchant text,
  price numeric(14,2) check (price is null or price >= 0),
  commission_rate numeric(7,4) check (commission_rate is null or commission_rate between 0 and 100),
  commission_estimate numeric(14,2) check (commission_estimate is null or commission_estimate >= 0),
  source text not null default 'manual' check (source in ('manual', 'shopee', 'tiktok', 'import')),
  status text not null default 'candidate' check (status in ('candidate', 'selected', 'rejected', 'archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid not null,
  affiliate_account_id uuid,
  platform text not null check (platform in ('shopee', 'tiktok')),
  tracking_url text not null,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products(id, user_id) on delete cascade,
  foreign key (affiliate_account_id, user_id) references public.affiliate_accounts(id, user_id) on delete set null (affiliate_account_id),
  unique (id, user_id)
);

create table if not exists public.content_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid,
  platform text not null check (platform in ('shopee', 'tiktok', 'both')),
  content_type text not null default 'video' check (content_type in ('video', 'short_video', 'image', 'caption', 'live_outline')),
  angle text,
  hook text,
  script text,
  caption text,
  call_to_action text,
  hashtags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'review', 'approved', 'rejected', 'used')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products(id, user_id) on delete set null (product_id),
  unique (id, user_id)
);

create table if not exists public.content_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid,
  asset_type text not null check (asset_type in ('image_prompt', 'video_prompt', 'thumbnail_note', 'other')),
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (content_idea_id, user_id) references public.content_ideas(id, user_id) on delete cascade
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  platform text not null check (platform in ('shopee', 'tiktok', 'both')),
  status text not null default 'draft' check (status in ('draft', 'planned', 'ready', 'published', 'paused', 'cancelled')),
  scheduled_at timestamptz,
  published_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.publication_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id uuid,
  platform text not null check (platform in ('shopee', 'tiktok')),
  publication_url text,
  status text not null default 'pending' check (status in ('pending', 'published', 'failed', 'removed')),
  published_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete set null (campaign_id)
);

create table if not exists public.performance_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id uuid,
  product_id uuid,
  report_date date not null,
  platform text not null check (platform in ('shopee', 'tiktok')),
  clicks integer not null default 0 check (clicks >= 0),
  orders integer not null default 0 check (orders >= 0),
  items_sold integer not null default 0 check (items_sold >= 0),
  estimated_commission numeric(14,2) not null default 0 check (estimated_commission >= 0),
  validated_commission numeric(14,2) not null default 0 check (validated_commission >= 0),
  source text not null default 'manual' check (source in ('manual', 'import', 'api')),
  created_at timestamptz not null default now(),
  foreign key (campaign_id, user_id) references public.campaigns(id, user_id) on delete set null (campaign_id),
  foreign key (product_id, user_id) references public.products(id, user_id) on delete set null (product_id),
  unique (id, user_id)
);

create table if not exists public.commission_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null check (platform in ('shopee', 'tiktok')),
  order_reference text,
  product_id uuid,
  order_date date,
  estimated_amount numeric(14,2) not null default 0 check (estimated_amount >= 0),
  validated_amount numeric(14,2) not null default 0 check (validated_amount >= 0),
  status text not null default 'estimated' check (status in ('estimated', 'validated', 'cancelled', 'paid')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products(id, user_id) on delete set null
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.automation_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_type text not null check (task_type in ('content_draft', 'report_import', 'performance_sync', 'notification')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  run_after timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index untuk query dashboard dan relasi.
create index if not exists idx_affiliate_accounts_user on public.affiliate_accounts(user_id, platform);
create index if not exists idx_products_user_status on public.products(user_id, status, created_at desc);
create index if not exists idx_affiliate_links_user_product on public.affiliate_links(user_id, product_id);
create index if not exists idx_content_ideas_user_status on public.content_ideas(user_id, status, created_at desc);
create index if not exists idx_campaigns_user_schedule on public.campaigns(user_id, scheduled_at);
create index if not exists idx_publication_logs_user_created on public.publication_logs(user_id, created_at desc);
create index if not exists idx_performance_daily_user_date on public.performance_daily(user_id, report_date desc);
create index if not exists idx_commission_records_user_date on public.commission_records(user_id, order_date desc);
create index if not exists idx_activity_logs_user_created on public.activity_logs(user_id, created_at desc);
create index if not exists idx_automation_queue_user_status on public.automation_queue(user_id, status, run_after);

-- updated_at trigger function (invoker; tidak memakai SECURITY DEFINER).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'affiliate_accounts', 'products', 'affiliate_links',
    'content_ideas', 'campaigns', 'commission_records', 'automation_queue'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Aktifkan RLS pada SEMUA tabel.
alter table public.profiles enable row level security;
alter table public.affiliate_accounts enable row level security;
alter table public.products enable row level security;
alter table public.affiliate_links enable row level security;
alter table public.content_ideas enable row level security;
alter table public.content_assets enable row level security;
alter table public.campaigns enable row level security;
alter table public.publication_logs enable row level security;
alter table public.performance_daily enable row level security;
alter table public.commission_records enable row level security;
alter table public.activity_logs enable row level security;
alter table public.automation_queue enable row level security;

-- Hapus policy dengan nama yang sama agar skrip aman dijalankan ulang.
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- CRUD pribadi untuk tabel operasional.
do $$
declare
  t text;
begin
  foreach t in array array[
    'affiliate_accounts', 'products', 'affiliate_links', 'content_ideas',
    'content_assets', 'campaigns', 'publication_logs', 'performance_daily',
    'commission_records', 'automation_queue'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t
    );
  end loop;
end $$;

-- Audit log: hanya dapat dibaca dan ditambahkan pemilik; tidak dapat diedit/dihapus
-- melalui client authenticated agar jejak aktivitas tidak mudah dimanipulasi.
drop policy if exists "activity_logs_select_own" on public.activity_logs;
drop policy if exists "activity_logs_insert_own" on public.activity_logs;
drop policy if exists "activity_logs_update_own" on public.activity_logs;
drop policy if exists "activity_logs_delete_own" on public.activity_logs;
create policy "activity_logs_select_own" on public.activity_logs for select to authenticated using (user_id = (select auth.uid()));
create policy "activity_logs_insert_own" on public.activity_logs for insert to authenticated with check (user_id = (select auth.uid()));

-- Berikan hak akses tabel hanya ke role authenticated (RLS tetap menjadi pagar utama).
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.affiliate_accounts, public.products, public.affiliate_links,
  public.content_ideas, public.content_assets, public.campaigns,
  public.publication_logs, public.performance_daily, public.commission_records,
  public.automation_queue
to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.activity_logs to authenticated;

-- Tidak membuat policy untuk anon. Jangan menambahkan policy anon/public.
