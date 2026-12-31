import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!supabaseUrl || !supabaseServiceKey || !rzpKeySecret) {
    return res.status(503).json({ error: 'Server verification secrets not configured.' });
  }

  try {
    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body as {
      orderId?: string;
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    };

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing payment verification parameters' });
    }

    // Verify Razorpay HMAC SHA-256 signature strictly on the server
    const expectedSignature = crypto
      .createHmac('sha256', rzpKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const receivedBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const isValid =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (!isValid) {
      if (orderId) {
        await supabase
          .from('orders')
          .update({ payment_status: 'failed' })
          .eq('id', orderId);
      } else {
        await supabase
          .from('orders')
          .update({ payment_status: 'failed' })
          .eq('razorpay_order_id', razorpay_order_id);
      }

      await supabase
        .from('payment_transactions')
        .update({
          status: 'failed',
          razorpay_payment_id,
          razorpay_signature,
        })
        .eq('razorpay_order_id', razorpay_order_id);

      return res.status(400).json({ verified: false, error: 'Invalid payment signature' });
    }

    const orderQuery = supabase
      .from('orders')
      .update({
        payment_status: 'paid',
        order_status: 'confirmed',
        razorpay_payment_id,
      })
      .eq('razorpay_order_id', razorpay_order_id);

    const { data: updatedOrder, error: updateErr } = orderId
      ? await orderQuery.eq('id', orderId).select().single()
      : await orderQuery.select().single();

    if (updateErr) throw updateErr;

    await supabase
      .from('payment_transactions')
      .update({
        status: 'verified',
        razorpay_payment_id,
        razorpay_signature,
      })
      .eq('razorpay_order_id', razorpay_order_id);

    return res.status(200).json({
      verified: true,
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.order_number,
      paymentStatus: updatedOrder.payment_status,
    });
  } catch (err) {
    console.error('verify-payment error:', err);
    return res.status(500).json({
      verified: false,
      error: err instanceof Error ? err.message : 'Verification error',
    });
  }
}
