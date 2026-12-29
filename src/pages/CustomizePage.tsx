import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Minus, Plus, RotateCcw, ShoppingBag, Sparkles, Check } from 'lucide-react';
import { CameraPreset, TShirtCanvas } from '../components/three/TShirtCanvas';
import { ArtworkUploaderPanel } from '../components/customizer/ArtworkUploaderPanel';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { STANDARD_COLORS } from '../data/seedCatalog';
import { generateFlatShirtPreviewDataUrl } from '../lib/three/fabricTextures';
import { ColorOption, GarmentFit, SideArtwork } from '../types';

export function CustomizePage() {
  const [searchParams] = useSearchParams();
  const { products, siteSettings } = useStore();
  const { addItem } = useCart();

  const linkedSlug = searchParams.get('product');
  const linkedProduct = useMemo(
    () => products.find((p) => p.slug === linkedSlug) ?? null,
    [products, linkedSlug]
  );

  const oversizedBase = useMemo(
    () =>
      products.find((p) => p.fit === 'oversized' && p.is_customizable) ??
      products[0],
    [products]
  );
  const regularBase = useMemo(
    () =>
      products.find((p) => p.fit === 'regular' && p.is_customizable) ??
      products[0],
    [products]
  );

  const [fit, setFit] = useState<GarmentFit>(linkedProduct?.fit ?? 'oversized');

  const activeBaseProduct = useMemo(() => {
    if (linkedProduct && linkedProduct.fit === fit) return linkedProduct;
    return fit === 'oversized' ? oversizedBase : regularBase;
  }, [fit, linkedProduct, oversizedBase, regularBase]);

  const colorOptions: ColorOption[] = useMemo(() => {
    if (siteSettings.customizer_colors && siteSettings.customizer_colors.length > 0) {
      return siteSettings.customizer_colors;
    }
    if (activeBaseProduct?.available_colors?.length) {
      return activeBaseProduct.available_colors;
    }
    return STANDARD_COLORS;
  }, [siteSettings.customizer_colors, activeBaseProduct]);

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

  const sizeOptions = activeBaseProduct?.available_sizes ?? ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  const [selectedSize, setSelectedSize] = useState<string>(
    searchParams.get('size') || 'L'
  );
  const [quantity, setQuantity] = useState<number>(1);

  const [frontArtwork, setFrontArtwork] = useState<SideArtwork | null>(null);
  const [backArtwork, setBackArtwork] = useState<SideArtwork | null>(null);
  const [cameraView, setCameraView] = useState<CameraPreset>('front');

  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string | null>(null);
  const [backPreviewUrl, setBackPreviewUrl] = useState<string | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedToast, setAddedToast] = useState(false);

  const basePrice = activeBaseProduct?.price ?? 1499;
  const hasCustomArtwork = Boolean(frontArtwork || backArtwork);
  const surcharge = hasCustomArtwork ? Number(siteSettings.customization_surcharge ?? 250) : 0;
  const unitPrice = basePrice + surcharge;
  const totalPrice = unitPrice * quantity;
  const unitWeightGrams = activeBaseProduct?.weight_grams ?? (fit === 'oversized' ? 250 : 200);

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

  const handleAddToCart = async () => {
    if (!activeBaseProduct) return;
    setAddingToCart(true);
    try {
      const [finalFront, finalBack] = await Promise.all([
        generateFlatShirtPreviewDataUrl(selectedColor.hex, frontArtwork, 'front'),
        generateFlatShirtPreviewDataUrl(selectedColor.hex, backArtwork, 'back'),
      ]);

      addItem({
        productId: activeBaseProduct.id,
        productName: hasCustomArtwork
          ? `${activeBaseProduct.name} (Custom Print)`
          : activeBaseProduct.name,
        productSlug: activeBaseProduct.slug,
        productImage: finalFront || activeBaseProduct.images[0]?.url || '/images/tee-coral-print.png',
        unitPrice,
        weightGrams: unitWeightGrams,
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
      });

      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 2600);
    } finally {
      setAddingToCart(false);
    }
  };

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
          <div className="flex items-center gap-6 text-xs text-[#5C564E]">
            <div className="bg-[#F3ECE1] px-4 py-2 rounded-2xl border border-[#E4D9C8]">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-[#6B7280]">
                Garment Weight
              </span>
              <span className="font-bold text-[#141414]">
                {unitWeightGrams}g / unit ({unitWeightGrams * quantity}g total)
              </span>
            </div>
            <div className="bg-[#EFE5D5] px-4 py-2 rounded-2xl border border-[#FFD1C2]">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-[#8C6B3F] font-semibold">
                Total Estimate
              </span>
              <span className="font-display text-lg font-bold text-[#141414]">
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
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Silhouette</span>
                  <span className="font-bold capitalize">{fit} Fit</span>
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
                    {selectedSize} · {quantity} pcs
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
          {/* STEP 1: Select T-Shirt Silhouette, Color, Size, Quantity */}
          <div className="rounded-[24px] border border-[#E4D9C8] bg-white p-6 space-y-5 shadow-xs">
            <div>
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.16em]">
                Step 1 · Garment Foundation
              </span>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.1em] mt-1.5">
                Select T-Shirt
              </h2>
            </div>

            {/* Fit Selection */}
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'oversized',
                    title: 'Oversized T-Shirt',
                    meta: `${oversizedBase?.weight_grams ?? 250}g · Drop Shoulder`,
                    price: oversizedBase?.price ?? 1499,
                  },
                  {
                    id: 'regular',
                    title: 'Regular T-Shirt',
                    meta: `${regularBase?.weight_grams ?? 200}g · Tailored Cut`,
                    price: regularBase?.price ?? 1199,
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFit(option.id)}
                  className={`p-4 rounded-2xl text-left border transition-all cursor-pointer ${
                    fit === option.id
                      ? 'border-[#141414] bg-[#141414] text-white shadow-md'
                      : 'border-[#E4D9C8] bg-[#F3ECE1] text-[#141414] hover:border-[#A68555]'
                  }`}
                >
                  <p className="text-xs font-bold uppercase tracking-[0.1em]">
                    {option.title}
                  </p>
                  <p
                    className={`text-[11px] mt-1 ${
                      fit === option.id ? 'text-slate-300' : 'text-[#6B7280]'
                    }`}
                  >
                    {option.meta}
                  </p>
                  <p
                    className={`text-xs font-bold mt-2 ${
                      fit === option.id ? 'text-[#D4B990]' : 'text-[#141414]'
                    }`}
                  >
                    ₹{option.price.toLocaleString('en-IN')}
                  </p>
                </button>
              ))}
            </div>

            {/* Color Selector */}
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

            {/* Size & Quantity Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#5C564E]">
                  Size
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {sizeOptions.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        selectedSize === sz
                          ? 'bg-[#9E7E52] text-white border-[#A68555]'
                          : 'bg-white text-[#141414] border-[#E2D9C8] hover:border-[#141414]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#5C564E]">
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

          {/* Final Actions: RESET DESIGN & ADD TO CART */}
          <div className="rounded-[24px] border border-[#E4D9C8] bg-white p-6 space-y-3 shadow-xs">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5C564E]">
                Unit Price {hasCustomArtwork ? '(incl. Custom Print)' : ''}
              </span>
              <span className="font-bold">₹{unitPrice.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between text-base font-bold">
              <span>Total ({quantity} pcs)</span>
              <span className="font-display text-2xl text-[#141414]">
                ₹{totalPrice.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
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
                onClick={handleAddToCart}
                data-testid="customizer-add-to-cart"
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs uppercase tracking-[0.18em] font-bold shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all cursor-pointer disabled:opacity-60"
              >
                {addedToast ? (
                  <>
                    <Check className="w-4 h-4" /> Added to Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    {addingToCart ? 'Rendering Previews...' : 'Add to Cart'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
