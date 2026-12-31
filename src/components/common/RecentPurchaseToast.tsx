import React, { useEffect, useState } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export function RecentPurchaseToast() {
  const { siteSettings, recentPaidPurchases } = useStore();
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const enabled = siteSettings.recent_purchase_enabled !== false;
  const intervalSeconds = Math.max(5, Number(siteSettings.recent_purchase_interval_seconds ?? 12));

  useEffect(() => {
    if (!enabled || dismissed || recentPaidPurchases.length === 0) {
      setVisible(false);
      return;
    }

    let hideTimer: number | undefined;

    const showCurrent = () => {
      setVisible(true);
      hideTimer = window.setTimeout(() => {
        setVisible(false);
      }, Math.min(6000, Math.max(3500, intervalSeconds * 500)));
    };

    const initialTimer = window.setTimeout(showCurrent, 2500);
    const cycleTimer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % recentPaidPurchases.length);
      showCurrent();
    }, intervalSeconds * 1000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(cycleTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [enabled, dismissed, recentPaidPurchases, intervalSeconds]);

  // Never render fake orders when 0 genuine paid orders exist
  if (!enabled || dismissed || recentPaidPurchases.length === 0 || !visible) {
    return null;
  }

  const current = recentPaidPurchases[index % recentPaidPurchases.length];
  if (!current?.city) return null;

  return (
    <div
      data-testid="recent-purchase-toast"
      className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-30 max-w-[290px] sm:max-w-xs rounded-2xl bg-white/95 backdrop-blur-md border border-[#E4D9C8] shadow-xl px-3.5 py-3 flex items-start gap-2.5 animate-in fade-in"
    >
      <div className="w-8 h-8 rounded-full bg-[#F3ECE1] text-[#8C6B3F] flex items-center justify-center shrink-0 mt-0.5">
        <ShoppingBag className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 text-[11px] leading-snug text-[#141414]">
        <p className="font-semibold">
          Someone from <span className="font-bold">{current.city}</span> recently purchased a{' '}
          {current.item_name && current.item_name !== 'T-shirt'
            ? current.item_name
            : 'T-shirt'}
          .
        </p>
        <p className="text-[10px] uppercase tracking-[0.14em] text-[#8C6B3F] font-bold mt-0.5">
          Verified Order
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss recent purchase notice"
        onClick={() => setDismissed(true)}
        className="p-1 text-[#6E675F] hover:text-[#141414] cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
