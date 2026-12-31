import { normalizeCityName, normalizePlace } from './shipping';

export interface PincodeLookupResult {
  valid: boolean;
  pincode: string;
  state?: string;
  district?: string;
  cities?: string[];
  source?: 'india-post' | 'prefix-dataset';
  errorMessage?: string;
}

interface PinRangeRule {
  min: number;
  max: number;
  state: string;
  cityHint?: string;
}

/**
 * Authoritative India Post 3-digit PIN sorting prefix table
 * Used both as offline/sandbox fallback and instant format verification.
 */
const INDIA_PIN_RANGES: PinRangeRule[] = [
  { min: 110, max: 110, state: 'Delhi', cityHint: 'New Delhi' },
  { min: 121, max: 136, state: 'Haryana' },
  { min: 140, max: 160, state: 'Punjab' },
  { min: 160, max: 160, state: 'Chandigarh', cityHint: 'Chandigarh' },
  { min: 171, max: 177, state: 'Himachal Pradesh' },
  { min: 180, max: 194, state: 'Jammu and Kashmir' },
  { min: 194, max: 194, state: 'Ladakh' },
  { min: 201, max: 285, state: 'Uttar Pradesh' },
  { min: 244, max: 263, state: 'Uttarakhand' },
  { min: 301, max: 345, state: 'Rajasthan' },
  { min: 360, max: 396, state: 'Gujarat' },
  { min: 396, max: 396, state: 'Dadra and Nagar Haveli and Daman and Diu' },
  { min: 400, max: 445, state: 'Maharashtra' },
  { min: 403, max: 403, state: 'Goa' },
  { min: 450, max: 488, state: 'Madhya Pradesh' },
  { min: 490, max: 497, state: 'Chhattisgarh' },
  { min: 500, max: 509, state: 'Telangana' },
  { min: 515, max: 535, state: 'Andhra Pradesh' },
  { min: 560, max: 591, state: 'Karnataka' },
  { min: 600, max: 643, state: 'Tamil Nadu' },
  { min: 605, max: 605, state: 'Puducherry', cityHint: 'Puducherry' },
  { min: 670, max: 695, state: 'Kerala' },
  { min: 682, max: 682, state: 'Lakshadweep' },
  { min: 700, max: 743, state: 'West Bengal' },
  { min: 737, max: 737, state: 'Sikkim' },
  { min: 744, max: 744, state: 'Andaman and Nicobar Islands' },
  { min: 751, max: 770, state: 'Odisha' },
  { min: 781, max: 788, state: 'Assam' },
  { min: 790, max: 792, state: 'Arunachal Pradesh' },
  { min: 793, max: 794, state: 'Meghalaya' },
  { min: 795, max: 795, state: 'Manipur' },
  { min: 796, max: 796, state: 'Mizoram' },
  { min: 797, max: 798, state: 'Nagaland' },
  { min: 799, max: 799, state: 'Tripura' },
  { min: 800, max: 855, state: 'Bihar' },
  { min: 814, max: 835, state: 'Jharkhand' },
];

const METRO_PIN_MAP: Array<{ min: number; max: number; city: string; state: string }> = [
  { min: 600001, max: 600130, city: 'Chennai', state: 'Tamil Nadu' },
  { min: 641001, max: 641699, city: 'Coimbatore', state: 'Tamil Nadu' },
  { min: 625001, max: 625599, city: 'Madurai', state: 'Tamil Nadu' },
  { min: 641601, max: 641699, city: 'Tiruppur', state: 'Tamil Nadu' },
  { min: 560001, max: 560110, city: 'Bangalore', state: 'Karnataka' },
  { min: 500001, max: 500100, city: 'Hyderabad', state: 'Telangana' },
  { min: 682001, max: 682042, city: 'Kochi', state: 'Kerala' },
  { min: 695001, max: 695599, city: 'Thiruvananthapuram', state: 'Kerala' },
  { min: 110001, max: 110099, city: 'New Delhi', state: 'Delhi' },
  { min: 400001, max: 400104, city: 'Mumbai', state: 'Maharashtra' },
  { min: 411001, max: 411062, city: 'Pune', state: 'Maharashtra' },
  { min: 700001, max: 700160, city: 'Kolkata', state: 'West Bengal' },
  { min: 122001, max: 122052, city: 'Gurugram', state: 'Haryana' },
  { min: 201301, max: 201318, city: 'Noida', state: 'Uttar Pradesh' },
];

const pinCache = new Map<string, PincodeLookupResult>();

export function isValidIndianMobile(mobile: string): boolean {
  const digits = mobile.replace(/\D/g, '');
  const local10 =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(local10);
}

export function normalizeIndianMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function lookupFromPrefixDataset(pin: string): PincodeLookupResult {
  const fullNum = Number(pin);
  const metro = METRO_PIN_MAP.find((m) => fullNum >= m.min && fullNum <= m.max);
  if (metro) {
    return {
      valid: true,
      pincode: pin,
      state: metro.state,
      district: metro.city,
      cities: [metro.city],
      source: 'prefix-dataset',
    };
  }

  const prefix3 = Number(pin.slice(0, 3));
  const matches = INDIA_PIN_RANGES.filter((r) => prefix3 >= r.min && prefix3 <= r.max);
  if (matches.length === 0) {
    return {
      valid: false,
      pincode: pin,
      errorMessage: "Please enter a valid PIN code. We couldn't verify this delivery location.",
    };
  }

  return {
    valid: true,
    pincode: pin,
    state: matches[0].state,
    district: matches[0].cityHint,
    cities: matches.filter((m) => m.cityHint).map((m) => m.cityHint!),
    source: 'prefix-dataset',
  };
}

