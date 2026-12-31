-- DUO FASHIONS — Initial Categories, Default Products, Images & Weight-Slab Shipping Rules

insert into public.categories (name, slug, description, display_order) values
  ('Oversized T-shirts', 'oversized-t-shirts', 'Architectural boxy drop-shoulder silhouettes in 250 GSM combed cotton.', 1),
  ('Regular Fit T-shirts', 'regular-fit-t-shirts', 'Tailored everyday essentials crafted from breathable 200 GSM jersey.', 2),
  ('Graphic T-shirts', 'graphic-t-shirts', 'Limited-edition monochrome studio prints on heavyweight silhouettes.', 3),
  ('Plain T-shirts', 'plain-t-shirts', 'Minimalist unbranded luxury blanks engineered for drape and longevity.', 4),
  ('College T-shirts', 'college-t-shirts', 'Custom university batches, society merch, and fest editions.', 5),
  ('Corporate T-shirts', 'corporate-t-shirts', 'Refined team apparel with precision custom branding.', 6),
  ('Custom Printed T-shirts', 'custom-printed-t-shirts', 'Design your own front and back artwork in our live 3D studio.', 7)
on conflict (slug) do nothing;

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order)
select 'Standard Parcel (0–500g)', 0, 500, 79, null, null, true, 1
where not exists (select 1 from public.shipping_rules where name = 'Standard Parcel (0–500g)');

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order)
select 'Medium Parcel (501–1000g)', 501, 1000, 129, null, null, true, 2
where not exists (select 1 from public.shipping_rules where name = 'Medium Parcel (501–1000g)');

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order)
select 'Heavy Parcel (1001–1500g)', 1001, 1500, 179, null, null, true, 3
where not exists (select 1 from public.shipping_rules where name = 'Heavy Parcel (1001–1500g)');

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order)
select 'Studio Box (1501–2000g)', 1501, 2000, 229, null, null, true, 4
where not exists (select 1 from public.shipping_rules where name = 'Studio Box (1501–2000g)');

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order)
select 'Bulk Dispatch (Above 2000g)', 2001, null, 229, 500, 50, true, 5
where not exists (select 1 from public.shipping_rules where name = 'Bulk Dispatch (Above 2000g)');

insert into public.site_settings (
  brand_name,
  support_email,
  support_phone,
  customization_surcharge,
  currency_symbol,
  announcement_text
)
select
  'DUO FASHIONS',
  'duofashion2410@gmail.com',
  '+91 82206 20121',
  250,
  '₹',
  'NEW STREETWEAR DROP LIVE · DESIGN YOUR OWN TEE IN OUR 3D STUDIO'
where not exists (select 1 from public.site_settings);

