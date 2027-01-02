import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Check,
  AlertCircle,
  Truck,
  Zap,
} from 'lucide-react';
import { CameraPreset, TShirtCanvas } from '../components/three/TShirtCanvas';
import { ArtworkUploaderPanel } from '../components/customizer/ArtworkUploaderPanel';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { STANDARD_COLORS } from '../data/seedCatalog';
import { generateFlatShirtPreviewDataUrl } from '../lib/three/fabricTextures';
import {
  formatFitLabel,
  getProductDefaultFit,
  getProductFitSizePrice,
  getProductStartingPrice,
  resolveProductFitPricing,
} from '../lib/shipping';
import { ColorOption, GarmentFit, Product, SideArtwork } from '../types';

export function CustomizePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { studioProducts, siteSettings, loading } = useStore();
  const { addItem } = useCart();

  // Only show designs created & enabled inside Admin -> 3D Studio
  const customizableProducts = studioProducts;

  const linkedSlug = searchParams.get('product');

  const [selectedProductId, setSelectedProductId] = useState<string>('');

  const activeBaseProduct: Product | undefined = useMemo(() => {
    if (customizableProducts.length === 0) return undefined;
    if (selectedProductId) {
      const byId = customizableProducts.find((p) => p.id === selectedProductId);
      if (byId) return byId;
    }
    if (linkedSlug) {
      const bySlug = customizableProducts.find((p) => p.slug === linkedSlug);
      if (bySlug) return bySlug;
    }
    return customizableProducts[0];
  }, [customizableProducts, selectedProductId, linkedSlug]);

  useEffect(() => {
    if (activeBaseProduct && !selectedProductId) {
      setSelectedProductId(activeBaseProduct.id);
    }
  }, [activeBaseProduct, selectedProductId]);

  const [selectedFit, setSelectedFit] = useState<GarmentFit>(() => {
    const paramFit = searchParams.get('fit') as GarmentFit | null;
    if (
      activeBaseProduct &&
      paramFit &&
      ['regular', 'oversized', 'acid_wash'].includes(paramFit) &&
      resolveProductFitPricing(activeBaseProduct)[paramFit]?.enabled
    ) {
      return paramFit;
    }
    return activeBaseProduct ? getProductDefaultFit(activeBaseProduct) : 'oversized';
  });

  useEffect(() => {
    if (activeBaseProduct) {
      setSelectedFit(getProductDefaultFit(activeBaseProduct));
    }
  }, [activeBaseProduct?.id]);

  const fitPricing = useMemo(
    () => (activeBaseProduct ? resolveProductFitPricing(activeBaseProduct) : null),
    [activeBaseProduct]
  );

  const fit: GarmentFit = selectedFit;

  const colorOptions: ColorOption[] = useMemo(() => {
    if (activeBaseProduct?.available_colors?.length) {
      return activeBaseProduct.available_colors;
    }
    return STANDARD_COLORS;
  }, [activeBaseProduct]);

  const [selectedColor, setSelectedColor] = useState<ColorOption>(() => {
    const paramColor = searchParams.get('color');
    return (
      colorOptions.find((c) => c.name === paramColor) ??
      colorOptions[0] ??
      STANDARD_COLORS[0]
    );
  });

  useEffect(() => {
    const match = colorOptions.find((c) => c.name === selectedColor.name);
    if (!match && colorOptions[0]) {
      setSelectedColor(colorOptions[0]);
    }
  }, [colorOptions, selectedColor.name]);

  const sizeOptions =
    activeBaseProduct?.available_sizes && activeBaseProduct.available_sizes.length > 0
      ? activeBaseProduct.available_sizes
      : ['S', 'M', 'L', 'XL', 'XXL'];

  const [selectedSize, setSelectedSize] = useState<string>(
    searchParams.get('size') || 'L'
  );

  useEffect(() => {
    if (!sizeOptions.includes(selectedSize) && sizeOptions[0]) {
      setSelectedSize(sizeOptions[0]);
    }
  }, [sizeOptions, selectedSize]);

  const [quantity, setQuantity] = useState<number>(1);
  const [frontArtwork, setFrontArtwork] = useState<SideArtwork | null>(null);
  const [backArtwork, setBackArtwork] = useState<SideArtwork | null>(null);
  const [cameraView, setCameraView] = useState<CameraPreset>('front');

  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string | null>(null);
  const [backPreviewUrl, setBackPreviewUrl] = useState<string | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedToast, setAddedToast] = useState(false);

  // Price strictly driven by Supabase fit_pricing / size_prices or base price — zero hardcoded prices
  const sizeUnitBasePrice = activeBaseProduct
    ? getProductFitSizePrice(activeBaseProduct, fit, selectedSize)
    : 0;
  const hasCustomArtwork = Boolean(frontArtwork || backArtwork);
  const surcharge = hasCustomArtwork ? Number(siteSettings.customization_surcharge ?? 0) : 0;
  const unitPrice = sizeUnitBasePrice + surcharge;
  const totalPrice = unitPrice * quantity;
  const unitWeightGrams =
    activeBaseProduct?.weight_grams ??
    (fit === 'regular' ? 200 : fit === 'acid_wash' ? 260 : 250);
  const deliveryEstimate =
    activeBaseProduct?.delivery_estimate ||
    siteSettings.default_delivery_estimate ||
    '5–8 Business Days';

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      generateFlatShirtPreviewDataUrl(selectedColor.hex, frontArtwork, 'front'),
      generateFlatShirtPreviewDataUrl(selectedColor.hex, backArtwork, 'back'),
    ]).then(([frontUrl, backUrl]) => {
      if (!cancelled) {
        setFrontPreviewUrl(frontUrl);
        setBackPreviewUrl(backUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedColor.hex, frontArtwork, backArtwork]);

  const handleResetDesign = () => {
    setFrontArtwork(null);
    setBackArtwork(null);
    setCameraView('front');
  };

  const pushConfiguredItemToCart = async (goToCheckout: boolean) => {
    if (!activeBaseProduct) return;
    setAddingToCart(true);
    try {
      const [finalFront, finalBack] = await Promise.all([
        generateFlatShirtPreviewDataUrl(selectedColor.hex, frontArtwork, 'front'),
        generateFlatShirtPreviewDataUrl(selectedColor.hex, backArtwork, 'back'),
      ]);

      addItem(
        {
          productId: activeBaseProduct.id,
          productName: hasCustomArtwork
            ? `${activeBaseProduct.name} (Custom Print)`
            : activeBaseProduct.name,
          productSlug: activeBaseProduct.slug,
          productImage: finalFront || activeBaseProduct.images[0]?.url || '/images/tee-coral-print.png',
          unitPrice,
          weightGrams: unitWeightGrams,
          deliveryEstimate,
          fit,
          color: selectedColor,
          size: selectedSize,
          quantity,
          isCustomized: hasCustomArtwork,
          customization: hasCustomArtwork
            ? {
                fit,
                color: selectedColor,
                size: selectedSize,
                front: frontArtwork,
                back: backArtwork,
                frontPreviewDataUrl: finalFront,
                backPreviewDataUrl: finalBack,
              }
            : undefined,
        },
        { openDrawer: !goToCheckout }
      );

      if (goToCheckout) {
        navigate('/checkout');
      } else {
        setAddedToast(true);
        setTimeout(() => setAddedToast(false), 2600);
      }
    } finally {
      setAddingToCart(false);
    }
  };

  if (customizableProducts.length === 0 && loading) {
    return (
      <div className="min-h-[65vh] studio-glow-bg flex items-center justify-center px-4 text-center">
        <div className="space-y-3">
          <div className="w-8 h-8 border-2 border-[#A68555] border-t-[#141414] rounded-full animate-spin mx-auto" />
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C6B3F]">
            Loading 3D Garment Studio...
          </p>
        </div>
      </div>
    );
  }

  if (customizableProducts.length === 0) {
    return (
      <div className="min-h-[65vh] studio-glow-bg flex items-center justify-center px-4 text-center">
        <div className="max-w-md rounded-[26px] bg-white border border-[#E4D9C8] p-8 space-y-4 shadow-xs">
          <h1 className="font-display text-2xl font-bold uppercase text-[#141414]">
            3D Studio Currently Unavailable
          </h1>
          <p className="text-sm text-[#5C564E]">
            No T-shirts are currently enabled for custom 3D printing by the store administrator.
          </p>
          <Link
            to="/shop"
            className="inline-flex px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em]"
          >
            Browse Ready Collection
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen studio-glow-bg text-[#141414]">
      {/* Studio Header Bar */}
      <div className="border-b border-[#E4D9C8] bg-white/80 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE5D5] text-[#6D28D9] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em]">
              <Sparkles className="w-3 h-3 text-[#8C6B3F]" />
              Live 3D Garment Atelier · Auto Subject Cutout
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight uppercase mt-2">
              Customize Your T-Shirt
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#5C564E]">
            <div className="bg-[#F3ECE1] px-4 py-2 rounded-2xl border border-[#E4D9C8]">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-[#6B7280]">
                Garment Weight
              </span>
              <span className="font-bold text-[#141414]">
                {unitWeightGrams}g / unit ({unitWeightGrams * quantity}g total)
              </span>
            </div>
            <div className="bg-[#F3ECE1] px-4 py-2 rounded-2xl border border-[#E4D9C8]">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-[#6B7280]">
                Estimated Delivery
              </span>
              <span className="font-bold text-[#141414]">{deliveryEstimate}</span>
            </div>
            <div className="bg-[#EFE5D5] px-4 py-2 rounded-2xl border border-[#D4B990]">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-[#8C6B3F] font-semibold">
                Total ({selectedSize})
              </span>
              <span className="font-display text-lg font-bold text-[#141414]" data-testid="customizer-total-price">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Studio */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Sticky 3D Preview + Front/Back Summary Previews */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <TShirtCanvas
            fit={fit}
            colorHex={selectedColor.hex}
            frontArtwork={frontArtwork}
            backArtwork={backArtwork}
            activeView={cameraView}
            onViewChange={setCameraView}
            className="h-[440px] sm:h-[540px] lg:h-[600px]"
          />

          {/* Live Front & Back Customizer Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setCameraView('front')}
              className={`rounded-[20px] border p-2.5 bg-white text-left transition-all cursor-pointer shadow-xs ${
                cameraView === 'front' ? 'border-[#A68555] ring-2 ring-[#A68555]/25' : 'border-[#E4D9C8]'
              }`}
            >
              <div className="aspect-[4/5] rounded-2xl bg-[#F3ECE1] overflow-hidden">
                {frontPreviewUrl && (
                  <img
                    src={frontPreviewUrl}
                    alt="Front customized T-shirt"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <p className="mt-2 text-[10px] uppercase tracking-[0.14em] font-bold text-[#141414]">
                Front View {frontArtwork ? '· Art On' : ''}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setCameraView('back')}
              className={`rounded-[20px] border p-2.5 bg-white text-left transition-all cursor-pointer shadow-xs ${
                cameraView === 'back' ? 'border-[#A68555] ring-2 ring-[#A68555]/25' : 'border-[#E4D9C8]'
              }`}
            >
              <div className="aspect-[4/5] rounded-2xl bg-[#F3ECE1] overflow-hidden">
                {backPreviewUrl && (
                  <img
                    src={backPreviewUrl}
                    alt="Back customized T-shirt"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <p className="mt-2 text-[10px] uppercase tracking-[0.14em] font-bold text-[#141414]">
                Back View {backArtwork ? '· Art On' : ''}
              </p>
            </button>

            <div className="col-span-2 rounded-[20px] border border-[#E4D9C8] bg-white p-4 flex flex-col justify-between text-xs shadow-xs">
              <div className="space-y-1.5">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#8C6B3F] font-bold">
                  Configuration Summary
                </p>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Base Garment</span>
                  <span className="font-bold text-right truncate">{activeBaseProduct?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Fit</span>
                  <span className="font-bold">{formatFitLabel(fit)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Color</span>
                  <span className="font-bold inline-flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full border border-black/20"
                      style={{ backgroundColor: selectedColor.hex }}
                    />
                    {selectedColor.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Size · Qty</span>
                  <span className="font-bold">
                    {selectedSize} (₹{sizeUnitBasePrice.toLocaleString('en-IN')}) · {quantity} pcs
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4D9C8] flex items-center justify-between">
                <span className="text-[#6B7280]">Studio Print Fee</span>
                <span className="font-bold text-[#8C6B3F]">
                  {hasCustomArtwork ? `+₹${surcharge}` : 'Blank (₹0)'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Controls Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* STEP 1: Select Admin-Enabled T-Shirt, Color, Size & Size-Wise Price, Quantity */}
          <div className="rounded-[24px] border border-[#E4D9C8] bg-white p-6 space-y-5 shadow-xs">
            <div>
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.16em]">
                Step 1 · Garment Foundation
              </span>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.1em] mt-1.5">
                Select 3D Studio T-Shirt
              </h2>
            </div>

            {/* Admin-Enabled 3D Studio Products */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
              {customizableProducts.map((option) => {
                const isSelected = activeBaseProduct?.id === option.id;
                const startingPrice = getProductStartingPrice(option);
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`customizer-product-${option.slug}`}
                    onClick={() => setSelectedProductId(option.id)}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'border-[#141414] bg-[#141414] text-white shadow-md'
                        : 'border-[#E4D9C8] bg-[#F3ECE1] text-[#141414] hover:border-[#A68555]'
                    }`}
                  >
                    <img
                      src={option.images[0]?.url || '/images/hanging-plain-duo.jpg'}
                      alt={option.name}
                      className="w-12 h-14 rounded-xl object-cover shrink-0 bg-white border border-white/20"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug line-clamp-2">{option.name}</p>
                      <p
                        className={`text-[10px] mt-0.5 capitalize ${
                          isSelected ? 'text-slate-300' : 'text-[#6B7280]'
                        }`}
                      >
                        {option.fit} · {option.weight_grams}g
                      </p>
                      <p
                        className={`text-xs font-bold mt-1 ${
                          isSelected ? 'text-[#D4B990]' : 'text-[#8C6B3F]'
                        }`}
                      >
                        From ₹{startingPrice.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Fit Selector (Regular Fit · Oversized Fit · Acid Wash) */}
            {fitPricing && (
              <div className="space-y-2.5" data-testid="customizer-fit-selector">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-[0.16em] font-semibold text-[#5C564E]">
                    Select Fit
                  </span>
                  <span className="font-bold text-[#141414]">{formatFitLabel(fit)}</span>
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
                    const optPrice = activeBaseProduct
                      ? getProductFitSizePrice(activeBaseProduct, opt.key, selectedSize)
                      : 0;
                    const isSelected = fit === opt.key && available;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={!available}
                        data-testid={`customizer-fit-${opt.key}`}
                        onClick={() => available && setSelectedFit(opt.key)}
                        className={`rounded-2xl border px-2.5 py-2 text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[#141414] text-white border-[#141414] shadow-xs'
                            : available
                              ? 'bg-[#F3ECE1] text-[#141414] border-[#E4D9C8] hover:border-[#A68555]'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-[0.04em] leading-tight">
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
            )}

            {/* Color Selector (Preserves Artwork) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.16em] font-semibold text-[#5C564E]">
                  Colour
                </span>
                <span className="font-bold">{selectedColor.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {colorOptions.map((c) => {
                  const active = selectedColor.name === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      title={c.name}
                      aria-label={`Select color ${c.name}`}
                      className={`w-8 h-8 rounded-full border transition-transform cursor-pointer ${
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

            {/* Size Selector with Dynamic Admin-Configured Size-Wise Pricing */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-[0.16em] text-[#5C564E]">
                  Size & Price
                </span>
                <span className="font-bold text-[#8C6B3F]" data-testid="customizer-size-price">
                  {selectedSize}: ₹{sizeUnitBasePrice.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {sizeOptions.map((sz) => {
                  const szPrice = activeBaseProduct
                    ? getProductFitSizePrice(activeBaseProduct, fit, sz)
                    : 0;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      data-testid={`customizer-size-${sz}`}
                      className={`px-3.5 py-2 rounded-2xl text-xs font-bold border transition-colors cursor-pointer flex flex-col items-center min-w-[54px] ${
                        selectedSize === sz
                          ? 'bg-[#9E7E52] text-white border-[#A68555] shadow-xs'
                          : 'bg-white text-[#141414] border-[#E2D9C8] hover:border-[#141414]'
                      }`}
                    >
                      <span>{sz}</span>
                      <span
                        className={`text-[10px] font-semibold ${
                          selectedSize === sz ? 'text-[#FBF8F3]' : 'text-[#6B7280]'
                        }`}
                      >
                        ₹{szPrice.toLocaleString('en-IN')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Row */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#5C564E]">
                Quantity
              </span>
              <div className="inline-flex items-center rounded-full border border-[#E2D9C8] bg-white p-1">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 text-sm font-bold">{quantity}</span>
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
          </div>

          {/* STEP 2: UPLOAD FRONT DESIGN */}
          <ArtworkUploaderPanel
            side="front"
            title="UPLOAD FRONT DESIGN"
            artwork={frontArtwork}
            onChange={setFrontArtwork}
            onFocusSide={() => setCameraView('front')}
          />

          {/* STEP 3: UPLOAD BACK DESIGN */}
          <ArtworkUploaderPanel
            side="back"
            title="UPLOAD BACK DESIGN"
            artwork={backArtwork}
            onChange={setBackArtwork}
            onFocusSide={() => setCameraView('back')}
          />

          {/* Final Pricing Summary + Custom Design Pricing Notice + Buy Now / Add to Cart */}
          <div className="rounded-[24px] border border-[#E4D9C8] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#5C564E]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Truck className="w-3.5 h-3.5 text-[#8C6B3F]" /> Estimated Delivery
              </span>
              <span className="font-bold text-[#141414]">{deliveryEstimate}</span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5C564E]">
                Selected Size ({selectedSize}) {hasCustomArtwork ? '+ Custom Print' : ''}
              </span>
              <span className="font-bold">₹{unitPrice.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex items-center justify-between text-base font-bold">
              <span>Total ({quantity} pcs)</span>
              <span className="font-display text-2xl text-[#141414]">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Required Custom Design Pricing Notice */}
            <div
              className="rounded-2xl border border-[#DFC18D] bg-[#FAF4E8] p-4 space-y-1.5 text-xs"
              data-testid="custom-design-pricing-notice"
            >
              <p className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em] text-[#7A5C34]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                Custom Design Pricing Notice
              </p>
              <p className="text-[#4E463C] leading-relaxed">
                The final price may vary depending on the size, coverage and complexity of your
                uploaded design. If your design requires additional printing work, our team will
                contact you through WhatsApp to confirm the final price before proceeding with
                your order.
              </p>
              <p className="text-[11px] font-semibold text-[#141414] pt-0.5">
                By placing your customization request, you agree that the final custom printing
                price may require confirmation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleResetDesign}
                className="sm:col-span-1 inline-flex items-center justify-center gap-1.5 py-3.5 rounded-full border border-[#E2D9C8] text-[#141414] text-xs uppercase tracking-[0.14em] font-bold hover:bg-[#F3ECE1] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                type="button"
                disabled={addingToCart}
                onClick={() => pushConfiguredItemToCart(false)}
                data-testid="customizer-add-to-cart"
                className="sm:col-span-1 inline-flex items-center justify-center gap-1.5 py-3.5 rounded-full bg-[#141414] text-white text-xs uppercase tracking-[0.14em] font-bold hover:bg-[#342F2A] transition-colors cursor-pointer disabled:opacity-60"
              >
                {addedToast ? (
                  <>
                    <Check className="w-4 h-4" /> Added
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    Add to Cart
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={addingToCart}
                onClick={() => pushConfiguredItemToCart(true)}
                data-testid="customizer-buy-now"
                className="sm:col-span-1 inline-flex items-center justify-center gap-1.5 py-3.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs uppercase tracking-[0.14em] font-bold shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-4 h-4" />
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
