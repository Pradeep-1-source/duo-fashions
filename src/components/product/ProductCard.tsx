import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, ShoppingBag, Check } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';

interface ProductCardProps {
  product: Product;
  index?: number;
  onQuickView?: (product: Product) => void;
}

export function ProductCard({
  product,
  index = 0,
  onQuickView,
}: ProductCardProps) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  const primaryImage = product.images[0]?.url || '/images/hanging-cream-fighter.jpg';
  const secondaryImage = product.images[1]?.url || null;
  const cardBg = product.card_bg || '#F6F1E7';

  const discountPct =
    product.compare_at_price && product.compare_at_price > product.price
      ? Math.round(((product.compare_at_price - product.price) / product.compare_at_price) * 100)
      : null;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: primaryImage,
      unitPrice: product.price,
      weightGrams: product.weight_grams,
      fit: product.fit,
      color: product.available_colors[0] ?? { name: 'Warm Cream', hex: '#F4EFE4' },
      size: product.available_sizes.includes('L')
        ? 'L'
        : product.available_sizes[0] || 'M',
      quantity: 1,
      isCustomized: false,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.06, 0.24) }}
      className="group rounded-[22px] bg-white border border-[#EAE2D6] overflow-hidden shadow-[0_8px_24px_-12px_rgba(28,25,23,0.08)] hover:shadow-[0_18px_38px_-14px_rgba(28,25,23,0.16)] hover:-translate-y-1 transition-all duration-300 flex flex-col"
      data-testid={`product-card-${product.slug}`}
    >
      {/* Realistic Garment Photograph Stage with Front/Back Hover */}
      <Link
        to={`/product/${product.slug}`}
        className="relative aspect-[3/4] overflow-hidden block rounded-t-[22px]"
        style={{ backgroundColor: cardBg }}
      >
        <img
          src={primaryImage}
          alt={product.name}
          loading="lazy"
          className={`w-full h-full object-cover object-center transition-all duration-500 ${
            secondaryImage ? 'group-hover:opacity-0' : 'group-hover:scale-105'
          }`}
        />

        {secondaryImage && (
          <img
            src={secondaryImage}
            alt={`${product.name} alternate view`}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
          />
        )}

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="bg-white/92 backdrop-blur-sm px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1C1917] shadow-xs">
            {product.fit} · {product.weight_grams}G
          </span>

          {discountPct && (
            <span className="bg-[#E85D3F] text-white px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.1em] shadow-xs">
              -{discountPct}%
            </span>
          )}
        </div>

        {/* Hover Quick View Pill */}
        {onQuickView && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onQuickView(product);
            }}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 inline-flex items-center gap-1.5 bg-white/95 backdrop-blur-md text-[#1C1917] px-4 py-2 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] shadow-md hover:bg-[#1C1917] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" /> Quick View
          </button>
        )}
      </Link>

      {/* Product Details */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8C6D46]">
              {product.print_style || product.category_name}
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-base font-bold text-[#1C1917]">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.compare_at_price && (
                <span className="text-[11px] text-[#9A9185] line-through">
                  ₹{product.compare_at_price.toLocaleString('en-IN')}
                </span>
              )}
            </div>
          </div>

          <Link to={`/product/${product.slug}`}>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#1C1917] mt-1 leading-snug group-hover:text-[#E85D3F] transition-colors">
              {product.name}
            </h3>
          </Link>
        </div>

        {/* Available Colors & Sizes */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {product.available_colors.slice(0, 5).map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="w-3.5 h-3.5 rounded-full border border-black/20"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            {product.available_sizes.slice(0, 4).map((sz) => (
              <span
                key={sz}
                className="px-2 py-0.5 rounded-full bg-[#F6F1E7] text-[10px] font-semibold text-[#575049]"
              >
                {sz}
              </span>
            ))}
          </div>
        </div>

        {/* Action Row: Quick View + Add to Cart */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {onQuickView ? (
            <button
              type="button"
              onClick={() => onQuickView(product)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full border border-[#DFD6C7] text-[#1C1917] text-[11px] font-semibold uppercase tracking-[0.12em] hover:border-[#1C1917] hover:bg-[#FAF5EB] transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Quick View
            </button>
          ) : (
            <Link
              to={`/product/${product.slug}`}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full border border-[#DFD6C7] text-[#1C1917] text-[11px] font-semibold uppercase tracking-[0.12em] hover:border-[#1C1917] hover:bg-[#FAF5EB] transition-colors"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </Link>
          )}

          <button
            type="button"
            onClick={handleQuickAdd}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] transition-all cursor-pointer ${
              added
                ? 'bg-[#059669] text-white'
                : 'bg-[#1C1917] text-white hover:bg-[#E85D3F]'
            }`}
          >
            {added ? (
              <>
                <Check className="w-3.5 h-3.5" /> Added
              </>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" /> Add to Cart
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
