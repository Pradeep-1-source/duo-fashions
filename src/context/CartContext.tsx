import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CartItem, ShippingCalculationResult, ShippingLocation } from '../types';
import { calculateShippingByWeight } from '../lib/shipping';
import { useStore } from './StoreContext';

interface CartContextValue {
  items: CartItem[];
  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<CartItem, 'id'>, options?: { openDrawer?: boolean }) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  shippingLocation: ShippingLocation;
  setShippingLocation: (loc: ShippingLocation) => void;
  itemCount: number;
  subtotal: number;
  totalWeightGrams: number;
  shipping: ShippingCalculationResult;
  grandTotal: number;
}

const CART_STORAGE_KEY = 'df_cart_v1';

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { shippingRules } = useStore();
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const [shippingLocation, setShippingLocation] = useState<ShippingLocation>({});

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors for huge custom previews
    }
  }, [items]);

  const addItem = (incoming: Omit<CartItem, 'id'>, options?: { openDrawer?: boolean }) => {
    setItems((prev) => {
      // Merge identical non-customized items; keep customized tees separate so each custom print is preserved
      if (!incoming.isCustomized) {
        const existing = prev.find(
          (i) =>
            !i.isCustomized &&
            i.productId === incoming.productId &&
            i.fit === incoming.fit &&
            i.color.name === incoming.color.name &&
            i.size === incoming.size
        );
        if (existing) {
          return prev.map((i) =>
            i.id === existing.id
              ? { ...i, quantity: i.quantity + incoming.quantity }
              : i
          );
        }
      }
      const newItem: CartItem = {
        ...incoming,
        id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      return [...prev, newItem];
    });
    if (options?.openDrawer !== false) {
      setDrawerOpen(true);
    }
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, quantity } : i))
    );
  };

  const removeItem = (itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const clearCart = () => {
    setItems([]);
  };

  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [items]
  );

  const totalWeightGrams = useMemo(
    () => items.reduce((sum, i) => sum + i.weightGrams * i.quantity, 0),
    [items]
  );

  const shipping = useMemo(
    () => calculateShippingByWeight(totalWeightGrams, shippingRules, shippingLocation),
    [totalWeightGrams, shippingRules, shippingLocation]
  );

  const grandTotal = useMemo(
    () => Math.round((subtotal + shipping.shippingCharge) * 100) / 100,
    [subtotal, shipping.shippingCharge]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        isDrawerOpen,
        setDrawerOpen,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        shippingLocation,
        setShippingLocation,
        itemCount,
        subtotal,
        totalWeightGrams,
        shipping,
        grandTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
