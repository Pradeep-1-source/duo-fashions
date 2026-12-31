import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

/**
 * Initiates a Razorpay online payment order ONLY for an Admin-approved custom design order
 * whose final price was confirmed (`order_status === 'price_approved'`).
 */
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
      error: 'Server payment credentials are not configured.',
    });
  }

  try {
    const { orderNumber } = (req.body || {}) as { orderNumber?: string };
    if (!orderNumber) {
      return res.status(400).json({ error: 'Order number is required.' });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: ord, error: ordErr } = await supabase
      .from('orders')
      .select('id, order_number, customer_name, mobile_number, email, order_status, payment_status, approved_final_price, grand_total, razorpay_order_id')
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (ordErr || !ord) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (ord.payment_status === 'paid') {
      return res.status(400).json({ error: 'This order has already been paid.' });
    }

    if (ord.order_status !== 'price_approved') {
      return res.status(400).json({
        error: 'Final custom design price is still awaiting admin confirmation.',
      });
    }

    const finalAmount = Number(ord.approved_final_price ?? ord.grand_total);
    const amountPaise = Math.round(finalAmount * 100);
    if (amountPaise <= 0) {
      return res.status(400).json({ error: 'Invalid approved final amount.' });
    }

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
        receipt: `${ord.order_number}-FINAL`,
      }),
    });

    const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
    if (!rzpRes.ok || !rzpData.id) {
      return res.status(502).json({
        error: rzpData.error?.description ?? 'Failed to create Razorpay order.',
      });
    }

    await supabase
      .from('orders')
      .update({
        razorpay_order_id: rzpData.id,
        grand_total: finalAmount,
      })
      .eq('id', ord.id);

    await supabase.from('payment_transactions').insert({
      order_id: ord.id,
      gateway: 'razorpay',
      razorpay_order_id: rzpData.id,
      amount: finalAmount,
      currency: 'INR',
      status: 'created',
      raw_payload: rzpData,
    });

    return res.status(200).json({
      orderId: ord.id,
      orderNumber: ord.order_number,
      razorpayOrderId: rzpData.id,
      amountPaise,
      currency: 'INR',
      keyId: rzpKeyId,
      grandTotal: finalAmount,
      customerName: ord.customer_name,
      mobileNumber: ord.mobile_number,
      email: ord.email,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to initiate approved order payment.',
    });
  }
}