-- Seed Default Storefront Products & Multi-Image Galleries
with cat as (select id, slug from public.categories)
insert into public.products (
  category_id, name, slug, description, price, compare_at_price, weight_grams, fit,
  is_customizable, is_featured, is_trending, is_new_arrival, stock_quantity,
  available_colors, available_sizes, card_bg, print_style, is_active
) values
  ((select id from cat where slug = 'oversized-t-shirts'), 'El Matador Champion Back-Print Oversized Tee', 'atelier-250gsm-boxy-oversized-tee', 'Heavyweight 250 GSM warm cream oversized streetwear T-shirt featuring a high-definition crimson championship poster back graphic and sleeve detail.', 1499, 1899, 250, 'oversized', true, true, true, true, 120, '[{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Jet Black","hex":"#18181B"},{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Coral Ember","hex":"#E85D3F"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F7F2E8', 'Sports · Back Graphic', true),
  ((select id from cat where slug = 'graphic-t-shirts'), 'Ronin Samurai Anime Back-Print Tee', 'nocturne-archival-drop-shoulder-tee', 'Original anime-inspired Ronin Samurai illustration printed across the full back of our matte jet-black 250 GSM oversized silhouette.', 1699, 2099, 250, 'oversized', true, true, true, true, 85, '[{"name":"Jet Black","hex":"#18181B"},{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Warm Cream","hex":"#F4EFE4"}]'::jsonb, '["S","M","L","XL","XXL"]'::jsonb, '#F3ECE1', 'Anime · Back Print', true),
  ((select id from cat where slug = 'graphic-t-shirts'), 'Studio Sol Geometric Typography Tee', 'studio-sol-geometric-typography-tee', 'Bright architectural Bauhaus typography print in coral orange and cobalt blue on a warm cream 240 GSM oversized cotton base.', 1399, 1699, 240, 'oversized', true, true, true, true, 110, '[{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Coral Ember","hex":"#E85D3F"},{"name":"Cobalt Blue","hex":"#2563EB"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F7EFE6', 'Typography · Front Print', true),
  ((select id from cat where slug = 'oversized-t-shirts'), 'Athletic Club Vintage Acid-Wash Football Tee', 'athletic-club-vintage-acid-wash-tee', 'Enzyme-treated acid-wash charcoal cotton with an authentic worn-in texture and distressed retro football club shield crest.', 1549, 1949, 250, 'oversized', true, true, true, true, 90, '[{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"}]'::jsonb, '["S","M","L","XL","XXL"]'::jsonb, '#EFECE6', 'Acid Wash · Sports', true),
  ((select id from cat where slug = 'regular-fit-t-shirts'), 'Duo Studio Minimal Crest Regular Tee', 'monolith-200gsm-tailored-regular-tee', 'Tailored everyday fit spun from 200 GSM bio-washed ring-spun cotton featuring subtle coral-embroidered chest crest.', 1199, 1499, 200, 'regular', true, false, true, false, 140, '[{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Muted Gold","hex":"#C8B08A"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F4F0E8', 'Regular Fit · Minimal Crest', true),
  ((select id from cat where slug = 'plain-t-shirts'), 'Atelier Heavyweight Essential Plain Tee', 'raw-studio-heavyweight-plain-tee', 'Pure unbranded 250 GSM combed cotton blank with thick double-ribbed crew collar and effortless drape.', 1099, null, 250, 'oversized', true, false, false, true, 160, '[{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Jet Black","hex":"#18181B"},{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Muted Gold","hex":"#C8B08A"}]'::jsonb, '["S","M","L","XL","XXL"]'::jsonb, '#F6F1E7', 'Plain Minimal · 250 GSM', true),
  ((select id from cat where slug = 'college-t-shirts'), 'Campus Collective Custom Batch Tee', 'campus-collective-custom-batch-tee', 'Designed for university fests, graduation cohorts, and design clubs. Durable 220 GSM cotton ready for front & back roster printing.', 999, null, 220, 'oversized', true, false, false, false, 300, '[{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Jet Black","hex":"#18181B"},{"name":"Cobalt Blue","hex":"#2563EB"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F3EFE6', 'College & Fest Edition', true),
  ((select id from cat where slug = 'corporate-t-shirts'), 'Studio Team Uniform Crew Tee', 'atelier-corporate-uniform-crew-tee', 'Refined 200 GSM Supima-blend crew neck crafted for modern tech teams, studios, and corporate offsites.', 1099, null, 200, 'regular', true, false, false, true, 250, '[{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Vintage Charcoal","hex":"#37383C"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F4EFE7', 'Corporate Uniform', true),
  ((select id from cat where slug = 'custom-printed-t-shirts'), '3D Studio Bespoke Custom Print Tee', '3d-studio-bespoke-custom-tee', 'Our flagship canvas for personal expression. Upload front & back artwork or photographs with automatic AI subject cutout and preview in 3D.', 1599, null, 250, 'oversized', true, false, true, true, 180, '[{"name":"Jet Black","hex":"#18181B"},{"name":"Warm Cream","hex":"#F4EFE4"},{"name":"Vintage Charcoal","hex":"#37383C"},{"name":"Coral Ember","hex":"#E85D3F"},{"name":"Cobalt Blue","hex":"#2563EB"},{"name":"Muted Gold","hex":"#C8B08A"}]'::jsonb, '["XS","S","M","L","XL","XXL"]'::jsonb, '#F8F0E5', 'Custom Artwork Ready', true)
