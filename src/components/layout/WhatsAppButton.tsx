import { MessageCircle } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { buildWhatsAppUrl } from '../../lib/shipping';

export function WhatsAppButton() {
  const { siteSettings } = useStore();
  const whatsappNumber = siteSettings.whatsapp_number?.trim();
  if (!whatsappNumber) return null;

  const message =
    siteSettings.whatsapp_message?.trim() ||
    'Hello DUO FASHIONS, I need help with your T-shirt products and customization.';
  const href = buildWhatsAppUrl(whatsappNumber, message);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with DUO FASHIONS on WhatsApp"
      data-testid="floating-whatsapp-button"
      className="fixed bottom-5 right-5 z-40 group inline-flex items-center gap-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-[0_12px_30px_-8px_rgba(37,211,102,0.65)] transition-all duration-300 hover:-translate-y-1 hover:scale-[1.03]"
    >
      <MessageCircle className="w-5 h-5 fill-white/15 shrink-0 transition-transform group-hover:rotate-6" />
      <span className="hidden sm:inline text-xs font-bold uppercase tracking-[0.14em]">
        WhatsApp Help
      </span>
    </a>
  );
}
