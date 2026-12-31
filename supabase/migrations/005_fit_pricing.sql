-- DUO FASHIONS Migration 005:
-- Separate Regular Fit & Oversized Fit availability, base price, and per-size pricing per product,
-- plus tracking selected garment fit cleanly on order_items.

alter table public.products
  add column if not exists size_prices jsonb default '{}'::jsonb,
  add column if not exists fit_pricing jsonb default null;

alter table public.order_items
  add column if not exists fit text default null;
