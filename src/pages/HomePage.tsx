import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, Check, Instagram, Star, Wand2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { ScrollReveal } from '../components/motion/MotionPrimitives';
import ClothingRailHero, { type GarmentKind, type RailGarment } from '@/components/ui/product-rail-gallery';
import { Product } from '../types';

export function HomePage() {
  const { products, categories, loading, catalogError, refreshCatalog } = useStore();
  const navigate = useNavigate();
  const [bulkSubmitted, setBulkSubmitted] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const bestSellers = products.filter((p) => p.is_featured).slice(0, 4);
  const newArrivals = products.filter((p) => p.is_new_arrival).slice(0, 4);
  const oversizedDrops = products.filter((p) => p.fit === 'oversized').slice(0, 4);
  const graphicCollection = products
    .filter(
      (p) =>
        p.category_slug === 'graphic-t-shirts' ||
        p.slug === 'atelier-250gsm-boxy-oversized-tee' ||
        p.slug === 'athletic-club-vintage-acid-wash-tee'
    )
    .slice(0, 4);

  const railItems = useMemo<RailGarment[]>(() => {
    const kindBySlug = (p: Product): GarmentKind => {
      if (p.category_slug === 'corporate-t-shirts') return 'shirt';
      if (p.category_slug === 'college-t-shirts') return 'hoodie';
      if (p.category_slug === 'plain-t-shirts') return 'knit';
      return 'tee';
    };

    return products.map((p) => {
      const sortedImages = [...(p.images ?? [])].sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return (a.display_order ?? 0) - (b.display_order ?? 0);
      });
      const galleryUrls = sortedImages.map((img) => img.url).filter(Boolean);
      const priceText = `₹${p.price.toLocaleString('en-IN')}`;
      const hasDiscount =
        typeof p.compare_at_price === 'number' && p.compare_at_price > p.price;
      const discountPct = hasDiscount
        ? Math.round(((p.compare_at_price! - p.price) / p.compare_at_price!) * 100)
        : 0;

      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        kind: kindBySlug(p),
        color: p.available_colors[0]?.hex || '#141414',
        image: galleryUrls[0],
        backImage: galleryUrls[1],
        galleryImages: galleryUrls,
        tag: priceText,
        priceText,
        compareAtPriceText: hasDiscount
          ? `₹${p.compare_at_price!.toLocaleString('en-IN')}`
          : undefined,
        discountBadge: discountPct > 0 ? `-${discountPct}%` : undefined,
        colors: p.available_colors,
        inStock: p.stock_quantity > 0,
        availabilityText:
          p.stock_quantity > 10
            ? `In Stock · ${p.stock_quantity} left`
            : p.stock_quantity > 0
              ? `Low Stock · Only ${p.stock_quantity} left`
              : 'Out of Stock',
        details: [
          `${p.weight_grams} gsm`,
          p.fit === 'oversized' ? 'Oversized Drop' : 'Regular Fit',
          p.available_sizes.join(' · '),
          p.is_customizable ? '3D Customizable' : 'Ready to Ship',
        ],
      };
    });
  }, [products]);

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBulkSubmitted(true);
  };

  return (
    <div className="bg-[#FBF8F3] text-[#141414] overflow-x-hidden">
      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      {/* 1. HERO SHOWCASE: EDITORIAL BANNER + LIVE PRODUCT RAIL */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-5 pb-10 space-y-6">
        <div className="relative rounded-[26px] overflow-hidden bg-[#F3ECE0] border border-[#E4D9C8] min-h-[380px] lg:min-h-[440px] flex items-end lg:items-center">
          <img
            src="/images/hero-editorial-models.jpg"
            alt="DUO FASHIONS Models Wearing Printed Oversized T-Shirts"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#141414]/82 via-[#141414]/40 to-transparent" />

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 p-7 sm:p-11 lg:p-14 max-w-2xl space-y-4 text-white"
          >
            <span className="inline-block px-4 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E9D9C1]">
              DUO FASHIONS · SEASON 01
            </span>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[58px] font-bold tracking-[-0.02em] leading-[0.98] uppercase">
              WEAR YOUR STYLE.{' '}
              <span className="text-[#D4B990]">MAKE IT YOURS.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#F4EFE6] max-w-lg leading-relaxed">
              Oversized graphic prints, vintage washes, and heavy combed cotton crafted for
              everyday expression—plus our dedicated 3D Studio to print your own art.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.18em] shadow-lg shadow-[#9E7E52]/30 hover:bg-[#856840] hover:scale-[1.02] transition-all"
              >
                SHOP NOW
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                to="/customize"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white text-[#141414] text-xs font-bold uppercase tracking-[0.18em] shadow-md hover:bg-[#F3ECE1] hover:scale-[1.02] transition-all"
              >
                <Sparkles className="w-4 h-4 text-[#8C6B3F]" />
                CUSTOMIZE YOUR T-SHIRT
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Interactive Live Studio Rack Integrated Right in Hero Showcase */}
        <div className="rounded-[26px] overflow-hidden border border-[#E4D9C8] bg-[#FAF6EE]/80 shadow-[0_14px_38px_-16px_rgba(20,20,20,0.08)]">
          <ClothingRailHero
            items={railItems}
            hanger="wood"
            autoplay
            loading={loading}
            error={catalogError}
            onRetry={refreshCatalog}
            emptyMessage="No published T-shirts on the Studio Rack yet. Publish products in the Admin Dashboard and they will appear here automatically."
            emptyAction={
              <Link
                to="/shop"
                className="rounded-full bg-[#141414] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-white hover:bg-[#9E7E52] transition-colors"
              >
                Browse All Collections
              </Link>
            }
            onProductClick={(item) => {
              if (item.slug) navigate(`/product/${item.slug}`);
            }}
            eyebrow="DUO FASHIONS · LIVE STUDIO RACK"
            heading="Brush along the rail, slide a hanger, click to shop."
            caption="Live published T-shirts hung newest first — hover or tap any piece to inspect pricing, colours & prints."
            className="bg-transparent"
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/shop"
                  className="rounded-full bg-[#141414] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#9E7E52]"
                >
                  Shop Full Edit ({products.length})
                </Link>
                <Link
                  to="/customize"
                  className="rounded-full border border-[#DFD6C7] bg-white px-6 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#141414] shadow-xs transition-colors hover:border-[#A68555] hover:text-[#8C6B3F]"
                >
                  Open 3D Customizer
                </Link>
              </div>
            }
            renderDetailAction={(item, close) => (
              <>
                {item.slug && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate(`/product/${item.slug}`);
                    }}
                    className="rounded-full bg-[#141414] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white hover:bg-[#9E7E52] transition-colors cursor-pointer"
                  >
                    View Product &amp; Select Size
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    close();
                    navigate('/customize');
                  }}
                  className="rounded-full border border-[#DFD6C7] bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#141414] hover:border-[#A68555] hover:text-[#8C6B3F] transition-colors cursor-pointer"
                >
                  Customize in 3D
                </button>
              </>
            )}
          />
        </div>
      </section>

      {/* 2. CIRCULAR THEME COLLECTIONS (Matching Reference Theme + 2-Column Mobile) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 border-b border-[#E4D9C8]">
        <ScrollReveal className="text-center max-w-xl mx-auto mb-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6B3F]">
            Curated Capsules
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight uppercase mt-1">
            Shop By Collection
          </h2>
        </ScrollReveal>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 sm:gap-8 items-start justify-items-center">
          {[
            {
              title: 'OVERSIZED',
              image: '/images/hanging-cream-fighter.jpg',
              to: '/shop/oversized-t-shirts',
              bg: '#F7F2E8',
            },
            {
              title: 'ANIME & GRAPHIC',
              image: '/images/hanging-black-anime.jpg',
              to: '/shop/graphic-t-shirts',
              bg: '#F3ECE1',
            },
            {
              title: 'ACID-WASH',
              image: '/images/hanging-acidwash-sports.jpg',
              to: '/shop/oversized-t-shirts',
              bg: '#EFECE6',
            },
            {
              title: 'TYPOGRAPHY',
              image: '/images/hanging-cream-typo.jpg',
              to: '/shop/graphic-t-shirts',
              bg: '#F7EFE6',
            },
            {
              title: 'PLAIN & MINIMAL',
              image: '/images/hanging-plain-duo.jpg',
              to: '/shop/plain-t-shirts',
              bg: '#F3ECE1',
            },
          ].map((col, idx) => (
            <ScrollReveal key={col.title} delay={idx * 0.05} className="w-full flex flex-col items-center">
              <Link
                to={col.to}
                className="group flex flex-col items-center text-center space-y-3.5"
              >
                <div
                  style={{ backgroundColor: col.bg }}
                  className="w-36 h-36 sm:w-44 sm:h-44 lg:w-48 lg:h-48 rounded-full overflow-hidden border-4 border-white shadow-[0_12px_30px_-10px_rgba(28,25,23,0.16)] group-hover:border-[#A68555] group-hover:scale-[1.04] transition-all duration-300"
                >
                  <img
                    src={col.image}
                    alt={col.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500"
                  />
                </div>
                <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-[#141414] group-hover:text-[#8C6B3F] transition-colors">
                  {col.title}
                </span>
              </Link>
            </ScrollReveal>
          ))}
        </div>

        <div className="mt-9 flex justify-center">
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.16em] shadow-md shadow-[#9E7E52]/25 hover:bg-[#856840] transition-colors"
          >
            View all
          </Link>
        </div>

        {/* All Category Quick Pills */}
        <div className="flex flex-wrap justify-center gap-2 mt-8">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/shop/${cat.slug}`}
              className="px-4 py-2 rounded-full bg-[#F3ECE1] border border-[#E5DDD0] text-xs font-semibold text-[#141414] hover:bg-[#141414] hover:text-white transition-colors"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </section>

      {/* 3. BEST SELLING T-SHIRTS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 border-b border-[#E4D9C8]">
        <ScrollReveal className="flex items-end justify-between mb-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6D46]">
              Most Loved Styles
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight mt-1">
              Best Selling T-Shirts
            </h2>
          </div>
          <Link
            to="/shop"
            className="px-5 py-2.5 rounded-full border border-[#141414] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#141414] hover:text-white transition-colors"
          >
            Shop All
          </Link>
        </ScrollReveal>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
          {bestSellers.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              index={i}
              onQuickView={setQuickViewProduct}
            />
          ))}
        </div>
      </section>

      {/* 4. CUSTOMIZE YOUR T-SHIRT INVITATION BANNER (Photographic, Links to Dedicated /customize 3D Studio) */}
      <section className="bg-[#F3ECE1] border-b border-[#E4D9C8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <ScrollReveal className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2E8D8] text-[#7A5C34] px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em]">
              <Wand2 className="w-3.5 h-3.5" /> Interactive 3D Print Studio
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight uppercase leading-[1.04]">
              Have Your Own Artwork?{' '}
              <span className="text-[#8C6B3F]">Design It In 3D.</span>
            </h2>
            <p className="text-sm sm:text-base text-[#575049] leading-relaxed max-w-lg">
              Upload any photo or custom graphic for the front and back of your T-shirt. Our studio
              automatically removes photo backgrounds into clean transparent prints and maps them
              onto our interactive 3D garment so you can inspect every angle before checkout.
            </p>
            <div className="pt-2">
              <Link
                to="/customize"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.18em] shadow-md shadow-[#9E7E52]/20 hover:bg-[#856840] transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                CUSTOMIZE YOUR T-SHIRT
              </Link>
            </div>
          </ScrollReveal>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <Link
              to="/customize"
              className="group rounded-[22px] overflow-hidden border border-[#E4D9C8] bg-white aspect-[3/4] shadow-xs"
            >
              <img
                src="/images/hanging-cream-typo.jpg"
                alt="Custom Typography Front Print"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
            <Link
              to="/customize"
              className="group rounded-[22px] overflow-hidden border border-[#E4D9C8] bg-white aspect-[3/4] shadow-xs mt-6"
            >
              <img
                src="/images/hanging-cream-fighter.jpg"
                alt="Custom Poster Back Print"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. NEW ARRIVALS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 border-b border-[#E4D9C8]">
        <ScrollReveal className="flex items-end justify-between mb-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6B3F]">
              Fresh Drops
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight mt-1">
              New Arrivals
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-xs font-bold uppercase tracking-[0.14em] hover:text-[#8C6B3F]"
          >
            View New In →
          </Link>
        </ScrollReveal>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
          {newArrivals.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              index={i}
              onQuickView={setQuickViewProduct}
            />
          ))}
        </div>
      </section>

      {/* 6. OVERSIZED COLLECTION & GRAPHIC PRINTED COLLECTION */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 border-b border-[#E4D9C8] space-y-16">
        <div>
          <ScrollReveal className="flex items-end justify-between mb-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6D46]">
                250 GSM Boxy Silhouettes
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-1">
                Oversized Collection
              </h2>
            </div>
            <Link
              to="/shop/oversized-t-shirts"
              className="text-xs font-bold uppercase tracking-[0.14em] hover:text-[#8C6B3F]"
            >
              Shop Oversized →
            </Link>
          </ScrollReveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {oversizedDrops.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                index={i}
                onQuickView={setQuickViewProduct}
              />
            ))}
          </div>
        </div>

        <div>
          <ScrollReveal className="flex items-end justify-between mb-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6B3F]">
                Anime · Sports · Typography
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-1">
                Graphic Printed Collection
              </h2>
            </div>
            <Link
              to="/shop/graphic-t-shirts"
              className="text-xs font-bold uppercase tracking-[0.14em] hover:text-[#8C6B3F]"
            >
              Shop Graphic Tees →
            </Link>
          </ScrollReveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {graphicCollection.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                index={i}
                onQuickView={setQuickViewProduct}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 7. BULK & CORPORATE T-SHIRT ORDERS */}
      <section id="bulk-orders" className="bg-[#EFE7DA] border-b border-[#E4D9C8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <ScrollReveal className="lg:col-span-6 space-y-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6D46]">
              College Fests · Corporate Teams · Events
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight">
              Bulk & Institutional Orders
            </h2>
            <p className="text-sm text-[#575049] leading-relaxed max-w-lg">
              Ordering 20 to 2,000+ custom printed T-shirts for your university batch or company
              offsites? Enjoy custom colourways, front/back print calibration, and transparent
              weight-based shipping slabs.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/shop/college-t-shirts"
                className="px-6 py-3 rounded-full bg-white border border-[#DFD6C7] text-xs font-semibold uppercase tracking-[0.14em] hover:border-[#141414]"
              >
                College Editions
              </Link>
              <Link
                to="/shop/corporate-t-shirts"
                className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#9E7E52] transition-colors"
              >
                Corporate Uniforms
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal
            delay={0.08}
            className="lg:col-span-6 bg-white rounded-[24px] border border-[#E4D9C8] p-6 sm:p-8 shadow-xs"
          >
            {bulkSubmitted ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#E3F5EC] text-[#059669] flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <h3 className="font-display text-lg font-bold uppercase">Bulk Request Logged</h3>
                <p className="text-xs text-[#575049] max-w-sm mx-auto">
                  Our DUO FASHIONS production desk will reach out within 4 business hours with
                  custom slab pricing.
                </p>
              </div>
            ) : (
              <form onSubmit={handleBulkSubmit} className="space-y-4">
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.16em]">
                  Request Instant Bulk Quote
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Organization / College Name"
                    className="rounded-2xl border border-[#DFD6C7] bg-[#FBF8F3] px-4 py-3 text-xs focus:outline-none focus:border-[#A68555]"
                  />
                  <input
                    required
                    type="tel"
                    placeholder="Contact Phone"
                    className="rounded-2xl border border-[#DFD6C7] bg-[#FBF8F3] px-4 py-3 text-xs focus:outline-none focus:border-[#A68555]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="number"
                    min={15}
                    placeholder="Estimated Quantity (e.g. 100)"
                    className="rounded-2xl border border-[#DFD6C7] bg-[#FBF8F3] px-4 py-3 text-xs focus:outline-none focus:border-[#A68555]"
                  />
                  <select className="rounded-2xl border border-[#DFD6C7] bg-[#FBF8F3] px-4 py-3 text-xs focus:outline-none focus:border-[#A68555]">
                    <option>Oversized 250 GSM</option>
                    <option>Regular Fit 200 GSM</option>
                    <option>Mixed Batch</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.18em] hover:bg-[#856840] transition-colors cursor-pointer"
                >
                  Submit Bulk Inquiry
                </button>
              </form>
            )}
          </ScrollReveal>
        </div>
      </section>

      {/* 8. CUSTOMER REVIEWS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 border-b border-[#E4D9C8]">
        <ScrollReveal className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8C6D46]">
            Verified Buyers
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight mt-1">
            Customer Reviews
          </h2>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              quote:
                'The 250 GSM oversized El Matador tee feels heavyweight and structured right out of the parcel. Print sharpness is insane.',
              author: 'Aarav Mehta',
              meta: 'Mumbai · Oversized Back-Print Tee',
            },
            {
              quote:
                'Used the 3D Customizer to upload a portrait with auto background removal—looked completely clean on the fabric when delivered.',
              author: 'Rhea Kapoor',
              meta: 'Bengaluru · Custom 3D Print',
            },
            {
              quote:
                'Love the vintage acid-wash football tee and zero forced signups at checkout. Fast Razorpay confirmation.',
              author: 'Kabir Sen',
              meta: 'New Delhi · Acid-Wash Sports Tee',
            },
          ].map((rev, idx) => (
            <ScrollReveal
              key={rev.author}
              delay={idx * 0.06}
              className="rounded-[22px] border border-[#E4D9C8] p-7 space-y-4 bg-white shadow-xs"
            >
              <div className="flex items-center gap-1 text-[#8C6B3F]">
                {Array.from({ length: 5 }).map((_, s) => (
                  <Star key={s} className="w-3.5 h-3.5 fill-current" />
                ))}
              </div>
              <p className="text-sm text-[#403A35] leading-relaxed">“{rev.quote}”</p>
              <div className="pt-3 border-t border-[#F3ECE0]">
                <p className="text-xs font-bold uppercase tracking-[0.12em]">{rev.author}</p>
                <p className="text-[11px] text-[#8C6D46] mt-0.5">{rev.meta}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* 9. INSTAGRAM-STYLE GALLERY */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16">
        <ScrollReveal className="flex items-end justify-between mb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C6B3F]">
              <Instagram className="w-3.5 h-3.5" /> @DUOFASHIONS.STUDIO
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-1">
              Lookbook Gallery
            </h2>
          </div>
          <Link
            to="/shop"
            className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#9E7E52] transition-colors"
          >
            Shop The Feed
          </Link>
        </ScrollReveal>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            '/images/hanging-cream-fighter.jpg',
            '/images/hanging-black-anime.jpg',
            '/images/hanging-cream-typo.jpg',
            '/images/hanging-acidwash-sports.jpg',
          ].map((src, i) => (
            <Link
              key={i}
              to="/shop"
              className="group aspect-[3/4] rounded-[22px] overflow-hidden border border-[#E4D9C8] bg-[#F3ECE1]"
            >
              <img
                src={src}
                alt={`DUO FASHIONS Lookbook ${i + 1}`}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
