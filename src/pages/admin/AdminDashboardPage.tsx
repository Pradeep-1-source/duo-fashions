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
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import {
  buildWhatsAppUrl,
  calculateShippingByWeight,
  INDIAN_STATES,
} from '../../lib/shipping';
import { STANDARD_COLORS } from '../../data/seedCatalog';
import {
  Category,
  ColorOption,
  GarmentFit,
  OrderRecord,
  OrderStatus,
  Product,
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
  | 'designs'
  | 'customizer'
  | 'shipping';

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const {
    adminProducts,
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

  // KPI Metrics
  const stats = useMemo(() => {
    const totalRevenue = orders
      .filter((o) => o.payment_status === 'paid')
      .reduce((sum, o) => sum + o.grand_total, 0);
    const pendingOrders = orders.filter((o) => o.order_status === 'pending').length;
    const customOrders = orders.filter((o) => o.items.some((i) => i.is_customized)).length;
    const uniqueCustomers = new Set(orders.map((o) => o.mobile_number)).size;

    return {
      totalOrders: orders.length,
      totalRevenue,
      totalProducts: adminProducts.length,
      pendingOrders,
      customOrders,
      uniqueCustomers,
    };
  }, [orders, adminProducts]);

  const customOrderItems = useMemo(() => {
    const rows: Array<{
      order: OrderRecord;
      orderNumber: string;
      customerName: string;
      createdAt: string;
      item: OrderRecord['items'][number];
    }> = [];
    for (const o of orders) {
      for (const item of o.items) {
        if (item.is_customized) {
          rows.push({
            order: o,
            orderNumber: o.order_number,
            customerName: o.customer_name,
            createdAt: o.created_at,
            item,
          });
        }
      }
    }
    return rows;
  }, [orders]);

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

    const fullProduct: Product = {
      id: editingProduct.id || `prod-${Date.now()}`,
      category_id: cat?.id || 'cat-oversized',
      category_name: cat?.name || 'Oversized T-shirts',
      category_slug: cat?.slug || 'oversized-t-shirts',
      name: editingProduct.name,
      slug,
      description: editingProduct.description || '',
      base_price: Number(editingProduct.base_price ?? editingProduct.price ?? 1299),
      price: Number(editingProduct.price ?? 1299),
      size_prices: editingProduct.size_prices ?? {},
      compare_at_price: editingProduct.compare_at_price
        ? Number(editingProduct.compare_at_price)
        : undefined,
      weight_grams: Number(editingProduct.weight_grams ?? 250),
      delivery_estimate: editingProduct.delivery_estimate?.trim() || undefined,
      fit: (editingProduct.fit as GarmentFit) || 'oversized',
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
    const slug =
      editingCategory.slug?.trim() ||
      editingCategory.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    await saveCategory({
      id: editingCategory.id || `cat-${Date.now()}`,
      name: editingCategory.name.trim(),
      slug,
      description: editingCategory.description?.trim() || '',
      display_order: Number(editingCategory.display_order ?? categories.length + 1),
      image_url: editingCategory.image_url,
    });
    setEditingCategory(null);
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

  const exportAllOrdersCsv = () => {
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
    const rows = orders.map((o) =>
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
                { id: 'designs', label: 'Custom Designs', icon: Palette },
                { id: 'customizer', label: '3D Studio, Delivery & WA', icon: Sliders },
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
              {orders.length > 0 && (
                <button
                  type="button"
                  onClick={exportAllOrdersCsv}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141414] text-white font-bold text-xs uppercase tracking-[0.14em] hover:bg-[#9E7E52] transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Export All Addresses (CSV)
                </button>
              )}
            </div>

            {orders.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-12 text-center text-sm text-[#5C564E]">
                No orders placed yet. Complete a guest checkout to inspect live orders and download
                customer addresses here.
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((ord) => (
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

        {/* 5. CUSTOM DESIGN MANAGEMENT */}
        {activeTab === 'designs' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                Custom Design Print Queue
              </h1>
              <p className="text-xs text-[#5C564E] mt-1">
                Review final front/back previews and download original high-res uploaded artwork
                for production printing.
              </p>
            </div>

            {customOrderItems.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E4D9C8] p-12 text-center text-sm text-[#5C564E]">
                No custom-printed T-shirt orders received yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6">
                {customOrderItems.map(({ order, orderNumber, customerName, item }) => {
                  const cd = item.custom_design;
                  const draft = orderPriceDrafts[order.id] ?? {
                    finalPrice: String(order.approved_final_price ?? order.grand_total),
                    notes: order.admin_price_notes ?? '',
                  };
                  const paymentLink = `${window.location.origin}/pay-order/${orderNumber}`;
                  const customerWaHref = buildWhatsAppUrl(
                    order.mobile_number,
                    `Hello ${customerName}, regarding your DUO FASHIONS Custom Order ${orderNumber}: final confirmed total is ₹${draft.finalPrice}. Complete online payment here: ${paymentLink}`
                  );

                  return (
                    <div
                      key={item.id}
                      className="rounded-[22px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs"
                      data-testid="admin-custom-design-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4D9C8] pb-3">
                        <div>
                          <p className="font-mono text-sm font-bold">
                            {orderNumber} — {customerName} ({order.mobile_number})
                          </p>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            {item.product_name} · Colour: {item.color_name} · Size: {item.size} ·
                            Qty: {item.quantity} · Current Total: ₹
                            {order.grand_total.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] ${
                              order.order_status === 'price_confirmation_required'
                                ? 'bg-amber-100 text-amber-800'
                                : order.order_status === 'price_approved'
                                  ? 'bg-[#E3F5EC] text-[#059669]'
                                  : 'bg-[#F3ECE1] text-[#5C564E]'
                            }`}
                          >
                            {order.order_status.replace(/_/g, ' ')}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] bg-[#141414] text-white px-3.5 py-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-white/40"
                              style={{ backgroundColor: item.color_hex }}
                            />
                            {item.color_name}
                          </span>
                        </div>
                      </div>

                      {/* Price Confirmation & WhatsApp Approval Bar */}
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
                                [order.id]: { ...draft, finalPrice: e.target.value },
                              }))
                            }
                            className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-sm font-bold"
                          />
                        </label>

                        <label className="lg:col-span-4 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C564E] block">
                            Print Complexity Note
                          </span>
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              setOrderPriceDrafts((prev) => ({
                                ...prev,
                                [order.id]: { ...draft, notes: e.target.value },
                              }))
                            }
                            placeholder="e.g. Oversized metallic back print approved"
                            className="w-full rounded-xl border border-[#DFD6C7] bg-white px-3 py-2 text-xs"
                          />
                        </label>

                        <div className="lg:col-span-5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateOrderPriceApproval(order.id, {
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
                              updateOrderPriceApproval(order.id, {
                                priceConfirmationRequired: false,
                                approvedFinalPrice: Number(draft.finalPrice || order.grand_total),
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
                            title="Copy online Razorpay link for approved custom order"
                            className="px-3 py-2 rounded-full bg-white border border-[#DFD6C7] text-[#141414] font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Pay Link
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
                        {/* Front Uploaded & BG-Removed Cutout */}
                        <div className="rounded-2xl border border-[#E4D9C8] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8C6B3F]">
                              Front Print Artwork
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
                                    `${orderNumber}-front-bg-removed.png`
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
                                    `${orderNumber}-front-original.png`
                                  )
                                }
                                className="w-full py-2 rounded-full bg-[#9E7E52] text-white font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#856840]"
                              >
                                <Download className="w-3 h-3" /> Download Original
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Final Front Preview */}
                        <div className="rounded-2xl border border-[#E4D9C8] p-3.5 space-y-2.5 flex flex-col justify-between">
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
                                  `${orderNumber}-front-preview.png`
                                )
                              }
                              className="w-full py-2 rounded-full border border-[#DFD6C7] text-[#141414] font-bold text-[10px] uppercase tracking-[0.12em] inline-flex items-center justify-center gap-1 cursor-pointer hover:border-[#141414]"
                            >
                              <Download className="w-3 h-3" /> Download Preview
                            </button>
                          )}
                        </div>

                        {/* Back Uploaded & BG-Removed Cutout */}
                        <div className="rounded-2xl border border-[#E4D9C8] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7C3AED]">
                              Back Print Artwork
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
                                    `${orderNumber}-back-bg-removed.png`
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
                                    `${orderNumber}-back-original.png`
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
                        <div className="rounded-2xl border border-[#E4D9C8] p-3.5 space-y-2.5 flex flex-col justify-between">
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
                                  `${orderNumber}-back-preview.png`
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
            )}
          </div>
        )}

        {/* 6. 3D STUDIO PRODUCTS, DELIVERY & WHATSAPP SETTINGS */}
        {activeTab === 'customizer' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
                  3D Studio, Delivery & WhatsApp Settings
                </h1>
                <p className="text-xs text-[#5C564E] mt-1">
                  Control which T-shirts appear in <code className="font-mono">/customize</code>,
                  manage size-wise pricing, configure delivery estimation, and set your live WhatsApp
                  contact button.
                </p>
              </div>
              {settingsSavedToast && (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E3F5EC] text-[#059669] text-xs font-bold">
                  <Check className="w-4 h-4" /> Saved & Synced
                </span>
              )}
            </div>

            {/* 3D Studio Product Management (Customization Enabled + Size-Wise Pricing Quick-Access) */}
            <div className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                    3D Studio Products ({adminProducts.filter((p) => p.is_customizable).length} Enabled)
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Only products enabled below appear inside the customer <code className="font-mono">/customize</code> 3D Studio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('products');
                    openNewProductForm();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.12em] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add 3D Product
                </button>
              </div>

              <div className="divide-y divide-[#E4D9C8] border border-[#E4D9C8] rounded-2xl overflow-hidden">
                {adminProducts.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#FBF8F3]/60 hover:bg-white text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-[220px]">
                      <img
                        src={p.images[0]?.url || '/images/hanging-plain-duo.jpg'}
                        alt={p.name}
                        className="w-10 h-12 rounded-lg object-cover border border-[#E4D9C8]"
                      />
                      <div>
                        <p className="font-bold text-[#141414]">{p.name}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          Base: ₹{(p.base_price ?? p.price).toLocaleString('en-IN')} · Sell: ₹
                          {p.price.toLocaleString('en-IN')} · {p.weight_grams}g
                        </p>
                        {p.size_prices && Object.keys(p.size_prices).length > 0 && (
                          <p className="text-[10px] font-semibold text-[#8C6B3F] mt-0.5">
                            Size Prices:{' '}
                            {Object.entries(p.size_prices)
                              .map(([sz, pr]) => `${sz}=₹${pr}`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`studio-toggle-${p.slug}`}
                        onClick={() => saveProduct({ ...p, is_customizable: !p.is_customizable })}
                        className={`px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] cursor-pointer ${
                          p.is_customizable
                            ? 'bg-[#E3F5EC] text-[#059669]'
                            : 'bg-[#F3ECE1] text-[#6B7280]'
                        }`}
                      >
                        {p.is_customizable ? 'In 3D Studio' : 'Disabled in 3D'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('products');
                          openEditProductForm(p);
                        }}
                        className="px-3.5 py-1.5 rounded-full border border-[#DFD6C7] bg-white font-bold text-[10px] uppercase tracking-[0.12em] hover:border-[#141414] cursor-pointer"
                      >
                        Edit Size Prices & Stock
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Colours Allowed on /customize */}
            <div className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs">
              <div>
                <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                  Available Colours in /customize ({activeCustomizerColors.length} Active)
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Customers will ONLY see the colours enabled below inside the 3D Customizer.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {activeCustomizerColors.map((c) => (
                  <div
                    key={c.name}
                    className="inline-flex items-center gap-2.5 pl-3 pr-2 py-2 rounded-full bg-[#F3ECE1] border border-[#DFD6C7] text-xs font-bold"
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/20"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                    <button
                      type="button"
                      disabled={activeCustomizerColors.length <= 1}
                      onClick={() => toggleCustomizerColor(c)}
                      title="Remove from Customizer"
                      className="p-1 rounded-full hover:bg-red-100 hover:text-red-600 cursor-pointer disabled:opacity-30"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Quick Toggle from Standard Palette */}
              <div className="pt-2 border-t border-[#E4D9C8] space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6B7280]">
                  Quick Add from Palette
                </p>
                <div className="flex flex-wrap gap-2">
                  {STANDARD_COLORS.map((c) => {
                    const active = activeCustomizerColors.some(
                      (ac) => ac.name.toLowerCase() === c.name.toLowerCase()
                    );
                    if (active) return null;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => toggleCustomizerColor(c)}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-dashed border-[#DFD6C7] text-xs font-semibold hover:border-[#A68555] cursor-pointer"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: c.hex }}
                        />
                        + {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Add Any Custom Hex Colour */}
              <form
                onSubmit={addCustomCustomizerColor}
                className="pt-3 border-t border-[#E4D9C8] flex flex-wrap items-center gap-3"
              >
                <input
                  required
                  value={customizerColorName}
                  onChange={(e) => setCustomizerColorName(e.target.value)}
                  placeholder="New colour name (e.g. Sage Olive)"
                  className="rounded-xl border border-[#DFD6C7] bg-[#FBF8F3] px-3.5 py-2 text-xs w-60"
                />
                <input
                  type="color"
                  value={customizerColorHex}
                  onChange={(e) => setCustomizerColorHex(e.target.value)}
                  className="w-9 h-9 rounded-xl border border-[#DFD6C7] cursor-pointer"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#9E7E52] text-white text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
                >
                  Add Customizer Colour
                </button>
              </form>
            </div>

            {/* Delivery Estimation, Custom Surcharge & WhatsApp Business Settings */}
            <div className="rounded-[24px] bg-white border border-[#E4D9C8] p-6 space-y-5 shadow-xs text-xs">
              <h2 className="font-display text-base font-bold uppercase tracking-[0.12em]">
                Delivery Estimate, Print Pricing & WhatsApp Settings
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
