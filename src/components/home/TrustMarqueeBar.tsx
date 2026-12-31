import React from 'react';
import {
  ShieldCheck,
  Sparkles,
  Lock,
  Truck,
  Palette,
  Headphones,
  Award,
  Star,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { TrustLabelItem } from '../../types';

const ICON_MAP: Record<TrustLabelItem['icon'], React.ComponentType<{ className?: string }>> = {
  shield: ShieldCheck,
  sparkles: Sparkles,
  lock: Lock,
  truck: Truck,
  palette: Palette,
  headphones: Headphones,
  award: Award,
  star: Star,
};

export function TrustMarqueeBar() {
  const { siteSettings } = useStore();

  if (siteSettings.trust_bar_enabled === false) return null;

  const activeItems = [...(siteSettings.trust_labels ?? [])]
    .filter((item) => item.enabled && item.label.trim().length > 0)
    .sort((a, b) => a.order - b.order);

  if (activeItems.length === 0) return null;

  const renderSequence = (prefix: string) =>
    activeItems.map((item) => {
      const Icon = ICON_MAP[item.icon] ?? ShieldCheck;
      return (
        <span
          key={`${prefix}-${item.id}`}
          className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#F5EFE6] whitespace-nowrap px-5 sm:px-7"
        >
          <Icon className="w-3.5 h-3.5 text-[#DFC18D] shrink-0" />
          <span>{item.label}</span>
          <span className="ml-4 sm:ml-6 text-[#9E7E52]/70" aria-hidden="true">
            •
          </span>
        </span>
      );
    });

  return (
    <section
      aria-label="DUO FASHIONS Quality & Service Promises"
      data-testid="trust-marquee-bar"
      className="relative overflow-hidden rounded-full bg-[#141414] border border-[#2C2620] py-3 sm:py-3.5 shadow-sm"
    >
      <div className="df-marquee-track flex w-max items-center hover:[animation-play-state:paused]">
        <div className="flex items-center shrink-0">{renderSequence('a')}</div>
        <div className="flex items-center shrink-0" aria-hidden="true">
          {renderSequence('b')}
        </div>
      </div>
    </section>
  );
}
