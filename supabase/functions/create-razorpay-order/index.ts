// Supabase Edge Function mirror of Vercel /api/create-order for Supabase-only hosting
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const rzpKeyId = Deno.env.get('RAZORPAY_KEY_ID')!;
    const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET')!;

    const body = await req.json();
    const { idempotencyKey, customer, items } = body;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: existing } = await supabase
      .from('orders')
      .select('id, order_number, razorpay_order_id, grand_total')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({
          orderId: existing.id,
          orderNumber: existing.order_number,
          razorpayOrderId: existing.razorpay_order_id,
          amountPaise: Math.round(Number(existing.grand_total) * 100),
          currency: 'INR',
          keyId: rzpKeyId,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const productIds = [...new Set(items.map((i: any) => i.productId))];
    const [{ data: dbProducts }, { data: dbShippingRules }, { data: settings }] = await Promise.all([
      supabase.from('products').select('id, name, price, weight_grams').in('id', productIds),
      supabase.from('shipping_rules').select('*').eq('is_active', true),
      supabase.from('site_settings').select('customization_surcharge').limit(1).maybeSingle(),
    ]);

    const productMap = new Map((dbProducts ?? []).map((p: any) => [p.id, p]));
    const customSurcharge = Number(settings?.customization_surcharge ?? 250);

    let subtotal = 0;
    let totalWeightGrams = 0;
    for (const item of items) {
      const p: any = productMap.get(item.productId);
      if (!p) throw new Error(`Product ${item.productName} not found`);
      const qty = Math.max(1, Math.floor(Number(item.quantity)));
      const unitPrice = item.isCustomized ? Number(p.price) + customSurcharge : Number(p.price);
      subtotal += unitPrice * qty;
      totalWeightGrams += Number(p.weight_grams) * qty;
    }

    const activeRules = (dbShippingRules ?? []).sort(
      (a: any, b: any) => a.min_weight_grams - b.min_weight_grams
    );
    const matched =
      activeRules.find(
        (r: any) =>
          totalWeightGrams >= r.min_weight_grams &&
          (r.max_weight_grams === null || totalWeightGrams <= r.max_weight_grams)
      ) ?? activeRules[activeRules.length - 1];

    let shippingCharge = matched ? Number(matched.base_charge) : 0;
    if (
      matched?.extra_weight_step_grams &&
      matched?.extra_charge_per_step &&
      totalWeightGrams > matched.min_weight_grams
    ) {
      const thresholdBase = Math.max(0, matched.min_weight_grams - 1);
      const steps = Math.ceil((totalWeightGrams - thresholdBase) / matched.extra_weight_step_grams);
      shippingCharge += steps * Number(matched.extra_charge_per_step);
    }

    const grandTotal = Math.round((subtotal + shippingCharge) * 100) / 100;
    const orderNumber = `DF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomUUID()
      .slice(0, 4)
      .toUpperCase()}`;

    const authHeader = btoa(`${rzpKeyId}:${rzpKeySecret}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Math.round(grandTotal * 100), currency: 'INR', receipt: orderNumber }),
    });
    const rzpData = await rzpRes.json();

    const { data: orderRow } = await supabase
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
        razorpay_order_id: rzpData.id,
      })
      .select()
      .single();

    return new Response(
      JSON.stringify({
        orderId: orderRow.id,
        orderNumber,
        razorpayOrderId: rzpData.id,
        amountPaise: Math.round(grandTotal * 100),
        currency: 'INR',
        keyId: rzpKeyId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
