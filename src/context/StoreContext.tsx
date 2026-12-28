import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Category,
  OrderRecord,
  OrderStatus,
  Product,
  ShippingRule,
  SiteSettings,
} from '../types';
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_SHIPPING_RULES,
  SEED_SITE_SETTINGS,
} from '../data/seedCatalog';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

interface StoreContextValue {
  products: Product[];
  categories: Category[];
  shippingRules: ShippingRule[];
  siteSettings: SiteSettings;
  orders: OrderRecord[];
  loading: boolean;
  usingLiveBackend: boolean;
  refreshCatalog: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  saveProduct: (product: Product) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  saveCategory: (category: Category) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  saveShippingRule: (rule: ShippingRule) => Promise<void>;
  deleteShippingRule: (ruleId: string) => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  recordLocalOrder: (order: OrderRecord) => void;
  updateSiteSettings: (settings: SiteSettings) => Promise<void>;
}

const LOCAL_KEYS = {
  PRODUCTS: 'df_products_v3',
  CATEGORIES: 'df_categories_v3',
  SHIPPING: 'df_shipping_rules_v1',
  ORDERS: 'df_orders_v1',
  SETTINGS: 'df_site_settings_v1',
};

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

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(() =>
    readLocal(LOCAL_KEYS.PRODUCTS, SEED_PRODUCTS)
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    readLocal(LOCAL_KEYS.CATEGORIES, SEED_CATEGORIES)
  );
  const [shippingRules, setShippingRules] = useState<ShippingRule[]>(() =>
    readLocal(LOCAL_KEYS.SHIPPING, SEED_SHIPPING_RULES)
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    readLocal(LOCAL_KEYS.SETTINGS, SEED_SITE_SETTINGS)
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readLocal(LOCAL_KEYS.ORDERS, [])
  );
  const [loading, setLoading] = useState(false);

  const refreshCatalog = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setLoading(true);
    try {
      const [catRes, prodRes, shipRes, settingsRes] = await Promise.all([
        supabase.from('categories').select('*').order('display_order', { ascending: true }),
        supabase
          .from('products')
          .select('*, categories(name, slug), product_images(*), product_variants(*)')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        supabase.from('shipping_rules').select('*').order('sort_order', { ascending: true }),
        supabase.from('site_settings').select('*').limit(1).maybeSingle(),
      ]);

      if (catRes.data && catRes.data.length > 0) {
        setCategories(catRes.data);
      }

      if (prodRes.data && prodRes.data.length > 0) {
        const mapped: Product[] = prodRes.data.map((row: any) => ({
          id: row.id,
          category_id: row.category_id,
          category_name: row.categories?.name ?? 'T-Shirts',
          category_slug: row.categories?.slug ?? 'oversized-t-shirts',
          name: row.name,
          slug: row.slug,
          description: row.description,
          price: Number(row.price),
          compare_at_price: row.compare_at_price ? Number(row.compare_at_price) : undefined,
          weight_grams: Number(row.weight_grams),
          fit: row.fit,
          is_customizable: Boolean(row.is_customizable),
          is_featured: Boolean(row.is_featured),
          is_trending: Boolean(row.is_trending),
          is_new_arrival: Boolean(row.is_new_arrival),
          stock_quantity: Number(row.stock_quantity),
          available_colors: Array.isArray(row.available_colors) ? row.available_colors : [],
          available_sizes: Array.isArray(row.available_sizes) ? row.available_sizes : ['S', 'M', 'L', 'XL'],
          size_stock: row.size_stock ?? undefined,
          card_bg: row.card_bg ?? undefined,
          print_style: row.print_style ?? undefined,
          images: (row.product_images ?? []).sort(
            (a: any, b: any) => a.display_order - b.display_order
          ),
          variants: row.product_variants ?? [],
          created_at: row.created_at,
        }));
        setProducts(mapped);
      }

      if (shipRes.data && shipRes.data.length > 0) {
        setShippingRules(
          shipRes.data.map((r: any) => ({
            ...r,
            base_charge: Number(r.base_charge),
            extra_charge_per_step: r.extra_charge_per_step ? Number(r.extra_charge_per_step) : null,
          }))
        );
      }

      if (settingsRes.data) {
        setSiteSettings({
          ...SEED_SITE_SETTINGS,
          ...settingsRes.data,
          customization_surcharge: Number(settingsRes.data.customization_surcharge ?? 250),
          customizer_colors: Array.isArray(settingsRes.data.customizer_colors)
            ? settingsRes.data.customizer_colors
            : SEED_SITE_SETTINGS.customizer_colors,
        });
      }
    } finally {
      setLoading(false);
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
  }, [refreshCatalog]);

  const saveProduct = async (product: Product) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const payload = {
        id: product.id.startsWith('prod-') ? undefined : product.id,
        category_id: product.category_id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        price: product.price,
        compare_at_price: product.compare_at_price ?? null,
        weight_grams: product.weight_grams,
        fit: product.fit,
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
        is_active: true,
      };
      const { data, error } = await supabase.from('products').upsert(payload).select().single();
      if (error) throw error;

      if (data && product.images.length > 0) {
        await supabase.from('product_images').delete().eq('product_id', data.id);
        await supabase.from('product_images').insert(
          product.images.map((img, idx) => ({
            product_id: data.id,
            storage_path: img.storage_path,
            url: img.url,
            alt_text: img.alt_text || product.name,
            is_primary: idx === 0,
            display_order: idx,
          }))
        );
      }
      await refreshCatalog();
      return;
    }

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      const next = exists
        ? prev.map((p) => (p.id === product.id ? product : p))
        : [product, ...prev];
      writeLocal(LOCAL_KEYS.PRODUCTS, next);
      return next;
    });
  };

  const deleteProduct = async (productId: string) => {
    const supabase = getSupabaseClient();
    if (supabase && !productId.startsWith('prod-')) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setProducts((prev) => {
      const next = prev.filter((p) => p.id !== productId);
      writeLocal(LOCAL_KEYS.PRODUCTS, next);
      return next;
    });
  };

  const saveCategory = async (category: Category) => {
    const supabase = getSupabaseClient();
    if (supabase && !category.id.startsWith('cat-')) {
      const { error } = await supabase.from('categories').upsert({
        id: category.id.startsWith('new-') ? undefined : category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        display_order: category.display_order,
        image_url: category.image_url ?? null,
      });
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setCategories((prev) => {
      const exists = prev.some((c) => c.id === category.id);
      const next = (
        exists ? prev.map((c) => (c.id === category.id ? category : c)) : [...prev, category]
      ).sort((a, b) => a.display_order - b.display_order);
      writeLocal(LOCAL_KEYS.CATEGORIES, next);
      return next;
    });
  };

  const deleteCategory = async (categoryId: string) => {
    const supabase = getSupabaseClient();
    if (supabase && !categoryId.startsWith('cat-')) {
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
    if (supabase && !rule.id.startsWith('ship-')) {
      const { error } = await supabase.from('shipping_rules').upsert({
        id: rule.id.startsWith('new-') ? undefined : rule.id,
        name: rule.name,
        min_weight_grams: rule.min_weight_grams,
        max_weight_grams: rule.max_weight_grams,
        base_charge: rule.base_charge,
        extra_weight_step_grams: rule.extra_weight_step_grams,
        extra_charge_per_step: rule.extra_charge_per_step,
        is_active: rule.is_active,
        sort_order: rule.sort_order,
      });
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setShippingRules((prev) => {
      const exists = prev.some((r) => r.id === rule.id);
      const next = (
        exists ? prev.map((r) => (r.id === rule.id ? rule : r)) : [...prev, rule]
      ).sort((a, b) => a.min_weight_grams - b.min_weight_grams);
      writeLocal(LOCAL_KEYS.SHIPPING, next);
      return next;
    });
  };

  const deleteShippingRule = async (ruleId: string) => {
    const supabase = getSupabaseClient();
    if (supabase && !ruleId.startsWith('ship-')) {
      const { error } = await supabase.from('shipping_rules').delete().eq('id', ruleId);
      if (error) throw error;
      await refreshCatalog();
      return;
    }

    setShippingRules((prev) => {
      const next = prev.filter((r) => r.id !== ruleId);
      writeLocal(LOCAL_KEYS.SHIPPING, next);
      return next;
    });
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
      return next;
    });
  };

  const updateSiteSettings = async (settings: SiteSettings) => {
    const supabase = getSupabaseClient();
    if (supabase && settings.id) {
      const { error } = await supabase
        .from('site_settings')
        .update(settings)
        .eq('id', settings.id);
      if (error) throw error;
      await refreshCatalog();
      return;
    }
    setSiteSettings(settings);
    writeLocal(LOCAL_KEYS.SETTINGS, settings);
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        shippingRules,
        siteSettings,
        orders,
        loading,
        usingLiveBackend: isSupabaseConfigured,
        refreshCatalog,
        refreshOrders,
        saveProduct,
        deleteProduct,
        saveCategory,
        deleteCategory,
        saveShippingRule,
        deleteShippingRule,
        updateOrderStatus,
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
