import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Scale,
  CheckCircle2,
  ArrowLeft,
  ZoomIn,
  Zap,
  ShieldCheck,
  Truck,
  Ruler,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { ProductCard } from '../components/product/ProductCard';
import { SizeChartModal } from '../components/product/SizeChartModal';
import {
  formatFitLabel,
  getProductDefaultFit,
  getProductFitSizePrice,
  resolveProductFitPricing,
} from '../lib/shipping';
import { ColorOption, GarmentFit } from '../types';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { products, siteSettings, loading } = useStore();
  const { addItem } = useCart();

  const product = products.find((p) => p.slug === slug) ?? products[0];

  const [showSizeChart, setShowSizeChart] = useState(false);
  const [selectedFit, setSelectedFit] = useState<GarmentFit>(() =>
    product ? getProductDefaultFit(product) : 'oversized'
  );
  const [selectedColor, setSelectedColor] = useState<ColorOption>(
    product?.available_colors[0] ?? { name: 'Warm Cream', hex: '#F4EFE4' }
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    product?.available_sizes[2] ?? product?.available_sizes[0] ?? 'L'
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);

  // Interactive photo zoom state
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (product) {
      setSelectedFit(getProductDefaultFit(product));
      setSelectedColor(product.available_colors[0] ?? { name: 'Warm Cream', hex: '#F4EFE4' });
      setSelectedSize(product.available_sizes[2] ?? product.available_sizes[0] ?? 'L');
      setQuantity(1);
      setActiveImageIdx(0);
      setIsZoomed(false);
    }
  }, [product?.id]);

  if (!product && loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#FBF8F3]">
        <div className="text-center space-y-2">
          <div className="w-7 h-7 border-2 border-[#A68555] border-t-[#141414] rounded-full animate-spin mx-auto" />
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C6B3F]">
            Loading garment details...
          </p>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <p className="text-sm text-[#575049]">Product not found.</p>
      </div>
    );
  }

  const galleryImages =
    product.images.length > 0
      ? product.images
      : [
          {
            id: 'fallback-img',
            product_id: product.id,
            storage_path: '',
            url: '/images/hanging-cream-fighter.jpg',
            alt_text: product.name,
            is_primary: true,
            display_order: 1,
          },
        ];

  const activeImage = galleryImages[activeImageIdx] ?? galleryImages[0];
  const fitPricing = resolveProductFitPricing(product);
  const activeFitConfig = fitPricing[selectedFit];
  const isFitAvailable = activeFitConfig?.enabled !== false;
  const activeUnitPrice = getProductFitSizePrice(product, selectedFit, selectedSize);
  const deliveryEstimate =
    product.delivery_estimate || siteSettings.default_delivery_estimate || '5–8 Business Days';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleAddToCart = () => {
    if (!isFitAvailable) return;
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: galleryImages[0].url,
      unitPrice: activeUnitPrice,
      weightGrams: product.weight_grams,
      deliveryEstimate,
      fit: selectedFit,
      color: selectedColor,
      size: selectedSize,
      quantity,
      isCustomized: false,
    });
  };

  const handleBuyNow = () => {
    if (!isFitAvailable) return;
    addItem(
      {
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        productImage: galleryImages[0].url,
        unitPrice: activeUnitPrice,
        weightGrams: product.weight_grams,
        deliveryEstimate,
        fit: selectedFit,
        color: selectedColor,
        size: selectedSize,
        quantity,
        isCustomized: false,
      },
      { openDrawer: false }
    );
    navigate('/checkout');
  };

  const relatedProducts = products.filter((p) => p.id !== product.id).slice(0, 4);

  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#141414]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8">
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#6E675F] hover:text-[#8C6B3F] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Collection
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: Authentic Product Photo Gallery (Front & Back + Zoom) — NO 3D Here */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
            {/* Vertical Thumbnail Strip */}
            <div className="flex sm:flex-col gap-3 overflow-x-auto sm:overflow-visible shrink-0">
              {galleryImages.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => {
                    setActiveImageIdx(idx);
                    setIsZoomed(false);
                  }}
                  className={`w-20 h-24 sm:w-24 sm:h-28 rounded-[18px] overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                    activeImageIdx === idx
                      ? 'border-[#A68555] shadow-md'
                      : 'border-[#E4D9C8] opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt_text || product.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>

            {/* Main Large Photo Stage with Click & Hover Zoom */}
            <div className="flex-1 space-y-3">
              <div
                onClick={() => setIsZoomed((z) => !z)}
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setIsZoomed(false)}
                style={{ backgroundColor: product.card_bg || '#F3ECE1' }}
                className={`relative aspect-[3/4] rounded-[24px] overflow-hidden border border-[#E4D9C8] shadow-sm ${
                  isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                }`}
                data-testid="product-photo-gallery"
              >
                <img
                  src={activeImage.url}
                  alt={activeImage.alt_text || product.name}
                  className="w-full h-full object-cover transition-transform duration-300"
                  style={
                    isZoomed
                      ? {
                          transform: 'scale(1.85)',
                          transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        }
                      : undefined
                  }
                />

                <div className="absolute top-4 left-4">
                  <span className="inline-block bg-white/90 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] text-[#141414] shadow-xs">
                    {activeImageIdx === 0 ? 'Primary View' : `View ${activeImageIdx + 1}`} ·{' '}
                    {product.weight_grams}G
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsZoomed((z) => !z);
                  }}
                  className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 bg-white/92 backdrop-blur-sm px-3.5 py-2 rounded-full text-[11px] font-semibold text-[#141414] shadow-md cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-[#8C6B3F]" />
                  {isZoomed ? 'Reset Zoom' : 'Click to Zoom'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Product Info, Colour, Size, Qty, Add to Cart & Buy Now */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24 rounded-[24px] bg-white border border-[#E4D9C8] p-6 sm:p-8 shadow-xs">
            <div className="space-y-2 border-b border-[#E4D9C8] pb-5">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#F7EDE3] text-[#C2410C] text-[10px] font-bold uppercase tracking-[0.18em]">
                {product.category_name}
              </span>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight uppercase pt-1">
                {product.name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="font-display text-2xl sm:text-3xl font-bold text-[#141414]">
                  ₹{activeUnitPrice.toLocaleString('en-IN')}
                </span>
                {product.compare_at_price && product.compare_at_price > activeUnitPrice && (
                  <>
                    <span className="text-sm sm:text-base text-[#9A9185] line-through">
                      ₹{product.compare_at_price.toLocaleString('en-IN')}
                    </span>
                    <span
                      data-testid="pdp-discount-badge"
                      className="inline-flex items-center px-3 py-1 rounded-full bg-[#141414] border border-[#C8AE86]/45 text-[#DFC18D] text-[10px] font-bold uppercase tracking-[0.14em]"
                    >
                      {Math.round(
                        ((product.compare_at_price - activeUnitPrice) /
                          product.compare_at_price) *
                          100
                      )}
                      % OFF
                    </span>
                  </>
                )}
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#6E675F]">
                  Inclusive of taxes
                </span>
              </div>

              <div
                className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#F3ECE1] border border-[#E4D9C8] px-3.5 py-1.5 text-xs font-semibold text-[#141414]"
                data-testid="pdp-delivery-estimate"
              >
                <span aria-hidden="true">🚚</span>
                <span>Estimated Delivery: {deliveryEstimate}</span>
              </div>

              {/* Fit Selector (Regular Fit, Oversized Fit & Acid Wash) right below Price */}
              <div className="pt-4 space-y-2" data-testid="pdp-fit-selector">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-[0.16em] font-semibold text-[#6E675F]">
                    Select Fit
                  </span>
                  <span className="font-bold text-[#141414]">
                    {formatFitLabel(selectedFit)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'regular' as GarmentFit, label: 'Regular Fit' },
                      { key: 'oversized' as GarmentFit, label: 'Oversized Fit' },
                      { key: 'acid_wash' as GarmentFit, label: 'Acid Wash' },
                    ] as const
                  ).map((opt) => {
                    const cfg = fitPricing[opt.key];
                    const available = Boolean(cfg && cfg.enabled !== false);
                    const optPrice = getProductFitSizePrice(product, opt.key, selectedSize);
                    const isSelected = selectedFit === opt.key && available;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={!available}
                        data-testid={`fit-option-${opt.key}`}
                        onClick={() => available && setSelectedFit(opt.key)}
                        className={`rounded-2xl border px-2.5 sm:px-3.5 py-2.5 text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[#141414] text-white border-[#141414] shadow-sm'
                            : available
                              ? 'bg-[#FAF6EE] text-[#141414] border-[#DFD6C7] hover:border-[#A68555]'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.04em] sm:tracking-[0.1em] leading-tight">
                          {opt.label}
                        </p>
                        <p
                          className={`text-xs font-bold mt-0.5 ${
                            isSelected ? 'text-[#DFC18D]' : available ? 'text-[#8C6B3F]' : 'text-slate-400'
                          }`}
                        >
                          {available ? `₹${optPrice.toLocaleString('en-IN')}` : 'Unavailable'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-sm text-[#575049] leading-relaxed">{product.description}</p>

            {/* Garment Specs */}
            <div className="grid grid-cols-2 gap-3 text-xs rounded-2xl border border-[#E4D9C8] bg-[#F3ECE1] p-4">
              <div className="flex items-center gap-2.5">
                <Scale className="w-4 h-4 text-[#8C6D46]" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-[#6E675F]">Weight</p>
                  <p className="font-bold">{product.weight_grams} Grams</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-[#6E675F]">Stock</p>
                  <p className="font-bold">
                    {product.stock_quantity > 0 ? `In Stock (${product.stock_quantity})` : 'Out of Stock'}
                  </p>
                </div>
              </div>
            </div>

            {/* Colour Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.16em] font-semibold text-[#6E675F]">
                  Colour
                </span>
                <span className="font-bold text-[#141414]">{selectedColor.name}</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {product.available_colors.map((c) => {
                  const active = selectedColor.name === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      title={c.name}
                      aria-label={`Select color ${c.name}`}
                      className={`w-9 h-9 rounded-full border cursor-pointer transition-transform ${
                        active
                          ? 'ring-2 ring-[#A68555] ring-offset-2 scale-110 border-black/30'
                          : 'border-black/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Size Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-semibold uppercase tracking-[0.16em] text-[#6E675F]">
                    Select Size
                  </span>
                  <button
                    type="button"
                    data-testid="open-size-chart-btn"
                    onClick={() => setShowSizeChart(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8C6B3F] hover:text-[#141414] underline underline-offset-4 cursor-pointer transition-colors"
                  >
                    <Ruler className="w-3.5 h-3.5" /> Size Chart
                  </button>
                </div>
                {product.size_stock && product.size_stock[selectedSize] !== undefined && (
                  <span className="text-[11px] font-semibold text-[#059669]">
                    {product.size_stock[selectedSize]} left in {selectedSize}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {product.available_sizes.map((sz) => {
                  const szStock = product.size_stock?.[sz];
                  const outOfStock = szStock !== undefined && szStock <= 0;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => setSelectedSize(sz)}
                      className={`py-2.5 rounded-full text-xs font-bold border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        selectedSize === sz
                          ? 'bg-[#141414] text-white border-[#141414]'
                          : 'bg-white text-[#141414] border-[#DFD6C7] hover:border-[#A68555]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Selector */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#6E675F]">
                Quantity ({product.weight_grams * quantity}g total parcel weight)
              </span>
              <div className="inline-flex items-center rounded-full border border-[#DFD6C7] bg-white p-1">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-6 text-sm font-bold">{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="p-2 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Primary CTAs: Add to Cart + Buy Now */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between rounded-2xl bg-[#FAF6EE] border border-[#E4D9C8] px-4 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[#575049]">
                  <Truck className="w-3.5 h-3.5 text-[#8C6B3F]" />
                  Estimated Delivery
                </span>
                <span className="font-bold text-[#141414]">{deliveryEstimate}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={product.stock_quantity <= 0 || !isFitAvailable}
                  onClick={handleAddToCart}
                  className="py-4 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#342F2A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {isFitAvailable ? 'Add to Cart' : 'Fit Unavailable'}
                </button>

                <button
                  type="button"
                  disabled={product.stock_quantity <= 0 || !isFitAvailable}
                  onClick={handleBuyNow}
                  className="py-4 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.16em] shadow-md shadow-[#9E7E52]/20 hover:bg-[#856840] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-4 h-4" />
                  {isFitAvailable
                    ? `Buy Now · ₹${(activeUnitPrice * quantity).toLocaleString('en-IN')}`
                    : 'Fit Unavailable'}
                </button>
              </div>
            </div>

            {/* Subtle Customizer Invite */}
            {product.is_customizable && (
              <Link
                to={`/customize?product=${product.slug}&color=${encodeURIComponent(
                  selectedColor.name
                )}&size=${encodeURIComponent(selectedSize)}`}
                className="flex items-center justify-between rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] px-4 py-3 text-xs hover:border-[#C8B08A] transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-[#141414]">
                  <Sparkles className="w-4 h-4 text-[#8C6B3F]" />
                  Want your own custom artwork on this fit?
                </span>
                <span className="font-bold text-[#8C6B3F]">Open 3D Studio →</span>
              </Link>
            )}

            <div className="flex items-center gap-2 text-[11px] text-[#6E675F]">
              <ShieldCheck className="w-4 h-4 text-[#8C6D46]" />
              <span>100% Combed Heavyweight Cotton · Guest Checkout Ready</span>
            </div>
          </div>
        </div>

        {/* Related Products */}
        <section className="mt-20 pt-14 border-t border-[#E4D9C8]">
          <div className="flex items-end justify-between mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight">
              You May Also Like
            </h2>
            <Link
              to="/shop"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[#8C6B3F] hover:underline"
            >
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {relatedProducts.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </section>
      </div>

      <SizeChartModal
        open={showSizeChart}
        onClose={() => setShowSizeChart(false)}
        initialFit={selectedFit}
        regularChartUrl={siteSettings.size_chart_regular_url}
        oversizedChartUrl={siteSettings.size_chart_oversized_url}
      />
    </div>
  );
}
