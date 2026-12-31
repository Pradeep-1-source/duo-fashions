import { CartItem, OrderCustomerInput, OrderRecord } from '../types';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

async function uploadDesignAsset(
  bucket: 'custom-artworks' | 'custom-previews',
  folder: string,
  fileName: string,
  dataUrl: string
): Promise<{ path: string; url: string } | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const blob = await dataUrlToBlob(dataUrl);
  const path = `${folder}/${Date.now()}-${fileName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type || 'image/png',
    upsert: false,
  });
  if (error) {
    console.warn(`Storage upload warning (${bucket}):`, error.message);
    return null;
  }

  if (bucket === 'custom-previews') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return { path, url: data.publicUrl };
  }

  return { path, url: path };
}

export async function prepareOrderPayloadItems(items: CartItem[]) {
  const sessionFolder = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return Promise.all(
    items.map(async (item) => {
      if (!item.isCustomized || !item.customization) {
        return {
          productId: item.productId,
          productName: item.productName,
          fit: item.fit,
          colorName: item.color.name,
          colorHex: item.color.hex,
          size: item.size,
          quantity: item.quantity,
          isCustomized: false,
          productImage: item.productImage,
        };
      }

      const cust = item.customization;
      let originalFrontUrl = cust.front?.originalDataUrl ?? null;
      let originalBackUrl = cust.back?.originalDataUrl ?? null;
      let processedFrontUrl = cust.front?.processedDataUrl ?? null;
      let processedBackUrl = cust.back?.processedDataUrl ?? null;
      let finalFrontPreviewUrl = cust.frontPreviewDataUrl ?? null;
      let finalBackPreviewUrl = cust.backPreviewDataUrl ?? null;

      let originalFrontPath: string | null = null;
      let originalBackPath: string | null = null;
      let processedFrontPath: string | null = null;
      let processedBackPath: string | null = null;
      let finalFrontPreviewPath: string | null = null;
      let finalBackPreviewPath: string | null = null;

      if (isSupabaseConfigured) {
        if (cust.front?.originalDataUrl) {
          const res = await uploadDesignAsset(
            'custom-artworks',
            sessionFolder,
            `front-orig-${cust.front.originalFileName || 'art.png'}`,
            cust.front.originalDataUrl
          );
          if (res) {
            originalFrontPath = res.path;
            originalFrontUrl = res.url;
          }
        }
        if (cust.front?.processedDataUrl) {
          const res = await uploadDesignAsset(
            'custom-artworks',
            sessionFolder,
            'front-cutout.png',
            cust.front.processedDataUrl
          );
          if (res) {
            processedFrontPath = res.path;
            processedFrontUrl = res.url;
          }
        }
        if (cust.back?.originalDataUrl) {
          const res = await uploadDesignAsset(
            'custom-artworks',
            sessionFolder,
            `back-orig-${cust.back.originalFileName || 'art.png'}`,
            cust.back.originalDataUrl
          );
          if (res) {
            originalBackPath = res.path;
            originalBackUrl = res.url;
          }
        }
        if (cust.back?.processedDataUrl) {
          const res = await uploadDesignAsset(
            'custom-artworks',
            sessionFolder,
            'back-cutout.png',
            cust.back.processedDataUrl
          );
          if (res) {
            processedBackPath = res.path;
            processedBackUrl = res.url;
          }
        }
        if (cust.frontPreviewDataUrl) {
          const res = await uploadDesignAsset(
            'custom-previews',
            sessionFolder,
            'front-preview.png',
            cust.frontPreviewDataUrl
          );
          if (res) {
            finalFrontPreviewPath = res.path;
            finalFrontPreviewUrl = res.url;
          }
        }
        if (cust.backPreviewDataUrl) {
          const res = await uploadDesignAsset(
            'custom-previews',
            sessionFolder,
            'back-preview.png',
            cust.backPreviewDataUrl
          );
          if (res) {
            finalBackPreviewPath = res.path;
            finalBackPreviewUrl = res.url;
          }
        }
      }

      return {
        productId: item.productId,
        productName: item.productName,
        fit: item.fit,
        colorName: item.color.name,
        colorHex: item.color.hex,
        size: item.size,
        quantity: item.quantity,
        isCustomized: true,
        productImage: finalFrontPreviewUrl || item.productImage,
        customDesign: {
          original_front_path: originalFrontPath,
          original_front_url: originalFrontUrl,
          original_back_path: originalBackPath,
          original_back_url: originalBackUrl,
          processed_front_path: processedFrontPath,
          processed_front_url: processedFrontUrl,
          processed_back_path: processedBackPath,
          processed_back_url: processedBackUrl,
          final_front_preview_path: finalFrontPreviewPath,
          final_front_preview_url: finalFrontPreviewUrl,
          final_back_preview_path: finalBackPreviewPath,
          final_back_preview_url: finalBackPreviewUrl,
          front_transform: cust.front?.placement ?? null,
          back_transform: cust.back?.placement ?? null,
          bg_removed_front: Boolean(cust.front?.useBgRemoved && cust.front?.processedDataUrl),
          bg_removed_back: Boolean(cust.back?.useBgRemoved && cust.back?.processedDataUrl),
        },
      };
    })
  );
}

export async function createServerOrder(params: {
  idempotencyKey: string;
  customer: OrderCustomerInput;
  items: CartItem[];
  deliveryEstimate?: string;
  mode?: 'razorpay' | 'price_confirmation';
}) {
  const preparedItems = await prepareOrderPayloadItems(params.items);
  const response = await fetch('/api/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idempotencyKey: params.idempotencyKey,
      customer: params.customer,
      items: preparedItems,
      deliveryEstimate: params.deliveryEstimate,
      mode: params.mode ?? 'razorpay',
    }),
  });

  const ct = response.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('API_ROUTE_UNAVAILABLE');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to create server order');
  }
  return data as {
    orderId: string;
    orderNumber: string;
    priceConfirmationRequired?: boolean;
    razorpayOrderId?: string;
    amountPaise: number;
    currency: string;
    keyId?: string;
    subtotal: number;
    totalWeightGrams: number;
    shippingCharge: number;
    grandTotal: number;
  };
}

export async function createApprovedOrderPaymentSession(orderNumber: string) {
  const response = await fetch('/api/pay-approved-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNumber }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Unable to initiate payment for this order');
  }
  return data as {
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    keyId: string;
    grandTotal: number;
    customerName: string;
    mobileNumber: string;
    email?: string | null;
  };
}

export async function verifyServerPayment(params: {
  orderId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const response = await fetch('/api/verify-payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok || !data.verified) {
    throw new Error(data.error || 'Razorpay payment signature verification failed');
  }
  return data as { verified: boolean; orderId: string; orderNumber: string; paymentStatus: string };
}

export function generateClientOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DF-${datePart}-${rand}`;
}

