# DUO FASHIONS — 3D Custom Streetwear E-Commerce Platform

Production-ready full-stack 3D custom T-shirt storefront built with React, Vite, TypeScript, Tailwind CSS, Framer Motion, Three.js / React Three Fiber, `@imgly/background-removal`, Supabase (PostgreSQL, Auth, Storage, Edge Functions), Razorpay, and Vercel Serverless API routes.

## 1. 3D Garment Asset Architecture (`public/models/`)

The platform uses real binary `.glb` 3D garment models generated via `npm run generate:models`:
- `public/models/tshirt-oversized.glb` (250 GSM Oversized Drop-Shoulder silhouette)
- `public/models/tshirt-regular.glb` (200 GSM Tailored Regular Fit silhouette)

Each `.glb` contains clean named meshes registered in `src/lib/three/modelAssets.ts`:
- `FrontPanel` (non-distorting planar chest UV `[0..1]`)
- `BackPanel` (non-distorting planar back UV `[0..1]`, horizontally oriented)
- `LeftSleeve`, `RightSleeve`, `CollarRib`, `HemLip`, `InnerNeckBacking`

To swap in external Marvelous Designer / Blender `.glb` garments, replace the `.glb` files in `public/models/` and match the mesh names in `src/lib/three/modelAssets.ts`.

## 2. Environment Setup

Copy `.env.example` to `.env.local` (and configure in Vercel Project Settings):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_RAZORPAY_KEY_ID` (safe frontend keys)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (server-side secrets only)

## 3. Supabase Database & Security

Run `supabase/migrations/001_initial_schema.sql` followed by `supabase/seed.sql` in your Supabase SQL Editor.
To promote an Auth user to Administrator:
```sql
insert into public.admin_users (id, email, full_name, role)
values ('<auth-user-uuid>', 'admin@duofashions.com', 'Administrator', 'super_admin');
```

## 4. Development & Build

```bash
npm install
npm run generate:models
npm run dev
npm run build
```
