import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Palette,
  Truck,
  LogOut,
  Plus,
  Trash2,
  Download,
  Edit3,
  Check,
  Scale,
  FolderTree,
  Sliders,
  MapPin,
  Star,
  ImagePlus,
  X,
  FileSpreadsheet,
  MessageCircle,
  Clock,
  Copy,
  Box,
  Sparkles,
  Megaphone,
} from 'lucide-react';
import { StorefrontSettingsPanel } from '../../components/admin/StorefrontSettingsPanel';
import { OrderSalesAnalyticsBar } from '../../components/admin/OrderSalesAnalyticsBar';
import {
  filterOrdersByDate,
  getDefaultDateKeys,
  OrderDateFilterState,
} from '../../lib/orderAnalytics';
import { useStore } from '../../context/StoreContext';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import {
  buildWhatsAppUrl,
  calculateShippingByWeight,
  INDIAN_STATES,
  resolveProductFitPricing,
} from '../../lib/shipping';
import { STANDARD_COLORS } from '../../data/seedCatalog';
import {
  Category,
  ColorOption,
  GarmentFit,
  OrderRecord,
  OrderStatus,
  Product,
  ProductFitPricing,
  ProductImage,
  ShippingRegionType,
  ShippingRule,
} from '../../types';
import { ADMIN_SESSION_KEY } from './AdminLoginPage';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'studio3d'
  | 'orders3d'
  | 'storefront'
  | 'customizer'
  | 'shipping';

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const STUDIO_COLOR_PRESETS: ColorOption[] = [
  { name: 'Black', hex: '#18181B' },
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Warm Cream', hex: '#F4EFE4' },
  { name: 'Red', hex: '#DC2626' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Lavender', hex: '#A78BFA' },
];

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const {
    adminProducts,
    adminStudioProducts,
    categories,
    orders,
    shippingRules,
    siteSettings,
    refreshAdminProducts,
    refreshOrders,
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
    updateSiteSettings,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [authorized, setAuthorized] = useState(false);

  // Product Form State (with Colors, Per-Size Stock, Multiple Gallery Images)
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [productImageUploading, setProductImageUploading] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#E85D3F');
  const [galleryUrlInput, setGalleryUrlInput] = useState('');

  // Category Form State
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Order Date Filter States (Today / Yesterday / By Day / By Month)
  const [normalOrderFilter, setNormalOrderFilter] = useState<OrderDateFilterState>(() => {
    const { todayKey, monthKey } = getDefaultDateKeys();
    return { mode: 'all', dayValue: todayKey, monthValue: monthKey };
  });
  const [studioOrderFilter, setStudioOrderFilter] = useState<OrderDateFilterState>(() => {
    const { todayKey, monthKey } = getDefaultDateKeys();
    return { mode: 'all', dayValue: todayKey, monthValue: monthKey };
  });

  // Customizer Colors & Settings State
  const [customizerColorName, setCustomizerColorName] = useState('');
  const [customizerColorHex, setCustomizerColorHex] = useState('#18181B');
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  // Shipping Form State
  const [editingRule, setEditingRule] = useState<Partial<ShippingRule> | null>(null);
  const [testWeightGrams, setTestWeightGrams] = useState<number>(750);
  const [testState, setTestState] = useState<string>('Tamil Nadu');
  const [testCity, setTestCity] = useState<string>('Chennai');
  const [orderPriceDrafts, setOrderPriceDrafts] = useState<
    Record<string, { finalPrice: string; notes: string }>
  >({});

  // Dedicated 3D Studio Product Form State (strictly is_studio_only: true)
  const [editingStudioDesign, setEditingStudioDesign] = useState<Partial<Product> | null>(null);
  const [studioThumbUploading, setStudioThumbUploading] = useState(false);
  const [studioNewColorName, setStudioNewColorName] = useState('');
  const [studioNewColorHex, setStudioNewColorHex] = useState('#18181B');

  useEffect(() => {
    async function checkAuth() {
      const supabase = getSupabaseClient();
      if (supabase && isSupabaseConfigured) {
        const { data } = await supabase.auth.getUser();
        if (!data.user) {
          navigate('/admin/login');
          return;
        }
        const { data: adminRow } = await supabase
          .from('admin_users')
          .select('id')
          .eq('id', data.user.id)
          .eq('is_active', true)
          .maybeSingle();

        if (!adminRow) {
          navigate('/admin/login');
          return;
        }
        setAuthorized(true);
        refreshAdminProducts();
        refreshOrders();
        return;
      }

      const localSess = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!localSess) {
        navigate('/admin/login');
        return;
      }
      setAuthorized(true);
      refreshAdminProducts();
      refreshOrders();
    }
    checkAuth();
  }, [navigate, refreshAdminProducts, refreshOrders]);

  const handleLogout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    navigate('/admin/login');
  };

  const studioProductIdSet = useMemo(
    () => new Set(adminStudioProducts.map((p) => p.id)),
    [adminStudioProducts]
  );

  const is3DOrder = useMemo(
    () => (ord: OrderRecord) =>
      ord.items.some((i) => i.is_customized || studioProductIdSet.has(i.product_id)),
    [studioProductIdSet]
  );

  const normalOrders = useMemo(
    () => orders.filter((o) => !is3DOrder(o)),
    [orders, is3DOrder]
  );

  const studio3dOrders = useMemo(
    () => orders.filter((o) => is3DOrder(o)),
    [orders, is3DOrder]
  );

  const filteredNormalOrders = useMemo(
    () => filterOrdersByDate(normalOrders, normalOrderFilter),
    [normalOrders, normalOrderFilter]
  );

  const filteredStudio3dOrders = useMemo(
    () => filterOrdersByDate(studio3dOrders, studioOrderFilter),
    [studio3dOrders, studioOrderFilter]
  );

  // KPI Metrics
  const stats = useMemo(() => {
    const totalRevenue = orders
      .filter((o) => o.payment_status === 'paid')
      .reduce((sum, o) => sum + o.grand_total, 0);
    const pendingOrders = orders.filter((o) => o.order_status === 'pending').length;
    const customOrders = studio3dOrders.length;

    return {
      totalOrders: orders.length,
      totalRevenue,
      totalProducts: adminProducts.length,
      totalStudioDesigns: adminStudioProducts.length,
      pendingOrders,
      customOrders,
    };
  }, [orders, adminProducts, adminStudioProducts, studio3dOrders]);

  // Dedicated 3D Studio Management Handlers
  const openNewStudioDesignForm = () => {
    setEditingStudioDesign({
      name: '',
      description: '',
      fit: 'oversized',
      weight_grams: 250,
      price: 499,
      base_price: 499,
      stock_quantity: 200,
      is_studio_only: true,
      is_customizable: true,
      is_active: true,
      available_colors: [
        { name: 'Black', hex: '#18181B' },
        { name: 'White', hex: '#FFFFFF' },
        { name: 'Warm Cream', hex: '#F4EFE4' },
      ],
      available_sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      size_stock: { S: 40, M: 40, L: 40, XL: 40, XXL: 40 },
      size_prices: { S: 499, M: 499, L: 549, XL: 599, XXL: 649 },
      fit_pricing: {
        regular: {
          enabled: true,
          price: 499,
          size_prices: { S: 449, M: 449, L: 499, XL: 549, XXL: 599 },
        },
        oversized: {
          enabled: true,
          price: 549,
          size_prices: { S: 499, M: 499, L: 549, XL: 599, XXL: 649 },
        },
        acid_wash: {
          enabled: false,
          price: 649,
          size_prices: {},
        },
      },
      images: [],
    });
  };

  const openEditStudioDesignForm = (p: Product) => {
    const sizePrices: Record<string, number> = { ...(p.size_prices ?? {}) };
    for (const sz of p.available_sizes) {
      if (sizePrices[sz] === undefined) {
        sizePrices[sz] = p.price;
      }
    }
    setEditingStudioDesign({
      ...p,
      is_studio_only: true,
      size_prices: sizePrices,
      size_stock: { ...(p.size_stock ?? {}) },
      fit_pricing: resolveProductFitPricing(p),
    });
  };

  const updateStudioFitOption = (
    fitKey: GarmentFit,
    patch: Partial<ProductFitPricing['regular']>
  ) => {
    if (!editingStudioDesign) return;
    const baseFallback = Number(editingStudioDesign.price ?? 549);
    const currentFp: ProductFitPricing = editingStudioDesign.fit_pricing ?? {
      regular: { enabled: true, price: baseFallback, size_prices: {} },
      oversized: { enabled: true, price: baseFallback, size_prices: {} },
      acid_wash: { enabled: false, price: baseFallback + 100, size_prices: {} },
    };
    const existingOpt = currentFp[fitKey] ?? {
      enabled: false,
      price: baseFallback,
      size_prices: {},
    };
    setEditingStudioDesign({
      ...editingStudioDesign,
      fit_pricing: {
        ...currentFp,
        [fitKey]: {
          ...existingOpt,
          ...patch,
        },
      },
    });
  };

  const updateStudioFitSizePrice = (fitKey: GarmentFit, sz: string, val: string) => {
    if (!editingStudioDesign) return;
    const baseFallback = Number(editingStudioDesign.price ?? 549);
    const currentFp: ProductFitPricing = editingStudioDesign.fit_pricing ?? {
      regular: { enabled: true, price: baseFallback, size_prices: {} },
      oversized: { enabled: true, price: baseFallback, size_prices: {} },
      acid_wash: { enabled: false, price: baseFallback + 100, size_prices: {} },
    };
    const existingOpt = currentFp[fitKey] ?? {
      enabled: false,
      price: baseFallback,
      size_prices: {},
    };
    const nextFitSizes = { ...(existingOpt.size_prices ?? {}) };
    if (val === '') {
      delete nextFitSizes[sz];
    } else {
      nextFitSizes[sz] = Math.max(1, Number(val));
    }
    updateStudioFitOption(fitKey, { size_prices: nextFitSizes });
  };

  const toggleStudioColor = (c: ColorOption) => {
    if (!editingStudioDesign) return;
    const cur = editingStudioDesign.available_colors ?? [];
    const exists = cur.some((x) => x.name.toLowerCase() === c.name.toLowerCase());
    setEditingStudioDesign({
      ...editingStudioDesign,
      available_colors: exists
        ? cur.filter((x) => x.name.toLowerCase() !== c.name.toLowerCase())
        : [...cur, c],
    });
  };

  const addCustomStudioColor = () => {
    if (!editingStudioDesign || !studioNewColorName.trim()) return;
    const cur = editingStudioDesign.available_colors ?? [];
    if (cur.some((x) => x.name.toLowerCase() === studioNewColorName.trim().toLowerCase())) return;
    setEditingStudioDesign({
      ...editingStudioDesign,
      available_colors: [...cur, { name: studioNewColorName.trim(), hex: studioNewColorHex }],
    });
    setStudioNewColorName('');
  };

  const updateStudioColorHex = (name: string, hex: string) => {
    if (!editingStudioDesign) return;
    setEditingStudioDesign({
      ...editingStudioDesign,
      available_colors: (editingStudioDesign.available_colors ?? []).map((c) =>
        c.name === name ? { ...c, hex } : c
      ),
    });
  };

  const toggleStudioSize = (sz: string) => {
    if (!editingStudioDesign) return;
    const curSizes = editingStudioDesign.available_sizes ?? [];
    const curPrices = { ...(editingStudioDesign.size_prices ?? {}) };
    const curStock = { ...(editingStudioDesign.size_stock ?? {}) };
    let nextSizes: string[];

    if (curSizes.includes(sz)) {
      nextSizes = curSizes.filter((s) => s !== sz);
      delete curPrices[sz];
      delete curStock[sz];
    } else {
      nextSizes = ALL_SIZES.filter((s) => s === sz || curSizes.includes(s));
      curPrices[sz] = curPrices[sz] ?? Number(editingStudioDesign.price ?? 499);
      curStock[sz] = curStock[sz] ?? 40;
    }
    const totalStock = Object.values(curStock).reduce((a, b) => a + Number(b || 0), 0);
    setEditingStudioDesign({
      ...editingStudioDesign,
      available_sizes: nextSizes,
      size_prices: curPrices,
      size_stock: curStock,
      stock_quantity: Math.max(totalStock, editingStudioDesign.stock_quantity ?? 100),
    });
  };

  const handleStudioThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingStudioDesign) return;
    e.target.value = '';
    setStudioThumbUploading(true);
    try {
      const supabase = getSupabaseClient();
      let url = '';
      let storagePath = '';
      if (supabase && isSupabaseConfigured) {
        const path = `studio/${Date.now()}-${file.name}`;
        const { error } = await supabase.storage.from('product-images').upload(path, file);
        if (!error) {
          url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
          storagePath = path;
        }
      }
      if (!url) {
        url = await new Promise<string>((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.readAsDataURL(file);
        });
      }
      setEditingStudioDesign({
        ...editingStudioDesign,
        images: [
          {
            id: `studio-img-${Date.now()}`,
            product_id: editingStudioDesign.id || '',
            storage_path: storagePath,
            url,
            alt_text: editingStudioDesign.name || file.name,
            is_primary: true,
            display_order: 1,
          },
        ],
      });
    } finally {
      setStudioThumbUploading(false);
    }
  };

  const handleSaveStudioDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudioDesign?.name?.trim()) return;

    const customCat =
      categories.find((c) => c.slug === 'custom-printed-t-shirts') ?? categories[0];
    const sizes =
      editingStudioDesign.available_sizes && editingStudioDesign.available_sizes.length > 0
        ? editingStudioDesign.available_sizes
        : ['S', 'M', 'L', 'XL', 'XXL'];
    const colors =
      editingStudioDesign.available_colors && editingStudioDesign.available_colors.length > 0
        ? editingStudioDesign.available_colors
        : STUDIO_COLOR_PRESETS.slice(0, 3);

    const cleanSizePrices: Record<string, number> = {};
    for (const sz of sizes) {
      const p = Number(editingStudioDesign.size_prices?.[sz]);
      cleanSizePrices[sz] =
        !Number.isNaN(p) && p > 0 ? p : Number(editingStudioDesign.price ?? 499);
    }
    const minSizePrice = Math.min(...Object.values(cleanSizePrices));

    const studioDefaultFit = (editingStudioDesign.fit as GarmentFit) || 'oversized';
    const rawFitPricing: ProductFitPricing = editingStudioDesign.fit_pricing ?? {
      regular: { enabled: true, price: minSizePrice, size_prices: { ...cleanSizePrices } },
      oversized: { enabled: true, price: minSizePrice, size_prices: { ...cleanSizePrices } },
      acid_wash: {
        enabled: studioDefaultFit === 'acid_wash',
        price: minSizePrice,
        size_prices: {},
      },
    };
    const activeFitPrices: number[] = [];
    (['regular', 'oversized', 'acid_wash'] as const).forEach((fk) => {
      const cfg = rawFitPricing[fk];
      if (!cfg?.enabled) return;
      if (cfg.price > 0) activeFitPrices.push(Number(cfg.price));
      for (const sz of sizes) {
        const sp = Number(cfg.size_prices?.[sz]);
        if (!Number.isNaN(sp) && sp > 0) activeFitPrices.push(sp);
      }
    });
    const minPrice =
      activeFitPrices.length > 0 ? Math.min(...activeFitPrices) : minSizePrice;

    const slug =
      editingStudioDesign.slug ||
      `studio-${editingStudioDesign.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')}-${Date.now().toString(36).slice(-4)}`;

    const studioProduct: Product = {
      id: editingStudioDesign.id || `studio-${Date.now()}`,
      category_id: customCat?.id || 'cat-custom',
      category_name: customCat?.name || 'Custom Printed T-shirts',
      category_slug: customCat?.slug || 'custom-printed-t-shirts',
      name: editingStudioDesign.name.trim(),
      slug,
      description: editingStudioDesign.description || '',
      base_price: minPrice,
      price: minPrice,
      size_prices: cleanSizePrices,
      fit_pricing: rawFitPricing,
      weight_grams: Number(editingStudioDesign.weight_grams ?? 250),
      delivery_estimate: editingStudioDesign.delivery_estimate?.trim() || undefined,
      fit: (editingStudioDesign.fit as GarmentFit) || 'oversized',
      is_studio_only: true,
      is_customizable: true,
      is_featured: false,
      is_trending: false,
      is_new_arrival: false,
      is_active: editingStudioDesign.is_active ?? true,
      stock_quantity: Math.max(1, Number(editingStudioDesign.stock_quantity ?? 200)),
      available_colors: colors,
      available_sizes: sizes,
      size_stock: editingStudioDesign.size_stock,
      created_at: editingStudioDesign.created_at || new Date().toISOString(),
      images:
        editingStudioDesign.images && editingStudioDesign.images.length > 0
          ? editingStudioDesign.images
          : [
              {
                id: `studio-img-${Date.now()}`,
                product_id: editingStudioDesign.id || '',
                storage_path: '',
                url: '/images/hanging-plain-duo.jpg',
                alt_text: editingStudioDesign.name.trim(),
                is_primary: true,
                display_order: 1,
              },
            ],
    };

    await saveProduct(studioProduct);
    setEditingStudioDesign(null);
  };

  // ==========================================
  // PRODUCT GALLERY, COLOURS & PER-SIZE STOCK
  // ==========================================
  const openNewProductForm = () => {
    setEditingProduct({
      name: '',
      category_id: categories[0]?.id || '',
      description: '',
      base_price: 1499,
      price: 1499,
      compare_at_price: undefined,
      weight_grams: 250,
      delivery_estimate: '',
      fit: 'oversized',
      print_style: 'Graphic Streetwear',
      is_customizable: true,
      is_featured: false,
      is_trending: false,
      is_new_arrival: true,
      is_active: true,
      stock_quantity: 100,
      available_colors: [
        { name: 'Jet Black', hex: '#18181B' },
        { name: 'Warm Cream', hex: '#F4EFE4' },
      ],
      available_sizes: ['S', 'M', 'L', 'XL'],
      size_stock: { S: 25, M: 25, L: 25, XL: 25 },
      size_prices: {},
      fit_pricing: {
        regular: { enabled: true, price: 1199, size_prices: {} },
        oversized: { enabled: true, price: 1499, size_prices: {} },
        acid_wash: { enabled: false, price: 1599, size_prices: {} },
      },
      images: [],
    });
  };

  const openEditProductForm = (p: Product) => {
    const sizeStock: Record<string, number> = { ...(p.size_stock ?? {}) };
    if (Object.keys(sizeStock).length === 0 && p.available_sizes.length > 0) {
      const each = Math.max(1, Math.floor(p.stock_quantity / p.available_sizes.length));
      for (const sz of p.available_sizes) sizeStock[sz] = each;
    }
    setEditingProduct({
      ...p,
      base_price: p.base_price ?? p.price,
      size_stock: sizeStock,
      size_prices: { ...(p.size_prices ?? {}) },
      fit_pricing: resolveProductFitPricing(p),
    });
  };

  const toggleProductSize = (sz: string) => {
    if (!editingProduct) return;
    const currentSizes = editingProduct.available_sizes ?? [];
    const currentStock = { ...(editingProduct.size_stock ?? {}) };
    let nextSizes: string[];

    if (currentSizes.includes(sz)) {
      nextSizes = currentSizes.filter((s) => s !== sz);
      delete currentStock[sz];
    } else {
      nextSizes = ALL_SIZES.filter((s) => s === sz || currentSizes.includes(s));
      currentStock[sz] = currentStock[sz] ?? 20;
    }

    const totalStock = Object.values(currentStock).reduce((s, n) => s + Number(n || 0), 0);
    setEditingProduct({
      ...editingProduct,
      available_sizes: nextSizes,
      size_stock: currentStock,
      stock_quantity: totalStock,
    });
  };

  const updateSizeStock = (sz: string, qty: number) => {
    if (!editingProduct) return;
    const nextStock = { ...(editingProduct.size_stock ?? {}), [sz]: Math.max(0, qty) };
    const totalStock = Object.entries(nextStock)
      .filter(([k]) => (editingProduct.available_sizes ?? []).includes(k))
      .reduce((s, [, v]) => s + Number(v || 0), 0);
    setEditingProduct({
      ...editingProduct,
      size_stock: nextStock,
      stock_quantity: totalStock,
    });
  };

  const updateSizePrice = (sz: string, val: string) => {
    if (!editingProduct) return;
    const nextPrices = { ...(editingProduct.size_prices ?? {}) };
    if (val === '') {
      delete nextPrices[sz];
    } else {
      nextPrices[sz] = Math.max(0, Number(val));
    }
    setEditingProduct({
      ...editingProduct,
      size_prices: nextPrices,
    });
  };

  const updateProductFitOption = (
    fitKey: GarmentFit,
    patch: Partial<ProductFitPricing['regular']>
  ) => {
    if (!editingProduct) return;
    const baseFallback = Number(editingProduct.price ?? 1499);
    const currentFp: ProductFitPricing = editingProduct.fit_pricing ?? {
      regular: { enabled: true, price: baseFallback, size_prices: {} },
      oversized: { enabled: true, price: baseFallback, size_prices: {} },
      acid_wash: { enabled: false, price: baseFallback, size_prices: {} },
    };
    const existingOpt = currentFp[fitKey] ?? {
      enabled: false,
      price: baseFallback,
      size_prices: {},
    };
    setEditingProduct({
      ...editingProduct,
      fit_pricing: {
        ...currentFp,
        [fitKey]: {
          ...existingOpt,
          ...patch,
        },
      },
    });
  };

  const updateProductFitSizePrice = (fitKey: GarmentFit, sz: string, val: string) => {
    if (!editingProduct) return;
    const baseFallback = Number(editingProduct.price ?? 1499);
    const currentFp: ProductFitPricing = editingProduct.fit_pricing ?? {
      regular: { enabled: true, price: baseFallback, size_prices: {} },
      oversized: { enabled: true, price: baseFallback, size_prices: {} },
      acid_wash: { enabled: false, price: baseFallback, size_prices: {} },
    };
    const existingOpt = currentFp[fitKey] ?? {
      enabled: false,
      price: baseFallback,
      size_prices: {},
    };
    const nextFitSizes = { ...(existingOpt.size_prices ?? {}) };
    if (val === '') {
      delete nextFitSizes[sz];
    } else {
      nextFitSizes[sz] = Math.max(1, Number(val));
    }
    updateProductFitOption(fitKey, { size_prices: nextFitSizes });
  };

  const toggleProductColor = (color: ColorOption) => {
    if (!editingProduct) return;
    const existing = editingProduct.available_colors ?? [];
    const found = existing.some((c) => c.name.toLowerCase() === color.name.toLowerCase());
    const next = found
      ? existing.filter((c) => c.name.toLowerCase() !== color.name.toLowerCase())
      : [...existing, color];
    setEditingProduct({ ...editingProduct, available_colors: next });
  };

  const addCustomProductColor = () => {
    if (!editingProduct || !newColorName.trim()) return;
    const existing = editingProduct.available_colors ?? [];
    if (existing.some((c) => c.name.toLowerCase() === newColorName.trim().toLowerCase())) return;
    setEditingProduct({
      ...editingProduct,
      available_colors: [...existing, { name: newColorName.trim(), hex: newColorHex }],
    });
    setNewColorName('');
  };

  const handleProductGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !editingProduct) return;
    e.target.value = '';
    setProductImageUploading(true);

    try {
      const supabase = getSupabaseClient();
      const existingImages = [...(editingProduct.images ?? [])];

      for (const file of files) {
        let url = '';
        let storagePath = '';

        if (supabase && isSupabaseConfigured) {
          const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${file.name}`;
          const { error } = await supabase.storage.from('product-images').upload(path, file);
          if (error) throw error;
          const { data } = supabase.storage.from('product-images').getPublicUrl(path);
          url = data.publicUrl;
          storagePath = path;
        } else {
          url = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.readAsDataURL(file);
          });
        }

        existingImages.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product_id: editingProduct.id || '',
          storage_path: storagePath,
          url,
          alt_text: editingProduct.name || file.name,
          is_primary: existingImages.length === 0,
          display_order: existingImages.length + 1,
        });
      }

      setEditingProduct({ ...editingProduct, images: existingImages });
    } finally {
      setProductImageUploading(false);
    }
  };

  const addGalleryUrl = () => {
    if (!editingProduct || !galleryUrlInput.trim()) return;
    const existing = [...(editingProduct.images ?? [])];
    existing.push({
      id: `img-${Date.now()}`,
      product_id: editingProduct.id || '',
      storage_path: '',
      url: galleryUrlInput.trim(),
      alt_text: editingProduct.name || 'Gallery Image',
      is_primary: existing.length === 0,
      display_order: existing.length + 1,
    });
    setEditingProduct({ ...editingProduct, images: existing });
    setGalleryUrlInput('');
  };

  const setPrimaryGalleryImage = (imgId: string) => {
    if (!editingProduct) return;
    const imgs = (editingProduct.images ?? []).map((img) => ({
      ...img,
      is_primary: img.id === imgId,
    }));
    // Move primary to front so index 0 is always primary
    const sorted: ProductImage[] = [
      ...imgs.filter((i) => i.is_primary),
      ...imgs.filter((i) => !i.is_primary),
    ].map((img, i) => ({ ...img, display_order: i + 1 }));
    setEditingProduct({ ...editingProduct, images: sorted });
  };

  const removeGalleryImage = (imgId: string) => {
    if (!editingProduct) return;
    const remaining = (editingProduct.images ?? [])
      .filter((i) => i.id !== imgId)
      .map((img, idx) => ({ ...img, is_primary: idx === 0, display_order: idx + 1 }));
    setEditingProduct({ ...editingProduct, images: remaining });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.name || !editingProduct.category_id) return;

    const cat = categories.find((c) => c.id === editingProduct.category_id) ?? categories[0];
    const slug =
      editingProduct.slug ||
      editingProduct.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    const colors =
      editingProduct.available_colors && editingProduct.available_colors.length > 0
        ? editingProduct.available_colors
        : STANDARD_COLORS.slice(0, 2);

    const sizes =
      editingProduct.available_sizes && editingProduct.available_sizes.length > 0
        ? editingProduct.available_sizes
        : ['S', 'M', 'L', 'XL'];

    const defaultFit = (editingProduct.fit as GarmentFit) || 'oversized';
    const rawFallbackPrice = Number(editingProduct.price ?? 1299);
    const normalizedFitPricing: ProductFitPricing = editingProduct.fit_pricing ?? {
      regular: { enabled: true, price: rawFallbackPrice, size_prices: {} },
      oversized: { enabled: true, price: rawFallbackPrice, size_prices: {} },
      acid_wash: { enabled: defaultFit === 'acid_wash', price: rawFallbackPrice, size_prices: {} },
    };
    const selectedFitCfg = normalizedFitPricing[defaultFit];
    const primaryFitPrice =
      selectedFitCfg?.enabled
        ? Number(selectedFitCfg.price || rawFallbackPrice)
        : normalizedFitPricing.regular.enabled
          ? Number(normalizedFitPricing.regular.price || rawFallbackPrice)
          : normalizedFitPricing.oversized.enabled
            ? Number(normalizedFitPricing.oversized.price || rawFallbackPrice)
            : normalizedFitPricing.acid_wash?.enabled
              ? Number(normalizedFitPricing.acid_wash.price || rawFallbackPrice)
              : rawFallbackPrice;

    const fullProduct: Product = {
      id: editingProduct.id || `prod-${Date.now()}`,
      category_id: cat?.id || 'cat-oversized',
      category_name: cat?.name || 'Oversized T-shirts',
      category_slug: cat?.slug || 'oversized-t-shirts',
      name: editingProduct.name,
      slug,
      description: editingProduct.description || '',
      base_price: Number(editingProduct.base_price ?? primaryFitPrice),
      price: primaryFitPrice,
      size_prices: editingProduct.size_prices ?? {},
      fit_pricing: normalizedFitPricing,
      compare_at_price: editingProduct.compare_at_price
        ? Number(editingProduct.compare_at_price)
        : undefined,
      weight_grams: Number(editingProduct.weight_grams ?? 250),
      delivery_estimate: editingProduct.delivery_estimate?.trim() || undefined,
      fit: defaultFit,
      print_style: editingProduct.print_style || cat?.name,
      card_bg: editingProduct.card_bg || '#F3ECE1',
      is_customizable: editingProduct.is_customizable ?? true,
      is_featured: editingProduct.is_featured ?? false,
      is_trending: editingProduct.is_trending ?? false,
      is_new_arrival: editingProduct.is_new_arrival ?? true,
      is_active: editingProduct.is_active ?? true,
      created_at: editingProduct.created_at || new Date().toISOString(),
      stock_quantity: Number(editingProduct.stock_quantity ?? 50),
      available_colors: colors,
      available_sizes: sizes,
      size_stock: editingProduct.size_stock,
      images:
        editingProduct.images && editingProduct.images.length > 0
          ? editingProduct.images
          : [
              {
                id: `img-${Date.now()}`,
                product_id: editingProduct.id || '',
                storage_path: '',
                url: '/images/hanging-cream-fighter.jpg',
                alt_text: editingProduct.name,
                is_primary: true,
                display_order: 1,
              },
            ],
    };

    await saveProduct(fullProduct);
    setEditingProduct(null);
  };

  // ==========================================
  // CATEGORY MANAGEMENT
  // ==========================================
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory?.name) return;
    setCategoryError(null);
    const slug =
      editingCategory.slug?.trim() ||
      editingCategory.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    try {
      await saveCategory({
        id: editingCategory.id || 'new',
        name: editingCategory.name.trim(),
        slug,
        description: editingCategory.description?.trim() || '',
        display_order: Number(editingCategory.display_order ?? categories.length + 1),
        image_url: editingCategory.image_url,
      });
      setEditingCategory(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to save category.';
      setCategoryError(msg);
    }
  };

  // ==========================================
  // CUSTOMIZER COLOURS & STUDIO SETTINGS
  // ==========================================
  const activeCustomizerColors: ColorOption[] =
    siteSettings.customizer_colors && siteSettings.customizer_colors.length > 0
      ? siteSettings.customizer_colors
      : STANDARD_COLORS.slice(0, 4);

  const toggleCustomizerColor = async (color: ColorOption) => {
    const exists = activeCustomizerColors.some(
      (c) => c.name.toLowerCase() === color.name.toLowerCase()
    );
    const next = exists
      ? activeCustomizerColors.filter((c) => c.name.toLowerCase() !== color.name.toLowerCase())
      : [...activeCustomizerColors, color];
    if (next.length === 0) return; // keep at least 1 active color
    await updateSiteSettings({ ...siteSettings, customizer_colors: next });
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 1800);
  };

  const addCustomCustomizerColor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customizerColorName.trim()) return;
    const next = [
      ...activeCustomizerColors.filter(
        (c) => c.name.toLowerCase() !== customizerColorName.trim().toLowerCase()
      ),
      { name: customizerColorName.trim(), hex: customizerColorHex },
    ];
    await updateSiteSettings({ ...siteSettings, customizer_colors: next });
    setCustomizerColorName('');
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 1800);
  };

  // ==========================================
  // SHIPPING & ORDER ADDRESS EXPORTS
  // ==========================================
  const handleSaveShippingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule?.name) return;
    const regionType: ShippingRegionType = editingRule.region_type ?? 'state';
    const rule: ShippingRule = {
      id: editingRule.id || `ship-${Date.now()}`,
      name: editingRule.name,
      region_type: regionType,
      state_name:
        regionType === 'weight_only'
          ? null
          : regionType === 'zone_north'
            ? editingRule.state_name || 'North India'
            : editingRule.state_name || null,
      city_name: regionType === 'city_state' ? editingRule.city_name || null : null,
      min_weight_grams: Number(editingRule.min_weight_grams ?? 0),
      max_weight_grams:
        editingRule.max_weight_grams === null ||
        editingRule.max_weight_grams === undefined ||
        String(editingRule.max_weight_grams) === ''
          ? null
          : Number(editingRule.max_weight_grams),
      base_charge: Number(editingRule.base_charge ?? 0),
      extra_weight_step_grams: editingRule.extra_weight_step_grams
        ? Number(editingRule.extra_weight_step_grams)
        : null,
      extra_charge_per_step: editingRule.extra_charge_per_step
        ? Number(editingRule.extra_charge_per_step)
        : null,
      is_active: editingRule.is_active ?? true,
      sort_order: Number(editingRule.sort_order ?? shippingRules.length + 1),
    };
    await saveShippingRule(rule);
    setEditingRule(null);
  };

  const downloadOrderAddressSlip = (ord: OrderRecord) => {
    const itemsList = ord.items
      .map(
        (it) =>
          `  - ${it.product_name} | Colour: ${it.color_name} | Size: ${it.size} | Qty: ${it.quantity} (${it.line_weight_grams}g)`
      )
      .join('\n');

    const content = [
      '========================================',
      'DUO FASHIONS — DISPATCH & ADDRESS SLIP',
      '========================================',
      `Order Number : ${ord.order_number}`,
      `Date         : ${new Date(ord.created_at).toLocaleString()}`,
      `Payment      : ${ord.payment_status.toUpperCase()}`,
      `Order Status : ${ord.order_status.toUpperCase()}`,
      '',
      'SHIP TO:',
      `  Name    : ${ord.customer_name}`,
      `  Phone   : ${ord.mobile_number}`,
      `  Email   : ${ord.email || 'N/A'}`,
      `  Address : ${ord.full_address}`,
      `  City    : ${ord.city}`,
      `  State   : ${ord.state}`,
      `  Pincode : ${ord.pincode}`,
      '',
      'PARCEL DETAILS:',
      `  Total Weight : ${ord.total_weight_grams} g`,
      `  Subtotal     : INR ${ord.subtotal}`,
      `  Shipping     : INR ${ord.shipping_charge}`,
      `  Grand Total  : INR ${ord.grand_total}`,
      '',
      'ITEMS:',
      itemsList,
      '========================================',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ord.order_number}-shipping-address.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportAllOrdersCsv = (listToExport: OrderRecord[] = orders) => {
    const headers = [
      'Order Number',
      'Date',
      'Customer Name',
      'Mobile',
      'Email',
      'Address',
      'City',
      'State',
      'Pincode',
      'Total Weight (g)',
      'Subtotal',
      'Shipping',
      'Grand Total',
      'Payment Status',
      'Order Status',
      'Items',
    ];
    const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = listToExport.map((o) =>
      [
        o.order_number,
        new Date(o.created_at).toISOString(),
        o.customer_name,
        o.mobile_number,
        o.email || '',
        o.full_address,
        o.city,
        o.state,
        o.pincode,
        o.total_weight_grams,
        o.subtotal,
        o.shipping_charge,
        o.grand_total,
        o.payment_status,
        o.order_status,
        o.items
          .map((i) => `${i.product_name} (${i.color_name}/${i.size} x${i.quantity})`)
          .join('; '),
      ]
        .map(esc)
        .join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duo-fashions-orders-addresses-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const downloadArtwork = async (urlOrPath: string | null | undefined, filename: string) => {
    if (!urlOrPath) return;
    let href = urlOrPath;

    const supabase = getSupabaseClient();
    if (
      supabase &&
      isSupabaseConfigured &&
      !urlOrPath.startsWith('data:') &&
      !urlOrPath.startsWith('http')
    ) {
      const { data } = await supabase.storage
        .from('custom-artworks')
        .createSignedUrl(urlOrPath, 120);
      if (data?.signedUrl) href = data.signedUrl;
    }

    try {
      if (!href.startsWith('data:')) {
        const resp = await fetch(href);
        if (resp.ok) {
          const blob = await resp.blob();
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(objUrl);
          return;
        }
      }
    } catch {
      // Fallback to direct link below
    }

    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const testShippingPreview = useMemo(
    () =>
      calculateShippingByWeight(testWeightGrams, shippingRules, {
        state: testState,
        city: testCity,
      }),
    [testWeightGrams, shippingRules, testState, testCity]
  );

  if (!authorized) return null;

  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#141414] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-68 bg-[#141414] text-white shrink-0 flex flex-col justify-between border-r border-white/10">
        <div>
          <div className="px-6 py-6 border-b border-white/10 flex items-center gap-3">
            <img
              src="/images/duo-logo.jpg"
              alt="DUO FASHIONS Logo"
              className="w-11 h-11 rounded-xl object-cover bg-white p-0.5 shrink-0"
            />
            <div>
              <p className="font-display text-base font-bold tracking-[0.16em] uppercase text-white">
                DUO FASHIONS
              </p>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4B990] mt-0.5">
                Admin Command Center
              </p>
            </div>
          </div>

          <nav className="p-3 space-y-1.5">
            {(
              [
                { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                { id: 'products', label: 'Products & Inventory', icon: Package },
                { id: 'categories', label: 'Categories', icon: FolderTree },
                { id: 'orders', label: 'Orders & Addresses', icon: ShoppingCart },
                { id: 'studio3d', label: '3D Studio', icon: Box },
                { id: 'orders3d', label: '3D Orders', icon: Palette },
                { id: 'storefront', label: 'Offers & Storefront', icon: Megaphone },
                { id: 'customizer', label: 'Contact & WhatsApp', icon: Sliders },
                { id: 'shipping', label: 'Regional Shipping', icon: Truck },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-[#C8AE86] to-[#B59464] text-[#141414] font-bold shadow-md'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <tab.icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-full text-xs uppercase tracking-[0.14em] text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-6 sm:p-10 space-y-8 overflow-y-auto studio-glow-bg">
        {/* 1. OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight">
                  Storefront Overview
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Manage products, variant stock, categories, 3D customizer colors, customer
                  addresses, and weight-based shipping.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('products');
                  openNewProductForm();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Quick Add Product
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[
                { label: 'Total Orders', value: stats.totalOrders, pill: 'bg-[#F2E8D8] text-[#7A5C34]' },
                {
                  label: 'Total Revenue',
                  value: `₹${stats.totalRevenue.toLocaleString('en-IN')}`,
                  pill: 'bg-[#E3F5EC] text-[#059669]',
                },
                { label: 'Total Products', value: stats.totalProducts, pill: 'bg-[#F2E8D8] text-[#7A5C34]' },
                { label: 'Pending Orders', value: stats.pendingOrders, pill: 'bg-[#FFF0DB] text-[#D97706]' },
                { label: 'Customization Orders', value: stats.customOrders, pill: 'bg-[#EFE5D5] text-[#141414]' },
                { label: 'Active Categories', value: categories.length, pill: 'bg-[#FCE7F3] text-[#DB2777]' },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-[22px] bg-white border border-[#E4D9C8] p-6 shadow-xs">
                  <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] ${kpi.pill}`}>
                    {kpi.label}
                  </span>
                  <p className="font-display text-3xl font-bold mt-3 text-[#141414]">{kpi.value}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em] text-[#5C564E]">
                Sales Performance (Today / Yesterday / This Month)
              </h2>
              <OrderSalesAnalyticsBar
                allOrders={orders}
                filteredOrders={orders}
                showFilterControls={false}
              />
            </div>
          </div>
        )}

        {/* 2. PRODUCT MANAGEMENT (Colors + Per-Size Stock + Multi-Image Gallery) */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  Products, Variants & Gallery
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Configure colours, sizes, per-size stock counts, weight in grams, and multiple
                  product gallery photos.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewProductForm}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product
              </button>
            </div>

            {editingProduct && (
              <form
                onSubmit={handleSaveProduct}
                className="rounded-[24px] bg-white border-2 border-[#A68555]/40 p-6 sm:p-8 space-y-6 shadow-md"
                data-testid="admin-product-form"
              >
                <div className="flex items-center justify-between border-b border-[#E4D9C8] pb-4">
                  <h2 className="font-display text-base font-bold uppercase tracking-[0.14em]">
                    {editingProduct.id ? 'Edit Product' : 'Create New Product'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="p-1.5 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Basic Specs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Product Name *
                    </span>
                    <input
                      required
                      value={editingProduct.name || ''}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, name: e.target.value })
                      }
                      placeholder="e.g. Tokyo Drift Oversized Tee"
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Category *
                    </span>
                    <select
                      value={editingProduct.category_id || ''}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, category_id: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Garment Fit
                    </span>
                    <select
                      value={editingProduct.fit || 'oversized'}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          fit: e.target.value as GarmentFit,
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    >
                      <option value="oversized">Oversized</option>
                      <option value="regular">Regular Fit</option>
                      <option value="acid_wash">Acid Wash</option>
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Base Price (₹)
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={editingProduct.base_price ?? editingProduct.price ?? 1499}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          base_price: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Regular Selling Price (₹) *
                    </span>
                    <input
                      required
                      type="number"
                      min={1}
                      value={editingProduct.price ?? 1499}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Compare-At / MRP (₹, Optional)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editingProduct.compare_at_price ?? ''}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          compare_at_price:
                            e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      placeholder="e.g. 1899"
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Weight (Grams) *
                    </span>
                    <input
                      required
                      type="number"
                      min={50}
                      value={editingProduct.weight_grams ?? 250}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          weight_grams: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>

                  <label className="space-y-1.5 sm:col-span-2">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Delivery Estimate (Optional override — blank uses default &quot;{siteSettings.default_delivery_estimate || '5–8 Business Days'}&quot;)
                    </span>
                    <input
                      type="text"
                      value={editingProduct.delivery_estimate || ''}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          delivery_estimate: e.target.value,
                        })
                      }
                      placeholder={siteSettings.default_delivery_estimate || '5–8 Business Days'}
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                    />
                  </label>
                </div>

                {/* Fit Availability & Separate Regular Fit / Oversized Fit Pricing */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                      Fit Availability & Pricing (Regular Fit · Oversized Fit · Acid Wash)
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      Enable or disable each fit independently, set separate fit prices, and
                      optionally override size-wise prices under each fit.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {(
                      [
                        { key: 'regular' as GarmentFit, title: 'Regular Fit' },
                        { key: 'oversized' as GarmentFit, title: 'Oversized Fit' },
                        { key: 'acid_wash' as GarmentFit, title: 'Acid Wash' },
                      ] as const
                    ).map((fitOpt) => {
                      const fp = editingProduct.fit_pricing?.[fitOpt.key] ?? {
                        enabled: fitOpt.key !== 'acid_wash',
                        price: Number(editingProduct.price ?? 1499),
                        size_prices: {},
                      };
                      const activeSizes = editingProduct.available_sizes ?? ['S', 'M', 'L', 'XL'];
                      return (
                        <div
                          key={fitOpt.key}
                          className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                            fp.enabled
                              ? 'bg-white border-[#C8AE86]'
                              : 'bg-white/60 border-[#DFD6C7] opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#141414] cursor-pointer">
                              <input
                                type="checkbox"
                                data-testid={`fit-enable-${fitOpt.key}`}
                                checked={fp.enabled}
                                onChange={(e) =>
                                  updateProductFitOption(fitOpt.key, {
                                    enabled: e.target.checked,
                                  })
                                }
                                className="w-4 h-4 accent-[#9E7E52]"
                              />
                              <span>{fitOpt.title}</span>
                            </label>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                fp.enabled
                                  ? 'bg-[#E3F5EC] text-[#059669]'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {fp.enabled ? 'Available' : 'Disabled'}
                            </span>
                          </div>

                          <label className="block space-y-1 text-xs">
                            <span className="uppercase tracking-[0.1em] font-semibold text-[#5C564E] block">
                              {fitOpt.title} Price (₹) *
                            </span>
                            <input
                              type="number"
                              min={1}
                              disabled={!fp.enabled}
                              data-testid={`fit-price-${fitOpt.key}`}
                              value={fp.price}
                              onChange={(e) =>
                                updateProductFitOption(fitOpt.key, {
                                  price: Math.max(1, Number(e.target.value)),
                                })
                              }
                              className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3 py-2 text-sm font-bold disabled:opacity-50"
                            />
                          </label>

                          {fp.enabled && activeSizes.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#8C6B3F] block">
                                Optional Size-Wise {fitOpt.title} Prices (blank = ₹{fp.price})
                              </span>
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                                {activeSizes.map((sz) => (
                                  <label key={sz} className="block space-y-0.5 text-[10px]">
                                    <span className="font-bold text-[#5C564E] block">{sz}</span>
                                    <input
                                      type="number"
                                      min={1}
                                      placeholder={String(fp.price)}
                                      value={fp.size_prices?.[sz] ?? ''}
                                      data-testid={`fit-size-price-${fitOpt.key}-${sz}`}
                                      onChange={(e) =>
                                        updateProductFitSizePrice(fitOpt.key, sz, e.target.value)
                                      }
                                      className="w-full rounded-lg border border-[#DFD6C7] bg-[#FBF8F3] px-1.5 py-1 text-xs font-semibold"
                                    />
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Colour Options Section */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414]">
                      Product Colour Options ({(editingProduct.available_colors ?? []).length} selected)
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        placeholder="Custom color name"
                        className="rounded-xl border border-[#DFD6C7] bg-white px-3 py-1.5 text-xs w-36"
                      />
                      <input
                        type="color"
                        value={newColorHex}
                        onChange={(e) => setNewColorHex(e.target.value)}
                        className="w-8 h-8 rounded-lg border border-[#DFD6C7] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={addCustomProductColor}
                        className="px-3 py-1.5 rounded-full bg-[#141414] text-white text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer"
                      >
                        + Add Colour
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[
                      ...STANDARD_COLORS,
                      ...(editingProduct.available_colors ?? []).filter(
                        (ac) => !STANDARD_COLORS.some((sc) => sc.name === ac.name)
                      ),
                    ].map((c) => {
                      const active = (editingProduct.available_colors ?? []).some(
                        (ac) => ac.name.toLowerCase() === c.name.toLowerCase()
                      );
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => toggleProductColor(c)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#141414] text-white border-[#141414]'
                              : 'bg-white text-[#5C564E] border-[#DFD6C7] hover:border-[#141414]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/40"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Size, Per-Size Stock Count & Size-Wise Pricing */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                        Sizes, Stock Count & Size-Wise Pricing (₹)
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        Leave Size Price blank to use Regular Selling Price (₹
                        {editingProduct.price ?? 1499}).
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#059669]">
                      Total Stock: {editingProduct.stock_quantity ?? 0} units
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    {ALL_SIZES.map((sz) => {
                      const enabled = (editingProduct.available_sizes ?? []).includes(sz);
                      const qty = editingProduct.size_stock?.[sz] ?? 0;
                      const szPrice = editingProduct.size_prices?.[sz];
                      return (
                        <div
                          key={sz}
                          className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                            enabled
                              ? 'bg-white border-[#A68555]'
                              : 'bg-white/50 border-[#DFD6C7] opacity-65'
                          }`}
                        >
                          <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                            <span>{sz}</span>
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={() => toggleProductSize(sz)}
                            />
                          </label>
                          {enabled && (
                            <>
                              <label className="block space-y-0.5">
                                <span className="text-[9px] uppercase tracking-[0.08em] text-[#6B7280] block">
                                  Stock
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={qty}
                                  onChange={(e) => updateSizeStock(sz, Number(e.target.value))}
                                  className="w-full rounded-lg border border-[#DFD6C7] px-2 py-1 text-xs font-semibold"
                                  aria-label={`Stock for size ${sz}`}
                                />
                              </label>
                              <label className="block space-y-0.5">
                                <span className="text-[9px] uppercase tracking-[0.08em] text-[#8C6B3F] font-semibold block">
                                  Price (₹)
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  value={szPrice ?? ''}
                                  placeholder={String(editingProduct.price ?? 1499)}
                                  onChange={(e) => updateSizePrice(sz, e.target.value)}
                                  className="w-full rounded-lg border border-[#DFD6C7] px-2 py-1 text-xs font-bold text-[#141414]"
                                  aria-label={`Price for size ${sz}`}
                                  data-testid={`size-price-input-${sz}`}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Multiple Product Gallery Images Section */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                        Multiple Product Gallery Images ({(editingProduct.images ?? []).length})
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        Upload Front, Back, and Detail shots. Click the star to set the Primary
                        cover image.
                      </span>
                    </div>

                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold uppercase tracking-[0.12em] cursor-pointer hover:bg-[#9E7E52] transition-colors">
                      <ImagePlus className="w-3.5 h-3.5" />
                      {productImageUploading ? 'Uploading...' : 'Upload Images'}
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={handleProductGalleryUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Optional Image Path / URL quick-add */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={galleryUrlInput}
                      onChange={(e) => setGalleryUrlInput(e.target.value)}
                      placeholder="Or paste image path/URL (e.g. /images/hanging-black-anime.jpg)"
                      className="flex-1 rounded-xl border border-[#DFD6C7] bg-white px-3.5 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addGalleryUrl}
                      className="px-4 py-2 rounded-xl border border-[#DFD6C7] bg-white text-xs font-bold hover:border-[#141414] cursor-pointer"
                    >
                      Add URL
                    </button>
                  </div>

                  {(editingProduct.images ?? []).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
                      {(editingProduct.images ?? []).map((img, idx) => (
                        <div
                          key={img.id}
                          className={`relative rounded-xl overflow-hidden border-2 bg-white ${
                            idx === 0 || img.is_primary ? 'border-[#A68555]' : 'border-[#DFD6C7]'
                          }`}
                        >
                          <img
                            src={img.url}
                            alt={img.alt_text}
                            className="w-full h-28 object-cover"
                          />
                          <div className="p-1.5 flex items-center justify-between bg-white text-[10px]">
                            <button
                              type="button"
                              onClick={() => setPrimaryGalleryImage(img.id)}
                              className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                                idx === 0 || img.is_primary ? 'text-[#8C6B3F]' : 'text-[#6B7280]'
                              }`}
                            >
                              <Star className="w-3 h-3 fill-current" />
                              {idx === 0 || img.is_primary ? 'Primary' : 'Set Main'}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeGalleryImage(img.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Description & Storefront Flags */}
                <label className="block space-y-1.5 text-xs">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Description
                  </span>
                  <textarea
                    rows={2}
                    value={editingProduct.description || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, description: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.is_active ?? true}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          is_active: e.target.checked,
                        })
                      }
                    />
                    <span className="font-bold text-[#059669]">Published (Live on Storefront & Studio Rack)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.is_customizable ?? true}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          is_customizable: e.target.checked,
                        })
                      }
                    />
                    <span>Enable 3D Customization</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.is_featured ?? false}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          is_featured: e.target.checked,
                        })
                      }
                    />
                    <span>Best Seller / Featured</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.is_trending ?? false}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          is_trending: e.target.checked,
                        })
                      }
                    />
                    <span>Trending</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.is_new_arrival ?? false}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          is_new_arrival: e.target.checked,
                        })
                      }
                    />
                    <span>New Arrival</span>
                  </label>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-7 py-3 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
                  >
                    Save Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-6 py-3 rounded-full border border-[#DFD6C7] text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-[22px] bg-white border border-[#E4D9C8] overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3ECE1] border-b border-[#E4D9C8] uppercase tracking-[0.14em] text-[#5C564E]">
                  <tr>
                    <th className="p-4">Product</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Colours & Sizes</th>
                    <th className="p-4">Stock / Weight</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Gallery</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D9C8]">
                  {adminProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="p-4 font-medium flex items-center gap-3">
                        <img
                          src={p.images[0]?.url || '/images/hanging-cream-fighter.jpg'}
                          alt={p.name}
                          className="w-11 h-14 rounded-lg object-cover border border-[#E4D9C8]"
                        />
                        <div>
                          <p className="font-bold text-[#141414]">{p.name}</p>
                          <p className="text-[11px] text-[#6B7280] capitalize">{p.fit} fit</p>
                        </div>
                      </td>
                      <td className="p-4 text-[#5C564E]">{p.category_name}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-1 mb-1">
                          {p.available_colors.map((c) => (
                            <span
                              key={c.name}
                              title={c.name}
                              className="w-3.5 h-3.5 rounded-full border border-black/20"
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] text-[#6B7280]">
                          {p.available_sizes.join(', ')}
                        </p>
                      </td>
                      <td className="p-4">
                        <p className="font-bold text-[#059669]">{p.stock_quantity} pcs</p>
                        <p className="text-[11px] text-[#6B7280]">{p.weight_grams}g</p>
                      </td>
                      <td className="p-4 font-semibold">
                        ₹{p.price.toLocaleString('en-IN')}
                        {p.compare_at_price && p.compare_at_price > p.price && (
                          <span className="block text-[10px] text-[#6B7280] line-through">
                            ₹{p.compare_at_price.toLocaleString('en-IN')}
                          </span>
                        )}
                        {p.fit_pricing && (
                          <div className="mt-1 space-y-0.5 text-[10px] text-[#5C564E] font-normal">
                            <p>
                              Reg:{' '}
                              {p.fit_pricing.regular.enabled
                                ? `₹${p.fit_pricing.regular.price}`
                                : 'Off'}
                            </p>
                            <p>
                              Ov:{' '}
                              {p.fit_pricing.oversized.enabled
                                ? `₹${p.fit_pricing.oversized.price}`
                                : 'Off'}
                            </p>
                            {p.fit_pricing.acid_wash && (
                              <p>
                                AW:{' '}
                                {p.fit_pricing.acid_wash.enabled
                                  ? `₹${p.fit_pricing.acid_wash.price}`
                                  : 'Off'}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          data-testid={`toggle-publish-${p.id}`}
                          onClick={() => toggleProductPublish(p.id, !(p.is_active !== false))}
                          className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer transition-colors ${
                            p.is_active !== false
                              ? 'bg-[#E3F5EC] text-[#059669] hover:bg-[#d0eedf]'
                              : 'bg-[#F3EFE6] text-[#6B7280] hover:bg-[#E5DDD0]'
                          }`}
                        >
                          {p.is_active !== false ? 'Published' : 'Draft (Hidden)'}
                        </button>
                      </td>
                      <td className="p-4 text-[#5C564E]">{p.images.length} photos</td>
                      <td className="p-4 text-right space-x-2">
                        <button
                          type="button"
                          aria-label="Edit product"
                          onClick={() => openEditProductForm(p)}
                          className="p-2 rounded-xl border border-[#DFD6C7] hover:border-[#141414] cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete product"
                          onClick={() => deleteProduct(p.id)}
                          className="p-2 rounded-xl border border-[#DFD6C7] hover:text-red-600 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. CATEGORY MANAGEMENT */}
        {activeTab === 'categories' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  Category Management
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Add, edit, or delete storefront T-shirt categories. Changes sync across Shop
                  navigation and product forms immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    name: '',
                    slug: '',
                    description: '',
                    display_order: categories.length + 1,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Category
              </button>
            </div>

            {categoryError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 font-medium">
                {categoryError}
              </div>
            )}

            {editingCategory && (
              <form
                onSubmit={handleSaveCategory}
                className="rounded-[24px] bg-white border-2 border-[#A68555]/40 p-6 space-y-4 text-xs shadow-sm"
                data-testid="admin-category-form"
              >
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em]">
                  {editingCategory.id ? 'Edit Category' : 'Add New Category'}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Category Name *
                    </span>
                    <input
                      required
                      value={editingCategory.name || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, name: e.target.value })
                      }
                      placeholder="e.g. Anime T-shirts"
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      URL Slug (Auto if blank)
                    </span>
                    <input
                      value={editingCategory.slug || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, slug: e.target.value })
                      }
                      placeholder="anime-t-shirts"
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Display Order
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={editingCategory.display_order ?? 1}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          display_order: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Description
                  </span>
                  <textarea
                    rows={2}
                    value={editingCategory.description || ''}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, description: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <div className="flex gap-3 pt-1">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Save Category
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="px-6 py-2.5 rounded-full border border-[#DFD6C7] font-bold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {categories.map((cat) => {
                const count = adminProducts.filter((p) => p.category_slug === cat.slug).length;
                return (
                  <div
                    key={cat.id}
                    className="rounded-[22px] bg-white border border-[#E4D9C8] p-6 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F3ECE1] text-[10px] font-bold uppercase tracking-[0.12em] text-[#8C6D46]">
                          Order #{cat.display_order} · {count} products
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            aria-label="Edit category"
                            onClick={() => setEditingCategory(cat)}
                            className="p-1.5 rounded-lg border border-[#DFD6C7] hover:border-[#141414] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete category"
                            onClick={() => deleteCategory(cat.id)}
                            className="p-1.5 rounded-lg border border-[#DFD6C7] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#141414]">{cat.name}</h3>
                      <p className="text-[11px] font-mono text-[#6B7280]">/shop/{cat.slug}</p>
                      <p className="text-xs text-[#5C564E] leading-relaxed">{cat.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. ORDER MANAGEMENT & ADDRESS DOWNLOADS */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  Order & Address Management
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Inspect customer delivery addresses, download individual dispatch slips or export
                  all orders & addresses as CSV.
                </p>
              </div>
              {filteredNormalOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportAllOrdersCsv(filteredNormalOrders)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141414] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#9E7E52] transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Export Filtered CSV
                </button>
              )}
            </div>

            <OrderSalesAnalyticsBar
              allOrders={normalOrders}
              filteredOrders={filteredNormalOrders}
              filter={normalOrderFilter}
              onFilterChange={setNormalOrderFilter}
            />

            {filteredNormalOrders.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-12 text-center text-sm text-[#5C564E]">
                {normalOrders.length === 0
                  ? 'No normal product orders placed yet. Custom 3D orders appear separately under the 3D Orders tab.'
                  : 'No orders match the selected day or month filter.'}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredNormalOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-[22px] bg-white border border-[#E4D9C8] p-6 space-y-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4D9C8] pb-4">
                      <div>
                        <p className="font-mono text-sm font-bold">{ord.order_number}</p>
                        <p className="text-xs text-[#6B7280]">
                          {new Date(ord.created_at).toLocaleString()} · Payment:{' '}
                          <span className="uppercase font-bold text-[#059669]">
                            {ord.payment_status}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs text-[#5C564E]">
                          {ord.total_weight_grams}g · Shipping ₹{ord.shipping_charge} · Total{' '}
                          <strong className="text-[#141414]">
                            ₹{ord.grand_total.toLocaleString('en-IN')}
                          </strong>
                        </span>

                        <button
                          type="button"
                          onClick={() => downloadOrderAddressSlip(ord)}
                          data-testid={`download-address-${ord.order_number}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F3ECE1] border border-[#DFD6C7] text-[11px] font-bold uppercase tracking-[0.12em] text-[#141414] hover:border-[#A68555] hover:text-[#8C6B3F] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Address Slip
                        </button>

                        <select
                          value={ord.order_status}
                          onChange={(e) =>
                            updateOrderStatus(ord.id, e.target.value as OrderStatus)
                          }
                          className="rounded-full border border-[#141414] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.12em] bg-white"
                        >
                          <option value="pending">Pending</option>
                          <option value="price_confirmation_required">Price Confirmation Required</option>
                          <option value="price_approved">Price Approved (Awaiting Pay)</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="printing">Printing</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>

                        <button
                          type="button"
                          data-testid={`erase-order-${ord.order_number}`}
                          onClick={async () => {
                            if (
                              window.confirm(
                                `Erase order ${ord.order_number}? This permanently deletes the order record.`
                              )
                            ) {
                              await deleteOrder(ord.id);
                            }
                          }}
                          title="Erase order"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-200 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Erase
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                        <p className="uppercase tracking-[0.14em] font-bold text-[#8C6D46]">
                          Customer Contact
                        </p>
                        <p className="font-bold text-sm">{ord.customer_name}</p>
                        <p className="text-[#5C564E]">{ord.mobile_number}</p>
                        {ord.email && <p className="text-[#5C564E]">{ord.email}</p>}
                      </div>
                      <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                        <p className="inline-flex items-center gap-1 uppercase tracking-[0.14em] font-bold text-[#8C6B3F]">
                          <MapPin className="w-3.5 h-3.5" /> Delivery Address
                        </p>
                        <p className="text-[#141414] font-medium leading-relaxed">
                          {ord.full_address}, {ord.city}, {ord.state} — {ord.pincode}
                        </p>
                        <p className="text-[11px] text-[#5C564E] pt-0.5">
                          Est. Delivery: <strong>{ord.delivery_estimate || siteSettings.default_delivery_estimate || '5–8 Business Days'}</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. 3D STUDIO — INDEPENDENT 3D T-SHIRT DESIGN MANAGEMENT */}
        {activeTab === 'studio3d' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  3D Studio — Custom Garment Management
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Manage T-shirt designs exclusively for <code className="font-mono">/customize</code>.
                  Normal e-commerce products stay separate and never mix into the 3D Studio.
                </p>
              </div>
              <button
                type="button"
                data-testid="add-3d-design-button"
                onClick={openNewStudioDesignForm}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add 3D T-Shirt Design
              </button>
            </div>

            {editingStudioDesign && (
              <form
                onSubmit={handleSaveStudioDesign}
                className="rounded-[24px] bg-white border-2 border-[#A68555]/45 p-6 sm:p-8 space-y-6 shadow-md"
                data-testid="admin-3d-design-form"
              >
                <div className="flex items-center justify-between border-b border-[#E4D9C8] pb-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#8C6B3F]" />
                    <h2 className="font-display text-base font-bold uppercase tracking-[0.14em]">
                      {editingStudioDesign.id ? 'Edit 3D T-Shirt Design' : 'Add New 3D T-Shirt Design'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingStudioDesign(null)}
                    className="p-1.5 rounded-full hover:bg-[#F3ECE1] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* A. Design Specs & Thumbnail */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 text-xs">
                  <div className="md:col-span-3 space-y-2">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Product Thumbnail *
                    </span>
                    <div className="aspect-[4/5] rounded-2xl border border-[#DFD6C7] bg-[#F3ECE1] overflow-hidden flex items-center justify-center">
                      {editingStudioDesign.images?.[0]?.url ? (
                        <img
                          src={editingStudioDesign.images[0].url}
                          alt="3D Design thumbnail"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] text-[#6B7280] px-4 text-center">
                          No thumbnail uploaded
                        </span>
                      )}
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#141414] text-white text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer hover:bg-[#9E7E52]">
                      <ImagePlus className="w-3.5 h-3.5" />
                      {studioThumbUploading ? 'Uploading...' : 'Upload Thumbnail'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleStudioThumbUpload}
                        className="hidden"
                        data-testid="studio-thumb-upload"
                      />
                    </label>
                  </div>

                  <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        3D T-Shirt / Design Name *
                      </span>
                      <input
                        required
                        value={editingStudioDesign.name || ''}
                        onChange={(e) =>
                          setEditingStudioDesign({ ...editingStudioDesign, name: e.target.value })
                        }
                        placeholder="e.g. Heavyweight Boxy 3D Custom Tee"
                        data-testid="studio-design-name"
                        className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#A68555]"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        Garment Type *
                      </span>
                      <select
                        value={editingStudioDesign.fit || 'oversized'}
                        onChange={(e) =>
                          setEditingStudioDesign({
                            ...editingStudioDesign,
                            fit: e.target.value as GarmentFit,
                          })
                        }
                        data-testid="studio-design-fit"
                        className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                      >
                        <option value="oversized">Oversized (Drop-Shoulder 3D Mesh)</option>
                        <option value="regular">Regular Fit (Classic Crew 3D Mesh)</option>
                        <option value="acid_wash">Acid Wash (Boxy Heavyweight 3D Mesh)</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        Weight (Grams) *
                      </span>
                      <input
                        required
                        type="number"
                        min={50}
                        value={editingStudioDesign.weight_grams ?? 250}
                        onChange={(e) =>
                          setEditingStudioDesign({
                            ...editingStudioDesign,
                            weight_grams: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                      />
                    </label>

                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        Product Description
                      </span>
                      <textarea
                        rows={2}
                        value={editingStudioDesign.description || ''}
                        onChange={(e) =>
                          setEditingStudioDesign({
                            ...editingStudioDesign,
                            description: e.target.value,
                          })
                        }
                        placeholder="250 GSM combed cotton optimized for high-definition front and back 3D printing."
                        className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                      />
                    </label>

                    <label className="inline-flex items-center gap-2 font-bold text-[#059669] cursor-pointer sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={editingStudioDesign.is_active ?? true}
                        onChange={(e) =>
                          setEditingStudioDesign({
                            ...editingStudioDesign,
                            is_active: e.target.checked,
                          })
                        }
                      />
                      <span>Enabled & Available in Customer 3D Studio (/customize)</span>
                    </label>
                  </div>
                </div>

                {/* B. Manage Available Colours for this 3D Design */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                        Available Colours for This 3D Design ({(editingStudioDesign.available_colors ?? []).length})
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        Select preset shades, adjust any hex swatch directly, or add a custom colour.
                      </span>
                    </div>
                  </div>

                  {/* Preset Colour Toggles */}
                  <div className="flex flex-wrap gap-2">
                    {STUDIO_COLOR_PRESETS.map((preset) => {
                      const active = (editingStudioDesign.available_colors ?? []).some(
                        (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                      );
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => toggleStudioColor(preset)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#141414] text-white border-[#141414]'
                              : 'bg-white text-[#5C564E] border-[#DFD6C7] hover:border-[#141414]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/25"
                            style={{ backgroundColor: preset.hex }}
                          />
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Editable Active Colours Chips */}
                  {(editingStudioDesign.available_colors ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(editingStudioDesign.available_colors ?? []).map((c) => (
                        <div
                          key={c.name}
                          className="inline-flex items-center gap-2 pl-2.5 pr-2 py-1.5 rounded-full bg-white border border-[#DFD6C7] text-xs font-bold"
                        >
                          <input
                            type="color"
                            value={c.hex}
                            onChange={(e) => updateStudioColorHex(c.name, e.target.value)}
                            title={`Edit hex for ${c.name}`}
                            className="w-5 h-5 rounded-full border-0 bg-transparent cursor-pointer"
                          />
                          <span>{c.name}</span>
                          <button
                            type="button"
                            onClick={() => toggleStudioColor(c)}
                            title="Remove colour"
                            className="p-0.5 rounded-full hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Custom Color via Picker */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={studioNewColorName}
                      onChange={(e) => setStudioNewColorName(e.target.value)}
                      placeholder="Custom colour name (e.g. Sage Olive)"
                      className="rounded-xl border border-[#DFD6C7] bg-white px-3 py-1.5 text-xs w-56"
                    />
                    <input
                      type="color"
                      value={studioNewColorHex}
                      onChange={(e) => setStudioNewColorHex(e.target.value)}
                      className="w-9 h-8 rounded-lg border border-[#DFD6C7] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={addCustomStudioColor}
                      className="px-4 py-1.5 rounded-full bg-[#141414] text-white text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer hover:bg-[#9E7E52]"
                    >
                      + Add Custom Colour
                    </button>
                  </div>
                </div>

                {/* B2. Fit Availability & Pricing (Regular Fit · Oversized Fit · Acid Wash) */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                      Fit Options & Pricing (Regular Fit · Oversized Fit · Acid Wash)
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      Enable or disable Regular Fit, Oversized Fit, and Acid Wash for this 3D design, set each fit&apos;s base price, and optionally override individual size prices per fit.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {(
                      [
                        { key: 'regular' as GarmentFit, title: 'Regular Fit' },
                        { key: 'oversized' as GarmentFit, title: 'Oversized Fit' },
                        { key: 'acid_wash' as GarmentFit, title: 'Acid Wash' },
                      ] as const
                    ).map((fitOpt) => {
                      const fp = editingStudioDesign.fit_pricing?.[fitOpt.key] ?? {
                        enabled: fitOpt.key !== 'acid_wash',
                        price: Number(editingStudioDesign.price ?? 549),
                        size_prices: {},
                      };
                      const activeSizes =
                        editingStudioDesign.available_sizes && editingStudioDesign.available_sizes.length > 0
                          ? editingStudioDesign.available_sizes
                          : ['S', 'M', 'L', 'XL', 'XXL'];
                      return (
                        <div
                          key={fitOpt.key}
                          className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                            fp.enabled
                              ? 'bg-white border-[#C8AE86]'
                              : 'bg-white/60 border-[#DFD6C7] opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#141414] cursor-pointer">
                              <input
                                type="checkbox"
                                data-testid={`studio-fit-enable-${fitOpt.key}`}
                                checked={fp.enabled}
                                onChange={(e) =>
                                  updateStudioFitOption(fitOpt.key, {
                                    enabled: e.target.checked,
                                  })
                                }
                                className="w-4 h-4 accent-[#9E7E52]"
                              />
                              <span>{fitOpt.title}</span>
                            </label>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                fp.enabled
                                  ? 'bg-[#E3F5EC] text-[#059669]'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {fp.enabled ? 'Available' : 'Disabled'}
                            </span>
                          </div>

                          <label className="block space-y-1 text-xs">
                            <span className="uppercase tracking-[0.1em] font-semibold text-[#5C564E] block">
                              {fitOpt.title} Price (₹) *
                            </span>
                            <input
                              type="number"
                              min={1}
                              disabled={!fp.enabled}
                              data-testid={`studio-fit-price-${fitOpt.key}`}
                              value={fp.price}
                              onChange={(e) =>
                                updateStudioFitOption(fitOpt.key, {
                                  price: Math.max(1, Number(e.target.value)),
                                })
                              }
                              className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3 py-2 text-sm font-bold disabled:opacity-50"
                            />
                          </label>

                          {fp.enabled && activeSizes.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#8C6B3F] block">
                                Size-Wise {fitOpt.title} Prices (blank = ₹{fp.price})
                              </span>
                              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                                {activeSizes.map((sz) => (
                                  <label key={sz} className="block space-y-0.5 text-[10px]">
                                    <span className="font-bold text-[#5C564E] block">{sz}</span>
                                    <input
                                      type="number"
                                      min={1}
                                      data-testid={`studio-fit-size-price-${fitOpt.key}-${sz}`}
                                      value={fp.size_prices?.[sz] ?? ''}
                                      onChange={(e) =>
                                        updateStudioFitSizePrice(fitOpt.key, sz, e.target.value)
                                      }
                                      placeholder={String(fp.price)}
                                      className="w-full rounded-lg border border-[#DFD6C7] bg-white px-2 py-1 text-[11px] font-bold"
                                    />
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* C. Sizes and Individual Prices */}
                <div className="rounded-2xl bg-[#F3ECE1] border border-[#E4D9C8] p-4 space-y-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#141414] block">
                      Sizes & Individual Prices (₹) *
                    </span>
                    <span className="text-[11px] text-[#6B7280]">
                      Enable sizes for this 3D design and enter the exact selling price for each size.
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    {ALL_SIZES.map((sz) => {
                      const enabled = (editingStudioDesign.available_sizes ?? []).includes(sz);
                      const szPrice = editingStudioDesign.size_prices?.[sz] ?? 499;
                      return (
                        <div
                          key={sz}
                          className={`rounded-xl border p-3 space-y-2 transition-colors ${
                            enabled
                              ? 'bg-white border-[#A68555]'
                              : 'bg-white/50 border-[#DFD6C7] opacity-60'
                          }`}
                        >
                          <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                            <span>{sz}</span>
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={() => toggleStudioSize(sz)}
                            />
                          </label>
                          {enabled && (
                            <label className="block space-y-1">
                              <span className="text-[10px] uppercase tracking-[0.08em] text-[#8C6B3F] font-semibold block">
                                Price (₹)
                              </span>
                              <input
                                required
                                type="number"
                                min={1}
                                value={szPrice}
                                onChange={(e) =>
                                  setEditingStudioDesign({
                                    ...editingStudioDesign,
                                    size_prices: {
                                      ...(editingStudioDesign.size_prices ?? {}),
                                      [sz]: Math.max(1, Number(e.target.value)),
                                    },
                                  })
                                }
                                data-testid={`studio-size-price-${sz}`}
                                className="w-full rounded-lg border border-[#DFD6C7] px-2 py-1.5 text-xs font-bold text-[#141414]"
                              />
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    data-testid="save-3d-design-button"
                    className="px-7 py-3 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer shadow-sm"
                  >
                    Save 3D T-Shirt Design
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStudioDesign(null)}
                    className="px-6 py-3 rounded-full border border-[#DFD6C7] text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Existing 3D Studio Products List */}
            {adminStudioProducts.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-12 text-center text-sm text-[#5C564E]">
                No 3D Studio T-shirt designs configured yet. Click <strong>Add 3D T-Shirt Design</strong> above to publish garments to <code className="font-mono">/customize</code>.
              </div>
            ) : (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F3ECE1] border-b border-[#E4D9C8] uppercase tracking-[0.14em] text-[#5C564E]">
                    <tr>
                      <th className="p-4">3D Design</th>
                      <th className="p-4">Type & Weight</th>
                      <th className="p-4">Available Colours</th>
                      <th className="p-4">Sizes & Individual Prices</th>
                      <th className="p-4">Availability</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4D9C8]">
                    {adminStudioProducts.map((p) => (
                      <tr key={p.id} data-testid={`studio-row-${p.slug}`}>
                        <td className="p-4 font-medium flex items-center gap-3">
                          <img
                            src={p.images[0]?.url || '/images/hanging-plain-duo.jpg'}
                            alt={p.name}
                            className="w-11 h-14 rounded-lg object-cover border border-[#E4D9C8]"
                          />
                          <div>
                            <p className="font-bold text-[#141414]">{p.name}</p>
                            <p className="text-[11px] text-[#6B7280] line-clamp-1 max-w-xs">
                              {p.description}
                            </p>
                          </div>
                        </td>
                        <td className="p-4 capitalize text-[#5C564E]">
                          <p className="font-semibold text-[#141414]">{p.fit} Fit</p>
                          <p className="text-[11px]">{p.weight_grams}g</p>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap items-center gap-1.5 max-w-[180px]">
                            {p.available_colors.map((c) => (
                              <span
                                key={c.name}
                                title={c.name}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3ECE1] text-[10px] font-semibold"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/25"
                                  style={{ backgroundColor: c.hex }}
                                />
                                {c.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="space-y-1.5 max-w-[280px]">
                            {p.fit_pricing && (
                              <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                                <span className="px-2 py-0.5 rounded-md bg-[#F3ECE1] text-[#141414]">
                                  Reg: {p.fit_pricing.regular.enabled ? `₹${p.fit_pricing.regular.price}` : 'Off'}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-[#F3ECE1] text-[#141414]">
                                  Ov: {p.fit_pricing.oversized.enabled ? `₹${p.fit_pricing.oversized.price}` : 'Off'}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-[#F3ECE1] text-[#141414]">
                                  Acid Wash: {p.fit_pricing.acid_wash?.enabled ? `₹${p.fit_pricing.acid_wash.price}` : 'Off'}
                                </span>
                              </div>
                            )}
                            <div className="flex flex-wrap gap-1.5">
                              {p.available_sizes.map((sz) => {
                                const szP = p.size_prices?.[sz] ?? p.price;
                                return (
                                  <span
                                    key={sz}
                                    className="px-2 py-0.5 rounded-md bg-[#FBF8F3] border border-[#E4D9C8] text-[10px] font-bold"
                                  >
                                    {sz}: ₹{szP}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => toggleProductPublish(p.id, !(p.is_active !== false))}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer ${
                              p.is_active !== false
                                ? 'bg-[#E3F5EC] text-[#059669]'
                                : 'bg-[#F3ECE1] text-[#6B7280]'
                            }`}
                          >
                            {p.is_active !== false ? 'Enabled in /customize' : 'Disabled'}
                          </button>
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            type="button"
                            aria-label="Edit 3D design"
                            onClick={() => openEditStudioDesignForm(p)}
                            className="p-2 rounded-xl border border-[#DFD6C7] hover:border-[#141414] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete 3D design"
                            onClick={() => deleteProduct(p.id)}
                            className="p-2 rounded-xl border border-[#DFD6C7] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 6. 3D ORDERS — DEDICATED 3D CUSTOMIZATION ORDER MANAGEMENT */}
        {activeTab === 'orders3d' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                3D Orders — Custom Studio Queue ({filteredStudio3dOrders.length})
              </h1>
              <p className="text-xs text-[#5C564E] mt-1">
                Orders placed through the 3D Customization Studio. Inspect selected designs, size
                prices, customer details, download original front/back artwork for printing, and manage
                order & price confirmation status.
              </p>
            </div>

            <OrderSalesAnalyticsBar
              allOrders={studio3dOrders}
              filteredOrders={filteredStudio3dOrders}
              filter={studioOrderFilter}
              onFilterChange={setStudioOrderFilter}
            />

            {filteredStudio3dOrders.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-12 text-center text-sm text-[#5C564E]">
                {studio3dOrders.length === 0
                  ? 'No orders have been placed through the 3D Customization Studio yet.'
                  : 'No 3D custom orders match the selected day or month filter.'}
              </div>
            ) : (
              <div className="space-y-6">
                {filteredStudio3dOrders.map((ord) => {
                  const draft = orderPriceDrafts[ord.id] ?? {
                    finalPrice: String(ord.approved_final_price ?? ord.grand_total),
                    notes: ord.admin_price_notes ?? '',
                  };
                  const paymentLink = `${window.location.origin}/pay-order/${ord.order_number}`;
                  const customerWaHref = buildWhatsAppUrl(
                    ord.mobile_number,
                    `Hello ${ord.customer_name}, regarding your DUO FASHIONS 3D Order ${ord.order_number}: final confirmed total is ₹${draft.finalPrice}. Complete online payment here: ${paymentLink}`
                  );

                  return (
                    <div
                      key={ord.id}
                      className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs"
                      data-testid="admin-3d-order-card"
                    >
                      {/* 3D Order Header: Order ID, Date, Totals, Payment Status & Order Status */}
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4D9C8] pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#141414]">
                              3D Order: {ord.order_number}
                            </span>
                            <span
                              className={`px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] ${
                                ord.payment_status === 'paid'
                                  ? 'bg-[#E3F5EC] text-[#059669]'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              Payment: {ord.payment_status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B7280] mt-1">
                            Order Date: {new Date(ord.created_at).toLocaleString()} · Shipping: ₹
                            {ord.shipping_charge.toLocaleString('en-IN')} · Total:{' '}
                            <strong className="text-[#141414]">
                              ₹{ord.grand_total.toLocaleString('en-IN')}
                            </strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => downloadOrderAddressSlip(ord)}
                            data-testid={`download-address-${ord.order_number}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F3ECE1] border border-[#DFD6C7] text-[11px] font-bold uppercase tracking-[0.12em] text-[#141414] hover:border-[#A68555] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> Address Slip
                          </button>

                          <select
                            value={ord.order_status}
                            onChange={(e) =>
                              updateOrderStatus(ord.id, e.target.value as OrderStatus)
                            }
                            aria-label={`Order status for ${ord.order_number}`}
                            className="rounded-full border border-[#141414] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.12em] bg-white"
                          >
                            <option value="pending">Pending</option>
                            <option value="price_confirmation_required">
                              Price Confirmation Required
                            </option>
                            <option value="price_approved">Price Approved (Awaiting Pay)</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="printing">Printing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>

                          <button
                            type="button"
                            data-testid={`erase-3d-order-${ord.order_number}`}
                            onClick={async () => {
                              if (
                                window.confirm(
                                  `Erase 3D order ${ord.order_number}? This permanently deletes the order record.`
                                )
                              ) {
                                await deleteOrder(ord.id);
                              }
                            }}
                            title="Erase 3D order"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-200 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Erase
                          </button>
                        </div>
                      </div>

                      {/* Customer Details & Delivery Address */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                          <p className="uppercase tracking-[0.14em] font-bold text-[#8C6D46]">
                            Customer Contact
                          </p>
                          <p className="font-bold text-sm text-[#141414]">{ord.customer_name}</p>
                          <p className="text-[#5C564E]">Mobile: {ord.mobile_number}</p>
                          <p className="text-[#5C564E]">Email: {ord.email || 'Not provided'}</p>
                        </div>

                        <div className="rounded-2xl bg-[#F3ECE1] p-4 space-y-1">
                          <p className="inline-flex items-center gap-1 uppercase tracking-[0.14em] font-bold text-[#8C6B3F]">
                            <MapPin className="w-3.5 h-3.5" /> Delivery Address
                          </p>
                          <p className="text-[#141414] font-medium leading-relaxed">
                            {ord.full_address}, {ord.city}, {ord.state} — {ord.pincode}
                          </p>
                          <p className="text-[11px] text-[#5C564E]">
                            Weight: {ord.total_weight_grams}g · Shipping: ₹{ord.shipping_charge} ·
                            Total: ₹{ord.grand_total.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>

                      {/* Custom Price Confirmation Controls */}
                      <div className="rounded-2xl border border-[#E4D9C8] bg-[#FAF6EE] p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end text-xs">
                        <label className="lg:col-span-3 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C564E] block">
                            Final Confirmed Total (₹)
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={draft.finalPrice}
                            onChange={(e) =>
                              setOrderPriceDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, finalPrice: e.target.value },
                              }))
                            }
                            className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-sm font-bold"
                          />
                        </label>

                        <label className="lg:col-span-4 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C564E] block">
                            Print Complexity / Price Note
                          </span>
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              setOrderPriceDrafts((prev) => ({
                                ...prev,
                                [ord.id]: { ...draft, notes: e.target.value },
                              }))
                            }
                            placeholder="e.g. Oversized DTF back graphic quote confirmed"
                            className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                          />
                        </label>

                        <div className="lg:col-span-5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateOrderPriceApproval(ord.id, {
                                priceConfirmationRequired: true,
                                adminPriceNotes: draft.notes,
                                orderStatus: 'price_confirmation_required',
                              })
                            }
                            className="px-3.5 py-2 rounded-full border border-amber-400 bg-amber-50 text-amber-900 font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Clock className="w-3 h-3" /> Require Confirmation
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateOrderPriceApproval(ord.id, {
                                priceConfirmationRequired: false,
                                approvedFinalPrice: Number(draft.finalPrice || ord.grand_total),
                                adminPriceNotes: draft.notes,
                                orderStatus: 'price_approved',
                              })
                            }
                            className="px-3.5 py-2 rounded-full bg-[#141414] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1 cursor-pointer hover:bg-[#9E7E52]"
                          >
                            <Check className="w-3 h-3" /> Approve Final Price
                          </button>

                          <a
                            href={customerWaHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 rounded-full bg-[#25D366] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp Customer
                          </a>

                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(paymentLink)}
                            className="px-3 py-2 rounded-full bg-white border border-[#DFD6C7] text-[#141414] font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Pay Link
                          </button>
                        </div>
                      </div>

                      {/* Ordered 3D Items + Original Artwork + Final Previews */}
                      <div className="space-y-4">
                        {ord.items.map((item) => {
                          const cd = item.custom_design;
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3] p-4 space-y-4"
                              data-testid="admin-custom-design-card"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div>
                                  <p className="font-bold text-sm text-[#141414]">
                                    {item.product_name}
                                  </p>
                                  <p className="text-[#5C564E] mt-0.5">
                                    Colour: <strong>{item.color_name}</strong> · Size:{' '}
                                    <strong>{item.size}</strong> · Selected Size Price:{' '}
                                    <strong>₹{item.unit_price.toLocaleString('en-IN')}</strong> ·
                                    Quantity: <strong>{item.quantity}</strong> · Line Total:{' '}
                                    <strong>₹{item.line_total.toLocaleString('en-IN')}</strong>
                                  </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] bg-[#141414] text-white px-3.5 py-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/40"
                                    style={{ backgroundColor: item.color_hex }}
                                  />
                                  {item.color_name}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
                                {/* Front Uploaded & Cutout */}
                                <div className="rounded-2xl bg-white border border-[#E4D9C8] p-3.5 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8C6B3F]">
                                      Custom Front Artwork
                                    </p>
                                    {cd?.processed_front_url && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#E3F5EC] text-[#059669] text-[9px] font-bold uppercase">
                                        BG Removed
                                      </span>
                                    )}
                                  </div>
                                  <div className="aspect-square rounded-xl bg-[#F3ECE1] checkerboard-bg flex items-center justify-center overflow-hidden">
                                    {cd?.processed_front_url || cd?.original_front_url ? (
                                      <img
                                        src={cd.processed_front_url || cd.original_front_url || ''}
                                        alt="Front artwork"
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <span className="text-slate-400">None</span>
                                    )}
                                  </div>
                                  <div className="space-y-1.5">
                                    {cd?.processed_front_url && (
                                      <button
                                        type="button"
                                        data-testid="download-front-cutout"
                                        onClick={() =>
                                          downloadArtwork(
                                            cd.processed_front_url,
                                            `${ord.order_number}-front-bg-removed.png`
                                          )
                                        }
                                        className="w-full py-2 rounded-full bg-[#059669] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#047857]"
                                      >
                                        <Download className="w-3 h-3" /> Download Cutout (No BG)
                                      </button>
                                    )}
                                    {cd?.original_front_url && (
                                      <button
                                        type="button"
                                        data-testid="download-front-original"
                                        onClick={() =>
                                          downloadArtwork(
                                            cd.original_front_url,
                                            `${ord.order_number}-front-original.png`
                                          )
                                        }
                                        className="w-full py-2 rounded-full bg-[#9E7E52] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#856840]"
                                      >
                                        <Download className="w-3 h-3" /> Download Original
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Final Front Design Preview */}
                                <div className="rounded-2xl bg-white border border-[#E4D9C8] p-3.5 space-y-2.5 flex flex-col justify-between">
                                  <div className="space-y-2">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8C6B3F]">
                                      Final Front Preview
                                    </p>
                                    <div className="aspect-square rounded-xl bg-[#F3ECE1] flex items-center justify-center overflow-hidden">
                                      {cd?.final_front_preview_url ? (
                                        <img
                                          src={cd.final_front_preview_url}
                                          alt="Final front preview"
                                          className="w-full h-full object-contain"
                                        />
                                      ) : (
                                        <span className="text-slate-400">None</span>
                                      )}
                                    </div>
                                  </div>
                                  {cd?.final_front_preview_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadArtwork(
                                          cd.final_front_preview_url,
                                          `${ord.order_number}-front-preview.png`
                                        )
                                      }
                                      className="w-full py-2 rounded-full border border-[#DFD6C7] text-[#141414] font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:border-[#141414]"
                                    >
                                      <Download className="w-3 h-3" /> Download Preview
                                    </button>
                                  )}
                                </div>

                                {/* Back Uploaded & Cutout */}
                                <div className="rounded-2xl bg-white border border-[#E4D9C8] p-3.5 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7C3AED]">
                                      Custom Back Artwork
                                    </p>
                                    {cd?.processed_back_url && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#E3F5EC] text-[#059669] text-[9px] font-bold uppercase">
                                        BG Removed
                                      </span>
                                    )}
                                  </div>
                                  <div className="aspect-square rounded-xl bg-[#F3ECE1] checkerboard-bg flex items-center justify-center overflow-hidden">
                                    {cd?.processed_back_url || cd?.original_back_url ? (
                                      <img
                                        src={cd.processed_back_url || cd.original_back_url || ''}
                                        alt="Back artwork"
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <span className="text-slate-400">None</span>
                                    )}
                                  </div>
                                  <div className="space-y-1.5">
                                    {cd?.processed_back_url && (
                                      <button
                                        type="button"
                                        data-testid="download-back-cutout"
                                        onClick={() =>
                                          downloadArtwork(
                                            cd.processed_back_url,
                                            `${ord.order_number}-back-bg-removed.png`
                                          )
                                        }
                                        className="w-full py-2 rounded-full bg-[#059669] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#047857]"
                                      >
                                        <Download className="w-3 h-3" /> Download Cutout (No BG)
                                      </button>
                                    )}
                                    {cd?.original_back_url && (
                                      <button
                                        type="button"
                                        data-testid="download-back-original"
                                        onClick={() =>
                                          downloadArtwork(
                                            cd.original_back_url,
                                            `${ord.order_number}-back-original.png`
                                          )
                                        }
                                        className="w-full py-2 rounded-full bg-[#141414] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#9E7E52]"
                                      >
                                        <Download className="w-3 h-3" /> Download Original
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Final Back Preview */}
                                <div className="rounded-2xl bg-white border border-[#E4D9C8] p-3.5 space-y-2.5 flex flex-col justify-between">
                                  <div className="space-y-2">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7C3AED]">
                                      Final Back Preview
                                    </p>
                                    <div className="aspect-square rounded-xl bg-[#F3ECE1] flex items-center justify-center overflow-hidden">
                                      {cd?.final_back_preview_url ? (
                                        <img
                                          src={cd.final_back_preview_url}
                                          alt="Final back preview"
                                          className="w-full h-full object-contain"
                                        />
                                      ) : (
                                        <span className="text-slate-400">None</span>
                                      )}
                                    </div>
                                  </div>
                                  {cd?.final_back_preview_url && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadArtwork(
                                          cd.final_back_preview_url,
                                          `${ord.order_number}-back-preview.png`
                                        )
                                      }
                                      className="w-full py-2 rounded-full border border-[#DFD6C7] text-[#141414] font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:border-[#141414]"
                                    >
                                      <Download className="w-3 h-3" /> Download Preview
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 7. OFFERS, SIZE CHARTS, TRUST BAR & EXPERIENCE */}
        {activeTab === 'storefront' && <StorefrontSettingsPanel />}

        {/* 8. CONTACT, DELIVERY ESTIMATE & WHATSAPP BUSINESS SETTINGS */}
        {activeTab === 'customizer' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  Business Contact, Delivery & WhatsApp Settings
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Configure your public business email, support phone, global delivery time
                  estimation, custom print surcharge, and live floating WhatsApp number.
                </p>
              </div>
              {settingsSavedToast && (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E3F5EC] text-[#059669] text-xs font-bold">
                  <Check className="w-4 h-4" /> Saved & Synced
                </span>
              )}
            </div>

            {/* Business Contact, Delivery Estimation, Custom Surcharge & WhatsApp Business Settings */}
            <div className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs text-xs">
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Business Contact, Delivery Estimate, Print Pricing & WhatsApp Settings
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Public Business Contact Email
                  </span>
                  <input
                    type="email"
                    data-testid="admin-support-email-input"
                    value={siteSettings.support_email}
                    onChange={(e) => {
                      updateSiteSettings({
                        ...siteSettings,
                        support_email: e.target.value,
                      });
                      setSettingsSavedToast(true);
                      setTimeout(() => setSettingsSavedToast(false), 1800);
                    }}
                    placeholder="duofashion2410@gmail.com"
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Public Support Phone
                  </span>
                  <input
                    type="tel"
                    data-testid="admin-support-phone-input"
                    value={siteSettings.support_phone}
                    onChange={(e) => {
                      updateSiteSettings({
                        ...siteSettings,
                        support_phone: e.target.value,
                      });
                      setSettingsSavedToast(true);
                      setTimeout(() => setSettingsSavedToast(false), 1800);
                    }}
                    placeholder="+91 82206 20121"
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Default Delivery Estimate (PDP & Checkout)
                  </span>
                  <input
                    type="text"
                    data-testid="admin-delivery-estimate-input"
                    value={siteSettings.default_delivery_estimate ?? '5–8 Business Days'}
                    onChange={(e) => {
                      updateSiteSettings({
                        ...siteSettings,
                        default_delivery_estimate: e.target.value,
                      });
                      setSettingsSavedToast(true);
                      setTimeout(() => setSettingsSavedToast(false), 1800);
                    }}
                    placeholder="5–8 Business Days"
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Custom Printing Surcharge (₹)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={siteSettings.customization_surcharge}
                    onChange={(e) =>
                      updateSiteSettings({
                        ...siteSettings,
                        customization_surcharge: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Business WhatsApp Number (Floating Button)
                  </span>
                  <input
                    type="tel"
                    data-testid="admin-whatsapp-number-input"
                    value={siteSettings.whatsapp_number ?? '8220620121'}
                    onChange={(e) => {
                      updateSiteSettings({
                        ...siteSettings,
                        whatsapp_number: e.target.value,
                      });
                      setSettingsSavedToast(true);
                      setTimeout(() => setSettingsSavedToast(false), 1800);
                    }}
                    placeholder="8220620121"
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-bold"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Default WhatsApp Pre-Filled Message
                  </span>
                  <input
                    type="text"
                    value={
                      siteSettings.whatsapp_message ??
                      'Hello DUO FASHIONS, I need help with your T-shirt products and customization.'
                    }
                    onChange={(e) =>
                      updateSiteSettings({
                        ...siteSettings,
                        whatsapp_message: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <label className="space-y-1.5 sm:col-span-2">
                  <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                    Top Announcement Banner
                  </span>
                  <input
                    type="text"
                    value={siteSettings.announcement_text}
                    onChange={(e) =>
                      updateSiteSettings({
                        ...siteSettings,
                        announcement_text: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2.5 text-sm"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* 7. REGIONAL & WEIGHT-BASED SHIPPING MANAGEMENT */}
        {activeTab === 'shipping' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  Regional & Weight-Based Shipping Management
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Configure State, City+State (Bangalore / Hyderabad), North India zone, and gram
                  weight slabs. Unconfigured weight ranges never fall back to incorrect flat rates.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingRule({
                    name: '',
                    region_type: 'state',
                    state_name: 'Tamil Nadu',
                    city_name: null,
                    min_weight_grams: 0,
                    max_weight_grams: 1000,
                    base_charge: 60,
                    extra_weight_step_grams: null,
                    extra_charge_per_step: null,
                    is_active: true,
                    sort_order: shippingRules.length + 1,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Shipping Rule
              </button>
            </div>

            <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <Scale className="w-4 h-4 text-[#8C6B3F]" />
                <span className="uppercase tracking-[0.14em] font-semibold text-[#5C564E]">
                  Live Regional Tester:
                </span>
                <select
                  value={testState}
                  onChange={(e) => setTestState(e.target.value)}
                  className="rounded-xl border border-[#DFD6C7] px-3 py-1.5 text-xs font-semibold bg-[#FBF8F3]"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={testCity}
                  onChange={(e) => setTestCity(e.target.value)}
                  placeholder="City (e.g. Bangalore)"
                  className="rounded-xl border border-[#DFD6C7] px-3 py-1.5 w-36 text-xs font-semibold"
                />
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={testWeightGrams}
                  onChange={(e) => setTestWeightGrams(Number(e.target.value))}
                  className="rounded-xl border border-[#DFD6C7] px-3 py-1.5 w-24 text-sm font-bold"
                />
                <span>grams</span>
              </div>
              <div className="text-xs text-right">
                <p className="text-[#6B7280]">{testShippingPreview.breakdownText}</p>
                <p
                  className={`font-display text-lg font-bold ${
                    testShippingPreview.shippingAvailable ? 'text-[#141414]' : 'text-red-700'
                  }`}
                >
                  {testShippingPreview.shippingAvailable
                    ? `Shipping Charge: ₹${testShippingPreview.shippingCharge}`
                    : 'Rate Unavailable (Add Slab Above)'}
                </p>
              </div>
            </div>

            {editingRule && (
              <form
                onSubmit={handleSaveShippingRule}
                className="rounded-[22px] bg-white border border-[#A68555] p-6 space-y-4 text-xs shadow-sm"
              >
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em]">
                  {editingRule.id ? 'Edit Shipping Rule' : 'New Shipping Rule'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Rule Name *
                    </span>
                    <input
                      required
                      value={editingRule.name || ''}
                      onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                      placeholder="e.g. Kerala (Above 1 KG)"
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Region Match Type *
                    </span>
                    <select
                      value={editingRule.region_type || 'state'}
                      onChange={(e) =>
                        setEditingRule({
                          ...editingRule,
                          region_type: e.target.value as ShippingRegionType,
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="state">State-Wide (e.g. Tamil Nadu / Kerala)</option>
                      <option value="city_state">City + State (e.g. Bangalore / Hyderabad)</option>
                      <option value="zone_north">North India Zone</option>
                      <option value="weight_only">Universal Fallback (All States)</option>
                    </select>
                  </label>

                  {(editingRule.region_type ?? 'state') !== 'weight_only' && (
                    <label className="space-y-1">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        State / Zone *
                      </span>
                      <input
                        required
                        value={editingRule.state_name || ''}
                        onChange={(e) =>
                          setEditingRule({ ...editingRule, state_name: e.target.value })
                        }
                        placeholder="Tamil Nadu / Karnataka / North India"
                        className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                      />
                    </label>
                  )}

                  {editingRule.region_type === 'city_state' && (
                    <label className="space-y-1">
                      <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                        City Name *
                      </span>
                      <input
                        required
                        value={editingRule.city_name || ''}
                        onChange={(e) =>
                          setEditingRule({ ...editingRule, city_name: e.target.value })
                        }
                        placeholder="Bangalore or Hyderabad"
                        className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                      />
                    </label>
                  )}

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Min Weight (Grams) *
                    </span>
                    <input
                      required
                      type="number"
                      min={0}
                      value={editingRule.min_weight_grams ?? 0}
                      onChange={(e) =>
                        setEditingRule({
                          ...editingRule,
                          min_weight_grams: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Max Weight (Blank = Unlimited)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editingRule.max_weight_grams ?? ''}
                      onChange={(e) =>
                        setEditingRule({
                          ...editingRule,
                          max_weight_grams:
                            e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="1000 or leave blank"
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Delivery Charge (₹) *
                    </span>
                    <input
                      required
                      type="number"
                      min={0}
                      value={editingRule.base_charge ?? 0}
                      onChange={(e) =>
                        setEditingRule({ ...editingRule, base_charge: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Extra Step Weight (Grams, Optional)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editingRule.extra_weight_step_grams ?? ''}
                      onChange={(e) =>
                        setEditingRule({
                          ...editingRule,
                          extra_weight_step_grams:
                            e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="e.g. 500"
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="uppercase tracking-[0.12em] font-semibold text-[#5C564E] block">
                      Extra Charge Per Step (₹, Optional)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editingRule.extra_charge_per_step ?? ''}
                      onChange={(e) =>
                        setEditingRule({
                          ...editingRule,
                          extra_charge_per_step:
                            e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="e.g. 50"
                      className="w-full rounded-xl border border-[#DFD6C7] px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRule.is_active ?? true}
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, is_active: e.target.checked })
                    }
                  />
                  <span>Rule Active</span>
                </label>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-[#9E7E52] text-white font-bold uppercase tracking-[0.14em] hover:bg-[#856840] cursor-pointer"
                  >
                    Save Shipping Rule
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingRule(null)}
                    className="px-6 py-2.5 rounded-full border border-[#DFD6C7] font-bold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-[22px] bg-white border border-[#E4D9C8] overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3ECE1] border-b border-[#E4D9C8] uppercase tracking-[0.14em] text-[#5C564E]">
                  <tr>
                    <th className="p-4">Slab Name</th>
                    <th className="p-4">Region / Location</th>
                    <th className="p-4">Weight Range</th>
                    <th className="p-4">Delivery Charge</th>
                    <th className="p-4">Extra Weight Fee</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D9C8]">
                  {shippingRules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="p-4 font-medium">{rule.name}</td>
                      <td className="p-4 text-[#5C564E]">
                        {rule.region_type === 'city_state'
                          ? `${rule.city_name}, ${rule.state_name}`
                          : rule.region_type === 'zone_north'
                            ? 'North India Zone'
                            : rule.state_name || 'All Locations'}
                      </td>
                      <td className="p-4">
                        {rule.min_weight_grams}g –{' '}
                        {rule.max_weight_grams !== null ? `${rule.max_weight_grams}g` : 'Above'}
                      </td>
                      <td className="p-4 font-semibold">₹{rule.base_charge}</td>
                      <td className="p-4 text-neutral-600">
                        {rule.extra_weight_step_grams && rule.extra_charge_per_step
                          ? `+₹${rule.extra_charge_per_step} / ${rule.extra_weight_step_grams}g`
                          : 'Flat Slab'}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => saveShippingRule({ ...rule, is_active: !rule.is_active })}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer ${
                            rule.is_active
                              ? 'bg-[#E3F5EC] text-[#059669]'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {rule.is_active && <Check className="w-3 h-3" />}
                          {rule.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td className="p-4 text-right space-x-2">
                        <button
                          type="button"
                          aria-label="Edit shipping rule"
                          onClick={() => setEditingRule(rule)}
                          className="p-1.5 rounded-xl border border-[#DFD6C7] hover:border-black cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete shipping rule"
                          onClick={() => deleteShippingRule(rule.id)}
                          className="p-1.5 rounded-xl border border-[#DFD6C7] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
