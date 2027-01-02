import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { SeasonalOfferItem } from '../../types';

function toLocalDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isSeasonalOfferActive(offer: SeasonalOfferItem, now = new Date()): boolean {
  if (!offer || offer.status !== 'published') return false;
  const today = toLocalDateKey(now);
  if (offer.start_date && today < offer.start_date) return false;
  if (offer.end_date && today > offer.end_date) return false;
  return true;
}

function getDismissStorageKey(offer: SeasonalOfferItem): string {
  return `df_seasonal_dismissed_${offer.id}`;
}

function isOfferDismissed(offer: SeasonalOfferItem): boolean {
  if (offer.frequency === 'refresh') return false;
  try {
    const key = getDismissStorageKey(offer);
    if (offer.frequency === 'session') {
      return sessionStorage.getItem(key) === '1';
    }
    const storedDate = localStorage.getItem(key);
    const today = toLocalDateKey();
    return storedDate === today;
  } catch {
    return false;
  }
}

function markOfferDismissed(offer: SeasonalOfferItem): void {
  if (offer.frequency === 'refresh') return;
  try {
    const key = getDismissStorageKey(offer);
    if (offer.frequency === 'session') {
      sessionStorage.setItem(key, '1');
    } else {
      localStorage.setItem(key, toLocalDateKey());
    }
  } catch {
    // storage quota fallback
  }
}

interface SeasonalOfferPopupProps {
  /** Optional override used in Admin preview */
  previewOffer?: SeasonalOfferItem | null;
  onClosePreview?: () => void;
}

export function SeasonalOfferPopup({
  previewOffer = null,
  onClosePreview,
}: SeasonalOfferPopupProps) {
  const { siteSettings } = useStore();
  const location = useLocation();
  const [visibleOffer, setVisibleOffer] = useState<SeasonalOfferItem | null>(null);
  const [bannerObjectUrl, setBannerObjectUrl] = useState<string | null>(null);
  const [closedInPageIds, setClosedInPageIds] = useState<string[]>([]);

  useEffect(() => {
    if (previewOffer) {
      setBannerObjectUrl(null);
      setVisibleOffer(previewOffer);
      return;
    }

    const activeOffer =
      (siteSettings.seasonal_offers ?? []).find((offer) => {
        if (!isSeasonalOfferActive(offer)) return false;
        const limitToHome =
          offer.home_only !== undefined
            ? offer.home_only
            : offer.frequency === 'refresh';
        if (limitToHome && location.pathname !== '/') return false;
        if (closedInPageIds.includes(offer.id)) return false;
        return !isOfferDismissed(offer);
      }) ?? null;

    if (!activeOffer) {
      setVisibleOffer(null);
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    const delayMs = Math.max(0, Number(activeOffer.delay_seconds ?? 2) * 1000);
    const delayPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, delayMs);
    });

    const imageReadyPromise = activeOffer.banner_url
      ? (async () => {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 5000);
          try {
            const resp = await fetch(activeOffer.banner_url, {
              signal: controller.signal,
              priority: 'high',
            } as RequestInit);
            if (resp.ok) {
              const blob = await resp.blob();
              if (!cancelled) {
                createdBlobUrl = URL.createObjectURL(blob);
                const img = new Image();
                img.src = createdBlobUrl;
                await new Promise<void>((res) => {
                  img.onload = () => res();
                  img.onerror = () => res();
                  window.setTimeout(res, 800);
                });
              }
            }
          } catch {
            // Fallback gracefully to direct URL if fetch/abort fails
          } finally {
            window.clearTimeout(timeoutId);
          }
        })()
      : Promise.resolve();

    Promise.all([delayPromise, imageReadyPromise]).then(() => {
      if (!cancelled) {
        setBannerObjectUrl(createdBlobUrl);
        setVisibleOffer(activeOffer);
      } else if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    });

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [previewOffer, siteSettings.seasonal_offers, location.pathname, closedInPageIds]);

  const handleClose = () => {
    if (previewOffer && onClosePreview) {
      setVisibleOffer(null);
      onClosePreview();
      return;
    }
    if (visibleOffer) {
      setClosedInPageIds((prev) =>
        prev.includes(visibleOffer.id) ? prev : [...prev, visibleOffer.id]
      );
      markOfferDismissed(visibleOffer);
    }
    setVisibleOffer(null);
  };

  if (!visibleOffer) return null;

  const isExternalUrl = /^https?:\/\//i.test(visibleOffer.button_url || '');

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={visibleOffer.title || 'Seasonal Offer'}
      data-testid="seasonal-offer-popup"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-[26px] bg-[#FBF8F3] border border-[#E4D9C8] shadow-2xl animate-in fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close seasonal offer popup"
          data-testid="seasonal-offer-close"
          onClick={handleClose}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-[#141414]/85 text-white hover:bg-[#141414] flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {(bannerObjectUrl || visibleOffer.banner_url) && (
          <div className="aspect-[16/10] w-full max-h-[42dvh] bg-[#EFE6D8] overflow-hidden">
            <img
              src={bannerObjectUrl || visibleOffer.banner_url}
              alt={visibleOffer.title || visibleOffer.name}
              decoding="sync"
              fetchPriority="high"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-3.5 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F3ECE1] text-[#8C6B3F] text-[10px] font-bold uppercase tracking-[0.2em]">
            <Sparkles className="w-3 h-3" /> {visibleOffer.name || 'Seasonal Drop'}
          </span>

          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#141414]">
            {visibleOffer.title}
          </h2>

          {visibleOffer.description && (
            <p className="text-sm text-[#575049] leading-relaxed max-w-md mx-auto">
              {visibleOffer.description}
            </p>
          )}

          {visibleOffer.button_text && (
            <div className="pt-2">
              {isExternalUrl ? (
                <a
                  href={visibleOffer.button_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleClose}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#9E7E52] transition-colors"
                >
                  {visibleOffer.button_text} <ArrowRight className="w-4 h-4" />
                </a>
              ) : (
                <Link
                  to={visibleOffer.button_url || '/shop'}
                  onClick={handleClose}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.16em] hover:bg-[#9E7E52] transition-colors"
                >
                  {visibleOffer.button_text} <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
