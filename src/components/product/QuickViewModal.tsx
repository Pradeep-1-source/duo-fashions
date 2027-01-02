import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ShoppingBag, Minus, Plus, Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { getProductDefaultFit, getProductFitSizePrice } from '../../lib/shipping';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { addItem } = useCart();
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState('L');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  if (!product) return null;

  const activeColor = product.available_colors[selectedColorIdx] ??
    product.available_colors[0] ?? { name: 'Warm Cream', hex: '#F4EFE4' };
  const activeSize = product.available_sizes.includes(selectedSize)
    ? selectedSize
    : product.available_sizes[0] || 'L';
  const activeImage = product.images[activeImageIdx]?.url || product.images[0]?.url;

  const handleAdd = () => {
    const defaultFit = getProductDefaultFit(product);
    const unitPrice = getProductFitSizePrice(product, defaultFit, activeSize);
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: product.images[0]?.url || '/images/hanging-cream-fighter.jpg',
      unitPrice,
      weightGrams: product.weight_grams,
      fit: defaultFit,
      color: activeColor,
      size: activeSize,
      quantity,
      isCustomized: false,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#141414]/50 backdrop-blur-xs flex items-center justify-center p-4"
        data-testid="quick-view-modal"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-3xl bg-[#FBF8F3] rounded-[26px] border border-[#E4D9C8] overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick view"
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/90 text-[#141414] hover:bg-[#9E7E52] hover:text-white transition-colors cursor-pointer shadow-sm"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Left Image Gallery */}
          <div className="bg-[#F3ECE1] p-5 flex flex-col gap-3">
            <div className="aspect-[3/4] rounded-[20px] overflow-hidden bg-white">
              <img
                src={activeImage}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            </div>
            {product.images.length > 1 && (
              <div className="flex gap-2">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 h-20 rounded-xl overflow-hidden border-2 cursor-pointer ${
                      activeImageIdx === idx ? 'border-[#A68555]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={img.url} alt={img.alt_text} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Product Quick Info */}
          <div className="p-6 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <span className="inline-block px-3 py-1 rounded-full bg-[#F2EAE0] text-[#8C6D46] text-[10px] font-bold uppercase tracking-[0.16em]">
                {product.category_name} · {product.weight_grams}G
              </span>
              <h2 className="font-display text-2xl font-bold text-[#141414] leading-tight">
                {product.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-display text-xl font-bold text-[#141414]">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
                {product.compare_at_price && product.compare_at_price > product.price && (
                  <>
                    <span className="text-xs text-[#9A9185] line-through">
                      ₹{product.compare_at_price.toLocaleString('en-IN')}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#141414] border border-[#C8AE86]/40 text-[#DFC18D] text-[10px] font-bold uppercase tracking-[0.12em]">
                      {Math.round(
                        ((product.compare_at_price - product.price) /
                          product.compare_at_price) *
                          100
                      )}
                      % OFF
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-[#575049] leading-relaxed">{product.description}</p>

              {/* Colours */}
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E675F]">
                  Colour: <span className="text-[#141414]">{activeColor.name}</span>
                </p>
                <div className="flex gap-2">
                  {product.available_colors.map((c, idx) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColorIdx(idx)}
                      title={c.name}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
                        selectedColorIdx === idx
                          ? 'ring-2 ring-[#A68555] ring-offset-2'
                          : 'border-black/20'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Sizes */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E675F]">
                  Size
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {product.available_sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                        activeSize === sz
                          ? 'bg-[#141414] text-white border-[#141414]'
                          : 'bg-white text-[#141414] border-[#E2D9C8]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity */}
              <div className="flex items-center gap-3 pt-1">
                <div className="inline-flex items-center rounded-full border border-[#E2D9C8] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1.5 rounded-full hover:bg-[#F5EFE6] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-xs font-bold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="p-1.5 rounded-full hover:bg-[#F5EFE6] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleAdd}
                className="w-full py-3.5 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#856840] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart — ₹{(product.price * quantity).toLocaleString('en-IN')}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <Link
                  to={`/product/${product.slug}`}
                  onClick={onClose}
                  className="font-semibold underline underline-offset-4 hover:text-[#8C6B3F]"
                >
                  View Full Details
                </Link>
                {product.is_customizable && (
                  <Link
                    to={`/customize?product=${product.slug}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 font-semibold text-[#8C6D46] hover:text-[#141414]"
                  >
                    <Sparkles className="w-3 h-3" /> Customize in 3D
                  </Link>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
