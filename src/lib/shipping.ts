import {
  GarmentFit,
  Product,
  ProductFitPricing,
  ShippingCalculationResult,
  ShippingLocation,
  ShippingRule,
} from '../types';

export const INDIAN_STATES = [
  'Tamil Nadu',
  'Kerala',
  'Karnataka',
  'Telangana',
  'Andhra Pradesh',
  'Puducherry',
  'Delhi',
  'Haryana',
  'Punjab',
  'Uttar Pradesh',
  'Rajasthan',
  'Uttarakhand',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Ladakh',
  'Chandigarh',
  'Maharashtra',
  'Gujarat',
  'Madhya Pradesh',
  'Chhattisgarh',
  'West Bengal',
  'Bihar',
  'Jharkhand',
  'Odisha',
  'Assam',
  'Goa',
  'Sikkim',
  'Arunachal Pradesh',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Tripura',
  'Andaman and Nicobar Islands',
  'Lakshadweep',
  'Dadra and Nagar Haveli and Daman and Diu',
] as const;

const NORTH_INDIA_STATES = new Set([
  'delhi',
  'new delhi',
  'nct of delhi',
  'haryana',
  'punjab',
  'uttar pradesh',
  'rajasthan',
  'uttarakhand',
  'himachal pradesh',
  'jammu and kashmir',
  'ladakh',
  'chandigarh',
  'madhya pradesh',
  'bihar',
  'jharkhand',
]);

export function normalizePlace(val?: string | null): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeCityName(city?: string | null): string {
  const c = normalizePlace(city);
  if (c === 'bengaluru' || c === 'bangalore urban' || c === 'bangalore rural') {
    return 'bangalore';
  }
  if (c === 'madras') return 'chennai';
  if (c === 'bombay') return 'mumbai';
  if (c === 'calcutta') return 'kolkata';
  if (c === 'trivandrum') return 'thiruvananthapuram';
  if (c === 'cochin') return 'kochi';
  return c;
}

export function isNorthIndiaState(state?: string | null): boolean {
  return NORTH_INDIA_STATES.has(normalizePlace(state));
}

/**
 * Returns the effective unit price for a product & selected size using Supabase size_prices.
 */
export function getProductSizePrice(product: Product, size: string): number {
  const customSizePrice = product.size_prices?.[size];
  if (typeof customSizePrice === 'number' && !Number.isNaN(customSizePrice) && customSizePrice >= 0) {
    return customSizePrice;
  }
  return Number(product.price);
}

/**
 * Returns clean human-readable display label for a garment fit key.
 */
export function formatFitLabel(fit?: GarmentFit | string | null): string {
  if (fit === 'regular') return 'Regular Fit';
  if (fit === 'acid_wash') return 'Acid Wash';
  return 'Oversized Fit';
}

/**
 * Resolves normalized Regular Fit, Oversized Fit, and Acid Wash availability & pricing for a product.
 * Falls back cleanly for legacy products without an explicit `fit_pricing` payload.
 */
export function resolveProductFitPricing(product: Product): ProductFitPricing {
  const basePrice = Number(product.price || 0);
  const fp = product.fit_pricing;

  const normalizeOption = (
    opt: Partial<{ enabled: boolean; price: number; size_prices?: Record<string, number> }> | undefined,
    fallbackPrice: number,
    defaultEnabled = true
  ) => ({
    enabled: opt ? opt.enabled !== false : defaultEnabled,
    price:
      typeof opt?.price === 'number' && !Number.isNaN(opt.price) && opt.price > 0
        ? Number(opt.price)
        : fallbackPrice,
    size_prices:
      opt?.size_prices && typeof opt.size_prices === 'object'
        ? opt.size_prices
        : product.size_prices
          ? { ...product.size_prices }
          : {},
  });

  if (fp && (fp.regular || fp.oversized || fp.acid_wash)) {
    return {
      regular: normalizeOption(fp.regular, basePrice, true),
      oversized: normalizeOption(fp.oversized, basePrice, true),
      acid_wash: normalizeOption(fp.acid_wash, basePrice, product.fit === 'acid_wash'),
    };
  }

  return {
    regular: {
      enabled: true,
      price: basePrice,
      size_prices: product.size_prices ? { ...product.size_prices } : {},
    },
    oversized: {
      enabled: true,
      price: basePrice,
      size_prices: product.size_prices ? { ...product.size_prices } : {},
    },
    acid_wash: {
      enabled: product.fit === 'acid_wash',
      price: basePrice,
      size_prices: product.size_prices ? { ...product.size_prices } : {},
    },
  };
}

