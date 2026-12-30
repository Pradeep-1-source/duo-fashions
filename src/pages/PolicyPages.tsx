import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  FileText,
  RotateCcw,
  Truck,
  Mail,
  Phone,
  Clock,
  MapPin,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface PolicyShellProps {
  badge: string;
  title: string;
  updatedAt: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

function PolicyShell({ badge, title, updatedAt, icon, children }: PolicyShellProps) {
  return (
    <div className="min-h-screen studio-glow-bg py-12 text-[#141414]">
      <div className="max-w-4xl mx-auto px-4 sm:px-8 space-y-8">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#5C564E] hover:text-[#8C6B3F] mb-5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
          </Link>

          <div className="rounded-[28px] bg-white border border-[#E4D9C8] p-7 sm:p-10 shadow-xs space-y-6">
            <div className="border-b border-[#E4D9C8] pb-6 space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.18em]">
                {icon} {badge}
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-[#141414]">
                {title}
              </h1>
              <p className="text-xs text-[#6B7280] uppercase tracking-[0.14em]">
                Last Updated: {updatedAt} · Effective Across India & Online Storefront
              </p>
            </div>

            <div className="space-y-6 text-sm text-[#3F3A34] leading-relaxed">{children}</div>

            <div className="border-t border-[#E4D9C8] pt-6 flex flex-wrap gap-2 text-[11px] font-bold uppercase tracking-[0.12em]">
              <Link
                to="/terms-and-conditions"
                className="px-3.5 py-2 rounded-full bg-[#FBF8F3] border border-[#E4D9C8] hover:border-[#A68555]"
              >
                Terms & Conditions
              </Link>
              <Link
                to="/privacy-policy"
                className="px-3.5 py-2 rounded-full bg-[#FBF8F3] border border-[#E4D9C8] hover:border-[#A68555]"
              >
                Privacy Policy
              </Link>
              <Link
                to="/refund-policy"
                className="px-3.5 py-2 rounded-full bg-[#FBF8F3] border border-[#E4D9C8] hover:border-[#A68555]"
              >
                Refund & Return Policy
              </Link>
              <Link
                to="/shipping-policy"
                className="px-3.5 py-2 rounded-full bg-[#FBF8F3] border border-[#E4D9C8] hover:border-[#A68555]"
              >
                Shipping Policy
              </Link>
              <Link
                to="/contact"
                className="px-3.5 py-2 rounded-full bg-[#FBF8F3] border border-[#E4D9C8] hover:border-[#A68555]"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  const { siteSettings } = useStore();
  const brand = siteSettings.brand_name || 'DUO FASHIONS';

  return (
    <PolicyShell
      badge="Legal Agreement"
      title="Terms & Conditions"
      updatedAt="December 2026"
      icon={<FileText className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          1. Overview & Acceptance
        </h2>
        <p>
          Welcome to <strong>{brand}</strong>. By accessing this website, browsing products,
          customizing garments in our 3D Studio, or placing an order as a guest customer, you agree
          to be bound by these Terms & Conditions, our Privacy Policy, Refund & Return Policy, and
          Shipping Policy.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          2. Products, Pricing & Currency
        </h2>
        <p>
          All product prices on {brand} are listed in <strong>Indian Rupees (INR / ₹)</strong> and
          are inclusive of applicable product manufacturing charges unless shipping fees apply.
          Shipping rates are calculated dynamically based on total parcel weight in grams before
          payment confirmation. We reserve the right to update product prices, weights, stock
          availability, and customizable options at any time without prior notice.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          3. Custom 3D Printing & Uploaded Artwork Rights
        </h2>
        <p>
          When uploading graphics, photographs, or logos in the <code>/customize</code> 3D Studio,
          you represent and warrant that you own or hold valid permission to reproduce the artwork.{' '}
          {brand} is not responsible for minor digital-to-fabric color variations caused by monitor
          calibration or heavyweight combed-cotton ink absorption. Orders containing unlawful,
          defamatory, or prohibited content may be canceled and refunded.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          4. Payments & Order Verification
        </h2>
        <p>
          Online payments are processed securely through <strong>Razorpay</strong> (supporting UPI,
          Debit/Credit Cards, NetBanking, and supported Wallets). No card or banking credentials
          are stored on {brand} servers. Orders are confirmed only after server-side payment
          signature verification succeeds.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          5. Cancellations, Governing Law & Disputes
        </h2>
        <p>
          Standard ready-to-wear orders may be canceled prior to dispatch. Custom-printed 3D orders
          enter print preparation shortly after payment verification and can only be canceled within{' '}
          <strong>2 hours</strong> of order placement. All transactions and disputes are governed by
          the laws of India. For assistance, reach out to{' '}
          <a href={`mailto:${siteSettings.support_email}`} className="underline font-semibold">
            {siteSettings.support_email}
          </a>
          .
        </p>
      </section>
    </PolicyShell>
  );
}

export function PrivacyPolicyPage() {
  const { siteSettings } = useStore();
  const brand = siteSettings.brand_name || 'DUO FASHIONS';

  return (
    <PolicyShell
      badge="Data Protection"
      title="Privacy Policy"
      updatedAt="December 2026"
      icon={<ShieldCheck className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          1. Guest Checkout — Zero Account Tracking
        </h2>
        <p>
          {brand} allows customers to shop and customize apparel using{' '}
          <strong>guest checkout</strong> without creating an account or password. We only collect
          information strictly needed to print, ship, and confirm your order.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          2. Information We Collect
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Delivery & Contact Details:</strong> Customer name, mobile number, optional email
            address, street address, city, state, and pincode entered at checkout.
          </li>
          <li>
            <strong>Custom Artwork Files:</strong> Front/back designs, transparent cutouts, and 3D
            garment placement metadata uploaded by you solely for fulfilling your custom print
            order.
          </li>
          <li>
            <strong>Transaction References:</strong> Razorpay order IDs and payment verification
            references (never raw card numbers, CVV, or UPI PINs).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          3. How Your Data Is Used & Protected
        </h2>
        <p>
          Your information is used strictly for order fulfillment, courier dispatch, customer
          support, and statutory accounting. Order records and uploaded original print files are
          stored behind row-level security (RLS) controls accessible only to authorized store
          administrators. We never sell or rent customer data to third-party marketers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          4. Data Deletion & Privacy Requests
        </h2>
        <p>
          To request removal of uploaded custom artwork or delivery contact records after order
          completion, email us with your Order Number at{' '}
          <a href={`mailto:${siteSettings.support_email}`} className="underline font-semibold">
            {siteSettings.support_email}
          </a>{' '}
          or call {siteSettings.support_phone}.
        </p>
      </section>
    </PolicyShell>
  );
}

export function RefundReturnPolicyPage() {
  const { siteSettings } = useStore();
  const brand = siteSettings.brand_name || 'DUO FASHIONS';

  return (
    <PolicyShell
      badge="Returns & Refunds"
      title="Refund, Return & Cancellation Policy"
      updatedAt="December 2026"
      icon={<RotateCcw className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          1. Standard Catalog T-Shirts (7-Day Return / Exchange)
        </h2>
        <p>
          Unworn, unwashed standard catalog products with original tags intact are eligible for a
          size exchange or full refund within <strong>7 days of delivery</strong>. Reverse pickup or
          replacement is arranged promptly after quality verification.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          2. Custom 3D Printed T-Shirts
        </h2>
        <p>
          Because personalized T-shirts created in the <code>/customize</code> 3D Studio are printed
          specifically to your uploaded artwork, color, size, and placement, they are{' '}
          <strong>non-returnable for change-of-mind</strong>. However, you receive a{' '}
          <strong>100% free replacement or full refund</strong> if your custom garment arrives with:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Damaged fabric or stitching defect.</li>
          <li>Wrong size, wrong T-shirt color, or printing misalignment/defect from our side.</li>
          <li>Missing items or transit damage (report within 48 hours of delivery with unboxing photo).</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          3. Order Cancellation Policy
        </h2>
        <p>
          Ready-stock orders can be canceled any time before shipping dispatch. Custom-printed
          orders can be canceled within <strong>2 hours of payment</strong> before print production
          begins. Email{' '}
          <a href={`mailto:${siteSettings.support_email}`} className="underline font-semibold">
            {siteSettings.support_email}
          </a>{' '}
          with your Order Number for instant cancellation assistance.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          4. Refund Processing Timeline
        </h2>
        <p>
          Once a cancellation or return inspection is approved by {brand}, the refund is initiated
          immediately to your <strong>original Razorpay payment source</strong> (UPI, Credit/Debit
          Card, or NetBanking) and typically reflects in your account within{' '}
          <strong>5 to 7 business days</strong> depending on your issuing bank.
        </p>
      </section>
    </PolicyShell>
  );
}

export function ShippingPolicyPage() {
  const { shippingRules, siteSettings } = useStore();
  const activeRules = shippingRules.filter((r) => r.is_active);

  return (
    <PolicyShell
      badge="Dispatch & Logistics"
      title="Shipping & Delivery Policy"
      updatedAt="December 2026"
      icon={<Truck className="w-3.5 h-3.5" />}
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          1. Processing & Production Timelines
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Ready-to-Wear Apparel:</strong> Packed and dispatched within{' '}
            <strong>1–2 business days</strong> after payment verification.
          </li>
          <li>
            <strong>Custom 3D Studio Prints:</strong> Printed, heat-cured, quality checked, and
            dispatched within <strong>2–4 business days</strong>.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          2. Delivery Timeframes
        </h2>
        <p>
          Once shipped across India via partner express couriers, orders typically deliver within{' '}
          <strong>3–7 business days</strong> depending on the destination pincode (metro cities:
          2–4 days; rest of India: 4–7 days).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#141414]">
          3. Weight-Based Shipping Charges
        </h2>
        <p>
          Every garment carries an exact weight in grams (e.g., 250g oversized, 200g regular fit).
          Shipping rates update live in your cart and checkout based on total parcel weight:
        </p>
        {activeRules.length > 0 && (
          <div className="rounded-2xl border border-[#E4D9C8] overflow-hidden bg-[#FBF8F3] mt-3">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#EFE5D5] uppercase tracking-[0.12em] text-[#141414]">
                <tr>
                  <th className="py-2.5 px-4">Slab</th>
                  <th className="py-2.5 px-4">Weight Range</th>
                  <th className="py-2.5 px-4">Shipping Charge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D9C8]">
                {activeRules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-semibold">{r.name}</td>
                    <td className="py-2.5 px-4 text-[#5C564E]">
                      {r.min_weight_grams}g –{' '}
                      {r.max_weight_grams !== null ? `${r.max_weight_grams}g` : 'Above'}
                    </td>
                    <td className="py-2.5 px-4 font-bold">
                      {siteSettings.currency_symbol}
                      {r.base_charge}
                      {r.extra_weight_step_grams && r.extra_charge_per_step
                        ? ` (+${siteSettings.currency_symbol}${r.extra_charge_per_step} / ${r.extra_weight_step_grams}g)`
                        : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PolicyShell>
  );
}

export function ContactPage() {
  const { siteSettings } = useStore();
  const [submitted, setSubmitted] = useState(false);

  return (
    <PolicyShell
      badge="Customer & Payment Support"
      title="Contact Us"
      updatedAt="December 2026"
      icon={<Mail className="w-3.5 h-3.5" />}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <p>
            Need help with sizing, custom 3D artwork resolution, bulk college/corporate orders, or
            an existing payment? Our studio support desk responds within 24 business hours.
          </p>

          <div className="rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3] p-5 space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#8C6B3F] shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A5C34]">
                  Merchant & Studio Operations
                </p>
                <p className="font-semibold text-[#141414] mt-0.5">
                  {siteSettings.brand_name} Apparel Atelier
                </p>
                <p className="text-xs text-[#5C564E]">
                  Tiruppur & Chennai Dispatch Hub, Tamil Nadu, India
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[#8C6B3F] shrink-0" />
              <a
                href={`mailto:${siteSettings.support_email}`}
                className="font-semibold text-[#141414] hover:underline"
              >
                {siteSettings.support_email}
              </a>
            </div>

            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-[#8C6B3F] shrink-0" />
              <a
                href={`tel:${siteSettings.support_phone.replace(/\s+/g, '')}`}
                className="font-semibold text-[#141414] hover:underline"
              >
                {siteSettings.support_phone}
              </a>
            </div>

            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-[#8C6B3F] shrink-0" />
              <span className="text-xs text-[#5C564E]">
                Monday – Saturday · 10:00 AM to 7:00 PM IST
              </span>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
          className="rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3] p-5 space-y-3"
        >
          {submitted ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="font-bold text-sm text-[#141414]">Message Received</p>
              <p className="text-xs text-[#5C564E]">
                Our team will reply via email/phone shortly, or email{' '}
                <strong>{siteSettings.support_email}</strong> directly with your Order ID.
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#141414]">
                Send an Inquiry
              </p>
              <input
                required
                placeholder="Your Name"
                className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Email or Mobile Number"
                className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                placeholder="Order Number (Optional, e.g. DF-2026...)"
                className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3.5 py-2.5 text-sm"
              />
              <textarea
                required
                rows={3}
                placeholder="How can we help you?"
                className="w-full rounded-xl border border-[#E2D9C8] bg-white px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#9E7E52] transition-colors cursor-pointer"
              >
                Submit Inquiry
              </button>
            </>
          )}
        </form>
      </div>
    </PolicyShell>
  );
}
