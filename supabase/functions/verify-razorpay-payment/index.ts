import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const rzpSecret = Deno.env.get('RAZORPAY_KEY_SECRET')!;
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(rzpSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(`${razorpay_order_id}|${razorpay_payment_id}`)
    );
    const expected = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (expected !== razorpay_signature) {
      await supabase.from('orders').update({ payment_status: 'failed' }).eq('id', orderId);
      return new Response(JSON.stringify({ verified: false, error: 'Invalid signature' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: order } = await supabase
      .from('orders')
      .update({ payment_status: 'paid', order_status: 'confirmed', razorpay_payment_id })
      .eq('id', orderId)
      .select()
      .single();

    return new Response(
      JSON.stringify({ verified: true, orderId: order.id, orderNumber: order.order_number }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ verified: false, error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
