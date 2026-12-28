import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

interface ShippingRuleRow {
  id: string;
  name: string;
  min_weight_grams: number;
  max_weight_grams: number | null;
  base_charge: number;
  extra_weight_step_grams: number | null;
  extra_charge_per_step: number | null;
  is_active: boolean;
  sort_order: number;
}

function calculateShippingServer(totalWeightGrams: number, rules: ShippingRuleRow[]): number {
  if (totalWeightGrams <= 0) return 0;
  const active = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.min_weight_grams - b.min_weight_grams || a.sort_order - b.sort_order);

  if (active.length === 0) return 0;

  let matched = active.find(
    (r) =>
      totalWeightGrams >= r.min_weight_grams &&
      (r.max_weight_grams === null || totalWeightGrams <= r.max_weight_grams)
  );
  if (!matched) matched = active[active.length - 1];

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
  return Math.round(charge * 100) / 100;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const rzpKeyId = process.env.RAZORPAY_KEY_ID;
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!supabaseUrl || !supabaseServiceKey || !rzpKeyId || !rzpKeySecret) {
    return res.status(503).json({
      error:
        'Server payment credentials are not configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).',
    });
  }

  try {
    const { idempotencyKey, customer, items } = req.body as {
      idempotencyKey: string;
      customer: {
        customerName: string;
        mobileNumber: string;
        email?: string;
        fullAddress: string;
        city: string;
        state: string;
        pincode: string;
      };
      items: Array<{
        productId: string;
        productName: string;
        colorName: string;
        colorHex: string;
        size: string;
        quantity: number;
        isCustomized: boolean;
        productImage?: string;
        customDesign?: Record<string, unknown>;
      }>;
    };

    if (!idempotencyKey || !customer?.customerName || !customer?.mobileNumber || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Invalid checkout payload' });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Prevent duplicate order creation via idempotency key
    const { data: existingOrder } = await supabase
      .from('orders')
      .select('id, order_number, razorpay_order_id, grand_total')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingOrder) {
      return res.status(200).json({
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        razorpayOrderId: existingOrder.razorpay_order_id,
        amountPaise: Math.round(Number(existingOrder.grand_total) * 100),
        currency: 'INR',
        keyId: rzpKeyId,
      });
    }

    // 2. Fetch authoritative products, shipping rules & settings from PostgreSQL
    const productIds = [...new Set(items.map((i) => i.productId))];
    const [{ data: dbProducts }, { data: dbShippingRules }, { data: settings }] = await Promise.all([
      supabase.from('products').select('id, name, price, weight_grams, is_customizable').in('id', productIds),
      supabase.from('shipping_rules').select('*').eq('is_active', true),
      supabase.from('site_settings').select('customization_surcharge').limit(1).maybeSingle(),
    ]);

    const productMap = new Map((dbProducts ?? []).map((p) => [p.id, p]));
    const customSurcharge = Number(settings?.customization_surcharge ?? 250);

    let subtotal = 0;
    let totalWeightGrams = 0;
    const validatedItems = [];

    for (const item of items) {
      const dbProd = productMap.get(item.productId);
      if (!dbProd) {
        return res.status(400).json({ error: `Product not found: ${item.productName}` });
      }
      const qty = Math.max(1, Math.floor(Number(item.quantity)));
      const basePrice = Number(dbProd.price);
      const unitPrice = item.isCustomized ? basePrice + customSurcharge : basePrice;
      const unitWeight = Number(dbProd.weight_grams);
      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      const lineWeight = unitWeight * qty;

      subtotal += lineTotal;
      totalWeightGrams += lineWeight;

      validatedItems.push({
        ...item,
        productName: dbProd.name,
        quantity: qty,
        unitPrice,
        lineTotal,
        unitWeightGrams: unitWeight,
        lineWeightGrams: lineWeight,
      });
    }

    // 3. Authoritative server-side weight-slab shipping calculation
    const shippingCharge = calculateShippingServer(
      totalWeightGrams,
      (dbShippingRules ?? []) as ShippingRuleRow[]
    );
    const grandTotal = Math.round((subtotal + shippingCharge) * 100) / 100;
    const amountPaise = Math.round(grandTotal * 100);

    // 4. Create Razorpay Order via Razorpay Orders REST API
    const orderNumber = `DF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const authHeader = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          customer_name: customer.customerName,
          total_weight_grams: String(totalWeightGrams),
        },
      }),
    });

    const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
    if (!rzpRes.ok || !rzpData.id) {
      return res.status(502).json({
        error: rzpData.error?.description ?? 'Failed to create Razorpay order',
      });
    }

    // 5. Persist pending order + items + custom designs + payment transaction
    const { data: orderRow, error: orderErr } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        idempotency_key: idempotencyKey,
        customer_name: customer.customerName,
        mobile_number: customer.mobileNumber,
        email: customer.email || null,
        full_address: customer.fullAddress,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
        subtotal,
        total_weight_grams: totalWeightGrams,
        shipping_charge: shippingCharge,
        grand_total: grandTotal,
        order_status: 'pending',
        payment_status: 'pending',
        razorpay_order_id: rzpData.id,
      })
      .select()
      .single();

    if (orderErr || !orderRow) {
      throw orderErr ?? new Error('Unable to insert order');
    }

    for (const vi of validatedItems) {
      const { data: itemRow, error: itemErr } = await supabase
        .from('order_items')
        .insert({
          order_id: orderRow.id,
          product_id: vi.productId,
          product_name: vi.productName,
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
        })
        .select()
        .single();

      if (itemErr) throw itemErr;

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

    await supabase.from('payment_transactions').insert({
      order_id: orderRow.id,
      gateway: 'razorpay',
      razorpay_order_id: rzpData.id,
      amount: grandTotal,
      currency: 'INR',
      status: 'created',
      raw_payload: rzpData,
    });

    return res.status(200).json({
      orderId: orderRow.id,
      orderNumber,
      razorpayOrderId: rzpData.id,
      amountPaise,
      currency: 'INR',
      keyId: rzpKeyId,
      subtotal,
      totalWeightGrams,
      shippingCharge,
      grandTotal,
    });
  } catch (err) {
    console.error('create-order error:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}
