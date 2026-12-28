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
    <div className="min-h-screen studio-glow-bg py-16 text-[#111827]">
      <div className="max-w-3xl mx-auto px-4 sm:px-8">
        <div className="rounded-[28px] bg-white border border-[#EDE6DA] p-8 sm:p-12 space-y-8 shadow-sm">
          <div className="flex items-start gap-4 border-b border-[#EDE6DA] pb-6">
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
              <p className="text-sm text-[#4B5563] mt-1">
                Order Reference:{' '}
                <span className="font-mono font-bold text-[#2563EB]">
                  {orderNumber}
                </span>
              </p>
            </div>
          </div>

          {order && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="rounded-2xl bg-[#FAF5EB] p-4 space-y-1">
                  <p className="uppercase tracking-[0.14em] font-bold text-[#FF5A36]">Delivery To</p>
                  <p className="font-bold text-sm">{order.customer_name}</p>
                  <p className="text-[#4B5563]">{order.mobile_number}</p>
                  <p className="text-[#4B5563]">
                    {order.full_address}, {order.city}, {order.state} — {order.pincode}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF5EB] p-4 space-y-1">
                  <p className="uppercase tracking-[0.14em] font-bold text-[#2563EB]">Parcel & Payment</p>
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

              <div className="space-y-3 border-t border-[#EDE6DA] pt-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4B5563]">
                  Ordered Garments
                </p>
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-[#EDE6DA] p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      {item.product_image && (
                        <img
                          src={item.product_image}
                          alt={item.product_name}
                          className="w-12 h-14 rounded-xl object-cover border border-[#EDE6DA]"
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

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EDE6DA]">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#E2D9C8] text-xs font-bold uppercase tracking-[0.14em] cursor-pointer hover:bg-[#FAF5EB]"
            >
              <Printer className="w-3.5 h-3.5" /> Print Receipt
            </button>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#FF5A36] to-[#FF7854] text-white font-bold text-xs uppercase tracking-[0.16em]"
            >
              Continue Shopping <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
