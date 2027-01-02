import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Category,
  GarmentFit,
  OrderRecord,
  OrderStatus,
  Product,
  ProductFitPricing,
  RecentPurchaseNotice,
  ShippingRule,
  SiteSettings,
} from '../types';
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_SHIPPING_RULES,
  SEED_SITE_SETTINGS,
  SEED_STUDIO_PRODUCTS,
} from '../data/seedCatalog';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

interface StoreContextValue {
  /** Published & in-stock normal storefront products sorted newest first (created_at DESC) */
  products: Product[];
  /** Complete normal product list (published + drafts + out-of-stock) for Admin Product Management */
  adminProducts: Product[];
  /** Enabled & active 3D-only Studio designs strictly for customer /customize */
  studioProducts: Product[];
  /** Complete 3D-only Studio product list for Admin 3D Studio section */
  adminStudioProducts: Product[];
  categories: Category[];
  shippingRules: ShippingRule[];
  siteSettings: SiteSettings;
  orders: OrderRecord[];
  recentPaidPurchases: RecentPurchaseNotice[];
  loading: boolean;
  catalogError: string | null;
  usingLiveBackend: boolean;
  refreshCatalog: () => Promise<void>;
  refreshAdminProducts: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  uploadSiteAsset: (file: File, folder: string) => Promise<string>;
  saveProduct: (product: Product) => Promise<void>;
  toggleProductPublish: (productId: string, isActive: boolean) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  saveCategory: (category: Category) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  saveShippingRule: (rule: ShippingRule) => Promise<void>;
  deleteShippingRule: (ruleId: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  updateOrderPriceApproval: (
    orderId: string,
    payload: {
      priceConfirmationRequired: boolean;
      approvedFinalPrice?: number | null;
      adminPriceNotes?: string;
      orderStatus?: OrderStatus;
    }
  ) => Promise<void>;
  recordLocalOrder: (order: OrderRecord) => void;
  updateSiteSettings: (settings: SiteSettings) => Promise<void>;
}

const LOCAL_KEYS = {
  PRODUCTS: 'df_products_v3',
  CATEGORIES: 'df_categories_v3',
  SHIPPING: 'df_shipping_rules_v1',
  ORDERS: 'df_orders_v1',
  SETTINGS: 'df_site_settings_v1',
  SETTINGS_EXTENDED: 'df_site_settings_ext_v1',
  PRODUCT_FIT_PRICING: 'df_product_fit_pricing_v1',
  STUDIO_FALLBACK: 'df_studio_products_v1',
};

interface ProductExtCacheEntry {
  fit_pricing?: ProductFitPricing;
  size_prices?: Record<string, number>;
  delivery_estimate?: string;
  primary_fit?: GarmentFit;
}

type ProductExtCacheMap = Record<string, ProductExtCacheEntry>;

let inFlightCatalogRefresh: Promise<void> | null = null;

async function fetchStorageFileJson<T>(
  supabase: any,
  fileName: string | undefined
): Promise<T | null> {
  if (!fileName) return null;
  try {
    const { data: pub } = supabase.storage
      .from('product-images')
      .getPublicUrl(`storefront/${fileName}`);
    if (!pub?.publicUrl) return null;
    const resp = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

async function fetchCloudJson<T>(
  supabase: any,
  prefix: string
): Promise<T | null> {
  try {
    const { data: files } = await supabase.storage
      .from('product-images')
      .list('storefront', {
        limit: 20,
        search: prefix,
        sortBy: { column: 'name', order: 'desc' },
      });
    const latest = (files ?? []).find((f: any) => String(f.name).startsWith(prefix));
    return fetchStorageFileJson<T>(supabase, latest?.name);
  } catch {
    return null;
  }
}

async function saveCloudJson<T>(
  supabase: any,
  prefix: string,
  payload: T
): Promise<void> {
  const { data: existingFiles } = await supabase.storage
    .from('product-images')
    .list('storefront', { limit: 25, search: prefix });
  const oldPaths = (existingFiles ?? [])
    .filter((f: any) => String(f.name).startsWith(prefix))
    .map((f: any) => `storefront/${f.name}`);

  const newPath = `storefront/${prefix}${Date.now()}-${Math.random().toString(36).slice(2, 6)}.json`;
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const { error: uploadErr } = await supabase.storage
    .from('product-images')
    .upload(newPath, blob, {
      contentType: 'application/json',
      cacheControl: '0',
      upsert: true,
    });
  if (uploadErr) {
    throw uploadErr;
  }

  if (oldPaths.length > 0) {
    await supabase.storage.from('product-images').remove(oldPaths).catch(() => {});
  }
}

async function fetchCloudProductFitMap(supabase: any): Promise<ProductExtCacheMap> {
  return (await fetchCloudJson<ProductExtCacheMap>(supabase, 'fit-pricing-')) ?? {};
}

async function saveCloudProductFitEntry(
  supabase: any,
  productId: string,
  entry: ProductExtCacheEntry
): Promise<void> {
  try {
    const currentCloud = await fetchCloudProductFitMap(supabase);
    const localMap = readLocal<ProductExtCacheMap>(LOCAL_KEYS.PRODUCT_FIT_PRICING, {});
    const merged: ProductExtCacheMap = {
      ...localMap,
      ...currentCloud,
      [productId]: entry,
    };
    writeLocal(LOCAL_KEYS.PRODUCT_FIT_PRICING, merged);
    await saveCloudJson(supabase, 'fit-pricing-', merged);
  } catch {
    // non-blocking best-effort storage sync
  }
}

async function fetchCloudStudioProducts(supabase: any): Promise<Product[] | null> {
  const list = await fetchCloudJson<Product[]>(supabase, 'studio-products-');
  return Array.isArray(list) ? list : null;
}

async function saveCloudStudioProducts(supabase: any, items: Product[]): Promise<void> {
  writeLocal(LOCAL_KEYS.STUDIO_FALLBACK, items);
  try {
    await saveCloudJson(supabase, 'studio-products-', items);
  } catch {
    // best-effort storage sync
  }
}

async function fetchCloudShippingRules(supabase: any): Promise<ShippingRule[] | null> {
  const list = await fetchCloudJson<ShippingRule[]>(supabase, 'shipping-rules-');
  return Array.isArray(list) && list.length > 0 ? list : null;
}

async function saveCloudShippingRules(supabase: any, rules: ShippingRule[]): Promise<void> {
  writeLocal(LOCAL_KEYS.SHIPPING, rules);
  try {
    await saveCloudJson(supabase, 'shipping-rules-', rules);
  } catch {
    // best-effort storage sync
  }
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota fallback
  }
}

function mapProductRow(row: any, extMap?: ProductExtCacheMap): Product {
  const localExt = readLocal<ProductExtCacheMap>(LOCAL_KEYS.PRODUCT_FIT_PRICING, {});
  const ext = extMap?.[row.id] ?? localExt[row.id];
  const resolvedSizePrices =
    row.size_prices && typeof row.size_prices === 'object'
      ? row.size_prices
      : ext?.size_prices;
  const resolvedFitPricing =
    row.fit_pricing && typeof row.fit_pricing === 'object'
      ? row.fit_pricing
      : ext?.fit_pricing;

  return {
    id: row.id,
    category_id: row.category_id,
    category_name: row.categories?.name ?? 'T-Shirts',
    category_slug: row.categories?.slug ?? 'oversized-t-shirts',
    name: row.name,
    slug: row.slug,
    description: row.description,
    price: Number(row.price),
    base_price: row.base_price != null ? Number(row.base_price) : Number(row.price),
    size_prices: resolvedSizePrices,
    fit_pricing: resolvedFitPricing,
    compare_at_price: row.compare_at_price ? Number(row.compare_at_price) : undefined,
    weight_grams: Number(row.weight_grams),
    delivery_estimate: row.delivery_estimate ?? ext?.delivery_estimate ?? undefined,
    fit: (ext?.primary_fit || row.fit) as GarmentFit,
    is_studio_only: Boolean(row.is_studio_only),
    is_customizable: Boolean(row.is_customizable),
    is_featured: Boolean(row.is_featured),
    is_trending: Boolean(row.is_trending),
    is_new_arrival: Boolean(row.is_new_arrival),
    stock_quantity: Number(row.stock_quantity),
    available_colors: Array.isArray(row.available_colors) ? row.available_colors : [],
    available_sizes: Array.isArray(row.available_sizes)
      ? row.available_sizes
      : ['S', 'M', 'L', 'XL'],
    size_stock: row.size_stock ?? undefined,
    card_bg: row.card_bg ?? undefined,
    print_style: row.print_style ?? undefined,
    is_active: row.is_active !== false,
    images: (row.product_images ?? []).sort(
      (a: any, b: any) => a.display_order - b.display_order
    ),
    variants: row.product_variants ?? [],
    created_at: row.created_at,
  };
}

function sortNewestFirst(list: Product[]): Product[] {
  return [...list].sort((a, b) => {
    const ta = a.created_at ? Date.parse(a.created_at) : 0;
    const tb = b.created_at ? Date.parse(b.created_at) : 0;
    return tb - ta;
  });
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [storefrontProducts, setStorefrontProducts] = useState<Product[]>(() =>
    isSupabaseConfigured ? [] : readLocal(LOCAL_KEYS.PRODUCTS, SEED_PRODUCTS)
  );
  const [adminProductList, setAdminProductList] = useState<Product[]>(() =>
    isSupabaseConfigured ? [] : readLocal(LOCAL_KEYS.PRODUCTS, SEED_PRODUCTS)
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    isSupabaseConfigured ? [] : readLocal(LOCAL_KEYS.CATEGORIES, SEED_CATEGORIES)
  );
  const [shippingRules, setShippingRules] = useState<ShippingRule[]>(() =>
    isSupabaseConfigured ? [] : readLocal(LOCAL_KEYS.SHIPPING, SEED_SHIPPING_RULES)
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    readLocal(LOCAL_KEYS.SETTINGS, SEED_SITE_SETTINGS)
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readLocal(LOCAL_KEYS.ORDERS, [])
  );
  const [recentPaidPurchases, setRecentPaidPurchases] = useState<RecentPurchaseNotice[]>(() =>
    isSupabaseConfigured
      ? []
      : readLocal<OrderRecord[]>(LOCAL_KEYS.ORDERS, [])
          .filter((o) => o.payment_status === 'paid' && Boolean(o.city?.trim()))
          .slice(0, 10)
          .map((o) => ({
            city: o.city.trim(),
            item_name: o.items?.[0]?.product_name || 'T-shirt',
            created_at: o.created_at,
          }))
  );
  const [studioColumnReady, setStudioColumnReady] = useState<boolean>(false);
  const [localStudioFallback, setLocalStudioFallback] = useState<Product[]>(() =>
    readLocal(LOCAL_KEYS.STUDIO_FALLBACK, SEED_STUDIO_PRODUCTS)
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const products = useMemo(() => {
    const activeOnly = storefrontProducts.filter(
      (p) => p.is_active !== false && Number(p.stock_quantity) > 0 && p.is_studio_only !== true
    );
    return sortNewestFirst(activeOnly);
  }, [storefrontProducts]);

  const adminProducts = useMemo(() => {
    const source = isSupabaseConfigured
      ? adminProductList.length > 0
        ? adminProductList
        : storefrontProducts
      : adminProductList;
    return sortNewestFirst(source.filter((p) => p.is_studio_only !== true));
  }, [adminProductList, storefrontProducts]);

  const adminStudioProducts = useMemo(() => {
    const mergedSource = isSupabaseConfigured
      ? adminProductList.length > 0
        ? adminProductList
        : storefrontProducts
      : adminProductList;
    const dbStudio = mergedSource.filter((p) => p.is_studio_only === true);
    if (!isSupabaseConfigured || (!studioColumnReady && dbStudio.length === 0)) {
      const nonStudioCombined = sortNewestFirst([
        ...localStudioFallback.filter((p) => p.is_studio_only === true),
        ...dbStudio,
      ]);
      return nonStudioCombined;
    }
    return sortNewestFirst(dbStudio);
  }, [adminProductList, storefrontProducts, studioColumnReady, localStudioFallback]);

  const studioProducts = useMemo(() => {
    return adminStudioProducts.filter(
      (p) => p.is_active !== false && Number(p.stock_quantity) > 0
    );
  }, [adminStudioProducts]);

  const refreshCatalog = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    if (inFlightCatalogRefresh) return inFlightCatalogRefresh;

    const run = (async () => {
      setLoading(true);
      setCatalogError(null);
      try {
        const [
          catRes,
          prodRes,
          shipRes,
          settingsRes,
          storefrontListRes,
          recentRes,
        ] = await Promise.all([
          supabase.from('categories').select('*').order('display_order', { ascending: true }),
          supabase
            .from('products')
            .select('*, categories(name, slug), product_images(*), product_variants(*)')
            .eq('is_active', true)
            .gt('stock_quantity', 0)
            .order('created_at', { ascending: false }),
          supabase.from('shipping_rules').select('*').order('sort_order', { ascending: true }),
          supabase.from('site_settings').select('*').limit(1).maybeSingle(),
          supabase.storage
            .from('product-images')
            .list('storefront', { limit: 100, sortBy: { column: 'name', order: 'desc' } }),
          supabase.rpc('get_recent_purchase_cities', { limit_count: 10 }),
        ]);

        if (catRes.error) {
          console.error('Failed to fetch categories:', catRes.error);
        } else if (catRes.data) {
          setCategories(catRes.data);
        }

        const sfFiles = storefrontListRes.data ?? [];
        const latestName = (prefix: string) =>
          sfFiles.find((f: any) => String(f.name).startsWith(prefix))?.name as
            | string
            | undefined;

        const hasStudioCol =
          Array.isArray(prodRes.data) &&
          prodRes.data.some((row: any) => typeof row.is_studio_only === 'boolean');
        const needsFitMap =
          Array.isArray(prodRes.data) &&
          prodRes.data.some((row: any) => row.fit_pricing === undefined);

        const rawShipRules: ShippingRule[] = (shipRes.data ?? []).map((r: any) => ({
          ...r,
          region_type: r.region_type || 'weight_only',
          state_name: r.state_name ?? null,
          city_name: r.city_name ?? null,
          base_charge: Number(r.base_charge),
          extra_charge_per_step: r.extra_charge_per_step ? Number(r.extra_charge_per_step) : null,
        }));
        const hasRegionalShip = rawShipRules.some(
          (r) =>
            r.region_type === 'state' ||
            r.region_type === 'city_state' ||
            r.region_type === 'zone_north'
        );

        const dbRow = settingsRes.data;
        const needsExtJson = Boolean(dbRow && dbRow.seasonal_offers === undefined);

        // Fetch all needed cloud Storage JSONs concurrently instead of sequentially
        const [cloudExt, cloudStudio, cloudFitMap, cloudShip] = await Promise.all([
          needsExtJson
            ? fetchStorageFileJson<Partial<SiteSettings>>(supabase, latestName('ext-'))
            : Promise.resolve(null),
          !hasStudioCol && !prodRes.error
            ? fetchStorageFileJson<Product[]>(supabase, latestName('studio-products-'))
            : Promise.resolve(null),
          needsFitMap && !prodRes.error
            ? fetchStorageFileJson<ProductExtCacheMap>(supabase, latestName('fit-pricing-'))
            : Promise.resolve(null),
          !hasRegionalShip
            ? fetchStorageFileJson<ShippingRule[]>(supabase, latestName('shipping-rules-'))
            : Promise.resolve(null),
        ]);

        if (dbRow) {
          const localExt = readLocal<Partial<SiteSettings>>(LOCAL_KEYS.SETTINGS_EXTENDED, {});
          const extData: Partial<SiteSettings> = cloudExt ?? {};

          const resolvedEmail =
            !dbRow.support_email || dbRow.support_email === 'atelier@duofashions.com'
              ? SEED_SITE_SETTINGS.support_email
              : dbRow.support_email;
          const resolvedPhone =
            !dbRow.support_phone || dbRow.support_phone === '+91 98765 43210'
              ? SEED_SITE_SETTINGS.support_phone
              : dbRow.support_phone;

          setSiteSettings({
            ...SEED_SITE_SETTINGS,
            ...localExt,
            ...extData,
            ...dbRow,
            support_email: resolvedEmail,
            support_phone: resolvedPhone,
            customization_surcharge: Number(dbRow.customization_surcharge ?? 250),
            default_delivery_estimate:
              dbRow.default_delivery_estimate ||
              extData.default_delivery_estimate ||
              localExt.default_delivery_estimate ||
              SEED_SITE_SETTINGS.default_delivery_estimate,
            whatsapp_number:
              dbRow.whatsapp_number ||
              extData.whatsapp_number ||
              localExt.whatsapp_number ||
              SEED_SITE_SETTINGS.whatsapp_number,
            whatsapp_message:
              dbRow.whatsapp_message ||
              extData.whatsapp_message ||
              localExt.whatsapp_message ||
              SEED_SITE_SETTINGS.whatsapp_message,
            customizer_colors: Array.isArray(dbRow.customizer_colors)
              ? dbRow.customizer_colors
              : SEED_SITE_SETTINGS.customizer_colors,
            size_chart_regular_url:
              ((u) =>
                !u || u === '/images/size-chart-regular.svg'
                  ? SEED_SITE_SETTINGS.size_chart_regular_url
                  : u)(
                dbRow.size_chart_regular_url ||
                  extData.size_chart_regular_url ||
                  localExt.size_chart_regular_url
              ),
            size_chart_oversized_url:
              ((u) =>
                !u || u === '/images/size-chart-oversized.svg'
                  ? SEED_SITE_SETTINGS.size_chart_oversized_url
                  : u)(
                dbRow.size_chart_oversized_url ||
                  extData.size_chart_oversized_url ||
                  localExt.size_chart_oversized_url
              ),
            trust_bar_enabled:
              typeof dbRow.trust_bar_enabled === 'boolean'
                ? dbRow.trust_bar_enabled
                : typeof extData.trust_bar_enabled === 'boolean'
                  ? extData.trust_bar_enabled
                  : typeof localExt.trust_bar_enabled === 'boolean'
                    ? localExt.trust_bar_enabled
                    : SEED_SITE_SETTINGS.trust_bar_enabled,
            trust_labels: Array.isArray(dbRow.trust_labels)
              ? dbRow.trust_labels
              : Array.isArray(extData.trust_labels)
                ? extData.trust_labels
                : Array.isArray(localExt.trust_labels)
                  ? localExt.trust_labels
                  : SEED_SITE_SETTINGS.trust_labels,
            brand_experience:
              dbRow.brand_experience && typeof dbRow.brand_experience === 'object'
                ? { ...SEED_SITE_SETTINGS.brand_experience!, ...dbRow.brand_experience }
                : extData.brand_experience ??
                  localExt.brand_experience ??
                  SEED_SITE_SETTINGS.brand_experience,
            seasonal_offers: Array.isArray(dbRow.seasonal_offers)
              ? dbRow.seasonal_offers
              : Array.isArray(extData.seasonal_offers)
                ? extData.seasonal_offers
                : Array.isArray(localExt.seasonal_offers)
                  ? localExt.seasonal_offers
                  : SEED_SITE_SETTINGS.seasonal_offers,
            recent_purchase_enabled:
              typeof dbRow.recent_purchase_enabled === 'boolean'
                ? dbRow.recent_purchase_enabled
                : typeof extData.recent_purchase_enabled === 'boolean'
                  ? extData.recent_purchase_enabled
                  : typeof localExt.recent_purchase_enabled === 'boolean'
                    ? localExt.recent_purchase_enabled
                    : SEED_SITE_SETTINGS.recent_purchase_enabled,
            recent_purchase_interval_seconds: Number(
              dbRow.recent_purchase_interval_seconds ??
                extData.recent_purchase_interval_seconds ??
                localExt.recent_purchase_interval_seconds ??
                SEED_SITE_SETTINGS.recent_purchase_interval_seconds
            ),
          });
        }

        if (prodRes.error) {
          setCatalogError(prodRes.error.message || 'Unable to load products from catalog.');
        } else if (prodRes.data) {
          if (hasStudioCol) {
            setStudioColumnReady(true);
          } else if (Array.isArray(cloudStudio)) {
            setLocalStudioFallback(cloudStudio);
            writeLocal(LOCAL_KEYS.STUDIO_FALLBACK, cloudStudio);
          }
          setStorefrontProducts(prodRes.data.map((r: any) => mapProductRow(r, cloudFitMap ?? undefined)));
        }

        if (hasRegionalShip) {
          setShippingRules(rawShipRules);
        } else {
          setShippingRules(
            Array.isArray(cloudShip) && cloudShip.length > 0 ? cloudShip : SEED_SHIPPING_RULES
          );
        }

        // Strictly genuine paid orders city-only feed (zero fake orders, zero PII)
        if (!recentRes.error && Array.isArray(recentRes.data)) {
          setRecentPaidPurchases(
            recentRes.data
              .filter((r: any) => Boolean(r?.city && String(r.city).trim()))
              .map((r: any) => ({
                city: String(r.city).trim(),
                item_name: String(r.item_name || 'T-shirt'),
                created_at: String(r.created_at || new Date().toISOString()),
              }))
          );
        } else {
          setRecentPaidPurchases([]);
        }
      } catch (err) {
        setCatalogError(
          err instanceof Error ? err.message : 'Network error loading product catalog.'
        );
      } finally {
        setLoading(false);
        inFlightCatalogRefresh = null;
      }
    })();

    inFlightCatalogRefresh = run;
    return run;
  }, []);

  const refreshAdminProducts = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAdminProductList(readLocal(LOCAL_KEYS.PRODUCTS, SEED_PRODUCTS));
      return;
    }