/**
 * Returns default selectable fit for a product, preferring its primary `fit` when enabled.
 */
export function getProductDefaultFit(product: Product): GarmentFit {
  const fp = resolveProductFitPricing(product);
  if (fp[product.fit]?.enabled) return product.fit;
  if (fp.regular.enabled) return 'regular';
  if (fp.oversized.enabled) return 'oversized';
  if (fp.acid_wash?.enabled) return 'acid_wash';
  return product.fit;
}

/**
 * Returns the price for a given product fit and size, checking per-fit size overrides first.
 */
export function getProductFitSizePrice(
  product: Product,
  fit: GarmentFit,
  size: string
): number {
  const fp = resolveProductFitPricing(product);
  const fitConfig = fp[fit];
  const fitSizeOverride = fitConfig?.size_prices?.[size];
  if (
    typeof fitSizeOverride === 'number' &&
    !Number.isNaN(fitSizeOverride) &&
    fitSizeOverride > 0
  ) {
    return fitSizeOverride;
  }
  if (
    typeof fitConfig?.price === 'number' &&
    !Number.isNaN(fitConfig.price) &&
    fitConfig.price > 0
  ) {
    return fitConfig.price;
  }
  return getProductSizePrice(product, size);
}

/**
 * Returns the lowest active starting price across enabled fits & sizes.
 */
export function getProductStartingPrice(product: Product): number {
  if (product.fit_pricing) {
    const fp = resolveProductFitPricing(product);
    const candidatePrices: number[] = [];
    (['regular', 'oversized', 'acid_wash'] as const).forEach((f) => {
      const opt = fp[f];
      if (!opt?.enabled) return;
      candidatePrices.push(opt.price);
      for (const sz of product.available_sizes) {
        const p = opt.size_prices?.[sz];
        if (typeof p === 'number' && !Number.isNaN(p) && p > 0) candidatePrices.push(p);
      }
    });
    if (candidatePrices.length > 0) return Math.min(...candidatePrices);
  }
  if (product.size_prices) {
    const valid = Object.entries(product.size_prices)
      .filter(([sz, p]) => product.available_sizes.includes(sz) && typeof p === 'number' && p >= 0)
      .map(([, p]) => Number(p));
    if (valid.length > 0) return Math.min(...valid);
  }
  return Number(product.price);
}

/**
 * Builds an active WhatsApp chat URL, normalizing 10-digit Indian numbers with country code 91.
 */
