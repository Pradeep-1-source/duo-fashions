/**
 * Ensures Razorpay Standard Checkout script (`checkout.js`) is ready on `window.Razorpay`.
 */
export async function ensureRazorpayLoaded(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.Razorpay) return true;

  const existing = document.querySelector<HTMLScriptElement>(
    'script[src*="checkout.razorpay.com/v1/checkout.js"]'
  );

  return await new Promise<boolean>((resolve) => {
    if (existing) {
      const checkReady = () => resolve(Boolean(window.Razorpay));
      existing.addEventListener('load', checkReady, { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      window.setTimeout(checkReady, 2500);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}
