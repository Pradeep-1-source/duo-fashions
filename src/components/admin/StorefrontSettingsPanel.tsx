import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Check,
  Eye,
  ImagePlus,
  Megaphone,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  BrandExperienceConfig,
  SeasonalOfferItem,
  SeasonalOfferStatus,
  TrustLabelItem,
} from '../../types';
import { SEED_SITE_SETTINGS } from '../../data/seedCatalog';
import {
  isSeasonalOfferActive,
  SeasonalOfferPopup,
} from '../common/SeasonalOfferPopup';

const TRUST_ICON_OPTIONS: { value: TrustLabelItem['icon']; label: string }[] = [
  { value: 'shield', label: 'Shield (Quality)' },
  { value: 'sparkles', label: 'Sparkles (Premium)' },
  { value: 'lock', label: 'Lock (Payments)' },
  { value: 'truck', label: 'Truck (Shipping)' },
  { value: 'palette', label: 'Palette (Custom)' },
  { value: 'headphones', label: 'Headphones (Support)' },
  { value: 'award', label: 'Award' },
  { value: 'star', label: 'Star' },
];

export function StorefrontSettingsPanel() {
  const {
    siteSettings,
    recentPaidPurchases,
    updateSiteSettings,
    uploadSiteAsset,
  } = useStore();

  const [savedBanner, setSavedBanner] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewOffer, setPreviewOffer] = useState<SeasonalOfferItem | null>(null);
  const [newTrustLabel, setNewTrustLabel] = useState('');
  const [newTrustIcon, setNewTrustIcon] = useState<TrustLabelItem['icon']>('shield');

  // New / Editing Seasonal Offer state
  const [editingOffer, setEditingOffer] = useState<SeasonalOfferItem | null>(null);
  const syncedOnceRef = useRef(false);

  // Sync any local pre-deploy Admin settings (e.g. seasonal offers or size charts) to cloud automatically
  useEffect(() => {
    if (syncedOnceRef.current || !siteSettings.id) return;
    const hasLocalOffers = (siteSettings.seasonal_offers?.length ?? 0) > 0;
    const hasCustomCharts =
      (siteSettings.size_chart_oversized_url &&
        !siteSettings.size_chart_oversized_url.endsWith('size-chart-duo.jpg')) ||
      (siteSettings.size_chart_regular_url &&
        !siteSettings.size_chart_regular_url.endsWith('size-chart-duo.jpg'));
    if (hasLocalOffers || hasCustomCharts) {
      syncedOnceRef.current = true;
      updateSiteSettings(siteSettings).catch(() => {});
    }
  }, [siteSettings, updateSiteSettings]);

  const flashSaved = () => {
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2000);
  };

  const commitSettings = async (next: typeof siteSettings) => {
    setUploadError(null);
    try {
      await updateSiteSettings(next);
      flashSaved();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to save settings to Supabase.';
      setUploadError(msg);
    }
  };

  const handleImageUpload = async (
    file: File,
    folder: string,
    key: string,
    onSuccessUrl: (url: string) => Promise<void> | void
  ) => {
    setUploadError(null);
    setUploadingKey(key);
    try {
      const publicUrl = await uploadSiteAsset(file, folder);
      await onSuccessUrl(publicUrl);
      flashSaved();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to upload asset. Check Supabase Storage permissions.';
      setUploadError(msg);
    } finally {
      setUploadingKey(null);
    }
  };

  // Trust Label Helpers
  const trustLabels = [...(siteSettings.trust_labels ?? SEED_SITE_SETTINGS.trust_labels ?? [])].sort(
    (a, b) => a.order - b.order
  );

  const saveTrustLabels = async (nextList: TrustLabelItem[]) => {
    const normalized = nextList.map((item, idx) => ({ ...item, order: idx + 1 }));
    await commitSettings({ ...siteSettings, trust_labels: normalized });
  };

  const moveTrustLabel = async (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= trustLabels.length) return;
    const copy = [...trustLabels];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await saveTrustLabels(copy);
  };

  // Brand Experience Helpers
  const brandExp: BrandExperienceConfig = {
    ...(SEED_SITE_SETTINGS.brand_experience as BrandExperienceConfig),
    ...(siteSettings.brand_experience ?? {}),
  };

  const patchBrandExperience = async (patch: Partial<BrandExperienceConfig>) => {
    await commitSettings({
      ...siteSettings,
      brand_experience: { ...brandExp, ...patch },
    });
  };

  // Seasonal Offer Helpers
  const seasonalOffers: SeasonalOfferItem[] = siteSettings.seasonal_offers ?? [];

  const openBlankOffer = (presetName = 'Special Sale Offer') => {
    const today = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    setEditingOffer({
      id: `offer-${Date.now()}`,
      name: presetName,
      title: 'Festive Streetwear Drop — Flat ₹200 Off',
      description: 'Limited-edition oversized graphics and custom 3D studio prints.',
      banner_url: '/images/hero-banner-v2.jpg',
      button_text: 'Shop Seasonal Drop',
      button_url: '/shop',
      start_date: today,
      end_date: nextMonth,
      delay_seconds: 2,
      frequency: 'refresh',
      home_only: true,
      status: 'draft',
    });
  };

  const saveOfferWithStatus = async (statusOverride?: SeasonalOfferStatus) => {
    if (!editingOffer) return;
    const finalOffer: SeasonalOfferItem = {
      ...editingOffer,
      status: statusOverride ?? editingOffer.status,
    };
    const exists = seasonalOffers.some((o) => o.id === finalOffer.id);
    const nextOffers = exists
      ? seasonalOffers.map((o) => (o.id === finalOffer.id ? finalOffer : o))
      : [finalOffer, ...seasonalOffers];
    await commitSettings({ ...siteSettings, seasonal_offers: nextOffers });
    setEditingOffer(null);
  };

  const setOfferStatus = async (offerId: string, status: SeasonalOfferStatus) => {
    const nextOffers = seasonalOffers.map((o) =>
      o.id === offerId ? { ...o, status } : o
    );
    await commitSettings({ ...siteSettings, seasonal_offers: nextOffers });
  };

  const deleteOffer = async (offerId: string) => {
    const nextOffers = seasonalOffers.filter((o) => o.id !== offerId);
    await commitSettings({ ...siteSettings, seasonal_offers: nextOffers });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
            Size Charts, Trust Strip, Experience & Seasonal Offers
          </h1>
          <p className="text-xs text-[#5C564E] mt-1">
            All images upload directly to Supabase Storage and sync live across the DUO FASHIONS
            storefront.
          </p>
        </div>
        {savedBanner && (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E3F5EC] text-[#059669] text-xs font-bold">
            <Check className="w-4 h-4" /> Saved to Storefront
          </span>
        )}
      </div>

      {uploadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 font-medium">
          {uploadError}
        </div>
      )}

      {/* A. SIZE CHART MANAGEMENT */}
      <section className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Ruler className="w-5 h-5 text-[#8C6B3F]" />
          <div>
            <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
              Size Chart Management (Regular Fit & Oversized Fit)
            </h2>
            <p className="text-xs text-[#5C564E]">
              Displayed automatically based on each product&apos;s garment fit inside the Product
              Detail Size Chart modal.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(
            [
              {
                key: 'oversized',
                title: 'Oversized Fit Size Chart',
                value:
                  siteSettings.size_chart_oversized_url ||
                  '/images/size-chart-duo.jpg',
                defaultUrl: '/images/size-chart-duo.jpg',
                field: 'size_chart_oversized_url' as const,
              },
              {
                key: 'regular',
                title: 'Regular Fit Size Chart',
                value:
                  siteSettings.size_chart_regular_url || '/images/size-chart-duo.jpg',
                defaultUrl: '/images/size-chart-duo.jpg',
                field: 'size_chart_regular_url' as const,
              },
            ] as const
          ).map((chart) => (
            <div
              key={chart.key}
              className="rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-[0.14em]">
                  {chart.title}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    commitSettings({ ...siteSettings, [chart.field]: chart.defaultUrl })
                  }
                  className="text-[11px] font-semibold text-[#8C6B3F] hover:underline cursor-pointer"
                >
                  Reset Default
                </button>
              </div>
              <div className="aspect-[16/10] rounded-xl border border-[#E4D9C8] bg-white overflow-hidden">
                <img
                  src={chart.value}
                  alt={chart.title}
                  className="w-full h-full object-contain"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#141414] text-white text-[11px] font-bold uppercase tracking-[0.12em] hover:bg-[#9E7E52] transition-colors cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingKey === `chart-${chart.key}`
                  ? 'Uploading...'
                  : 'Upload Replacement Image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      handleImageUpload(f, 'size-charts', `chart-${chart.key}`, (url) =>
                        commitSettings({ ...siteSettings, [chart.field]: url })
                      );
                    }
                  }}
                />
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* B. TRUST ANNOUNCEMENT BAR */}
      <section className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#8C6B3F]" />
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Trust Announcement Bar
              </h2>
              <p className="text-xs text-[#5C564E]">
                Edit scrolling homepage promise labels, toggle visibility, and reorder them.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={siteSettings.trust_bar_enabled !== false}
              onChange={(e) =>
                commitSettings({
                  ...siteSettings,
                  trust_bar_enabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[#9E7E52]"
            />
            Show Strip on Homepage
          </label>
        </div>

        <div className="space-y-2.5">
          {trustLabels.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-3 text-xs"
            >
              <input
                type="checkbox"
                checked={item.enabled}
                onChange={(e) => {
                  const next = trustLabels.map((l) =>
                    l.id === item.id ? { ...l, enabled: e.target.checked } : l
                  );
                  saveTrustLabels(next);
                }}
                aria-label={`Enable ${item.label}`}
                className="w-4 h-4 accent-[#9E7E52]"
              />
              <input
                type="text"
                value={item.label}
                onChange={(e) => {
                  const val = e.target.value;
                  const next = trustLabels.map((l) =>
                    l.id === item.id ? { ...l, label: val } : l
                  );
                  saveTrustLabels(next);
                }}
                className="flex-1 min-w-[180px] rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs font-semibold"
              />
              <select
                value={item.icon}
                onChange={(e) => {
                  const val = e.target.value as TrustLabelItem['icon'];
                  const next = trustLabels.map((l) =>
                    l.id === item.id ? { ...l, icon: val } : l
                  );
                  saveTrustLabels(next);
                }}
                className="rounded-xl border border-[#DFD6C7] bg-white px-2.5 py-2 text-xs"
              >
                {TRUST_ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Move up"
                disabled={idx === 0}
                onClick={() => moveTrustLabel(idx, -1)}
                className="p-2 rounded-full border border-[#DFD6C7] bg-white disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={idx === trustLabels.length - 1}
                onClick={() => moveTrustLabel(idx, 1)}
                className="p-2 rounded-full border border-[#DFD6C7] bg-white disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete label"
                onClick={() =>
                  saveTrustLabels(trustLabels.filter((l) => l.id !== item.id))
                }
                className="p-2 rounded-full border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <input
            type="text"
            placeholder="Add new trust claim..."
            value={newTrustLabel}
            onChange={(e) => setNewTrustLabel(e.target.value)}
            className="flex-1 min-w-[200px] rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs"
          />
          <select
            value={newTrustIcon}
            onChange={(e) => setNewTrustIcon(e.target.value as TrustLabelItem['icon'])}
            className="rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3 py-2 text-xs"
          >
            {TRUST_ICON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!newTrustLabel.trim()) return;
              saveTrustLabels([
                ...trustLabels,
                {
                  id: `trust-${Date.now()}`,
                  label: newTrustLabel.trim(),
                  icon: newTrustIcon,
                  enabled: true,
                  order: trustLabels.length + 1,
                },
              ]);
              setNewTrustLabel('');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.12em] cursor-pointer hover:bg-[#9E7E52]"
          >
            <Plus className="w-3.5 h-3.5" /> Add Label
          </button>
        </div>
      </section>

      {/* C. BRAND EXPERIENCE SECTION */}
      <section className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#8C6B3F]" />
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Brand Experience Section (&quot;Experience DUO FASHIONS&quot;)
              </h2>
              <p className="text-xs text-[#5C564E]">
                Customize heading, editorial description, showcase image, and action buttons.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={brandExp.enabled !== false}
              onChange={(e) => patchBrandExperience({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#9E7E52]"
            />
            Enable Section on Homepage
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-3">
            <div className="aspect-[4/3] rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] overflow-hidden">
              <img
                src={brandExp.image_url || '/images/hero-duo-1.jpg'}
                alt="Experience Showcase"
                className="w-full h-full object-cover"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#141414] text-white text-[11px] font-bold uppercase tracking-[0.12em] hover:bg-[#9E7E52] transition-colors cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              {uploadingKey === 'brand-exp' ? 'Uploading...' : 'Change Showcase Image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    handleImageUpload(f, 'brand-experience', 'brand-exp', (url) =>
                      patchBrandExperience({ image_url: url })
                    );
                  }
                }}
              />
            </label>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Section Heading
              </span>
              <input
                type="text"
                value={brandExp.heading}
                onChange={(e) => patchBrandExperience({ heading: e.target.value })}
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Editorial Description
              </span>
              <textarea
                rows={3}
                value={brandExp.description}
                onChange={(e) => patchBrandExperience({ description: e.target.value })}
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Primary Button Text
              </span>
              <input
                type="text"
                value={brandExp.primary_cta_label}
                onChange={(e) =>
                  patchBrandExperience({ primary_cta_label: e.target.value })
                }
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Primary Button Link
              </span>
              <input
                type="text"
                value={brandExp.primary_cta_url}
                onChange={(e) =>
                  patchBrandExperience({ primary_cta_url: e.target.value })
                }
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Secondary Button Text
              </span>
              <input
                type="text"
                value={brandExp.secondary_cta_label}
                onChange={(e) =>
                  patchBrandExperience({ secondary_cta_label: e.target.value })
                }
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
                Secondary Button Link
              </span>
              <input
                type="text"
                value={brandExp.secondary_cta_url}
                onChange={(e) =>
                  patchBrandExperience({ secondary_cta_url: e.target.value })
                }
                className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs"
              />
            </label>

            <div className="sm:col-span-2 rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-3.5 space-y-2.5">
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(brandExp.show_store_visit)}
                  onChange={(e) =>
                    patchBrandExperience({ show_store_visit: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#9E7E52]"
                />
                Show Physical Store Visit Info (only enable if a real showroom exists)
              </label>
              {brandExp.show_store_visit && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Store Title (e.g. DUO FASHIONS Flagship)"
                    value={brandExp.store_title ?? ''}
                    onChange={(e) =>
                      patchBrandExperience({ store_title: e.target.value })
                    }
                    className="rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Store Hours"
                    value={brandExp.store_hours ?? ''}
                    onChange={(e) =>
                      patchBrandExperience({ store_hours: e.target.value })
                    }
                    className="rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Full Genuine Store Address"
                    value={brandExp.store_address ?? ''}
                    onChange={(e) =>
                      patchBrandExperience({ store_address: e.target.value })
                    }
                    className="sm:col-span-2 rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* D. SEASONAL OFFER POPUP */}
      <section className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-5 h-5 text-[#8C6B3F]" />
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Seasonal Offer Popup Campaigns
              </h2>
              <p className="text-xs text-[#5C564E]">
                Upload promotional banners for Diwali, Pongal, New Year, Christmas, or Special
                Sales. Preview before publishing.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openBlankOffer('Diwali Festive Offer')}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Seasonal Offer
          </button>
        </div>

        {/* Offer Editor Modal / Inline Drawer */}
        {editingOffer && (
          <div className="rounded-2xl border-2 border-[#C8AE86] bg-[#FAF6EE] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold uppercase tracking-[0.12em]">
                Configure Seasonal Offer Campaign
              </p>
              <button
                type="button"
                onClick={() => setPreviewOffer(editingOffer)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#141414] text-white text-[11px] font-bold uppercase tracking-[0.12em] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" /> Live Preview Popup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">Campaign Badge / Occasion</span>
                <input
                  type="text"
                  value={editingOffer.name}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, name: e.target.value })
                  }
                  placeholder="Pongal Offer / Diwali Sale"
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs font-bold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">Offer Title *</span>
                <input
                  type="text"
                  value={editingOffer.title}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, title: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs font-bold"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#5C564E]">Description</span>
                <textarea
                  rows={2}
                  value={editingOffer.description}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">CTA Button Text</span>
                <input
                  type="text"
                  value={editingOffer.button_text}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, button_text: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">CTA Destination URL</span>
                <input
                  type="text"
                  value={editingOffer.button_url}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, button_url: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">Start Date</span>
                <input
                  type="date"
                  value={editingOffer.start_date}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, start_date: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">End Date</span>
                <input
                  type="date"
                  value={editingOffer.end_date}
                  onChange={(e) =>
                    setEditingOffer({ ...editingOffer, end_date: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">Popup Delay (Seconds)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={editingOffer.delay_seconds}
                  onChange={(e) =>
                    setEditingOffer({
                      ...editingOffer,
                      delay_seconds: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs font-bold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#5C564E]">Display Frequency</span>
                <select
                  value={editingOffer.frequency}
                  onChange={(e) => {
                    const nextFreq = e.target.value as 'refresh' | 'session' | 'day';
                    setEditingOffer({
                      ...editingOffer,
                      frequency: nextFreq,
                      home_only:
                        editingOffer.home_only ?? (nextFreq === 'refresh'),
                    });
                  }}
                  className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                >
                  <option value="refresh">Every Page Refresh (All Visitors)</option>
                  <option value="session">Once per Session</option>
                  <option value="day">Once per Day</option>
                </select>
              </label>

              <label className="sm:col-span-2 inline-flex items-center gap-2 font-semibold text-[#5C564E] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={
                    editingOffer.home_only ?? editingOffer.frequency === 'refresh'
                  }
                  onChange={(e) =>
                    setEditingOffer({
                      ...editingOffer,
                      home_only: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#9E7E52]"
                />
                Show on Home screen only (/)
              </label>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                {editingOffer.banner_url && (
                  <img
                    src={editingOffer.banner_url}
                    alt="Seasonal Banner Preview"
                    className="w-28 h-20 rounded-xl object-cover border border-[#DFD6C7]"
                  />
                )}
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#DFD6C7] text-xs font-bold cursor-pointer hover:border-[#9E7E52]">
                  <ImagePlus className="w-3.5 h-3.5 text-[#8C6B3F]" />
                  {uploadingKey === 'seasonal-banner'
                    ? 'Uploading Banner...'
                    : 'Upload Banner Image (Supabase Storage)'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        handleImageUpload(f, 'seasonal-offers', 'seasonal-banner', (url) =>
                          setEditingOffer((prev) => (prev ? { ...prev, banner_url: url } : null))
                        );
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => saveOfferWithStatus('published')}
                className="px-5 py-2.5 rounded-full bg-[#059669] text-white font-bold uppercase tracking-[0.12em] cursor-pointer hover:bg-[#047857]"
              >
                Publish / Approve Offer
              </button>
              <button
                type="button"
                onClick={() => saveOfferWithStatus('draft')}
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white font-bold uppercase tracking-[0.12em] cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => setEditingOffer(null)}
                className="px-4 py-2.5 rounded-full border border-[#DFD6C7] bg-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {seasonalOffers.length === 0 ? (
          <p className="text-xs text-[#6E675F] py-3">
            No seasonal offers configured yet. Click &quot;New Seasonal Offer&quot; to create and
            preview a campaign.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {seasonalOffers.map((offer) => {
              const liveNow = isSeasonalOfferActive(offer);
              return (
                <div
                  key={offer.id}
                  className="rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-4 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    {offer.banner_url && (
                      <img
                        src={offer.banner_url}
                        alt={offer.title}
                        className="w-20 h-16 rounded-xl object-cover border border-[#DFD6C7] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            liveNow
                              ? 'bg-[#E3F5EC] text-[#059669]'
                              : offer.status === 'published'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {liveNow
                            ? 'Live Now'
                            : offer.status === 'published'
                              ? 'Scheduled / Expired'
                              : offer.status}
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.12em] text-[#8C6B3F] font-bold">
                          {offer.frequency === 'refresh'
                            ? 'Every Refresh'
                            : offer.frequency === 'session'
                              ? '1x / Session'
                              : '1x / Day'}
                          {(offer.home_only ?? offer.frequency === 'refresh') ? ' · Home' : ''} ·{' '}
                          {offer.delay_seconds}s Delay
                        </span>
                        {offer.frequency !== 'refresh' && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextOffers = seasonalOffers.map((o) =>
                                o.id === offer.id
                                  ? { ...o, frequency: 'refresh' as const, home_only: true }
                                  : o
                              );
                              commitSettings({
                                ...siteSettings,
                                seasonal_offers: nextOffers,
                              });
                            }}
                            className="px-2 py-0.5 rounded-full bg-[#141414] text-white text-[10px] font-bold hover:bg-[#9E7E52] cursor-pointer"
                          >
                            Set Every Home Refresh
                          </button>
                        )}
                      </div>
                      <p className="font-bold text-sm mt-1 truncate">{offer.title}</p>
                      <p className="text-[11px] text-[#5C564E] mt-0.5">
                        {offer.start_date || 'Any'} → {offer.end_date || 'Any'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E4D9C8] pt-3">
                    <button
                      type="button"
                      onClick={() => setPreviewOffer(offer)}
                      className="px-3 py-1.5 rounded-full border border-[#DFD6C7] bg-white font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingOffer(offer)}
                      className="px-3 py-1.5 rounded-full border border-[#DFD6C7] bg-white font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    {offer.status === 'published' ? (
                      <button
                        type="button"
                        onClick={() => setOfferStatus(offer.id, 'inactive')}
                        className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 font-bold cursor-pointer"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOfferStatus(offer.id, 'published')}
                        className="px-3 py-1.5 rounded-full bg-[#059669] text-white font-bold cursor-pointer"
                      >
                        Publish
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteOffer(offer.id)}
                      className="ml-auto px-3 py-1.5 rounded-full text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* E. RECENT PURCHASE NOTIFICATION */}
      <section className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#8C6B3F]" />
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Recent Purchase Notification (Genuine Paid Orders Only)
              </h2>
              <p className="text-xs text-[#5C564E]">
                Shows city-only verified purchase notices in bottom-left. Automatically stays hidden
                when zero paid orders exist.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={siteSettings.recent_purchase_enabled !== false}
              onChange={(e) =>
                commitSettings({
                  ...siteSettings,
                  recent_purchase_enabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[#9E7E52]"
            />
            Enable Notification
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs items-center">
          <label className="space-y-1">
            <span className="font-semibold uppercase tracking-[0.12em] text-[#5C564E] block">
              Rotation Interval (Seconds)
            </span>
            <input
              type="number"
              min={5}
              max={120}
              value={siteSettings.recent_purchase_interval_seconds ?? 12}
              onChange={(e) =>
                commitSettings({
                  ...siteSettings,
                  recent_purchase_interval_seconds: Math.max(5, Number(e.target.value)),
                })
              }
              className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
            />
          </label>

          <div className="rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-4 space-y-1">
            <p className="font-bold text-[#141414]">
              Eligible Paid Orders in Feed: {recentPaidPurchases.length}
            </p>
            <p className="text-[11px] text-[#5C564E]">
              Strictly city-level only (no names, phone numbers, emails, addresses, or fabricated
              sales).
            </p>
          </div>
        </div>
      </section>

      <SeasonalOfferPopup
        previewOffer={previewOffer}
        onClosePreview={() => setPreviewOffer(null)}
      />
    </div>
  );
}
