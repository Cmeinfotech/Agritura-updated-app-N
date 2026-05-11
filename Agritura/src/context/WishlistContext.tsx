import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import type {Product} from '../types/shopify';

const KEY = 'wishlist_products';

type WishlistContextValue = {
  items: Product[];
  isWished: (handle: string) => boolean;
  addItem: (product: Product) => Promise<void>;
  removeItem: (handle: string) => Promise<void>;
  toggle: (product: Product) => Promise<void>;
  clearWishlist: () => Promise<void>;
};

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({children}: {children: React.ReactNode}) {
  const [items, setItems] = useState<Product[]>([]);

  useEffect(() => {
    const restore = async () => {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        try {
          setItems(JSON.parse(raw) as Product[]);
        } catch {
          setItems([]);
        }
      }
    };
    restore();
  }, []);

  const value = useMemo<WishlistContextValue>(
    () => ({
      items,
      isWished: handle => items.some(item => item.handle === handle),
      addItem: async product => {
        const exists = items.some(item => item.handle === product.handle);
        if (exists) {
          return;
        }
        const next = [product, ...items];
        setItems(next);
        await AsyncStorage.setItem(KEY, JSON.stringify(next));
      },
      removeItem: async handle => {
        const next = items.filter(item => item.handle !== handle);
        setItems(next);
        await AsyncStorage.setItem(KEY, JSON.stringify(next));
      },
      toggle: async product => {
        const exists = items.some(item => item.handle === product.handle);
        const next = exists
          ? items.filter(item => item.handle !== product.handle)
          : [product, ...items];
        setItems(next);
        await AsyncStorage.setItem(KEY, JSON.stringify(next));
      },
      clearWishlist: async () => {
        setItems([]);
        await AsyncStorage.setItem(KEY, JSON.stringify([]));
      },
    }),
    [items]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used inside WishlistProvider');
  }
  return ctx;
}