on conflict (slug) do nothing;

insert into public.product_images (product_id, storage_path, url, alt_text, is_primary, display_order)
select p.id, '', v.url, v.alt_text, v.is_primary, v.display_order
from (values
  ('atelier-250gsm-boxy-oversized-tee', '/images/hanging-cream-fighter.jpg', 'El Matador Oversized Tee — Back Print', true, 1),
  ('atelier-250gsm-boxy-oversized-tee', '/images/hanging-plain-duo.jpg', 'El Matador Oversized Tee — Front Silhouette', false, 2),
  ('nocturne-archival-drop-shoulder-tee', '/images/hanging-black-anime.jpg', 'Ronin Samurai Anime Tee — Back Graphic', true, 1),
  ('nocturne-archival-drop-shoulder-tee', '/images/hanging-black-front.jpg', 'Ronin Samurai Anime Tee — Front Chest Emblem', false, 2),
  ('studio-sol-geometric-typography-tee', '/images/hanging-cream-typo.jpg', 'Studio Sol Geometric Typography Tee — Front Print', true, 1),
  ('studio-sol-geometric-typography-tee', '/images/hanging-plain-duo.jpg', 'Studio Sol Tee — Back View', false, 2),
  ('athletic-club-vintage-acid-wash-tee', '/images/hanging-acidwash-sports.jpg', 'Athletic Club Vintage Acid-Wash Tee — Front', true, 1),
  ('athletic-club-vintage-acid-wash-tee', '/images/hanging-black-front.jpg', 'Athletic Club Vintage Acid-Wash Tee — Alternate Angle', false, 2),
  ('monolith-200gsm-tailored-regular-tee', '/images/hanging-black-front.jpg', 'Duo Studio Minimal Crest Regular Tee — Front', true, 1),
  ('monolith-200gsm-tailored-regular-tee', '/images/hanging-plain-duo.jpg', 'Duo Studio Minimal Crest Regular Tee — Duo View', false, 2),
  ('raw-studio-heavyweight-plain-tee', '/images/hanging-plain-duo.jpg', 'Atelier Heavyweight Essential Plain Tee', true, 1),
  ('raw-studio-heavyweight-plain-tee', '/images/hanging-black-front.jpg', 'Atelier Heavyweight Essential Plain Tee — Black', false, 2),
  ('campus-collective-custom-batch-tee', '/images/editorial-models-alt.jpg', 'Campus Collective Custom Batch Tee', true, 1),
  ('campus-collective-custom-batch-tee', '/images/hanging-cream-typo.jpg', 'Campus Collective Custom Batch Tee — Graphic', false, 2),
  ('atelier-corporate-uniform-crew-tee', '/images/hanging-black-front.jpg', 'Studio Team Uniform Crew Tee', true, 1),
  ('atelier-corporate-uniform-crew-tee', '/images/hanging-plain-duo.jpg', 'Studio Team Uniform Crew Tee — Duo', false, 2),
  ('3d-studio-bespoke-custom-tee', '/images/hanging-cream-typo.jpg', '3D Studio Bespoke Custom Print Tee', true, 1),
  ('3d-studio-bespoke-custom-tee', '/images/hanging-black-anime.jpg', '3D Studio Bespoke Custom Print Tee — Back Print Example', false, 2)
) as v(slug, url, alt_text, is_primary, display_order)
join public.products p on p.slug = v.slug
where not exists (
  select 1 from public.product_images pi where pi.product_id = p.id and pi.url = v.url
);
