export type GarmentFit = 'oversized' | 'regular' | 'acid_wash';

export type OrderStatus =
  | 'pending'
  | 'price_confirmation_required'
  | 'price_approved'
  | 'confirmed'
  | 'printing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'paid'
  | 'failed'
  | 'refunded';

export type ShippingRegionType =
  | 'state'
  | 'city_state'
  | 'zone_north'
  | 'weight_only';

export interface ColorOption {
  name: string;
  hex: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  image_url?: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  url: string;
  alt_text: string;
  is_primary: boolean;
  display_order: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  color_name: string;
  color_hex: string;
  size: string;
  sku: string;
  stock_quantity: number;
  price_adjustment: number;
}

export interface FitOptionPricing {
  enabled: boolean;
  price: number;
  size_prices?: Record<string, number>;
}

export interface ProductFitPricing {
  regular: FitOptionPricing;
  oversized: FitOptionPricing;
  acid_wash?: FitOptionPricing;
}

export interface Product {
  id: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  base_price?: number;
  size_prices?: Record<string, number>;
  fit_pricing?: ProductFitPricing;
  compare_at_price?: number;
  weight_grams: number;
  delivery_estimate?: string;
  fit: GarmentFit;
  is_studio_only?: boolean;
  is_customizable: boolean;
  is_featured: boolean;
  is_trending: boolean;
  is_new_arrival: boolean;
  stock_quantity: number;
  available_colors: ColorOption[];
  available_sizes: string[];
  size_stock?: Record<string, number>;
  card_bg?: string;
  print_style?: string;
  is_active?: boolean;
  images: ProductImage[];
  variants?: ProductVariant[];
  created_at?: string;
}

export interface ArtworkPlacement {
  /** Normalized offset X within printable area (-0.5 to 0.5, 0 = centered) */
  x: number;
  /** Normalized offset Y within printable area (-0.5 to 0.5, 0 = centered) */
  y: number;
  /** Scale multiplier (0.2 to 1.6) */
  scale: number;
  /** Rotation in degrees (-180 to 180) */
  rotation: number;
}

export interface SideArtwork {
  originalDataUrl: string;
  originalFileName: string;
  processedDataUrl: string | null;
  useBgRemoved: boolean;
  bgRemovalStatus: 'idle' | 'processing' | 'succeeded' | 'failed';
  bgRemovalError?: string;
  placement: ArtworkPlacement;
}

export interface CustomizationConfig {
  fit: GarmentFit;
  color: ColorOption;
  size: string;
  front: SideArtwork | null;
  back: SideArtwork | null;
  frontPreviewDataUrl?: string | null;
  backPreviewDataUrl?: string | null;
}

export interface CartItem {
  id: string; // unique cart line item id
  productId: string;
  productName: string;
  productSlug: string;
  productImage: string;
  unitPrice: number;
  weightGrams: number;
  deliveryEstimate?: string;
  fit: GarmentFit;
  color: ColorOption;
  size: string;
  quantity: number;
  isCustomized: boolean;
  customization?: CustomizationConfig;
}

export interface ShippingRule {
  id: string;
  name: string;
  region_type?: ShippingRegionType;
  state_name?: string | null;
  city_name?: string | null;
  min_weight_grams: number;
  max_weight_grams: number | null; // null = open-ended ("above X grams")
  base_charge: number;
  extra_weight_step_grams: number | null;
  extra_charge_per_step: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface ShippingLocation {
  state?: string;
  city?: string;
}

export interface ShippingCalculationResult {
  totalWeightGrams: number;
  shippingCharge: number;
  shippingAvailable: boolean;
  locationRequired?: boolean;
  matchedRule: ShippingRule | null;
  breakdownText: string;
}

export interface OrderCustomerInput {
  customerName: string;
  mobileNumber: string;
  email?: string;
  doorNumber: string;
  street: string;
  area: string;
  fullAddress: string;
  city: string;
  state: string;
  pincode: string;
}

export interface CustomDesignRecord {
  id: string;
  order_item_id: string;
  side: 'front' | 'back' | 'both';
  original_front_url?: string | null;
  original_back_url?: string | null;
  processed_front_url?: string | null;
  processed_back_url?: string | null;
  final_front_preview_url?: string | null;
  final_back_preview_url?: string | null;
  selected_color_name: string;
  selected_color_hex: string;
  selected_size: string;
  front_transform?: ArtworkPlacement | null;
  back_transform?: ArtworkPlacement | null;
  bg_removed_front: boolean;
  bg_removed_back: boolean;
}

export interface OrderItemRecord {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  fit?: GarmentFit | null;
  color_name: string;
  color_hex: string;
  size: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  unit_weight_grams: number;
  line_weight_grams: number;
  is_customized: boolean;
  product_image?: string;
  custom_design?: CustomDesignRecord | null;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  idempotency_key?: string;
  customer_name: string;
  mobile_number: string;
  email?: string | null;
  door_number?: string | null;
  street?: string | null;
  area?: string | null;
  full_address: string;
  city: string;
  state: string;
  pincode: string;
  delivery_estimate?: string | null;
  price_confirmation_required?: boolean;
  approved_final_price?: number | null;
  admin_price_notes?: string | null;
  subtotal: number;
  total_weight_grams: number;
  shipping_charge: number;
  grand_total: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  items: OrderItemRecord[];
  created_at: string;
}

export interface TrustLabelItem {
  id: string;
  label: string;
  icon: 'shield' | 'sparkles' | 'lock' | 'truck' | 'palette' | 'headphones' | 'award' | 'star';
  enabled: boolean;
  order: number;
}

export interface BrandExperienceConfig {
  enabled: boolean;
  heading: string;
  description: string;
  image_url: string;
  primary_cta_label: string;
  primary_cta_url: string;
  secondary_cta_label: string;
  secondary_cta_url: string;
  show_store_visit?: boolean;
  store_title?: string;
  store_address?: string;
  store_hours?: string;
}

export type SeasonalOfferStatus = 'draft' | 'published' | 'inactive';
export type SeasonalOfferFrequency = 'refresh' | 'session' | 'day';

export interface SeasonalOfferItem {
  id: string;
  name: string;
  title: string;
  description: string;
  banner_url: string;
  button_text: string;
  button_url: string;
  start_date: string;
  end_date: string;
  delay_seconds: number;
  frequency: SeasonalOfferFrequency;
  home_only?: boolean;
  status: SeasonalOfferStatus;
}

export interface RecentPurchaseNotice {
  city: string;
  item_name: string;
  created_at: string;
}

export interface SiteSettings {
  id?: string;
  brand_name: string;
  support_email: string;
  support_phone: string;
  customization_surcharge: number;
  free_shipping_threshold: number | null;
  currency_symbol: string;
  announcement_text: string;
  default_delivery_estimate?: string;
  whatsapp_number?: string;
  whatsapp_message?: string;
  customizer_colors?: ColorOption[];
  size_chart_regular_url?: string;
  size_chart_oversized_url?: string;
  trust_bar_enabled?: boolean;
  trust_labels?: TrustLabelItem[];
  brand_experience?: BrandExperienceConfig;
  seasonal_offers?: SeasonalOfferItem[];
  recent_purchase_enabled?: boolean;
  recent_purchase_interval_seconds?: number;
}
