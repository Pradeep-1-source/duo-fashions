-- DUO FASHIONS — Feature Upgrade Migration (Delivery Estimate, Regional Weight Shipping, Size-Wise Pricing, WhatsApp, Custom Price Confirmation)

-- 1. Products: base_price, size_prices map, per-product delivery estimate
alter table public.products
  add column if not exists base_price numeric(10, 2),
  add column if not exists size_prices jsonb not null default '{}'::jsonb,
  add column if not exists delivery_estimate text;

update public.products
set base_price = price
where base_price is null;

-- 2. Site Settings: default delivery estimate & WhatsApp configuration
alter table public.site_settings
  add column if not exists default_delivery_estimate text not null default '5–8 Business Days',
  add column if not exists whatsapp_number text not null default '8220620121',
  add column if not exists whatsapp_message text not null default 'Hello DUO FASHIONS, I need help with your T-shirt products and customization.';

update public.site_settings
set
  default_delivery_estimate = coalesce(nullif(default_delivery_estimate, ''), '5–8 Business Days'),
  whatsapp_number = coalesce(nullif(whatsapp_number, ''), '8220620121'),
  whatsapp_message = coalesce(nullif(whatsapp_message, ''), 'Hello DUO FASHIONS, I need help with your T-shirt products and customization.');

-- 3. Shipping Rules: state/city/zone matching columns
alter table public.shipping_rules
  add column if not exists region_type text not null default 'weight_only' check (region_type in ('state', 'city_state', 'zone_north', 'weight_only')),
  add column if not exists state_name text,
  add column if not exists city_name text;

-- Clear old generic shipping rules only if regional rules have not been seeded yet,
-- and insert clean non-conflicting regional shipping configuration
do $$
begin
  if not exists (
    select 1 from public.shipping_rules where region_type in ('state', 'city_state', 'zone_north')
  ) then
    delete from public.shipping_rules;

    insert into public.shipping_rules (name, region_type, state_name, city_name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order) values
      ('Tamil Nadu (0–1 KG)', 'state', 'Tamil Nadu', null, 0, 1000, 60, null, null, true, 1),
      ('Tamil Nadu (Above 1 KG – 2 KG)', 'state', 'Tamil Nadu', null, 1001, 2000, 120, null, null, true, 2),
      ('Bangalore, Karnataka (0–1 KG)', 'city_state', 'Karnataka', 'Bangalore', 0, 1000, 90, null, null, true, 3),
      ('Karnataka (Other Cities, 0–1 KG)', 'state', 'Karnataka', null, 0, 1000, 90, null, null, true, 4),
      ('Kerala (0–1 KG)', 'state', 'Kerala', null, 0, 1000, 90, null, null, true, 5),
      ('Hyderabad, Telangana (0–1 KG)', 'city_state', 'Telangana', 'Hyderabad', 0, 1000, 90, null, null, true, 6),
      ('North India (0–1 KG)', 'zone_north', 'North India', null, 0, 1000, 200, null, null, true, 7);
  end if;
end $$;

-- 4. Orders: structured address fields, delivery estimate & custom price confirmation workflow
alter table public.orders
  add column if not exists door_number text,
  add column if not exists street text,
  add column if not exists area text,
  add column if not exists delivery_estimate text,
  add column if not exists price_confirmation_required boolean not null default false,
  add column if not exists approved_final_price numeric(10, 2),
  add column if not exists admin_price_notes text;

alter table public.orders drop constraint if exists orders_order_status_check;
alter table public.orders add constraint orders_order_status_check
  check (order_status in ('pending','price_confirmation_required','price_approved','confirmed','printing','shipped','delivered','cancelled'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('pending','awaiting_confirmation','paid','failed','refunded'));