export function buildSandboxVerifiedOrder(params: {
  idempotencyKey: string;
  customer: OrderCustomerInput;
  items: CartItem[];
  subtotal: number;
  totalWeightGrams: number;
  shippingCharge: number;
  grandTotal: number;
  deliveryEstimate?: string;
  priceConfirmationRequired?: boolean;
}): OrderRecord {
  const orderId = `ord-${Date.now()}`;
  const orderNumber = generateClientOrderNumber();
  const awaitingConfirm = Boolean(params.priceConfirmationRequired);

  return {
    id: orderId,
    order_number: orderNumber,
    idempotency_key: params.idempotencyKey,
    customer_name: params.customer.customerName,
    mobile_number: params.customer.mobileNumber,
    email: params.customer.email || null,
    door_number: params.customer.doorNumber,
    street: params.customer.street,
    area: params.customer.area,
    full_address: params.customer.fullAddress,
    city: params.customer.city,
    state: params.customer.state,
    pincode: params.customer.pincode,
    delivery_estimate: params.deliveryEstimate || '5–8 Business Days',
    price_confirmation_required: awaitingConfirm,
    approved_final_price: null,
    subtotal: params.subtotal,
    total_weight_grams: params.totalWeightGrams,
    shipping_charge: params.shippingCharge,
    grand_total: params.grandTotal,
    order_status: awaitingConfirm ? 'price_confirmation_required' : 'confirmed',
    payment_status: awaitingConfirm ? 'awaiting_confirmation' : 'paid',
    razorpay_order_id: awaitingConfirm ? null : `order_rzp_sandbox_${Date.now()}`,
    razorpay_payment_id: awaitingConfirm ? null : `pay_rzp_sandbox_${Date.now()}`,
    created_at: new Date().toISOString(),
    items: params.items.map((i, idx) => ({
      id: `oi-${Date.now()}-${idx}`,
      order_id: orderId,
      product_id: i.productId,
      product_name: i.productName,
      fit: i.fit,
      color_name: i.color.name,
      color_hex: i.color.hex,
      size: i.size,
      quantity: i.quantity,
      unit_price: i.unitPrice,
      line_total: i.unitPrice * i.quantity,
      unit_weight_grams: i.weightGrams,
      line_weight_grams: i.weightGrams * i.quantity,
      is_customized: i.isCustomized,
      product_image: i.customization?.frontPreviewDataUrl || i.productImage,
      custom_design: i.customization
        ? {
            id: `cd-${Date.now()}-${idx}`,
            order_item_id: `oi-${Date.now()}-${idx}`,
            side:
              i.customization.front && i.customization.back
                ? 'both'
                : i.customization.back
                  ? 'back'
                  : 'front',
            original_front_url: i.customization.front?.originalDataUrl ?? null,
            original_back_url: i.customization.back?.originalDataUrl ?? null,
            processed_front_url: i.customization.front?.processedDataUrl ?? null,
            processed_back_url: i.customization.back?.processedDataUrl ?? null,
            final_front_preview_url: i.customization.frontPreviewDataUrl ?? null,
            final_back_preview_url: i.customization.backPreviewDataUrl ?? null,
            selected_color_name: i.color.name,
            selected_color_hex: i.color.hex,
            selected_size: i.size,
            front_transform: i.customization.front?.placement ?? null,
            back_transform: i.customization.back?.placement ?? null,
            bg_removed_front: Boolean(
              i.customization.front?.useBgRemoved && i.customization.front?.processedDataUrl
            ),
            bg_removed_back: Boolean(
              i.customization.back?.useBgRemoved && i.customization.back?.processedDataUrl
            ),
          }
        : null,
    })),
  };
}
