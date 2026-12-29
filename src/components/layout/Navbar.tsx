import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ShoppingBag, Menu, X, Sparkles } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';

export function Navbar() {
  const { itemCount, setDrawerOpen } = useCart();
  const { siteSettings } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { to: '/shop', label: 'Shop All' },
    { to: '/shop/oversized-t-shirts', label: 'Oversized' },
    { to: '/shop/graphic-t-shirts', label: 'Graphic Prints' },
    { to: '/customize', label: '3D Studio', highlight: true },
    { to: '/#bulk-orders', label: 'Bulk Orders' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FBF8F3]/92 backdrop-blur-xl border-b border-[#E4D9C8]">
      {/* Obsidian & Champagne Gold Announcement Bar */}
      <div className="bg-gradient-to-r from-[#141414] via-[#221F1B] to-[#141414] text-[#FBF8F3] text-[10px] sm:text-[11px] tracking-[0.18em] uppercase py-2 px-4 text-center">
        <span className="inline-block w-2 h-2 rounded-full bg-[#C2A67D] mr-2 align-middle animate-pulse" />
        {siteSettings.announcement_text}
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-18 flex items-center justify-between">
        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle Menu"
          className="lg:hidden p-2.5 rounded-full bg-[#F3ECE1] text-[#141414] hover:bg-[#E7DAC6] transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Brand Logo & Wordmark */}
        <Link to="/" className="flex items-center gap-3 group">
          <img
            src="/images/duo-logo.jpg"
            alt="DUO FASHIONS"
            className="h-10 w-10 rounded-xl object-cover border border-[#DFD4C3] group-hover:scale-105 transition-transform shadow-2xs"
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-[0.18em] uppercase text-[#141414]">
            DUO <span className="text-[#9E7E52]">FASHIONS</span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-7">
          {navLinks.map((item) =>
            item.to.startsWith('/#') ? (
              <a
                key={item.to}
                href={item.to}
                className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C564E] hover:text-[#9E7E52] transition-colors"
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] transition-all ${
                    item.highlight
                      ? 'px-5 py-2.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] font-bold shadow-sm shadow-[#C2A67D]/30 hover:shadow-md hover:brightness-105 hover:scale-[1.02]'
                      : isActive
                      ? 'text-[#141414] bg-[#EFE5D5] px-3.5 py-1.5 rounded-full'
                      : 'text-[#5C564E] hover:text-[#141414]'
                  }`
                }
              >
                {item.highlight && <Sparkles className="w-3.5 h-3.5" />}
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        {/* Right Actions: Customize Quick Link + Cart Drawer Trigger (No Customer Login) */}
        <div className="flex items-center gap-3">
          <Link
            to="/customize"
            className="hidden sm:inline-flex lg:hidden items-center gap-1 text-[11px] font-bold uppercase tracking-[0.14em] px-4 py-2 rounded-full bg-[#C2A67D] text-[#141414]"
          >
            <Sparkles className="w-3 h-3" /> 3D Studio
          </Link>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            data-testid="open-cart-button"
            className="relative inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#2A2622] transition-colors shadow-sm cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 stroke-[1.75]" />
            <span className="hidden sm:inline">Bag</span>
            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#C2A67D] text-[#141414] text-[11px] font-bold">
              {itemCount}
            </span>
          </button>
        </div>
      </div>

      {/* Smooth Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="lg:hidden overflow-hidden border-t border-[#E4D9C8] bg-[#FBF8F3] px-6 py-5 space-y-2"
          >
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to.startsWith('/#') ? '/shop' : item.to}
                onClick={() => setMobileOpen(false)}
                className={`block px-4 py-3 rounded-2xl text-xs font-semibold uppercase tracking-[0.16em] ${
                  item.highlight
                    ? 'bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] font-bold'
                    : 'text-[#141414] hover:bg-[#F3ECE1]'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