export function buildWhatsAppUrl(rawNumber?: string, message?: string): string {
  const digitsOnly = (rawNumber || '').replace(/\D/g, '');
  const fullNumber =
    digitsOnly.length === 10
      ? `91${digitsOnly}`
      : digitsOnly.startsWith('0') && digitsOnly.length === 11
        ? `91${digitsOnly.slice(1)}`
        : digitsOnly;
  if (!fullNumber) return 'https://wa.me/';
  const textParam = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${fullNumber}${textParam}`;
}

function matchesWeight(weightGrams: number, rule: ShippingRule): boolean {
  const aboveMin = weightGrams >= rule.min_weight_grams;
  const belowMax = rule.max_weight_grams === null || weightGrams <= rule.max_weight_grams;
  return aboveMin && belowMax;
}

/**
 * Calculates shipping charge strictly from active regional + weight rules.
 * Priority:
 *  1. city_state exact match (e.g., Karnataka + Bangalore/Bengaluru, Telangana + Hyderabad)
 *  2. state exact match (e.g., Tamil Nadu, Kerala, Karnataka)
 *  3. zone_north match for North Indian states
 *  4. weight_only national fallback ONLY if admin explicitly configured a weight_only rule
 * Never invents an unconfigured fallback rate when no matching regional weight slab exists.
 */
export function calculateShippingByWeight(
  totalWeightGrams: number,
  rules: ShippingRule[],
  location?: ShippingLocation
): ShippingCalculationResult {
  if (totalWeightGrams <= 0) {
    return {
      totalWeightGrams: 0,
      shippingCharge: 0,
      shippingAvailable: true,
      locationRequired: false,
      matchedRule: null,
      breakdownText: 'Add items to calculate weight-based shipping',
    };
  }

  const stateNorm = normalizePlace(location?.state);
  const cityNorm = normalizeCityName(location?.city);

  const activeRules = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.min_weight_grams - b.min_weight_grams || a.sort_order - b.sort_order);

  if (!stateNorm) {
    const minRate = activeRules.length > 0 ? Math.min(...activeRules.map((r) => Number(r.base_charge))) : 60;
    return {
      totalWeightGrams,
      shippingCharge: 0,
      shippingAvailable: false,
      locationRequired: true,
      matchedRule: null,
      breakdownText: `Select State & City at checkout for exact rate (from ₹${minRate})`,
    };
  }

  if (activeRules.length === 0) {
    return {
      totalWeightGrams,
      shippingCharge: 0,
      shippingAvailable: false,
      locationRequired: false,
      matchedRule: null,
      breakdownText: 'No active shipping rules configured for your location.',
    };
  }

  // Tier 1: City + State exact rule (e.g., Bangalore/Karnataka, Hyderabad/Telangana)
  let matched = activeRules.find((r) => {
    const rt = r.region_type ?? 'weight_only';
    if (rt !== 'city_state') return false;
    return (
      normalizePlace(r.state_name) === stateNorm &&
      Boolean(cityNorm) &&
      normalizeCityName(r.city_name) === cityNorm &&
      matchesWeight(totalWeightGrams, r)
    );
  });

  // Tier 2: State-level rule (e.g., Tamil Nadu, Kerala, Karnataka)
  if (!matched) {
    matched = activeRules.find((r) => {
      const rt = r.region_type ?? 'weight_only';
      if (rt !== 'state') return false;
      return normalizePlace(r.state_name) === stateNorm && matchesWeight(totalWeightGrams, r);
    });
  }

  // Tier 3: North India zonal rule
  if (!matched && isNorthIndiaState(stateNorm)) {
    matched = activeRules.find((r) => {
      const rt = r.region_type ?? 'weight_only';
      return rt === 'zone_north' && matchesWeight(totalWeightGrams, r);
    });
  }

  // Tier 4: Explicit Admin-configured national weight_only fallback rules (if any exist)
  if (!matched) {
    matched = activeRules.find((r) => {
      const rt = r.region_type ?? 'weight_only';
      return rt === 'weight_only' && matchesWeight(totalWeightGrams, r);
    });
  }

  // Never apply an unconfigured arbitrary default charge when no rule matches
  if (!matched) {
    return {
      totalWeightGrams,
      shippingCharge: 0,
      shippingAvailable: false,
      locationRequired: false,
      matchedRule: null,
      breakdownText: `Shipping rate for ${(totalWeightGrams / 1000).toFixed(2)} kg in ${location?.city ? `${location.city}, ` : ''}${location?.state} is not configured. Contact Admin / WhatsApp for dispatch quote.`,
    };
  }

  let charge = Number(matched.base_charge);
  let breakdownText = `${matched.name} (${matched.min_weight_grams}g–${
    matched.max_weight_grams !== null ? `${matched.max_weight_grams}g` : 'Above'
  }): ₹${charge}`;

  if (
    matched.extra_weight_step_grams &&
    matched.extra_weight_step_grams > 0 &&
    matched.extra_charge_per_step &&
    matched.extra_charge_per_step > 0 &&
    totalWeightGrams > matched.min_weight_grams
  ) {
    const thresholdBase = Math.max(0, matched.min_weight_grams - 1);
    const excessGrams = Math.max(0, totalWeightGrams - thresholdBase);
    const steps = Math.ceil(excessGrams / matched.extra_weight_step_grams);
    const extraFee = steps * Number(matched.extra_charge_per_step);
    charge = Number(matched.base_charge) + extraFee;
    breakdownText = `${matched.name}: Base ₹${matched.base_charge} + ${steps} × ₹${matched.extra_charge_per_step} (per ${matched.extra_weight_step_grams}g above ${thresholdBase}g)`;
  }

  return {
    totalWeightGrams,
    shippingCharge: Math.round(charge * 100) / 100,
    shippingAvailable: true,
    locationRequired: false,
    matchedRule: matched,
    breakdownText,
  };
}
