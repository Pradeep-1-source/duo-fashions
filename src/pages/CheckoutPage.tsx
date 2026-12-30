import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Scale, Truck, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import {
  buildSandboxVerifiedOrder,
  createServerOrder,
  verifyServerPayment,
} from '../lib/checkoutService';
import { OrderCustomerInput } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: any) => void) => void;
    };
  }
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotal, totalWeightGrams, shipping, grandTotal, clearCart } = useCart();
  const { recordLocalOrder, usingLiveBackend } = useStore();

  const [customer, setCustomer] = useState<OrderCustomerInput>({
    customerName: '',
    mobileNumber: '',
    email: '',
    fullAddress: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [acceptedPolicies, setAcceptedPolicies] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Stable idempotency key per checkout session to prevent duplicate order creation
  const idempotencyKey = useMemo(
    () => `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    []
  );

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold uppercase text-[#141414]">Your Bag Is Empty</h1>
        <p className="text-sm text-[#5C564E]">
          Add a garment or customize a T-shirt in 3D before proceeding to guest checkout.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            to="/shop"
            className="px-6 py-3 rounded-full border border-[#141414] text-[#141414] text-xs font-bold uppercase tracking-[0.16em]"
          >
            Browse Catalog
          </Link>
          <Link
            to="/customize"
            className="px-6 py-3 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] font-bold text-xs uppercase tracking-[0.16em]"
          >
            Launch 3D Studio
          </Link>
        </div>
      </div>
    );
  }

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!acceptedPolicies) {
      setErrorMsg(
        'Please accept our Terms & Conditions, Privacy Policy, and Refund & Return Policy before paying.'
      );
      return;
    }
    setSubmitting(true);

    try {
      const rzpEnvKey = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
      const canAttemptLiveServer =
        usingLiveBackend &&
        Boolean(rzpEnvKey) &&
        !String(rzpEnvKey).includes('your_key_id');

      if (canAttemptLiveServer) {
        const orderSession = await createServerOrder({
          idempotencyKey,
          customer,
          items,
        });

        if (!window.Razorpay) {
          throw new Error('Razorpay SDK failed to load. Please refresh and try again.');
        }

        const rzp = new window.Razorpay({
          key: orderSession.keyId,
          amount: orderSession.amountPaise,
          currency: orderSession.currency,
          name: 'DUO FASHIONS',
          description: `Order ${orderSession.orderNumber}`,
          order_id: orderSession.razorpayOrderId,
          prefill: {
            name: customer.customerName,
            contact: customer.mobileNumber,
            email: customer.email || undefined,
          },
          theme: { color: '#0A0A0A' },
          handler: async (paymentResp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verification = await verifyServerPayment({
                orderId: orderSession.orderId,
                ...paymentResp,
              });
              clearCart();
              navigate(`/order-confirmation/${verification.orderNumber}`, {
                state: { orderNumber: verification.orderNumber },
              });
            } catch (verifyErr) {
              setErrorMsg(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : 'Payment signature verification failed.'
              );
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
            },
          },
        });

        rzp.on('payment.failed', (resp: any) => {
          setErrorMsg(resp?.error?.description || 'Payment failed in Razorpay.');
          setSubmitting(false);
        });

        rzp.open();
        return;
      }

      // Local Staging / Test Verification Mode when live Supabase & Razorpay env keys are not yet configured
      const localOrder = buildSandboxVerifiedOrder({
        idempotencyKey,
        customer,
        items,
        subtotal,
        totalWeightGrams,
        shippingCharge: shipping.shippingCharge,
        grandTotal,
      });
      recordLocalOrder(localOrder);
      clearCart();
      navigate(`/order-confirmation/${localOrder.order_number}`, {
        state: { order: localOrder },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate checkout.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen studio-glow-bg py-10 text-[#141414]">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8">
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#5C564E] hover:text-[#8C6B3F] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Continue Shopping
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Guest Checkout Delivery Form */}
          <form
            onSubmit={handleCheckout}
            className="lg:col-span-7 rounded-[24px] bg-white border border-[#E4D9C8] p-6 sm:p-8 space-y-6 shadow-xs"
            data-testid="checkout-form"
          >
            <div className="border-b border-[#E4D9C8] pb-4">
              <span className="inline-block px-3 py-1 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.16em]">
                No Registration Required · Instant Guest Dispatch
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-2">
                Delivery & Payment
              </h1>
            </div>

            {!usingLiveBackend && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F6F3FC] p-3.5 text-xs text-[#5C564E] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#7C3AED]" />
                <span>
                  Running in local staging verification mode (live Supabase & Razorpay keys not set
                  in <code className="font-mono">.env</code>). Weight-based shipping, duplicate
                  prevention, and full order design archiving are active.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="border border-red-300 bg-red-50 p-3.5 text-xs text-red-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Customer Name *
                </span>
                <input
                  required
                  value={customer.customerName}
                  onChange={(e) => setCustomer({ ...customer, customerName: e.target.value })}
                  placeholder="Full Name"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Mobile Number *
                </span>
                <input
                  required
                  type="tel"
                  pattern="[0-9+\-\s]{8,15}"
                  value={customer.mobileNumber}
                  onChange={(e) => setCustomer({ ...customer, mobileNumber: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>
            </div>

            <label className="space-y-1.5 text-xs block">
              <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                Email (Optional — for receipt)
              </span>
              <input
                type="email"
                value={customer.email}
                onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
              />
            </label>

            <label className="space-y-1.5 text-xs block">
              <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                Full Delivery Address *
              </span>
              <textarea
                required
                rows={3}
                value={customer.fullAddress}
                onChange={(e) => setCustomer({ ...customer, fullAddress: e.target.value })}
                placeholder="House / Flat No., Street, Landmark"
                className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">City *</span>
                <input
                  required
                  value={customer.city}
                  onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                  placeholder="Mumbai"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">State *</span>
                <input
                  required
                  value={customer.state}
                  onChange={(e) => setCustomer({ ...customer, state: e.target.value })}
                  placeholder="Maharashtra"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Pincode *
                </span>
                <input
                  required
                  pattern="[0-9]{5,8}"
                  value={customer.pincode}
                  onChange={(e) => setCustomer({ ...customer, pincode: e.target.value })}
                  placeholder="400001"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3] p-3.5 text-xs text-[#5C564E] cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedPolicies}
                onChange={(e) => setAcceptedPolicies(e.target.checked)}
                data-testid="accept-policies-checkbox"
                className="mt-0.5 accent-[#9E7E52]"
              />
              <span className="leading-relaxed">
                I accept the{' '}
                <Link
                  to="/terms-and-conditions"
                  target="_blank"
                  className="underline font-semibold text-[#141414] hover:text-[#8C6B3F]"
                >
                  Terms & Conditions
                </Link>
                ,{' '}
                <Link
                  to="/privacy-policy"
                  target="_blank"
                  className="underline font-semibold text-[#141414] hover:text-[#8C6B3F]"
                >
                  Privacy Policy
                </Link>
                ,{' '}
                <Link
                  to="/refund-policy"
                  target="_blank"
                  className="underline font-semibold text-[#141414] hover:text-[#8C6B3F]"
                >
                  Refund & Return Policy
                </Link>
                , and{' '}
                <Link
                  to="/shipping-policy"
                  target="_blank"
                  className="underline font-semibold text-[#141414] hover:text-[#8C6B3F]"
                >
                  Shipping Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              data-testid="pay-razorpay-button"
              className="w-full py-4 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.2em] shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {submitting
                ? 'Creating Secured Payment Order...'
                : `Pay ₹${grandTotal.toLocaleString('en-IN')} via Razorpay`}
            </button>
          </form>

          {/* Order Summary & Customization Preview Panel */}
          <div className="lg:col-span-5 rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 lg:sticky lg:top-24 shadow-xs">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em] border-b border-[#E4D9C8] pb-3">
              Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} Items)
            </h2>

            <div className="divide-y divide-[#E4D9C8] max-h-[380px] overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.id} className="py-3.5 space-y-2">
                  <div className="flex gap-3">
                    <img
                      src={item.customization?.frontPreviewDataUrl || item.productImage}
                      alt={item.productName}
                      className="w-16 h-20 rounded-xl object-cover border border-[#E4D9C8] bg-[#F3ECE1]"
                    />
                    <div className="flex-1 text-xs space-y-1">
                      <p className="font-bold text-[#141414]">{item.productName}</p>
                      <p className="text-[#6B7280]">
                        {item.color.name} · Size {item.size} · Qty {item.quantity}
                      </p>
                      <p className="text-[#6B7280]">
                        Weight: {item.weightGrams}g × {item.quantity} ={' '}
                        {item.weightGrams * item.quantity}g
                      </p>
                    </div>
                    <p className="text-xs font-bold">
                      ₹{(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                    </p>
                  </div>

                  {item.isCustomized && item.customization && (
                    <div className="flex gap-2 pl-[76px]">
                      {item.customization.frontPreviewDataUrl && (
                        <img
                          src={item.customization.frontPreviewDataUrl}
                          alt="Front custom"
                          className="w-10 h-12 rounded-lg object-cover border border-[#E4D9C8]"
                        />
                      )}
                      {item.customization.backPreviewDataUrl && (
                        <img
                          src={item.customization.backPreviewDataUrl}
                          alt="Back custom"
                          className="w-10 h-12 rounded-lg object-cover border border-[#E4D9C8]"
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-[#E4D9C8] pt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-xs text-[#5C564E]">
                <span className="inline-flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-[#8C6B3F]" /> Total Weight
                </span>
                <span className="font-bold text-[#141414]">{totalWeightGrams} g</span>
              </div>

              <div className="flex justify-between">
                <span className="text-[#5C564E]">Product Subtotal</span>
                <span className="font-bold">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between items-start gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[#5C564E]">
                    <Truck className="w-3.5 h-3.5 text-[#8C6B3F]" /> Shipping Charges
                  </span>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">{shipping.breakdownText}</p>
                </div>
                <span className="font-bold shrink-0">
                  ₹{shipping.shippingCharge.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="pt-3 border-t border-[#E4D9C8] flex justify-between items-baseline">
                <span className="text-xs uppercase tracking-[0.16em] font-bold">
                  Final Total
                </span>
                <span className="font-display text-2xl font-bold text-[#141414]">
                  ₹{grandTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
