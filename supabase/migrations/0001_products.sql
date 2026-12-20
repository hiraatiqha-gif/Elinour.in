-- Elinour: products catalogue, admin membership, product image storage.
-- Run in the Supabase SQL editor (or `supabase db push`).

-- ── Admins ─────────────────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- A signed-in user may check whether *they* are an admin; nothing else.
drop policy if exists "admins: read own row" on public.admins;
create policy "admins: read own row" on public.admins
  for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ── Products ───────────────────────────────────────────────────────────
create table if not exists public.products (
  id                     text primary key,
  slug                   text not null unique,
  name                   text not null,
  category               text not null,
  price                  integer not null check (price >= 0),
  compare_price          integer check (compare_price is null or compare_price >= 0),
  description            text not null default '',
  short_description      text not null default '',
  materials              text[] not null default '{}',
  size                   text,
  weight                 text,
  images                 text[] not null default '{}',
  tags                   text[] not null default '{}',
  featured               boolean not null default false,
  in_stock               boolean not null default true,
  customizable           boolean not null default false,
  whatsapp_checkout_name text,
  sort_order             integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists products_category_idx on public.products (category);
create index if not exists products_tags_idx on public.products using gin (tags);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

alter table public.products enable row level security;

drop policy if exists "products: public read" on public.products;
create policy "products: public read" on public.products
  for select using (true);

drop policy if exists "products: admin write" on public.products;
create policy "products: admin write" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Storage: product images ────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

-- SELECT is required for remove() to work (see 0003).
drop policy if exists "product-images: admin select" on storage.objects;
create policy "product-images: admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product-images: admin insert" on storage.objects;
create policy "product-images: admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product-images: admin update" on storage.objects;
create policy "product-images: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product-images: admin delete" on storage.objects;
create policy "product-images: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
