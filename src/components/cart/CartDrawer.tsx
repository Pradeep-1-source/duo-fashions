import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, ShoppingBag, Trash2, X, Scale, Truck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatFitLabel } from '../../lib/shipping';

export function CartDrawer() {
  const {
    items,
    isDrawerOpen,
    setDrawerOpen,
    updateQuantity,
    removeItem,
    subtotal,
    totalWeightGrams,
    shipping,
    grandTotal,
  } = useCart();
  const navigate = useNavigate();

  const handleCheckout = () => {
    setDrawerOpen(false);
    navigate('/checkout');
  };

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-[#141414]/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-[#FBF8F3] border-l border-[#E4D9C8] flex flex-col sm:rounded-l-[28px] overflow-hidden shadow-2xl"
            data-testid="cart-drawer"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#E4D9C8] bg-white flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-[#141414]">
                <span className="w-8 h-8 rounded-full bg-[#F2E8D8] text-[#7A5C34] flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4" />
                </span>
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">
                  Shopping Bag ({items.reduce((s, i) => s + i.quantity, 0)})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close bag"
                className="p-2 rounded-full text-[#141414] hover:bg-[#F3ECE1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E4D9C8]">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
                  <span className="w-16 h-16 rounded-full bg-[#F2E8D8] text-[#7A5C34] flex items-center justify-center">
                    <ShoppingBag className="w-7 h-7" />
                  </span>
                  <p className="text-sm text-[#5C564E]">Your DUO FASHIONS bag is empty.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate('/customize');
                    }}
                    className="px-6 py-3 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.16em] shadow-md cursor-pointer"
                  >
                    Launch 3D Studio
                  </button>
                </div>
              ) : (
                items.map((item) => (
                  <div key={item.id} className="py-5 space-y-3" data-testid="cart-item">
                    <div className="flex gap-4">
                      {/* Main Product or Front Preview Thumbnail */}
                      <div className="w-20 h-24 rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] shrink-0 overflow-hidden">
                        <img
                          src={item.customization?.frontPreviewDataUrl || item.productImage}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#141414] leading-snug">
                            {item.productName}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label="Remove item"
                            className="text-slate-400 hover:text-[#8C6B3F] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: item.color.hex }}
                            />
                            {item.color.name}
                          </span>
                          <span>·</span>
                          <span>
                            {formatFitLabel(item.fit)}
                          </span>
                          <span>·</span>
                          <span>Size {item.size}</span>
                          <span>·</span>
                          <span>{item.weightGrams}g ea</span>
                        </div>

                        {item.isCustomized && (
                          <span className="mt-1.5 inline-block rounded-full text-[10px] uppercase tracking-[0.12em] px-2.5 py-0.5 bg-[#EFE5D5] text-[#6D28D9] font-bold">
                            Custom 3D Print
                          </span>
                        )}

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-[#E2D9C8] bg-white p-0.5">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              className="p-1.5 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-3 text-xs font-bold">{item.quantity}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              className="p-1.5 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right">
                            <p className="text-sm font-bold text-[#141414]">
                              ₹{(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              ₹{item.unitPrice.toLocaleString('en-IN')} / unit
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Front & Back Artwork + Customized Preview Strip */}
                    {item.isCustomized && item.customization && (
                      <div className="flex items-center gap-2 pt-1">
                        {item.customization.frontPreviewDataUrl && (
                          <div className="text-center">
                            <img
                              src={item.customization.frontPreviewDataUrl}
                              alt="Front preview"
                              className="w-12 h-14 rounded-xl object-cover border border-[#E4D9C8]"
                            />
                            <span className="text-[9px] font-semibold uppercase text-[#6B7280]">Front</span>
                          </div>
                        )}
                        {item.customization.backPreviewDataUrl && (
                          <div className="text-center">
                            <img
                              src={item.customization.backPreviewDataUrl}
                              alt="Back preview"
                              className="w-12 h-14 rounded-xl object-cover border border-[#E4D9C8]"
                            />
                            <span className="text-[9px] font-semibold uppercase text-[#6B7280]">Back</span>
                          </div>
                        )}
                        {item.customization.front && (
                          <div className="text-center">
                            <img
                              src={
                                item.customization.front.useBgRemoved &&
                                item.customization.front.processedDataUrl
                                  ? item.customization.front.processedDataUrl
                                  : item.customization.front.originalDataUrl
                              }
                              alt="Front art"
                              className="w-12 h-14 rounded-xl object-contain checkerboard-bg border border-[#E4D9C8]"
                            />
                            <span className="text-[9px] font-semibold uppercase text-[#6B7280]">Art F</span>
                          </div>
                        )}
                        {item.customization.back && (
                          <div className="text-center">
                            <img
                              src={
                                item.customization.back.useBgRemoved &&
                                item.customization.back.processedDataUrl
                                  ? item.customization.back.processedDataUrl
                                  : item.customization.back.originalDataUrl
                              }
                              alt="Back art"
                              className="w-12 h-14 rounded-xl object-contain checkerboard-bg border border-[#E4D9C8]"
                            />
                            <span className="text-[9px] font-semibold uppercase text-[#6B7280]">Art B</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer Totals & Weight-Based Shipping */}
            {items.length > 0 && (
              <div className="border-t border-[#E4D9C8] bg-[#F3ECE1] px-6 py-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#5C564E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-[#8C6B3F]" /> Total Parcel Weight
                  </span>
                  <span className="font-bold text-[#141414]" data-testid="cart-total-weight">
                    {totalWeightGrams} g ({(totalWeightGrams / 1000).toFixed(2)} kg)
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5C564E]">Product Subtotal</span>
                  <span className="font-bold text-[#141414]" data-testid="cart-subtotal">
                    ₹{subtotal.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-start justify-between text-sm gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[#5C564E]">
                      <Truck className="w-3.5 h-3.5 text-[#8C6B3F]" /> Shipping Charge
                    </span>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">{shipping.breakdownText}</p>
                  </div>
                  <span className="font-bold shrink-0 text-[#141414]" data-testid="cart-shipping">
                    {shipping.shippingAvailable
                      ? `₹${shipping.shippingCharge.toLocaleString('en-IN')}`
                      : shipping.locationRequired
                        ? 'At Checkout'
                        : 'Rate Pending'}
                  </span>
                </div>

                <div className="pt-2 border-t border-[#E2D9C8] flex items-center justify-between">
                  <span className="text-xs uppercase tracking-[0.16em] font-bold text-[#141414]">
                    Grand Total
                  </span>
                  <span className="font-display text-xl font-bold text-[#141414]" data-testid="cart-grand-total">
                    ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCheckout}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs uppercase tracking-[0.18em] font-bold shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all cursor-pointer"
                >
                  Proceed to Guest Checkout
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
