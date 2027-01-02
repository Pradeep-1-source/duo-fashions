import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import Razorpay from 'razorpay';
import crypto from 'node:crypto';

interface ShippingRuleRow {
  id: string;
  name: string;
  region_type?: string | null;
  state_name?: string | null;
  city_name?: string | null;
  min_weight_grams: number;
  max_weight_grams: number | null;
  base_charge: number;
  extra_weight_step_grams: number | null;
  extra_charge_per_step: number | null;
  is_active: boolean;
  sort_order: number;
}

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

function normalizePlace(v?: string | null): string {
  return (v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeCity(v?: string | null): string {
  const c = normalizePlace(v);
  if (c === 'bengaluru' || c === 'bangalore urban' || c === 'bangalore rural') {
    return 'bangalore';
  }
  return c;
}

const DEFAULT_REGIONAL_SHIPPING_RULES: ShippingRuleRow[] = [
  {
    id: 'default-tn-1',
    name: 'Tamil Nadu (0–1 KG)',
    region_type: 'state',
    state_name: 'Tamil Nadu',
    city_name: null,
    min_weight_grams: 0,
    max_weight_grams: 1000,
    base_charge: 60,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 1,
  },
  {
    id: 'default-tn-2',
    name: 'Tamil Nadu (1001g–2000g)',
    region_type: 'state',
    state_name: 'Tamil Nadu',
    city_name: null,
    min_weight_grams: 1001,
    max_weight_grams: 2000,
    base_charge: 120,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 2,
  },
  {
    id: 'default-kl-1',
    name: 'Kerala (0–1 KG)',
    region_type: 'state',
    state_name: 'Kerala',
    city_name: null,
    min_weight_grams: 0,
    max_weight_grams: 1000,
    base_charge: 90,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 3,
  },
  {
    id: 'default-ka-1',
    name: 'Karnataka / Bangalore (0–1 KG)',
    region_type: 'state',
    state_name: 'Karnataka',
    city_name: null,
    min_weight_grams: 0,
    max_weight_grams: 1000,
    base_charge: 90,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 4,
  },
  {
    id: 'default-hyd-1',
    name: 'Hyderabad, Telangana (0–1 KG)',
    region_type: 'city_state',
    state_name: 'Telangana',
    city_name: 'Hyderabad',
    min_weight_grams: 0,
    max_weight_grams: 1000,
    base_charge: 90,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 5,
  },
  {
    id: 'default-north-1',
    name: 'North India (0–1 KG)',
    region_type: 'zone_north',
    state_name: 'North India',
    city_name: null,
    min_weight_grams: 0,
    max_weight_grams: 1000,
    base_charge: 200,
    extra_weight_step_grams: null,
    extra_charge_per_step: null,
    is_active: true,
    sort_order: 6,
  },
];

function matchesWeight(weightGrams: number, r: ShippingRuleRow): boolean {
  return weightGrams >= r.min_weight_grams && (r.max_weight_grams === null || weightGrams <= r.max_weight_grams);
}

function calculateRegionalShippingServer(
  totalWeightGrams: number,
  rules: ShippingRuleRow[],
  state: string,
  city: string
): { available: boolean; charge: number; reason?: string } {
  if (totalWeightGrams <= 0) return { available: true, charge: 0 };

  const active = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.min_weight_grams - b.min_weight_grams || a.sort_order - b.sort_order);

  const stateNorm = normalizePlace(state);
  const cityNorm = normalizeCity(city);

  let matched = active.find(
    (r) =>
      (r.region_type ?? 'weight_only') === 'city_state' &&
      normalizePlace(r.state_name) === stateNorm &&
      Boolean(cityNorm) &&
      normalizeCity(r.city_name) === cityNorm &&
      matchesWeight(totalWeightGrams, r)
  );

  if (!matched) {
    matched = active.find(
      (r) =>
        (r.region_type ?? 'weight_only') === 'state' &&
        normalizePlace(r.state_name) === stateNorm &&
        matchesWeight(totalWeightGrams, r)
    );
  }

  if (!matched && NORTH_INDIA_STATES.has(stateNorm)) {
    matched = active.find(
      (r) => (r.region_type ?? 'weight_only') === 'zone_north' && matchesWeight(totalWeightGrams, r)
    );
  }

  if (!matched) {
    matched = active.find(
      (r) => (r.region_type ?? 'weight_only') === 'weight_only' && matchesWeight(totalWeightGrams, r)
    );
  }

  if (!matched) {
    return {
      available: false,
      charge: 0,
      reason: `Shipping rate for ${totalWeightGrams}g to ${city}, ${state} is not configured.`,
    };
  }

  let charge = Number(matched.base_charge);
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
    charge += steps * Number(matched.extra_charge_per_step);
  }

  return { available: true, charge: Math.round(charge * 100) / 100 };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const rzpKeyId = process.env.RAZORPAY_KEY_ID;
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(503).json({
      error: 'Server database credentials are not configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).',
    });
  }

  try {
    const { idempotencyKey, customer, items, deliveryEstimate, mode } = req.body as {
      idempotencyKey: string;
      mode?: 'razorpay' | 'price_confirmation';
      deliveryEstimate?: string;
      customer: {
        customerName: string;
        mobileNumber: string;
        email?: string;
        doorNumber?: string;
        street?: string;
        area?: string;
        fullAddress: string;
        city: string;
        state: string;
        pincode: string;
      };
      items: Array<{
        productId: string;
        productName: string;
        fit?: 'regular' | 'oversized' | 'acid_wash';
        colorName: string;
        colorHex: string;
        size: string;
        quantity: number;
        isCustomized: boolean;
        productImage?: string;
        customDesign?: Record<string, unknown>;
      }>;
    };

    if (
      !idempotencyKey ||
      !customer?.customerName?.trim() ||
      !customer?.mobileNumber?.trim() ||
      !customer?.city?.trim() ||
      !customer?.state?.trim() ||
      !/^[1-9][0-9]{5}$/.test((customer?.pincode || '').trim()) ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({ error: 'Invalid or incomplete delivery address / checkout payload' });
    }

    const isPriceConfirmation = mode === 'price_confirmation';
    if (!isPriceConfirmation && (!rzpKeyId || !rzpKeySecret)) {
      return res.status(503).json({
        error: 'Razorpay server keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.',
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Prevent duplicate order creation via idempotency key (select * avoids missing column failures on pre-003 schemas)
    const { data: existingOrder } = await supabase
      .from('orders')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingOrder) {
      const existingAmountPaise = Math.round(Number(existingOrder.grand_total) * 100);
      return res.status(200).json({
        order_id: existingOrder.razorpay_order_id,
        amount: existingAmountPaise,
        currency: 'INR',
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        priceConfirmationRequired: Boolean(existingOrder.price_confirmation_required),
        razorpayOrderId: existingOrder.razorpay_order_id,
        amountPaise: existingAmountPaise,
        keyId: rzpKeyId,
        subtotal: Number(existingOrder.subtotal),
        totalWeightGrams: Number(existingOrder.total_weight_grams),
        shippingCharge: Number(existingOrder.shipping_charge),
        grandTotal: Number(existingOrder.grand_total),
      });
    }

    // 2. Fetch authoritative products, shipping rules & settings (* ensures pre-003 schemas work too)
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const productIds = [...new Set(items.map((i) => i.productId).filter((id) => uuidRe.test(id)))];
    const [{ data: dbProducts, error: prodErr }, { data: dbShippingRules }, { data: settings }] =
      await Promise.all([
        productIds.length > 0
          ? supabase.from('products').select('*').in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        supabase.from('shipping_rules').select('*').eq('is_active', true),
        supabase.from('site_settings').select('*').limit(1).maybeSingle(),
      ]);

    if (prodErr) {
      throw new Error(prodErr.message || 'Unable to load products from database.');
    }

    const productMap = new Map((dbProducts ?? []).map((p: any) => [p.id, p]));
    const hasMissingIds = items.some((i) => !productMap.has(i.productId));
    const studioMap = new Map<string, any>();

    if (hasMissingIds) {
      try {
        const { data: studioFiles } = await supabase.storage
          .from('product-images')
          .list('storefront', {
            limit: 20,
            search: 'studio-products-',
            sortBy: { column: 'name', order: 'desc' },
          });
        const latestStudio = (studioFiles ?? []).find((f: any) =>
          String(f.name).startsWith('studio-products-')
        );
        if (latestStudio) {
          const { data: pub } = supabase.storage
            .from('product-images')
            .getPublicUrl(`storefront/${latestStudio.name}`);
          if (pub?.publicUrl) {
            const studioResp = await fetch(`${pub.publicUrl}?t=${Date.now()}`);
            if (studioResp.ok) {
              const studioList = (await studioResp.json()) as any[];
              for (const sp of studioList ?? []) {
                if (sp?.id) studioMap.set(sp.id, sp);
              }
            }
          }
        }
      } catch {
        // fallback below
      }
      // Built-in default 3D blanks in case studio-products-* isn't uploaded yet
      if (!studioMap.has('studio-oversized-3d-blank')) {
        studioMap.set('studio-oversized-3d-blank', {
          id: 'studio-oversized-3d-blank',
          name: 'Studio Signature Oversized 3D Blank',
          price: 549,
          weight_grams: 250,
          fit: 'oversized',
          size_prices: { S: 499, M: 499, L: 549, XL: 599, XXL: 649 },
        });
      }
      if (!studioMap.has('studio-regular-3d-blank')) {
        studioMap.set('studio-regular-3d-blank', {
          id: 'studio-regular-3d-blank',
          name: 'Studio Essential Regular 3D Blank',
          price: 499,
          weight_grams: 200,
          fit: 'regular',
          size_prices: { S: 449, M: 449, L: 499, XL: 549, XXL: 599 },
        });
      }
    }

    const needsFitFallback = (dbProducts ?? []).some((p: any) => !p.fit_pricing);
    let cloudFitMap: Record<string, any> = {};
    if (needsFitFallback) {
      try {
        const { data: fitFiles } = await supabase.storage
          .from('product-images')
          .list('storefront', {
            limit: 20,
            search: 'fit-pricing-',
            sortBy: { column: 'name', order: 'desc' },
          });
        const latestFit = (fitFiles ?? []).find((f: any) =>
          String(f.name).startsWith('fit-pricing-')
        );
        if (latestFit) {
          const { data: pub } = supabase.storage
            .from('product-images')
            .getPublicUrl(`storefront/${latestFit.name}`);
          if (pub?.publicUrl) {
            const fitResp = await fetch(`${pub.publicUrl}?t=${Date.now()}`);
            if (fitResp.ok) cloudFitMap = (await fitResp.json()) as Record<string, any>;
          }
        }
      } catch {
        // non-blocking fallback
      }
    }

    const customSurcharge = Number(settings?.customization_surcharge ?? 250);
    const effectiveDelivery =
      deliveryEstimate || settings?.default_delivery_estimate || '5–8 Business Days';

    let subtotal = 0;
    let totalWeightGrams = 0;
    const validatedItems = [];

    for (const item of items) {
      const dbProd = productMap.get(item.productId) ?? studioMap.get(item.productId);
      if (!dbProd) {
        return res.status(400).json({ error: `Product not found: ${item.productName}` });
      }
      const qty = Math.max(1, Math.floor(Number(item.quantity)));
      const fitKey: 'regular' | 'oversized' | 'acid_wash' =
        item.fit === 'regular' || item.fit === 'oversized' || item.fit === 'acid_wash'
          ? item.fit
          : dbProd.fit === 'regular'
            ? 'regular'
            : dbProd.fit === 'acid_wash'
              ? 'acid_wash'
              : 'oversized';
      const cloudExt = cloudFitMap[dbProd.id];
      const fitPricing =
        dbProd.fit_pricing && typeof dbProd.fit_pricing === 'object'
          ? dbProd.fit_pricing
          : cloudExt?.fit_pricing;
      const fitCfg = fitPricing?.[fitKey];

      if (fitCfg && fitCfg.enabled === false) {
        const fitLabel =
          fitKey === 'regular'
            ? 'Regular Fit'
            : fitKey === 'acid_wash'
              ? 'Acid Wash'
              : 'Oversized Fit';
        return res.status(400).json({
          error: `${fitLabel} is currently unavailable for ${dbProd.name}.`,
        });
      }

      const fitSizePrice = Number(fitCfg?.size_prices?.[item.size]);
      const fitBasePrice = Number(fitCfg?.price);
      const sizeMap =
        dbProd.size_prices && typeof dbProd.size_prices === 'object'
          ? dbProd.size_prices
          : cloudExt?.size_prices ?? {};
      const configuredSizePrice = Number(sizeMap[item.size]);

      const basePrice =
        !Number.isNaN(fitSizePrice) && fitSizePrice > 0
          ? fitSizePrice
          : !Number.isNaN(fitBasePrice) && fitBasePrice > 0
            ? fitBasePrice
            : !Number.isNaN(configuredSizePrice) && configuredSizePrice > 0
              ? configuredSizePrice
              : Number(dbProd.price);

      const unitPrice = item.isCustomized ? basePrice + customSurcharge : basePrice;
      const unitWeight = Number(dbProd.weight_grams);
      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      const lineWeight = unitWeight * qty;

      subtotal += lineTotal;
      totalWeightGrams += lineWeight;

      validatedItems.push({
        ...item,
        fit: fitKey,
        productName: dbProd.name,
        quantity: qty,
        unitPrice,
        lineTotal,
        unitWeightGrams: unitWeight,
        lineWeightGrams: lineWeight,
      });
    }

    // 3. Authoritative server-side regional + weight shipping calculation (falls back to regional defaults on pre-003 DBs)
    const rawRules = (dbShippingRules ?? []) as ShippingRuleRow[];
    const hasRegionalRules = rawRules.some(
      (r) =>
        r.region_type === 'state' ||
        r.region_type === 'city_state' ||
        r.region_type === 'zone_north'
    );
    let effectiveRules = hasRegionalRules ? rawRules : DEFAULT_REGIONAL_SHIPPING_RULES;
    if (!hasRegionalRules) {
      try {
        const { data: shipFiles } = await supabase.storage
          .from('product-images')
          .list('storefront', {
            limit: 20,
            search: 'shipping-rules-',
            sortBy: { column: 'name', order: 'desc' },
          });
        const latestShip = (shipFiles ?? []).find((f: any) =>
          String(f.name).startsWith('shipping-rules-')
        );
        if (latestShip) {
          const { data: pub } = supabase.storage
            .from('product-images')
            .getPublicUrl(`storefront/${latestShip.name}`);
          if (pub?.publicUrl) {
            const shipResp = await fetch(`${pub.publicUrl}?t=${Date.now()}`);
            if (shipResp.ok) {
              const cloudRules = (await shipResp.json()) as ShippingRuleRow[];
              if (Array.isArray(cloudRules) && cloudRules.length > 0) {
                effectiveRules = cloudRules;
              }
            }
          }
        }
      } catch {
        // use default regional rules
      }
    }

    const shippingCheck = calculateRegionalShippingServer(
      totalWeightGrams,
      effectiveRules,
      customer.state,
      customer.city
    );
    if (!shippingCheck.available) {
      return res.status(400).json({
        error:
          shippingCheck.reason ||
          'Shipping rate is unavailable for this state/weight combination.',
      });
    }

    const shippingCharge = shippingCheck.charge;
    const grandTotal = Math.round((subtotal + shippingCharge) * 100) / 100;
    const amountPaise = Math.round(grandTotal * 100);

    if (!isPriceConfirmation && amountPaise < 100) {
      return res.status(400).json({
        error: 'Minimum order amount for online payment is ₹1 (100 paise).',
      });
    }

    const orderNumber = `DF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    let rzpOrderId: string | null = null;
    let rzpPayload: unknown = null;

    if (!isPriceConfirmation) {
      try {
        const razorpay = new Razorpay({
          key_id: rzpKeyId!,
          key_secret: rzpKeySecret!,
        });
        const rzpOrder = await razorpay.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt: orderNumber,
          notes: {
            customer_name: customer.customerName,
            state: customer.state,
            city: customer.city,
            total_weight_grams: String(totalWeightGrams),
          },
        });
        rzpOrderId = rzpOrder.id;
        rzpPayload = rzpOrder;
      } catch (rzpErr: any) {
        const statusCode = Number(rzpErr?.statusCode ?? 0);
        const errDesc =
          rzpErr?.error?.description ||
          rzpErr?.message ||
          'Failed to create Razorpay order.';
        if (statusCode === 401 || /auth/i.test(errDesc)) {
          return res.status(401).json({ error: errDesc });
        }
        return res.status(500).json({ error: errDesc });
      }
    }

    const combinedAddress =
      customer.fullAddress ||
      [customer.doorNumber, customer.street, customer.area].filter(Boolean).join(', ');

    let orderRow: any = null;
    const fullInsertPayload = {
      order_number: orderNumber,
      idempotency_key: idempotencyKey,
      customer_name: customer.customerName,
      mobile_number: customer.mobileNumber,
      email: customer.email || null,
      door_number: customer.doorNumber || null,
      street: customer.street || null,
      area: customer.area || null,
      full_address: combinedAddress,
      city: customer.city,
      state: customer.state,
      pincode: customer.pincode,
      delivery_estimate: effectiveDelivery,
      price_confirmation_required: isPriceConfirmation,
      subtotal,
      total_weight_grams: totalWeightGrams,
      shipping_charge: shippingCharge,
      grand_total: grandTotal,
      order_status: isPriceConfirmation ? 'price_confirmation_required' : 'pending',
      payment_status: isPriceConfirmation ? 'awaiting_confirmation' : 'pending',
      razorpay_order_id: rzpOrderId,
    };

    const { data: fullOrderRow, error: orderErr } = await supabase
      .from('orders')
      .insert(fullInsertPayload)
      .select()
      .single();

    if (orderErr) {
      const msg = String(orderErr.message || '');
      const isSchemaMismatch =
        orderErr.code === 'PGRST204' ||
        orderErr.code === '42703' ||
        orderErr.code === '23514' ||
        msg.includes('column') ||
        msg.includes('constraint');
      if (!isSchemaMismatch) {
        throw orderErr;
      }

      // Fallback cleanly to base 001 orders columns when 003 SQL migration has not yet been applied
      const { data: baseOrderRow, error: baseErr } = await supabase
        .from('orders')
        .insert({
          order_number: orderNumber,
          idempotency_key: idempotencyKey,
          customer_name: customer.customerName,
          mobile_number: customer.mobileNumber,
          email: customer.email || null,
          full_address: combinedAddress,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
          subtotal,
          total_weight_grams: totalWeightGrams,
          shipping_charge: shippingCharge,
          grand_total: grandTotal,
          order_status: 'pending',
          payment_status: 'pending',
          razorpay_order_id: rzpOrderId,
        })
        .select()
        .single();

      if (baseErr || !baseOrderRow) {
        throw baseErr ?? new Error('Unable to insert order');
      }
      orderRow = baseOrderRow;
    } else {
      orderRow = fullOrderRow;
    }

    if (!orderRow) {
      throw new Error('Unable to insert order');
    }

    for (const vi of validatedItems) {
      const baseOrderItem = {
        order_id: orderRow.id,
        product_id: uuidRe.test(vi.productId) ? vi.productId : null,
        product_name:
          vi.fit === 'acid_wash' && !/acid wash/i.test(vi.productName)
            ? `${vi.productName} [Acid Wash]`
            : vi.productName,
        color_name: vi.colorName,
        color_hex: vi.colorHex,
        size: vi.size,
        quantity: vi.quantity,
        unit_price: vi.unitPrice,
        line_total: vi.lineTotal,
        unit_weight_grams: vi.unitWeightGrams,
        line_weight_grams: vi.lineWeightGrams,
        is_customized: vi.isCustomized,
        product_image: vi.productImage ?? null,
      };
      let itemRow: any = null;
      const { data: fullItem, error: itemErr } = await supabase
        .from('order_items')
        .insert({ ...baseOrderItem, fit: vi.fit })
        .select()
        .single();
      if (itemErr) {
        const msg = String(itemErr.message || '');
        if (
          itemErr.code === 'PGRST204' ||
          itemErr.code === '42703' ||
          itemErr.code === '23514' ||
          msg.includes('column') ||
          msg.includes('constraint')
        ) {
          const { data: fallbackItem, error: fbErr } = await supabase
            .from('order_items')
            .insert(baseOrderItem)
            .select()
            .single();
          if (fbErr) throw fbErr;
          itemRow = fallbackItem;
        } else {
          throw itemErr;
        }
      } else {
        itemRow = fullItem;
      }

      if (vi.isCustomized && vi.customDesign && itemRow) {
        await supabase.from('custom_designs').insert({
          order_item_id: itemRow.id,
          ...vi.customDesign,
          selected_color_name: vi.colorName,
          selected_color_hex: vi.colorHex,
          selected_size: vi.size,
        });
      }
    }

    if (rzpOrderId) {
      await supabase.from('payment_transactions').insert({
        order_id: orderRow.id,
        gateway: 'razorpay',
        razorpay_order_id: rzpOrderId,
        amount: grandTotal,
        currency: 'INR',
        status: 'created',
        raw_payload: rzpPayload,
      });
    }

    return res.status(200).json({
      order_id: rzpOrderId ?? undefined,
      amount: amountPaise,
      currency: 'INR',
      orderId: orderRow.id,
      orderNumber,
      priceConfirmationRequired: isPriceConfirmation,
      razorpayOrderId: rzpOrderId ?? undefined,
      amountPaise,
      keyId: rzpKeyId,
      subtotal,
      totalWeightGrams,
      shippingCharge,
      grandTotal,
    });
  } catch (err) {
    console.error('create-order error:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
