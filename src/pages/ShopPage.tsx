import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { Product, GarmentFit } from '../types';

export function ShopPage() {
  const { categorySlug } = useParams();
  const { products, categories } = useStore();
  const [search, setSearch] = useState('');
  const [fitFilter, setFitFilter] = useState<'all' | GarmentFit>('all');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const activeCategory = categories.find((c) => c.slug === categorySlug);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (categorySlug && p.category_slug !== categorySlug) return false;
      if (
        fitFilter !== 'all' &&
        p.fit !== fitFilter &&
        !p.fit_pricing?.[fitFilter]?.enabled
      ) {
        return false;
      }
      if (
        search.trim() &&
        !p.name.toLowerCase().includes(search.toLowerCase()) &&
        !p.description.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [products, categorySlug, fitFilter, search]);

  return (
    <div className="min-h-screen bg-[#FBF8F3]">
      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      <div className="border-b border-[#E4D9C8] bg-[#F3ECE1]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 space-y-3">
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#F7EDE3] text-[#8C6B3F] text-[10px] font-bold uppercase tracking-[0.2em]">
            DUO FASHIONS / COLLECTIONS
          </span>
          <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-[#141414]">
            {activeCategory ? activeCategory.name : 'All Streetwear & Graphic Tees'}
          </h1>
          <p className="text-sm text-[#575049] max-w-2xl">
            {activeCategory
              ? activeCategory.description
              : 'Explore heavyweight oversized back prints, anime editions, vintage acid-wash sports tees, typography prints, and clean minimal staples.'}
          </p>
        </div>
      </div>

      {/* Category & Filter Bar */}
      <div className="border-b border-[#E4D9C8] bg-[#FBF8F3]/95 backdrop-blur-md sticky top-18 z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            <Link
              to="/shop"
              className={`px-4 py-2 rounded-full text-[11px] font-semibold uppercase tracking-[0.14em] border whitespace-nowrap transition-colors ${
                !categorySlug
                  ? 'bg-[#9E7E52] text-white border-[#A68555]'
                  : 'border-[#DFD6C7] bg-white text-[#575049] hover:border-[#141414]'
              }`}
            >
              All ({products.length})
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/shop/${cat.slug}`}
                className={`px-4 py-2 rounded-full text-[11px] font-semibold uppercase tracking-[0.14em] border whitespace-nowrap transition-colors ${
                  categorySlug === cat.slug
                    ? 'bg-[#9E7E52] text-white border-[#A68555]'
                    : 'border-[#DFD6C7] bg-white text-[#575049] hover:border-[#141414]'
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <select
              value={fitFilter}
              onChange={(e) => setFitFilter(e.target.value as any)}
              className="rounded-full border border-[#DFD6C7] px-4 py-2 text-xs font-medium bg-white text-[#141414] focus:outline-none focus:border-[#A68555]"
            >
              <option value="all">All Fits</option>
              <option value="oversized">Oversized (240–250g)</option>
              <option value="regular">Regular Fit (200g)</option>
              <option value="acid_wash">Acid Wash (260g)</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8C6B3F] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tees..."
                className="rounded-full border border-[#DFD6C7] bg-white pl-9 pr-4 py-2 text-xs text-[#141414] focus:outline-none focus:border-[#A68555] w-48"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
        {filtered.length === 0 ? (
          <div className="py-20 text-center space-y-4 rounded-[24px] border border-[#E4D9C8] bg-white">
            <p className="text-sm text-[#575049]">No garments match your filter.</p>
            <Link
              to="/shop"
              className="inline-block px-6 py-3 rounded-full bg-[#9E7E52] text-white font-semibold text-xs uppercase tracking-[0.16em]"
            >
              Reset Filters
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6" data-testid="shop-product-grid">
            {filtered.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                index={i}
                onQuickView={setQuickViewProduct}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
