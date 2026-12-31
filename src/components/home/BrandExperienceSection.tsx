import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, MessageCircle, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ScrollReveal } from '../motion/MotionPrimitives';

export function BrandExperienceSection() {
  const { siteSettings } = useStore();
  const cfg = siteSettings.brand_experience;

  if (!cfg || cfg.enabled === false) return null;

  const hasGenuineStoreDetails =
    Boolean(cfg.show_store_visit) && Boolean(cfg.store_address?.trim());

  const renderCta = (label: string, url: string, variant: 'primary' | 'secondary') => {
    const isExternal = /^https?:\/\//i.test(url);
    const className =
      variant === 'primary'
        ? 'inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#9E7E52] transition-colors'
        : 'inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-[#141414]/25 bg-white text-[#141414] text-xs font-bold uppercase tracking-[0.16em] hover:border-[#9E7E52] hover:text-[#8C6B3F] transition-colors';

    if (isExternal) {
      return (
        <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
          {variant === 'secondary' && <MessageCircle className="w-3.5 h-3.5" />}
          {label}
          {variant === 'primary' && <ArrowRight className="w-4 h-4" />}
        </a>
      );
    }

    return (
      <Link to={url || '/shop'} className={className}>
        {variant === 'secondary' && <MessageCircle className="w-3.5 h-3.5" />}
        {label}
        {variant === 'primary' && <ArrowRight className="w-4 h-4" />}
      </Link>
    );
  };

  return (
    <section
      data-testid="brand-experience-section"
      className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 border-t border-b border-[#E4D9C8]"
    >
      <div className="rounded-[28px] bg-[#FAF6EE] border border-[#E4D9C8] overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Editorial Imagery */}
        <ScrollReveal className="lg:col-span-6 relative min-h-[280px] sm:min-h-[380px] bg-[#EFE6D8] overflow-hidden">
          <img
            src={cfg.image_url || '/images/hero-duo-1.jpg'}
            alt={cfg.heading || 'Experience DUO FASHIONS'}
            className="w-full h-full object-cover"
          />
        </ScrollReveal>

        {/* Editorial Content & CTAs */}
        <ScrollReveal
          delay={0.06}
          className="lg:col-span-6 p-7 sm:p-12 flex flex-col justify-center space-y-5 bg-white"
        >
          <span className="inline-flex items-center gap-1.5 w-fit px-3.5 py-1 rounded-full bg-[#F3ECE1] text-[#8C6B3F] text-[10px] font-bold uppercase tracking-[0.2em]">
            <Sparkles className="w-3 h-3" /> DUO FASHIONS · Craft & Collections
          </span>

          <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight text-[#141414]">
            {cfg.heading || 'Experience DUO FASHIONS'}
          </h2>

          <p className="text-sm sm:text-base text-[#575049] leading-relaxed max-w-xl">
            {cfg.description ||
              'Discover premium printed T-shirts, explore our latest collections and create a style that represents you.'}
          </p>

          {hasGenuineStoreDetails && (
            <div className="rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-4 space-y-1 text-xs">
              <p className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.14em] text-[#8C6B3F]">
                <MapPin className="w-3.5 h-3.5" />
                {cfg.store_title?.trim() || 'Visit Us'}
              </p>
              <p className="text-[#141414] font-medium">{cfg.store_address}</p>
              {cfg.store_hours?.trim() && (
                <p className="text-[#5C564E]">{cfg.store_hours}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {renderCta(
              cfg.primary_cta_label || 'Shop Collection',
              cfg.primary_cta_url || '/shop',
              'primary'
            )}
            {renderCta(
              cfg.secondary_cta_label || 'Contact Us',
              cfg.secondary_cta_url || '/contact',
              'secondary'
            )}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
