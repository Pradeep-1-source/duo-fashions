import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, ArrowRight, Printer } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderRecord } from '../types';

export function OrderConfirmationPage() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const { orders } = useStore();

  const stateOrder = (location.state as { order?: OrderRecord } | null)?.order;
  const order =
    stateOrder ?? orders.find((o) => o.order_number === orderNumber) ?? null;

  return (
    <div className="min-h-screen studio-glow-bg py-16 text-[#141414]">
      <div className="max-w-3xl mx-auto px-4 sm:px-8">
        <div className="rounded-[28px] bg-white border border-[#E4D9C8] p-8 sm:p-12 space-y-8 shadow-sm">
          <div className="flex items-start gap-4 border-b border-[#E4D9C8] pb-6">
            <span className="w-12 h-12 rounded-2xl bg-[#E3F5EC] text-[#059669] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </span>
            <div>
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#E3F5EC] text-[#059669] text-[10px] font-bold uppercase tracking-[0.18em]">
                Payment Verified · Order Confirmed
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight mt-2">
                Thank You{order ? `, ${order.customer_name}` : ''}
              </h1>
              <p className="text-sm text-[#5C564E] mt-1">
                Order Reference:{' '}
                <span className="font-mono font-bold text-[#8C6B3F]">
                  {orderNumber}
                </span>
              </p>
            </div>
          </div>

          {order && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                  <p className="uppercase tracking-[0.14em] font-bold text-[#8C6B3F]">Delivery To</p>
                  <p className="font-bold text-sm">{order.customer_name}</p>
                  <p className="text-[#5C564E]">{order.mobile_number}</p>
                  <p className="text-[#5C564E]">
                    {order.full_address}, {order.city}, {order.state} — {order.pincode}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                  <p className="uppercase tracking-[0.14em] font-bold text-[#8C6B3F]">Parcel & Payment</p>
                  <p>
                    Status: <span className="font-bold uppercase text-[#059669]">{order.payment_status}</span>
                  </p>
                  <p>Total Weight: {order.total_weight_grams} g</p>
                  <p>Shipping: ₹{order.shipping_charge.toLocaleString('en-IN')}</p>
                  <p className="font-display text-base font-bold pt-1">
                    Paid: ₹{order.grand_total.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-[#E4D9C8] pt-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5C564E]">
                  Ordered Garments
                </p>
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-[#E4D9C8] p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      {item.product_image && (
                        <img
                          src={item.product_image}
                          alt={item.product_name}
                          className="w-12 h-14 rounded-xl object-cover border border-[#E4D9C8]"
                        />
                      )}
                      <div>
                        <p className="font-bold">{item.product_name}</p>
                        <p className="text-[#6B7280]">
                          {item.color_name} · Size {item.size} · Qty {item.quantity} (
                          {item.line_weight_grams}g)
                        </p>
                      </div>
                    </div>
                    <p className="font-bold">₹{item.line_total.toLocaleString('en-IN')}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E4D9C8]">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#E2D9C8] text-xs font-bold uppercase tracking-[0.14em] cursor-pointer hover:bg-[#F3ECE1]"
            >
              <Printer className="w-3.5 h-3.5" /> Print Receipt
            </button>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] font-bold text-xs uppercase tracking-[0.16em]"
            >
              Continue Shopping <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
