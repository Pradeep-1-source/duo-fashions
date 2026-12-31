import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock, AlertCircle, ShieldCheck, ArrowLeft } from 'lucide-react';
import {
  createApprovedOrderPaymentSession,
  verifyServerPayment,
} from '../lib/checkoutService';
import { ensureRazorpayLoaded } from '../lib/razorpayClient';

export function PayOrderPage() {
  const { orderNumber } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePayApprovedOrder = async () => {
    if (!orderNumber) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const session = await createApprovedOrderPaymentSession(orderNumber);
      const rzpReady = await ensureRazorpayLoaded();
      const activeKey =
        session.keyId || (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined);
      if (!rzpReady || !window.Razorpay || !activeKey) {
        throw new Error('Razorpay payment SDK is unavailable. Please refresh.');
      }

      const rzp = new window.Razorpay({
        key: activeKey,
        amount: session.amountPaise,
        currency: session.currency,
        name: 'DUO FASHIONS',
        description: `Approved Custom Order ${session.orderNumber}`,
        order_id: session.razorpayOrderId,
        prefill: {
          name: session.customerName,
          contact: session.mobileNumber,
          email: session.email || undefined,
        },
        theme: { color: '#141414' },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verification = await verifyServerPayment({
              orderId: session.orderId,
              ...resp,
            });
            navigate(`/order-confirmation/${verification.orderNumber}`, {
              state: { orderNumber: verification.orderNumber },
            });
          } catch (verifyErr) {
            setErrorMsg(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed.'
            );
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setErrorMsg('Payment modal was closed before completion. You can retry anytime.');
            setLoading(false);
          },
        },
      });
      rzp.on('payment.failed', (resp: any) => {
        setErrorMsg(resp?.error?.description || 'Payment failed in Razorpay.');
        setLoading(false);
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to initiate approved payment.'
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen studio-glow-bg py-16 text-[#141414]">
      <div className="max-w-lg mx-auto px-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#5C564E] hover:text-[#8C6B3F] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
        </Link>

        <div className="rounded-[28px] bg-white border border-[#E4D9C8] p-8 space-y-6 shadow-xs text-center">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#F2E8D8] text-[#7A5C34] text-[10px] font-bold uppercase tracking-[0.18em]">
            <ShieldCheck className="w-3.5 h-3.5" /> Approved Custom Order Payment
          </span>

          <div>
            <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
              Complete Final Payment
            </h1>
            <p className="text-sm text-[#5C564E] mt-1">
              Order Reference: <span className="font-mono font-bold">{orderNumber}</span>
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900 flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handlePayApprovedOrder}
            className="w-full py-4 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.18em] shadow-md inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            {loading ? 'Opening Razorpay...' : 'Pay Confirmed Price Online via Razorpay'}
          </button>
        </div>
      </div>
    </div>
  );
}
