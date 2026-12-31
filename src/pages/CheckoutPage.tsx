import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  Scale,
  Truck,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Clock,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useStore } from '../context/StoreContext';
import {
  buildSandboxVerifiedOrder,
  createServerOrder,
  verifyServerPayment,
} from '../lib/checkoutService';
import { ensureRazorpayLoaded } from '../lib/razorpayClient';
import {
  isValidIndianMobile,
  lookupIndianPincode,
  normalizeIndianMobile,
  PincodeLookupResult,
  validateAddressWithPincode,
} from '../lib/pincodeService';
import { buildWhatsAppUrl, INDIAN_STATES } from '../lib/shipping';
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
  const {
    items,
    subtotal,
    totalWeightGrams,
    shipping,
    grandTotal,
    clearCart,
    setDrawerOpen,
    setShippingLocation,
  } = useCart();
  const { recordLocalOrder, usingLiveBackend, siteSettings } = useStore();

  const [customer, setCustomer] = useState<OrderCustomerInput>({
    customerName: '',
    mobileNumber: '',
    email: '',
    doorNumber: '',
    street: '',
    area: '',
    fullAddress: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [pinLookup, setPinLookup] = useState<PincodeLookupResult | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [acceptedPolicies, setAcceptedPolicies] = useState(true);
  const [requestPriceConfirmation, setRequestPriceConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasCustomizedItems = useMemo(() => items.some((i) => i.isCustomized), [items]);
  const hasOversizedCustomArtwork = useMemo(
    () =>
      items.some(
        (i) =>
          i.isCustomized &&
          ((i.customization?.front?.placement.scale ?? 0) >= 1.15 ||
            (i.customization?.back?.placement.scale ?? 0) >= 1.15)
      ),
    [items]
  );

  useEffect(() => {
    if (hasOversizedCustomArtwork) {
      setRequestPriceConfirmation(true);
    }
  }, [hasOversizedCustomArtwork]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [setDrawerOpen]);

  // Sync live state & city into CartContext so weight + region shipping recalculates immediately
  useEffect(() => {
    setShippingLocation({ state: customer.state, city: customer.city });
  }, [customer.state, customer.city, setShippingLocation]);

  // Auto-lookup 6-digit Indian PIN code
  useEffect(() => {
    const cleanPin = customer.pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setPinLookup(null);
      return;
    }

    let cancelled = false;
    setPinLoading(true);
    lookupIndianPincode(cleanPin).then((res) => {
      if (!cancelled) {
        setPinLookup(res);
        setPinLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customer.pincode]);

  const idempotencyKey = useMemo(
    () => `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    []
  );

  const deliveryEstimate = useMemo(() => {
    const itemEst = items.find((i) => i.deliveryEstimate)?.deliveryEstimate;
    return itemEst || siteSettings.default_delivery_estimate || '5–8 Business Days';
  }, [items, siteSettings.default_delivery_estimate]);

  const livePinValidation = useMemo(() => {
    const cleanPin = customer.pincode.trim();
    if (!cleanPin) return null;
    if (cleanPin.length < 6) {
      return { ok: false, error: 'PIN code must contain exactly 6 digits.' };
    }
    if (pinLoading) return { ok: false, error: 'Verifying PIN code delivery location...' };
    return validateAddressWithPincode({
      pincodeLookup: pinLookup,
      selectedState: customer.state,
      selectedCity: customer.city,
      pincode: cleanPin,
    });
  }, [customer.pincode, customer.state, customer.city, pinLookup, pinLoading]);

  const whatsappHelpHref = buildWhatsAppUrl(
    siteSettings.whatsapp_number,
    `Hello DUO FASHIONS, I need help with shipping / order for ${customer.city || 'my city'}, ${customer.state || 'India'} (${totalWeightGrams}g).`
  );

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold uppercase text-[#141414]">
          Your Bag Is Empty
        </h1>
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

  const validateBeforeProceed = async (): Promise<{
    valid: boolean;
    combinedCustomer?: OrderCustomerInput;
    error?: string;
  }> => {
    if (!customer.customerName.trim()) {
      return { valid: false, error: 'Please enter your full name.' };
    }
    if (!isValidIndianMobile(customer.mobileNumber)) {
      return {
        valid: false,
        error: 'Please enter a valid 10-digit Indian mobile number (starting with 6–9).',
      };
    }
    if (!customer.doorNumber.trim() || !customer.street.trim() || !customer.area.trim()) {
      return {
        valid: false,
        error: 'House / Door Number, Street, and Area cannot be empty.',
      };
    }
    if (!customer.city.trim() || !customer.state.trim()) {
      return { valid: false, error: 'Please select your delivery State and enter your City.' };
    }

    const cleanPin = customer.pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      return {
        valid: false,
        error: "Please enter a valid PIN code. We couldn't verify this delivery location.",
      };
    }

    const lookup = pinLookup?.pincode === cleanPin ? pinLookup : await lookupIndianPincode(cleanPin);
    setPinLookup(lookup);

    const pinCheck = validateAddressWithPincode({
      pincodeLookup: lookup,
      selectedState: customer.state,
      selectedCity: customer.city,
      pincode: cleanPin,
    });
    if (!pinCheck.ok) {
      return {
        valid: false,
        error:
          pinCheck.error ||
          "Please enter a valid PIN code. We couldn't verify this delivery location.",
      };
    }

    if (!shipping.shippingAvailable) {
      return {
        valid: false,
        error:
          shipping.breakdownText ||
          'Shipping rate is not available for the selected region and parcel weight.',
      };
    }

    if (!acceptedPolicies) {
      return {
        valid: false,
        error:
          'Please accept our Terms & Conditions, Privacy Policy, and Refund & Return Policy before proceeding.',
      };
    }

    const combinedAddress = [
      customer.doorNumber.trim(),
      customer.street.trim(),
      customer.area.trim(),
    ]
      .filter(Boolean)
      .join(', ');

    return {
      valid: true,
      combinedCustomer: {
        ...customer,
        mobileNumber: normalizeIndianMobile(customer.mobileNumber),
        fullAddress: combinedAddress,
        pincode: cleanPin,
      },
    };
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const check = await validateBeforeProceed();
      if (!check.valid || !check.combinedCustomer) {
        setErrorMsg(check.error || 'Please verify all required delivery fields.');
        setSubmitting(false);
        return;
      }

      const verifiedCustomer = check.combinedCustomer;
      const checkoutMode =
        hasCustomizedItems && requestPriceConfirmation ? 'price_confirmation' : 'razorpay';

      const rzpEnvKey = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
      const hasLiveRazorpayKey =
        Boolean(rzpEnvKey) && !String(rzpEnvKey).includes('your_key_id');

      if (
        usingLiveBackend &&
        (checkoutMode === 'price_confirmation' || hasLiveRazorpayKey)
      ) {
        let orderSession;
        try {
          orderSession = await createServerOrder({
            idempotencyKey,
            customer: verifiedCustomer,
            items,
            deliveryEstimate,
            mode: checkoutMode,
          });
        } catch (apiErr) {
          const msg = apiErr instanceof Error ? apiErr.message : '';
          // On pure `vite dev` without hosted /api/create-order serverless runtime, fall cleanly to local staging flow
          if (import.meta.env.DEV && msg === 'API_ROUTE_UNAVAILABLE') {
            orderSession = null;
          } else {
            throw apiErr;
          }
        }

        if (orderSession) {
          if (checkoutMode === 'price_confirmation' || orderSession.priceConfirmationRequired) {
            clearCart();
            navigate(`/order-confirmation/${orderSession.orderNumber}`, {
              state: { orderNumber: orderSession.orderNumber, mode: 'price_confirmation' },
            });
            return;
          }

          const rzpReady = await ensureRazorpayLoaded();
          const activeKey = orderSession.keyId || rzpEnvKey;
          if (!rzpReady || !window.Razorpay || !orderSession.razorpayOrderId || !activeKey) {
            throw new Error('Razorpay SDK failed to initialize. Please refresh and try again.');
          }

          const rzp = new window.Razorpay({
            key: activeKey,
            amount: orderSession.amountPaise,
            currency: orderSession.currency,
            name: 'DUO FASHIONS',
            description: `Order ${orderSession.orderNumber}`,
            order_id: orderSession.razorpayOrderId,
            prefill: {
              name: verifiedCustomer.customerName,
              contact: verifiedCustomer.mobileNumber,
              email: verifiedCustomer.email || undefined,
            },
            theme: { color: '#141414' },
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
                setErrorMsg('Payment modal was closed before completion. You can retry anytime.');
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
      }

      // Local staging verification fallback when live API / Razorpay server route isn't hosted (e.g. Vite local dev)
      const localOrder = buildSandboxVerifiedOrder({
        idempotencyKey,
        customer: verifiedCustomer,
        items,
        subtotal,
        totalWeightGrams,
        shippingCharge: shipping.shippingCharge,
        grandTotal,
        deliveryEstimate,
        priceConfirmationRequired: checkoutMode === 'price_confirmation',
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

  const formattedAddressPreview = [
    customer.doorNumber,
    customer.street,
    customer.area,
    customer.city,
    customer.state,
    customer.pincode,
  ]
    .filter((v) => v && v.trim())
    .join(', ');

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
            noValidate
            className="lg:col-span-7 rounded-[24px] bg-white border border-[#E4D9C8] p-6 sm:p-8 space-y-5 shadow-xs"
            data-testid="checkout-form"
          >
            <div className="border-b border-[#E4D9C8] pb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-block px-3 py-1 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.16em]">
                  Online Payment Only · Guest Checkout
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-2">
                  Delivery & Payment
                </h1>
              </div>
              <div className="text-right text-xs">
                <p className="text-[#6B7280]">Estimated Delivery</p>
                <p className="font-bold text-[#141414]" data-testid="checkout-delivery-estimate">
                  🚚 {deliveryEstimate}
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900 flex items-start gap-2"
                data-testid="checkout-error-banner"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Name & Mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Full Name *
                </span>
                <input
                  required
                  value={customer.customerName}
                  onChange={(e) => setCustomer({ ...customer, customerName: e.target.value })}
                  placeholder="Full Name"
                  data-testid="input-fullname"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Mobile Number (10-digit Indian) *
                </span>
                <input
                  required
                  type="tel"
                  value={customer.mobileNumber}
                  onChange={(e) => setCustomer({ ...customer, mobileNumber: e.target.value })}
                  placeholder="9876543210"
                  data-testid="input-mobile"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>
            </div>

            <label className="space-y-1.5 text-xs block">
              <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                Email (For order confirmation & invoice)
              </span>
              <input
                type="email"
                value={customer.email}
                onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                placeholder="you@example.com"
                data-testid="input-email"
                className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
              />
            </label>

            {/* Structured Address Fields: House/Door, Street, Area */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  House / Door No. *
                </span>
                <input
                  required
                  value={customer.doorNumber}
                  onChange={(e) => setCustomer({ ...customer, doorNumber: e.target.value })}
                  placeholder="Flat 4B / No. 42"
                  data-testid="input-door"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs sm:col-span-2">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  Street Name *
                </span>
                <input
                  required
                  value={customer.street}
                  onChange={(e) => setCustomer({ ...customer, street: e.target.value })}
                  placeholder="MG Road / 2nd Cross Street"
                  data-testid="input-street"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>
            </div>

            <label className="space-y-1.5 text-xs block">
              <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                Area / Locality *
              </span>
              <input
                required
                value={customer.area}
                onChange={(e) => setCustomer({ ...customer, area: e.target.value })}
                placeholder="Anna Nagar / Indiranagar / Bandra West"
                data-testid="input-area"
                className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
              />
            </label>

            {/* City, State Dropdown & 6-Digit PIN Code */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  State *
                </span>
                <select
                  required
                  value={customer.state}
                  onChange={(e) => setCustomer({ ...customer, state: e.target.value })}
                  data-testid="select-state"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                >
                  <option value="">Select State</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  City *
                </span>
                <input
                  required
                  value={customer.city}
                  onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                  placeholder="Chennai / Bangalore / Mumbai"
                  data-testid="input-city"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E] block">
                  PIN Code (6 Digits) *
                </span>
                <input
                  required
                  maxLength={6}
                  inputMode="numeric"
                  value={customer.pincode}
                  onChange={(e) =>
                    setCustomer({
                      ...customer,
                      pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                    })
                  }
                  placeholder="600001"
                  data-testid="input-pincode"
                  className="w-full rounded-2xl border border-[#E2D9C8] bg-[#FBF8F3] px-4 py-3 text-sm focus:outline-none focus:border-[#A68555]"
                />
              </label>
            </div>

            {/* Real-Time PIN Verification Feedback */}
            {livePinValidation && (
              <div
                data-testid="pincode-status"
                className={`rounded-2xl border p-3.5 text-xs flex items-start gap-2.5 ${
                  livePinValidation.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-amber-300 bg-amber-50 text-amber-950'
                }`}
              >
                {livePinValidation.ok ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                    <span>
                      PIN code <strong>{customer.pincode}</strong> verified for{' '}
                      <strong>
                        {pinLookup?.district || customer.city}, {pinLookup?.state || customer.state}
                      </strong>
                      . Please ensure your door number, street, and area are exact for courier delivery.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>{livePinValidation.error}</span>
                  </>
                )}
              </div>
            )}

            {/* Shipping Unavailable Warning (Never applies arbitrary fallback!) */}
            {!shipping.shippingAvailable && !shipping.locationRequired && (
              <div
                data-testid="shipping-unavailable-warning"
                className="rounded-2xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 space-y-2"
              >
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  Shipping Rate Not Configured for This Region / Weight
                </p>
                <p>{shipping.breakdownText}</p>
                <a
                  href={whatsappHelpHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] text-white font-bold uppercase tracking-[0.12em] text-[10px]"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Request Dispatch Quote on WhatsApp
                </a>
              </div>
            )}

            {/* Custom Artwork Pricing Confirmation Option */}
            {hasCustomizedItems && (
              <div className="rounded-2xl border border-[#DFC18D] bg-[#FAF4E8] p-4 space-y-2.5 text-xs">
                <p className="font-bold uppercase tracking-[0.12em] text-[#7A5C34] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Custom Design Pricing Notice
                </p>
                <p className="text-[#4E463C] leading-relaxed">
                  The final price may vary depending on the size, coverage and complexity of your
                  uploaded design. If your design requires additional printing work, our team will
                  contact you through WhatsApp to confirm the final price before proceeding with
                  your order.
                </p>
                <label className="flex items-start gap-2.5 pt-1 font-semibold text-[#141414] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requestPriceConfirmation}
                    onChange={(e) => setRequestPriceConfirmation(e.target.checked)}
                    data-testid="custom-confirmation-checkbox"
                    className="mt-0.5 accent-[#9E7E52]"
                  />
                  <span>
                    {hasOversizedCustomArtwork
                      ? 'Large/complex artwork detected — submit for Admin WhatsApp price confirmation before paying'
                      : 'Request Admin review & WhatsApp final price confirmation before paying online'}
                  </span>
                </label>
              </div>
            )}

            {/* Payment Method Notice: Online Payment Only */}
            <div className="rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3] px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#141414] inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                Payment Method: <strong>Online Payment Only (Razorpay UPI / Cards / NetBanking)</strong>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B7280]">
                No COD
              </span>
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
              disabled={submitting || !shipping.shippingAvailable}
              data-testid="pay-razorpay-button"
              className="w-full py-4 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.2em] shadow-lg shadow-[#9E7E52]/25 hover:scale-[1.01] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" />
              {submitting
                ? 'Processing...'
                : !shipping.shippingAvailable
                  ? customer.state
                    ? 'Shipping Unavailable for Selection'
                    : 'Select Delivery State Above'
                  : hasCustomizedItems && requestPriceConfirmation
                    ? `Submit Custom Order for Price Confirmation (Est. ₹${grandTotal.toLocaleString('en-IN')})`
                    : `Pay ₹${grandTotal.toLocaleString('en-IN')} Online via Razorpay`}
            </button>
          </form>

          {/* Order Summary & Customization Preview Panel */}
          <div className="lg:col-span-5 rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 lg:sticky lg:top-24 shadow-xs">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em] border-b border-[#E4D9C8] pb-3">
              Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} Items)
            </h2>

            <div className="divide-y divide-[#E4D9C8] max-h-[340px] overflow-y-auto pr-1">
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

            {formattedAddressPreview && (
              <div className="rounded-2xl bg-[#FBF8F3] border border-[#E4D9C8] p-3.5 text-xs space-y-1">
                <p className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em] text-[#8C6B3F]">
                  <MapPin className="w-3.5 h-3.5" /> Delivery Destination
                </p>
                <p className="text-[#141414] leading-relaxed">{formattedAddressPreview}</p>
              </div>
            )}

            <div className="border-t border-[#E4D9C8] pt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-xs text-[#5C564E]">
                <span>🚚 Estimated Delivery</span>
                <span className="font-bold text-[#141414]">{deliveryEstimate}</span>
              </div>

              <div className="flex justify-between text-xs text-[#5C564E]">
                <span className="inline-flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-[#8C6B3F]" /> Total Product Weight
                </span>
                <span className="font-bold text-[#141414]">
                  {totalWeightGrams} g ({(totalWeightGrams / 1000).toFixed(2)} kg)
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-[#5C564E]">Product Subtotal</span>
                <span className="font-bold">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between items-start gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[#5C564E]">
                    <Truck className="w-3.5 h-3.5 text-[#8C6B3F]" /> Regional Shipping
                  </span>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">{shipping.breakdownText}</p>
                </div>
                <span className="font-bold shrink-0" data-testid="checkout-shipping-charge">
                  {shipping.shippingAvailable
                    ? `₹${shipping.shippingCharge.toLocaleString('en-IN')}`
                    : '—'}
                </span>
              </div>

              <div className="pt-3 border-t border-[#E4D9C8] flex justify-between items-baseline">
                <span className="text-xs uppercase tracking-[0.16em] font-bold">
                  Grand Total
                </span>
                <span
                  className="font-display text-2xl font-bold text-[#141414]"
                  data-testid="checkout-grand-total"
                >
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
