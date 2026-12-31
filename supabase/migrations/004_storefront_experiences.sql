-- DUO FASHIONS Migration 004:
-- Size Charts, Trust Announcement Strip, Brand Experience Section,
-- Seasonal Offer Popups, Recent Paid-Order City Feed (No PII), & Support Email Update

alter table public.site_settings
  add column if not exists default_delivery_estimate text default '5–8 Business Days',
  add column if not exists whatsapp_number text default '8220620121',
  add column if not exists whatsapp_message text default 'Hello DUO FASHIONS, I need help with your T-shirt products and customization.',
  add column if not exists size_chart_regular_url text default '/images/size-chart-duo.jpg',
  add column if not exists size_chart_oversized_url text default '/images/size-chart-duo.jpg',
  add column if not exists trust_bar_enabled boolean not null default true,
  add column if not exists trust_labels jsonb not null default '[
    {"id":"trust-1","label":"Trusted Quality","icon":"shield","enabled":true,"order":1},
    {"id":"trust-2","label":"Premium Printed T-Shirts","icon":"sparkles","enabled":true,"order":2},
    {"id":"trust-3","label":"Secure Online Payments","icon":"lock","enabled":true,"order":3},
    {"id":"trust-4","label":"Fast & Reliable Shipping","icon":"truck","enabled":true,"order":4},
    {"id":"trust-5","label":"Custom Designs Available","icon":"palette","enabled":true,"order":5},
    {"id":"trust-6","label":"Dedicated Customer Support","icon":"headphones","enabled":true,"order":6}
  ]'::jsonb,
  add column if not exists brand_experience jsonb not null default '{
    "enabled": true,
    "heading": "Experience DUO FASHIONS",
    "description": "Discover premium printed T-shirts, explore our latest collections and create a style that represents you.",
    "image_url": "/images/hero-duo-1.jpg",
    "primary_cta_label": "Shop Collection",
    "primary_cta_url": "/shop",
    "secondary_cta_label": "Contact Us",
    "secondary_cta_url": "/contact",
    "show_store_visit": false,
    "store_title": "",
    "store_address": "",
    "store_hours": ""
  }'::jsonb,
  add column if not exists seasonal_offers jsonb not null default '[]'::jsonb,
  add column if not exists recent_purchase_enabled boolean not null default true,
  add column if not exists recent_purchase_interval_seconds integer not null default 12;

-- Update public contact email & phone across existing site_settings rows (never alters Auth login email)
update public.site_settings
set support_email = 'duofashion2410@gmail.com'
where support_email is null
   or support_email = ''
   or support_email = 'atelier@duofashions.com';

update public.site_settings
set support_phone = '+91 82206 20121'
where support_phone is null
   or support_phone = ''
   or support_phone = '+91 98765 43210';

-- Anonymized public RPC returning ONLY city + item name + created_at for genuine paid orders
create or replace function public.get_recent_purchase_cities(limit_count integer default 10)
returns table (
  city text,
  item_name text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    initcap(trim(o.city)) as city,
    coalesce(
      (
        select oi.product_name
        from public.order_items oi
        where oi.order_id = o.id
        order by oi.id asc
        limit 1
      ),
      'T-shirt'
    ) as item_name,
    o.created_at
  from public.orders o
  where o.payment_status = 'paid'
    and nullif(trim(o.city), '') is not null
  order by o.created_at desc
  limit greatest(1, least(coalesce(limit_count, 10), 20));
$$;

revoke all on function public.get_recent_purchase_cities(integer) from public;
grant execute on function public.get_recent_purchase_cities(integer) to anon, authenticated, service_role;
