-- DUO FASHIONS — Initial Categories, Products & Weight-Slab Shipping Rules

insert into public.categories (name, slug, description, display_order) values
  ('Oversized T-shirts', 'oversized-t-shirts', 'Architectural boxy drop-shoulder silhouettes in 250 GSM combed cotton.', 1),
  ('Regular Fit T-shirts', 'regular-fit-t-shirts', 'Tailored everyday essentials crafted from breathable 200 GSM jersey.', 2),
  ('Graphic T-shirts', 'graphic-t-shirts', 'Limited-edition monochrome studio prints on heavyweight silhouettes.', 3),
  ('Plain T-shirts', 'plain-t-shirts', 'Minimalist unbranded luxury blanks engineered for drape and longevity.', 4),
  ('College T-shirts', 'college-t-shirts', 'Custom university batches, society merch, and fest editions.', 5),
  ('Corporate T-shirts', 'corporate-t-shirts', 'Refined team apparel with precision custom branding.', 6),
  ('Custom Printed T-shirts', 'custom-printed-t-shirts', 'Design your own front and back artwork in our live 3D studio.', 7)
on conflict (slug) do nothing;

insert into public.shipping_rules (name, min_weight_grams, max_weight_grams, base_charge, extra_weight_step_grams, extra_charge_per_step, is_active, sort_order) values
  ('Standard Parcel (0–500g)', 0, 500, 79, null, null, true, 1),
  ('Medium Parcel (501–1000g)', 501, 1000, 129, null, null, true, 2),
  ('Heavy Parcel (1001–1500g)', 1001, 1500, 179, null, null, true, 3),
  ('Studio Box (1501–2000g)', 1501, 2000, 229, null, null, true, 4),
  ('Bulk Dispatch (Above 2000g)', 2001, null, 229, 500, 50, true, 5);

insert into public.site_settings (
  brand_name,
  support_email,
  support_phone,
  customization_surcharge,
  currency_symbol,
  announcement_text
) values (
  'DUO FASHIONS',
  'atelier@duofashions.com',
  '+91 98765 43210',
  250,
  '₹',
  '3D CUSTOM ATELIER LIVE — UPLOAD ANY PHOTO WITH AUTOMATIC BACKGROUND REMOVAL'
);
