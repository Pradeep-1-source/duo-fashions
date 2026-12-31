import React from 'react';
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
      aria-label="Chat on WhatsApp"
      title="Chat on WhatsApp"
      data-testid="floating-whatsapp-button"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#25D366] text-white shadow-xl shadow-black/20 flex items-center justify-center hover:bg-[#1EBE5D] hover:scale-105 active:scale-95 transition-all"
    >
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className="w-7 h-7 fill-current"
      >
        <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.347.614 4.64 1.773 6.667L2.56 29.52l7.027-1.84A13.28 13.28 0 0 0 16.004 29.333C23.36 29.333 29.333 23.36 29.333 16S23.36 2.667 16.004 2.667zm7.773 18.92c-.32.907-1.867 1.733-2.587 1.84-.667.107-1.507.147-2.427-.147-.56-.173-1.28-.413-2.2-.813-3.867-1.667-6.387-5.573-6.587-5.84-.187-.253-1.573-2.093-1.573-3.987s1-2.827 1.347-3.213c.347-.387.76-.48 1.013-.48.253 0 .507.003.733.013.24.013.56-.093.88.667.32.773 1.093 2.667 1.187 2.867.093.2.16.427.027.693-.12.253-.187.413-.373.64-.187.227-.4.507-.573.68-.187.187-.387.387-.16.76.227.387 1.013 1.667 2.173 2.707 1.493 1.333 2.747 1.747 3.133 1.933.387.187.613.16.84-.093.227-.267.973-1.133 1.24-1.52.267-.387.52-.32.88-.187.36.133 2.28 1.08 2.667 1.267.387.2.653.293.747.453.093.173.093.96-.227 1.867z" />
      </svg>
    </a>
  );
}
