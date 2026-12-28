import { ShippingCalculationResult, ShippingRule } from '../types';

/**
 * Dynamically calculates shipping charge based on total cart weight in grams
 * and active weight-slab shipping rules configured by the admin.
 */
export function calculateShippingByWeight(
  totalWeightGrams: number,
  rules: ShippingRule[]
): ShippingCalculationResult {
  if (totalWeightGrams <= 0) {
    return {
      totalWeightGrams: 0,
      shippingCharge: 0,
      matchedRule: null,
      breakdownText: 'Add items to calculate weight-based shipping',
    };
  }

  const activeRules = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.min_weight_grams - b.min_weight_grams || a.sort_order - b.sort_order);

  if (activeRules.length === 0) {
    return {
      totalWeightGrams,
      shippingCharge: 0,
      matchedRule: null,
      breakdownText: 'No active shipping rules configured',
    };
  }

  // Find matching slab: min <= weight <= max (or max === null for open-ended top slab)
  let matched = activeRules.find((r) => {
    const aboveMin = totalWeightGrams >= r.min_weight_grams;
    const belowMax = r.max_weight_grams === null || totalWeightGrams <= r.max_weight_grams;
    return aboveMin && belowMax;
  });

  // Fallback to highest open-ended rule or last active rule if weight exceeds all bounded slabs
  if (!matched) {
    matched = activeRules[activeRules.length - 1];
  }

  let charge = Number(matched.base_charge);
  let breakdownText = `${matched.name} (${matched.min_weight_grams}g–${
    matched.max_weight_grams !== null ? `${matched.max_weight_grams}g` : '∞'
  }): ₹${charge}`;

  // Handle additional weight increments when rule defines extra_weight_step_grams & extra_charge_per_step
  if (
    matched.extra_weight_step_grams &&
    matched.extra_weight_step_grams > 0 &&
    matched.extra_charge_per_step &&
    matched.extra_charge_per_step > 0 &&
    totalWeightGrams > matched.min_weight_grams
  ) {
    // Extra weight beyond the threshold (if rule is open-ended like >2000g, extra starts above min_weight_grams - 1)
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
    matchedRule: matched,
    breakdownText,
  };
}