    const { data, error } = await supabase
      .from('products')
      .select('*, categories(name, slug), product_images(*), product_variants(*)')
      .order('created_at', { ascending: false });

    if (!error && data) {
      if (data.some((row: any) => typeof row.is_studio_only === 'boolean')) {
        setStudioColumnReady(true);
      } else {
        const cloudStudio = await fetchCloudStudioProducts(supabase);
        if (cloudStudio) {
          setLocalStudioFallback(cloudStudio);
          writeLocal(LOCAL_KEYS.STUDIO_FALLBACK, cloudStudio);
        }
      }
      const needsFitMap = data.some((row: any) => row.fit_pricing === undefined);
      const cloudFitMap = needsFitMap ? await fetchCloudProductFitMap(supabase) : undefined;
      setAdminProductList(data.map((r: any) => mapProductRow(r, cloudFitMap)));
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setOrders(readLocal(LOCAL_KEYS.ORDERS, []));
      return;
    }

    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*, custom_designs(*))')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const mapped: OrderRecord[] = data.map((o: any) => ({
        ...o,
        subtotal: Number(o.subtotal),
        shipping_charge: Number(o.shipping_charge),
        grand_total: Number(o.grand_total),
        items: (o.order_items ?? []).map((item: any) => ({
          ...item,
          unit_price: Number(item.unit_price),
          line_total: Number(item.line_total),
          custom_design: Array.isArray(item.custom_designs)
            ? item.custom_designs[0] ?? null
            : item.custom_designs ?? null,
        })),
      }));
      setOrders(mapped);
    }
  }, []);

  useEffect(() => {
    refreshCatalog();

    const supabase = getSupabaseClient();
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshCatalog();
      }
    };
    document.addEventListener('visibilitychange', onFocus);

    if (!supabase) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === LOCAL_KEYS.PRODUCTS) {
          const next = readLocal(LOCAL_KEYS.PRODUCTS, SEED_PRODUCTS);
          setStorefrontProducts(next);
          setAdminProductList(next);
        }
      };
      window.addEventListener('storage', onStorage);
      return () => {
        document.removeEventListener('visibilitychange', onFocus);
        window.removeEventListener('storage', onStorage);
      };
    }

    const channel = supabase
      .channel('df-live-catalog')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        refreshCatalog();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_images' }, () => {
        refreshCatalog();
      })
      .subscribe();

    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      supabase.removeChannel(channel);
    };
  }, [refreshCatalog]);

  const saveProduct = async (product: Product) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        product.id
      );

    if (supabase) {
      const payload = {
        id: isUuid ? product.id : undefined,
        category_id: product.category_id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        price: product.price,
        base_price: product.base_price ?? product.price,
        size_prices: product.size_prices ?? {},
        fit_pricing: product.fit_pricing ?? null,
        compare_at_price: product.compare_at_price ?? null,
        weight_grams: product.weight_grams,
        delivery_estimate: product.delivery_estimate || null,
        fit: product.fit,
        is_studio_only: Boolean(product.is_studio_only),
        is_customizable: product.is_customizable,
        is_featured: product.is_featured,
        is_trending: product.is_trending,
        is_new_arrival: product.is_new_arrival,
        stock_quantity: product.stock_quantity,
        available_colors: product.available_colors,
        available_sizes: product.available_sizes,
        size_stock: product.size_stock ?? {},
        card_bg: product.card_bg ?? null,
        print_style: product.print_style ?? null,
        is_active: product.is_active ?? true,
      };
      let savedRow: any = null;
      const { data, error } = await supabase.from('products').upsert(payload).select().single();
      if (error) {
        const msg = String(error.message || '');
        const isSchemaMismatch =
          error.code === 'PGRST204' ||
          error.code === '42703' ||
          msg.includes('column') ||
          msg.includes('schema cache');

        if (!isSchemaMismatch) {
          throw error;
        }

        // If 003/005 columns aren't migrated yet for a 3D Studio item, persist cleanly to Supabase Storage + local fallback
        if (product.is_studio_only) {
          const fallbackItem: Product = {
            ...product,
            is_studio_only: true,
            is_active: product.is_active ?? true,
            created_at: product.created_at || new Date().toISOString(),
          };
          const currentCloud = (await fetchCloudStudioProducts(supabase)) ?? localStudioFallback;
          const exists = currentCloud.some((p) => p.id === fallbackItem.id);
          const nextStudio = exists
            ? currentCloud.map((p) => (p.id === fallbackItem.id ? fallbackItem : p))
            : [fallbackItem, ...currentCloud];
          setLocalStudioFallback(nextStudio);
          await saveCloudStudioProducts(supabase, nextStudio);
          return;
        }

        // Pre-005 Normal Product fallback: upsert 001 columns (coerce acid_wash fit -> oversized for Postgres 001 check) and persist full fit_pricing/primary_fit to Supabase Storage
        const basePayload = {
          id: isUuid ? product.id : undefined,
          category_id: product.category_id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          price: product.price,
          compare_at_price: product.compare_at_price ?? null,
          weight_grams: product.weight_grams,
          fit: product.fit === 'acid_wash' ? 'oversized' : product.fit,
          is_customizable: product.is_customizable,
          is_featured: product.is_featured,
          is_trending: product.is_trending,
          is_new_arrival: product.is_new_arrival,
          stock_quantity: product.stock_quantity,
          available_colors: product.available_colors,
          available_sizes: product.available_sizes,
          size_stock: product.size_stock ?? {},
          card_bg: product.card_bg ?? null,
          print_style: product.print_style ?? null,
          is_active: product.is_active ?? true,
        };
        const { data: baseData, error: baseErr } = await supabase
          .from('products')
          .upsert(basePayload)
          .select()
          .single();
        if (baseErr) throw baseErr;
        savedRow = baseData;
        if (savedRow?.id) {
          await saveCloudProductFitEntry(supabase, savedRow.id, {
            fit_pricing: product.fit_pricing,
            size_prices: product.size_prices,
            delivery_estimate: product.delivery_estimate || undefined,
            primary_fit: product.fit,
          });
        }
      } else {
        savedRow = data;
      }

      if (savedRow) {
        const { error: delImgErr } = await supabase
          .from('product_images')
          .delete()
          .eq('product_id', savedRow.id);
        if (delImgErr) throw delImgErr;

        if (product.images.length > 0) {
          const { error: insImgErr } = await supabase.from('product_images').insert(
            product.images.map((img, idx) => ({
              product_id: savedRow.id,
              storage_path: img.storage_path || '',
              url: img.url,
              alt_text: img.alt_text || product.name,
              is_primary: idx === 0,
              display_order: idx + 1,
            }))
          );
          if (insImgErr) throw insImgErr;
        }
      }
      await Promise.all([refreshCatalog(), refreshAdminProducts()]);
      return;
    }

    const withTimestamp: Product = {
      ...product,
      is_active: product.is_active ?? true,
      created_at: product.created_at || new Date().toISOString(),
    };

    const updater = (prev: Product[]) => {
      const exists = prev.some((p) => p.id === withTimestamp.id);
      const next = exists
        ? prev.map((p) => (p.id === withTimestamp.id ? withTimestamp : p))
        : [withTimestamp, ...prev];
      writeLocal(LOCAL_KEYS.PRODUCTS, next);
      return next;
    };

    setStorefrontProducts(updater);
    setAdminProductList(updater);
  };

  const toggleProductPublish = async (productId: string, isActive: boolean) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        productId
      );
    if (supabase && isUuid) {
      const { error } = await supabase
        .from('products')
        .update({ is_active: isActive })
        .eq('id', productId);
      if (error) throw error;
      await Promise.all([refreshCatalog(), refreshAdminProducts()]);
      return;
    }

    if (localStudioFallback.some((p) => p.id === productId)) {
      const next = localStudioFallback.map((p) =>
        p.id === productId ? { ...p, is_active: isActive } : p
      );
      setLocalStudioFallback(next);
      if (supabase) {
        await saveCloudStudioProducts(supabase, next);
      } else {
        writeLocal(LOCAL_KEYS.STUDIO_FALLBACK, next);
      }
      return;
    }

    const updater = (prev: Product[]) => {
      const next = prev.map((p) =>
        p.id === productId ? { ...p, is_active: isActive } : p
      );
      writeLocal(LOCAL_KEYS.PRODUCTS, next);
      return next;
    };
    setStorefrontProducts(updater);
    setAdminProductList(updater);
  };

  const deleteProduct = async (productId: string) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        productId
      );
    if (supabase && isUuid) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) throw error;
      await Promise.all([refreshCatalog(), refreshAdminProducts()]);
      return;
    }

    if (localStudioFallback.some((p) => p.id === productId)) {
      const next = localStudioFallback.filter((p) => p.id !== productId);
      setLocalStudioFallback(next);
      if (supabase) {
        await saveCloudStudioProducts(supabase, next);
      } else {
        writeLocal(LOCAL_KEYS.STUDIO_FALLBACK, next);
      }
      return;
    }

    const updater = (prev: Product[]) => {
      const next = prev.filter((p) => p.id !== productId);
      writeLocal(LOCAL_KEYS.PRODUCTS, next);
      return next;
    };
    setStorefrontProducts(updater);
    setAdminProductList(updater);
  };

  const saveCategory = async (category: Category) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        category.id
      );

    if (supabase) {
      const payload = {
        name: category.name.trim(),
        slug: category.slug.trim(),
        description: category.description?.trim() || '',
        display_order: Number(category.display_order || 1),
        image_url: category.image_url ?? null,
      };
      const { error } = isUuid
        ? await supabase.from('categories').update(payload).eq('id', category.id)
        : await supabase.from('categories').insert(payload);
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setCategories((prev) => {
      const exists = prev.some((c) => c.id === category.id);
      const savedId =
        category.id && !category.id.startsWith('new-')
          ? category.id
          : `cat-${Date.now()}`;
      const nextCat = { ...category, id: savedId };
      const next = (
        exists ? prev.map((c) => (c.id === category.id ? nextCat : c)) : [...prev, nextCat]
      ).sort((a, b) => a.display_order - b.display_order);
      writeLocal(LOCAL_KEYS.CATEGORIES, next);
      return next;
    });
  };

  const deleteCategory = async (categoryId: string) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        categoryId
      );
    if (supabase && isUuid) {
      const { error } = await supabase.from('categories').delete().eq('id', categoryId);
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setCategories((prev) => {
      const next = prev.filter((c) => c.id !== categoryId);
      writeLocal(LOCAL_KEYS.CATEGORIES, next);
      return next;
    });
  };

  const saveShippingRule = async (rule: ShippingRule) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        rule.id
      );

    if (supabase && (!rule.id.startsWith('ship-') || isUuid)) {
      const { error } = await supabase.from('shipping_rules').upsert({
        id: rule.id.startsWith('new-') || rule.id.startsWith('ship-') ? undefined : rule.id,
        name: rule.name,
        region_type: rule.region_type ?? 'state',
        state_name: rule.state_name ?? null,
        city_name: rule.city_name ?? null,
        min_weight_grams: rule.min_weight_grams,
        max_weight_grams: rule.max_weight_grams,
        base_charge: rule.base_charge,
        extra_weight_step_grams: rule.extra_weight_step_grams,
        extra_charge_per_step: rule.extra_charge_per_step,
        is_active: rule.is_active,
        sort_order: rule.sort_order,
      });
      if (!error) {
        await refreshCatalog();
        return;
      }
      const msg = String(error.message || '');
      const isSchemaMismatch =
        error.code === 'PGRST204' ||
        error.code === '42703' ||
        msg.includes('column') ||
        msg.includes('schema cache');
      if (!isSchemaMismatch) throw error;
    }

    const exists = shippingRules.some((r) => r.id === rule.id);
    const savedId = rule.id.startsWith('new-') ? `ship-${Date.now()}` : rule.id;
    const nextRule = { ...rule, id: savedId };
    const next = (
      exists
        ? shippingRules.map((r) => (r.id === rule.id ? nextRule : r))
        : [...shippingRules, nextRule]
    ).sort((a, b) => a.min_weight_grams - b.min_weight_grams);
    setShippingRules(next);
    if (supabase) {
      await saveCloudShippingRules(supabase, next);
    } else {
      writeLocal(LOCAL_KEYS.SHIPPING, next);
    }
  };

  const deleteShippingRule = async (ruleId: string) => {
    const supabase = getSupabaseClient();
    if (supabase && !ruleId.startsWith('ship-')) {
      const { error } = await supabase.from('shipping_rules').delete().eq('id', ruleId);
      if (!error) {
        await refreshCatalog();
        return;
      }
    }

    const next = shippingRules.filter((r) => r.id !== ruleId);
    setShippingRules(next);
    if (supabase) {
      await saveCloudShippingRules(supabase, next);
    } else {
      writeLocal(LOCAL_KEYS.SHIPPING, next);
    }
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from('orders')
        .update({ order_status: status })
        .eq('id', orderId);
      if (error) throw error;
      await refreshOrders();
      return;
    }

    setOrders((prev) => {
      const next = prev.map((o) => (o.id === orderId ? { ...o, order_status: status } : o));
      writeLocal(LOCAL_KEYS.ORDERS, next);
      return next;
    });
  };

  const deleteOrder = async (orderId: string) => {
    const supabase = getSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        orderId
      );
    if (supabase && isUuid) {
      const { error } = await supabase.from('orders').delete().eq('id', orderId);
      if (error) throw error;
      await Promise.all([refreshOrders(), refreshCatalog()]);
      return;
    }

    setOrders((prev) => {
      const next = prev.filter((o) => o.id !== orderId);
      writeLocal(LOCAL_KEYS.ORDERS, next);
      return next;
    });
  };

  const updateOrderPriceApproval = async (
    orderId: string,
    payload: {
      priceConfirmationRequired: boolean;
      approvedFinalPrice?: number | null;
      adminPriceNotes?: string;
      orderStatus?: OrderStatus;
    }
  ) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const updatePatch: Record<string, unknown> = {
        price_confirmation_required: payload.priceConfirmationRequired,
        approved_final_price: payload.approvedFinalPrice ?? null,
        admin_price_notes: payload.adminPriceNotes ?? null,
      };
      if (payload.orderStatus) {
        updatePatch.order_status = payload.orderStatus;
      }
      if (
        payload.approvedFinalPrice !== undefined &&
        payload.approvedFinalPrice !== null &&
        payload.orderStatus === 'price_approved'
      ) {
        updatePatch.grand_total = payload.approvedFinalPrice;
      }
      const { error } = await supabase.from('orders').update(updatePatch).eq('id', orderId);
      if (error) throw error;
      await refreshOrders();
      return;
    }

    setOrders((prev) => {
      const next = prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              price_confirmation_required: payload.priceConfirmationRequired,
              approved_final_price: payload.approvedFinalPrice ?? null,
              admin_price_notes: payload.adminPriceNotes ?? null,
              order_status: payload.orderStatus ?? o.order_status,
              grand_total:
                payload.approvedFinalPrice != null && payload.orderStatus === 'price_approved'
                  ? payload.approvedFinalPrice
                  : o.grand_total,
            }
          : o
      );
      writeLocal(LOCAL_KEYS.ORDERS, next);
      return next;
    });
  };

  const recordLocalOrder = (order: OrderRecord) => {
    setOrders((prev) => {
      const exists = prev.some(
        (o) =>
          o.id === order.id ||
          (order.idempotency_key && o.idempotency_key === order.idempotency_key)
      );
      const next = exists
        ? prev.map((o) => (o.id === order.id ? order : o))
        : [order, ...prev];
      writeLocal(LOCAL_KEYS.ORDERS, next);
      setRecentPaidPurchases(
        next
          .filter((o) => o.payment_status === 'paid' && Boolean(o.city?.trim()))
          .slice(0, 10)
          .map((o) => ({
            city: o.city.trim(),
            item_name: o.items?.[0]?.product_name || 'T-shirt',
            created_at: o.created_at,
          }))
      );
      return next;
    });
  };

  const uploadSiteAsset = async (file: File, folder: string): Promise<string> => {
    const supabase = getSupabaseClient();
    const safeExt = file.name.split('.').pop()?.toLowerCase() || 'png';
    const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;

    if (supabase) {
      const { error: uploadErr } = await supabase.storage
        .from('product-images')
        .upload(filePath, file);
      if (uploadErr) {
        throw new Error(uploadErr.message || 'Failed to upload asset to Supabase Storage.');
      }
      const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
      if (data?.publicUrl) return data.publicUrl;
      throw new Error('Could not resolve public URL for uploaded asset.');
    }

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  };

  const updateSiteSettings = async (settings: SiteSettings) => {
    const extPayload = {
      default_delivery_estimate: settings.default_delivery_estimate,
      whatsapp_number: settings.whatsapp_number,
      whatsapp_message: settings.whatsapp_message,
      size_chart_regular_url: settings.size_chart_regular_url,
      size_chart_oversized_url: settings.size_chart_oversized_url,
      trust_bar_enabled: settings.trust_bar_enabled,
      trust_labels: settings.trust_labels,
      brand_experience: settings.brand_experience,
      seasonal_offers: settings.seasonal_offers,
      recent_purchase_enabled: settings.recent_purchase_enabled,
      recent_purchase_interval_seconds: settings.recent_purchase_interval_seconds,
    };

    setSiteSettings(settings);
    writeLocal(LOCAL_KEYS.SETTINGS, settings);
    writeLocal(LOCAL_KEYS.SETTINGS_EXTENDED, extPayload);

    const supabase = getSupabaseClient();
    if (supabase && settings.id) {
      const { error } = await supabase
        .from('site_settings')
        .update(settings)
        .eq('id', settings.id);
      if (error) {
        const msg = String(error.message || '');
        const isSchemaMismatch =
          error.code === 'PGRST204' || msg.includes('column') || msg.includes('schema cache');

        if (!isSchemaMismatch) {
          throw new Error(error.message || 'Unable to save site settings.');
        }

        // Persist extended storefront settings (offers, size charts, experience, trust bar) to public Supabase Storage so ALL users see them immediately
        try {
          await saveCloudJson(supabase, 'ext-', extPayload);
        } catch {
          // storage fallback best-effort
        }

        // Retry with 003 columns, then strictly 001 columns so pre-migration schemas never crash
        const patch003 = {
          brand_name: settings.brand_name,
          support_email: settings.support_email,
          support_phone: settings.support_phone,
          customization_surcharge: settings.customization_surcharge,
          free_shipping_threshold: settings.free_shipping_threshold,
          currency_symbol: settings.currency_symbol,
          announcement_text: settings.announcement_text,
          default_delivery_estimate: settings.default_delivery_estimate,
          whatsapp_number: settings.whatsapp_number,
          whatsapp_message: settings.whatsapp_message,
          customizer_colors: settings.customizer_colors,
        };
        const { error: err003 } = await supabase
          .from('site_settings')
          .update(patch003)
          .eq('id', settings.id);

        if (err003) {
          const patch001 = {
            brand_name: settings.brand_name,
            support_email: settings.support_email,
            support_phone: settings.support_phone,
            customization_surcharge: settings.customization_surcharge,
            free_shipping_threshold: settings.free_shipping_threshold,
            currency_symbol: settings.currency_symbol,
            announcement_text: settings.announcement_text,
            customizer_colors: settings.customizer_colors,
          };
          const { error: err001 } = await supabase
            .from('site_settings')
            .update(patch001)
            .eq('id', settings.id);
          if (err001) {
            throw new Error(err001.message || 'Unable to save site settings.');
          }
        }
      }
      await refreshCatalog();
    }
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        adminProducts,
        studioProducts,
        adminStudioProducts,
        categories,
        shippingRules,
        siteSettings,
        orders,
        recentPaidPurchases,
        loading,
        catalogError,
        usingLiveBackend: isSupabaseConfigured,
        refreshCatalog,
        refreshAdminProducts,
        refreshOrders,
        uploadSiteAsset,
        saveProduct,
        toggleProductPublish,
        deleteProduct,
        saveCategory,
        deleteCategory,
        saveShippingRule,
        deleteShippingRule,
        updateOrderStatus,
        deleteOrder,
        updateOrderPriceApproval,
        recordLocalOrder,
        updateSiteSettings,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
