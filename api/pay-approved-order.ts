import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import Razorpay from 'razorpay';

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
    if (amountPaise < 100) {
      return res.status(400).json({
        error: 'Invalid approved final amount. Minimum amount is 100 paise (₹1).',
      });
    }

    let rzpData: { id: string; [key: string]: unknown };
    try {
      const razorpay = new Razorpay({
        key_id: rzpKeyId,
        key_secret: rzpKeySecret,
      });
      rzpData = (await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: `${ord.order_number}-FINAL`,
      })) as unknown as { id: string; [key: string]: unknown };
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
      order_id: rzpData.id,
      amount: amountPaise,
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
