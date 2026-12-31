-- DUO FASHIONS — Complete PostgreSQL Schema & Row Level Security
-- Run this migration in Supabase SQL Editor or via Supabase CLI

create extension if not exists "pgcrypto";

-- 1. admin_users
create table if not exists public.admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default 'Administrator',
  role text not null default 'admin' check (role in ('super_admin', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Helper function to verify admin membership without RLS recursion
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where id = auth.uid() and is_active = true
  );
$$;

-- 2. categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  display_order int not null default 0,
  image_url text,
  created_at timestamptz not null default now()
);

-- 3. products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  compare_at_price numeric(10, 2),
  weight_grams int not null default 250 check (weight_grams > 0),
  fit text not null default 'oversized' check (fit in ('oversized', 'regular')),
  is_customizable boolean not null default true,
  is_featured boolean not null default false,
  is_trending boolean not null default false,
  is_new_arrival boolean not null default false,
  stock_quantity int not null default 50 check (stock_quantity >= 0),
  available_colors jsonb not null default '[]'::jsonb,
  available_sizes jsonb not null default '["S","M","L","XL"]'::jsonb,
  size_stock jsonb not null default '{}'::jsonb,
  card_bg text,
  print_style text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_slug on public.products(slug);

-- 4. product_images
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null default '',
  url text not null,
  alt_text text not null default '',
  is_primary boolean not null default false,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product on public.product_images(product_id);

-- 5. product_variants
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  color_name text not null,
  color_hex text not null,
  size text not null,
  sku text not null unique,
  stock_quantity int not null default 25 check (stock_quantity >= 0),
  price_adjustment numeric(10, 2) not null default 0,
  created_at timestamptz not null default now(),
  unique(product_id, color_name, size)
);

create index if not exists idx_product_variants_product on public.product_variants(product_id);

-- 6. shipping_rules
create table if not exists public.shipping_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  min_weight_grams int not null check (min_weight_grams >= 0),
  max_weight_grams int,
  base_charge numeric(10, 2) not null check (base_charge >= 0),
  extra_weight_step_grams int,
  extra_charge_per_step numeric(10, 2),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shipping_rules_active on public.shipping_rules(is_active, min_weight_grams);

-- 7. orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  idempotency_key text unique,
  customer_name text not null,
  mobile_number text not null,
  email text,
  full_address text not null,
  city text not null,
  state text not null,
  pincode text not null,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  total_weight_grams int not null check (total_weight_grams >= 0),
  shipping_charge numeric(10, 2) not null check (shipping_charge >= 0),
  grand_total numeric(10, 2) not null check (grand_total >= 0),
  order_status text not null default 'pending' check (order_status in ('pending','confirmed','printing','shipped','delivered','cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  razorpay_order_id text unique,
  razorpay_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_order_number on public.orders(order_number);
create index if not exists idx_orders_status on public.orders(order_status, payment_status);
create index if not exists idx_orders_created_at on public.orders(created_at desc);

-- 8. order_items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  color_name text not null,
  color_hex text not null,
  size text not null,
  quantity int not null check (quantity > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0),
  unit_weight_grams int not null check (unit_weight_grams > 0),
  line_weight_grams int not null check (line_weight_grams > 0),
  is_customized boolean not null default false,
  product_image text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items(order_id);

-- 9. custom_designs
create table if not exists public.custom_designs (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  original_front_path text,
  original_front_url text,
  original_back_path text,
  original_back_url text,
  processed_front_path text,
  processed_front_url text,
  processed_back_path text,
  processed_back_url text,
  final_front_preview_path text,
  final_front_preview_url text,
  final_back_preview_path text,
  final_back_preview_url text,
  selected_color_name text not null,
  selected_color_hex text not null,
  selected_size text not null,
  front_transform jsonb,
  back_transform jsonb,
  bg_removed_front boolean not null default false,
  bg_removed_back boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_custom_designs_item on public.custom_designs(order_item_id);

-- 10. payment_transactions
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  gateway text not null default 'razorpay',
  razorpay_order_id text not null,
  razorpay_payment_id text,
  razorpay_signature text,
  amount numeric(10, 2) not null,
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created','verified','failed','refunded')),
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_tx_order on public.payment_transactions(order_id);
create index if not exists idx_payment_tx_rzp_order on public.payment_transactions(razorpay_order_id);

-- 11. site_settings
create table if not exists public.site_settings (
  id uuid primary key default gen_random_uuid(),
  brand_name text not null default 'DUO FASHIONS',
  support_email text not null default 'duofashion2410@gmail.com',
  support_phone text not null default '+91 82206 20121',
  customization_surcharge numeric(10, 2) not null default 250,
  free_shipping_threshold numeric(10, 2),
  currency_symbol text not null default '₹',
  announcement_text text not null default 'FREE STUDIO FINISHING ON CUSTOM ORDERS ABOVE ₹2,999 — WORLDWIDE DISPATCH',
  customizer_colors jsonb not null default '[{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Coral Ember","hex":"#E85D3F"}]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ==========================================
-- SCHEMA & TABLE GRANTS FOR POSTGREST ROLES
-- ==========================================
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;
grant select on public.categories, public.products, public.product_images, public.product_variants, public.shipping_rules, public.site_settings to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.shipping_rules enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.custom_designs enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.site_settings enable row level security;

-- Public catalog read policies (no login required for customers)
create policy "Public read categories" on public.categories for select using (true);
create policy "Public read active products" on public.products for select using (is_active = true or public.is_admin());
create policy "Public read product images" on public.product_images for select using (true);
create policy "Public read product variants" on public.product_variants for select using (true);
create policy "Public read active shipping rules" on public.shipping_rules for select using (is_active = true or public.is_admin());
create policy "Public read site settings" on public.site_settings for select using (true);

-- Admin-only full access on catalog, shipping, orders, designs, payments, settings
create policy "Admin read admin_users" on public.admin_users for select using (auth.uid() = id or public.is_admin());
create policy "Admin manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin manage products" on public.products for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin manage product_images" on public.product_images for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin manage product_variants" on public.product_variants for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin manage shipping_rules" on public.shipping_rules for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin manage site_settings" on public.site_settings for all using (public.is_admin()) with check (public.is_admin());

-- Orders, Order Items, Custom Designs, Payment Transactions:
-- Strictly NO public SELECT so customers cannot read other customers' private order data!
-- Creation & verification happen via server-side API / Edge Functions using service_role key.
create policy "Admin read and update orders" on public.orders for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin read order_items" on public.order_items for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin read custom_designs" on public.custom_designs for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin read payment_transactions" on public.payment_transactions for all using (public.is_admin()) with check (public.is_admin());

-- Storage Buckets (run once)
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('custom-artworks', 'custom-artworks', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('custom-previews', 'custom-previews', true) on conflict (id) do nothing;

-- Storage Policies
create policy "Public view product images" on storage.objects for select using (bucket_id = 'product-images');
create policy "Admin upload product images" on storage.objects for insert with check (bucket_id = 'product-images' and public.is_admin());
create policy "Admin delete product images" on storage.objects for delete using (bucket_id = 'product-images' and public.is_admin());

-- Guests can upload custom artwork files during customization; only admins can list/download original artworks via signed URLs or admin role
create policy "Guest upload custom artworks" on storage.objects for insert with check (bucket_id in ('custom-artworks', 'custom-previews'));
create policy "Public view custom previews" on storage.objects for select using (bucket_id = 'custom-previews');
create policy "Admin view all custom artworks" on storage.objects for select using (bucket_id = 'custom-artworks' and public.is_admin());
