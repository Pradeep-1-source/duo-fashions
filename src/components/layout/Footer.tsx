import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { Code2, ExternalLink, Instagram, Mail, Phone, Sparkles } from 'lucide-react';

export function Footer() {
  const { categories, siteSettings } = useStore();

  return (
    <footer className="bg-[#141414] text-white border-t border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16 grid grid-cols-1 md:grid-cols-12 gap-12">
        <div className="md:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-3">
            <img
              src="/images/duo-logo.jpg"
              alt="DUO FASHIONS"
              className="h-12 w-12 rounded-xl object-cover bg-white p-0.5"
            />
            <p className="font-display text-2xl font-bold tracking-[0.18em] uppercase">
              {siteSettings.brand_name}
            </p>
          </div>
          <p className="text-sm text-[#D6CFC5] max-w-sm leading-relaxed">
            International custom streetwear atelier. Heavyweight 250 GSM silhouettes paired with
            live 3D garment visualization and automatic subject background removal.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/customize"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] text-xs font-bold uppercase tracking-[0.14em] hover:brightness-105 transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" /> Launch 3D Studio
            </Link>
            <Link
              to="/shop"
              className="inline-flex items-center px-5 py-2.5 rounded-full bg-white/10 text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white/20 transition-colors"
            >
              Browse Drops
            </Link>
          </div>
          <div className="pt-2 text-xs text-[#A89F91] space-y-1">
            <p>
              <a
                href={`mailto:${siteSettings.support_email}`}
                className="hover:text-[#D2BA96] underline underline-offset-2 transition-colors"
              >
                {siteSettings.support_email}
              </a>
            </p>
            <p>
              <a
                href={`tel:${siteSettings.support_phone.replace(/\s+/g, '')}`}
                className="hover:text-[#D2BA96] transition-colors"
              >
                {siteSettings.support_phone}
              </a>
            </p>
          </div>
        </div>

        <div className="md:col-span-3 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D2BA96]">
            Collections
          </p>
          <ul className="space-y-2.5 text-sm text-[#D6CFC5]">
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link
                  to={`/shop/${cat.slug}`}
                  className="hover:text-[#D2BA96] transition-colors"
                >
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D2BA96]">
            Atelier
          </p>
          <ul className="space-y-2.5 text-sm text-slate-300">
            <li>
              <Link to="/customize" className="hover:text-white transition-colors">
                3D T-Shirt Studio
              </Link>
            </li>
            <li>
              <Link to="/shop" className="hover:text-white transition-colors">
                All Garments
              </Link>
            </li>
            <li>
              <a href="/#how-it-works" className="hover:text-white transition-colors">
                Custom Printing Process
              </a>
            </li>
            <li>
              <a href="/#bulk-orders" className="hover:text-white transition-colors">
                College & Corporate Bulk
              </a>
            </li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D2BA96]">
            Policies & Support
          </p>
          <ul className="space-y-2.5 text-sm text-[#D6CFC5]">
            <li>
              <Link to="/terms-and-conditions" className="hover:text-white transition-colors">
                Terms & Conditions
              </Link>
            </li>
            <li>
              <Link to="/privacy-policy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link to="/refund-policy" className="hover:text-white transition-colors">
                Refund & Return Policy
              </Link>
            </li>
            <li>
              <Link to="/shipping-policy" className="hover:text-white transition-colors">
                Shipping & Delivery
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-white transition-colors">
                Contact Us
              </Link>
            </li>
          </ul>
        </div>
      </div>

      {/* Premium Developer Details Card */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 pb-10">
        <div
          data-testid="footer-developer-card"
          className="rounded-[22px] border border-[#C8AE86]/25 bg-gradient-to-r from-white/[0.05] via-white/[0.03] to-[#C8AE86]/[0.06] px-5 py-5 sm:px-7 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-lg"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-[#C8AE86]/15 border border-[#C8AE86]/30 text-[#DFC18D] flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DFC18D]">
                Crafted & Developed By
              </p>
              <p className="font-display text-sm sm:text-base font-bold tracking-wide text-white mt-0.5">
                GrowWithPR · Digital Studio & Web Engineering
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <a
              href="https://www.instagram.com/growwith.pr/?hl=en"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] border border-white/15 text-[#F3ECE1] hover:border-[#DFC18D] hover:text-[#DFC18D] transition-colors"
            >
              <Instagram className="w-3.5 h-3.5 text-[#DFC18D]" />
              <span>@growwith.pr</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>

            <a
              href="tel:+917305053083"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] border border-white/15 text-[#F3ECE1] hover:border-[#DFC18D] hover:text-[#DFC18D] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#DFC18D]" />
              <span>7305053083</span>
            </a>

            <a
              href="mailto:Growwithprofficial@gmail.com"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#C8AE86]/15 border border-[#C8AE86]/35 text-[#F8EFE2] hover:bg-[#C8AE86] hover:text-[#141414] transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Growwithprofficial@gmail.com</span>
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] uppercase tracking-[0.16em] text-slate-400">
          <p>© {new Date().getFullYear()} DUO FASHIONS. ALL RIGHTS RESERVED.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/terms-and-conditions" className="hover:text-white transition-colors">
              Terms
            </Link>
            <Link to="/privacy-policy" className="hover:text-white transition-colors">
              Privacy
            </Link>
            <Link to="/refund-policy" className="hover:text-white transition-colors">
              Refunds & Returns
            </Link>
            <Link to="/shipping-policy" className="hover:text-white transition-colors">
              Shipping
            </Link>
            <Link to="/contact" className="hover:text-white transition-colors">
              Contact
            </Link>
          </div>
          <p>PRICES IN INR (₹) · RAZORPAY SECURED CHECKOUT</p>
        </div>
      </div>
    </footer>
  );
}