export async function lookupIndianPincode(pincode: string): Promise<PincodeLookupResult> {
  const cleanPin = pincode.trim();
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    return {
      valid: false,
      pincode: cleanPin,
      errorMessage: "Please enter a valid PIN code. We couldn't verify this delivery location.",
    };
  }

  const cached = pinCache.get(cleanPin);
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{
          Name?: string;
          District?: string;
          State?: string;
          Block?: string;
          Division?: string;
        }>;
      }>;
      const entry = Array.isArray(json) ? json[0] : null;
      if (entry?.Status === 'Error' || (entry?.Status === 'Success' && !entry.PostOffice?.length)) {
        const invalidRes: PincodeLookupResult = {
          valid: false,
          pincode: cleanPin,
          errorMessage: "Please enter a valid PIN code. We couldn't verify this delivery location.",
        };
        pinCache.set(cleanPin, invalidRes);
        return invalidRes;
      }

      if (entry?.Status === 'Success' && entry.PostOffice && entry.PostOffice.length > 0) {
        const first = entry.PostOffice[0];
        const state = first.State || '';
        const district = first.District || '';
        const cities = Array.from(
          new Set(
            entry.PostOffice.flatMap((po) => [po.District, po.Block, po.Division, po.Name]).filter(
              (x): x is string => Boolean(x && x !== 'NA')
            )
          )
        );
        const okRes: PincodeLookupResult = {
          valid: true,
          pincode: cleanPin,
          state,
          district,
          cities,
          source: 'india-post',
        };
        pinCache.set(cleanPin, okRes);
        return okRes;
      }
    }
  } catch {
    // Fall cleanly to authoritative Indian postal circle prefix dataset
  }

  const fallback = lookupFromPrefixDataset(cleanPin);
  pinCache.set(cleanPin, fallback);
  return fallback;
}

export function statesEquivalent(a?: string, b?: string): boolean {
  const na = normalizePlace(a).replace(/^nct of /, '');
  const nb = normalizePlace(b).replace(/^nct of /, '');
  if (!na || !nb) return false;
  if (na === nb) return true;
  if ((na === 'pondicherry' && nb === 'puducherry') || (nb === 'pondicherry' && na === 'puducherry')) {
    return true;
  }
  if ((na === 'orissa' && nb === 'odisha') || (nb === 'orissa' && na === 'odisha')) {
    return true;
  }
  return false;
}

export function validateAddressWithPincode(params: {
  pincodeLookup: PincodeLookupResult | null;
  selectedState: string;
  selectedCity: string;
  pincode: string;
}): { ok: boolean; error?: string; warning?: string } {
  const cleanPin = params.pincode.trim();
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    return {
      ok: false,
      error: "Please enter a valid PIN code. We couldn't verify this delivery location.",
    };
  }

  const lookup = params.pincodeLookup;
  if (!lookup || lookup.pincode !== cleanPin) {
    return { ok: false, error: 'Verifying PIN code location...' };
  }

  if (!lookup.valid || !lookup.state) {
    return {
      ok: false,
      error:
        lookup.errorMessage ||
        "Please enter a valid PIN code. We couldn't verify this delivery location.",
    };
  }

  const prefixNum = Number(cleanPin.slice(0, 3));
  const multiStateMatch = INDIA_PIN_RANGES.filter((r) => prefixNum >= r.min && prefixNum <= r.max);
  const stateMatches =
    lookup.source === 'india-post'
      ? statesEquivalent(lookup.state, params.selectedState)
      : multiStateMatch.some((r) => statesEquivalent(r.state, params.selectedState));

  if (!stateMatches) {
    return {
      ok: false,
      error: 'The PIN code does not match the selected state. Please correct your address.',
    };
  }

  const cityNorm = normalizeCityName(params.selectedCity);
  if (lookup.source === 'india-post' && lookup.cities && lookup.cities.length > 0 && cityNorm) {
    const normalizedCandidates = lookup.cities.map((c) => normalizeCityName(c));
    const districtMatched = normalizedCandidates.some(
      (cand) => cand === cityNorm || cand.includes(cityNorm) || cityNorm.includes(cand)
    );
    if (!districtMatched) {
      return {
        ok: false,
        error: `The entered city "${params.selectedCity}" does not match PIN code ${cleanPin} (${lookup.district || lookup.cities[0]}, ${lookup.state}). Please correct your city or PIN code.`,
      };
    }
  } else if (lookup.district && cityNorm) {
    const metro = METRO_PIN_MAP.find(
      (m) => Number(cleanPin) >= m.min && Number(cleanPin) <= m.max
    );
    if (metro && normalizeCityName(metro.city) !== cityNorm) {
      return {
        ok: false,
        error: `The entered city "${params.selectedCity}" does not match PIN code ${cleanPin} (${metro.city}, ${metro.state}). Please correct your city or PIN code.`,
      };
    }
  }

  return { ok: true };
}
