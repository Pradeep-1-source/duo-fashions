-- DUO FASHIONS — Separate Admin 3D Studio & 3D Orders Configuration
-- Reuses existing public.products table cleanly via is_studio_only without duplicate tables.

alter table public.products
  add column if not exists is_studio_only boolean not null default false;

create index if not exists idx_products_studio_only on public.products(is_studio_only, is_active);

-- Ensure 3D Studio has initial 3D-only blank designs separate from normal catalog products
insert into public.products (
  category_id,
  name,
  slug,
  description,
  base_price,
  price,
  size_prices,
  weight_grams,
  fit,
  is_studio_only,
  is_customizable,
  is_featured,
  is_trending,
  is_new_arrival,
  stock_quantity,
  available_colors,
  available_sizes,
  size_stock,
  is_active
)
select
  (select id from public.categories where slug = 'custom-printed-t-shirts' limit 1),
  'Studio Signature Oversized 3D Blank',
  'studio-oversized-3d-blank',
  '250 GSM heavyweight drop-shoulder cotton engineered exclusively for the live 3D Customizer Studio.',
  499,
  549,
  '{"S":499,"M":499,"L":549,"XL":599,"XXL":649}'::jsonb,
  250,
  'oversized',
  true,
  true,
  false,
  false,
  false,
  200,
  '[{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Pure White","hex":"#FFFFFF"},{"name":"Royal Blue","hex":"#2563EB"},{"name":"Crimson Red","hex":"#DC2626"},{"name":"Soft Lavender","hex":"#A78BFA"}]'::jsonb,
  '["S","M","L","XL","XXL"]'::jsonb,
  '{"S":40,"M":40,"L":40,"XL":40,"XXL":40}'::jsonb,
  true
where not exists (
  select 1 from public.products where slug = 'studio-oversized-3d-blank'
);

insert into public.products (
  category_id,
  name,
  slug,
  description,
  base_price,
  price,
  size_prices,
  weight_grams,
  fit,
  is_studio_only,
  is_customizable,
  is_featured,
  is_trending,
  is_new_arrival,
  stock_quantity,
  available_colors,
  available_sizes,
  size_stock,
  is_active
)
select
  (select id from public.categories where slug = 'custom-printed-t-shirts' limit 1),
  'Studio Essential Regular 3D Blank',
  'studio-regular-3d-blank',
  '200 GSM breathable combed cotton crew neck tailored for bespoke front & back 3D printing.',
  449,
  499,
  '{"S":449,"M":449,"L":499,"XL":549,"XXL":599}'::jsonb,
  200,
  'regular',
  true,
  true,
  false,
  false,
  false,
  200,
  '[{"name":"Jet Black","hex":"#18181B"},{"name":"Pure White","hex":"#FFFFFF"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Crimson Red","hex":"#DC2626"},{"name":"Royal Blue","hex":"#2563EB"}]'::jsonb,
  '["S","M","L","XL","XXL"]'::jsonb,
  '{"S":40,"M":40,"L":40,"XL":40,"XXL":40}'::jsonb,
  true
where not exists (
  select 1 from public.products where slug = 'studio-regular-3d-blank'
);

insert into public.product_images (product_id, storage_path, url, alt_text, is_primary, display_order)
select p.id, '', v.url, v.alt_text, true, 1
from (values
  ('studio-oversized-3d-blank', '/images/hanging-plain-duo.jpg', 'Studio Signature Oversized 3D Blank'),
  ('studio-regular-3d-blank', '/images/hanging-black-front.jpg', 'Studio Essential Regular 3D Blank')
) as v(slug, url, alt_text)
join public.products p on p.slug = v.slug
where not exists (
  select 1 from public.product_images pi where pi.product_id = p.id
);
