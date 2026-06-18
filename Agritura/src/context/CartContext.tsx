import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  addCartLine,
  createCart,
  createCartWithLines,
  fetchCart,
  removeCartLine,
  updateCartDiscountCodes,
  updateCartDeliveryAddress,
  updateCartNote,
  updateCartBuyerIdentity,
  updateCartLine,
} from '../api/shopifyClient';
import type {Cart} from '../types/shopify';

const CART_ID_KEY = 'shopify_cart_id';

type CartContextValue = {
  cart: Cart | null;
  loading: boolean;
  error: string | null;
  addItem: (variantId: string, quantity?: number) => Promise<void>;
  updateItem: (lineId: string, quantity: number) => Promise<void>;
  removeItem: (lineId: string) => Promise<void>;
  setNote: (note: string) => Promise<Cart | void>;
  applyDiscountCode: (code: string) => Promise<Cart | void>;
  updateDeliveryAddress: (address: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    address1: string;
    address2?: string;
    city: string;
    province?: string;
    country: string;
    zip: string;
  }) => Promise<Cart | void>;
  refreshCart: () => Promise<void>;
  applyCustomerSession: (customerAccessToken: string) => Promise<Cart | void>;
  clearCart: () => Promise<void>;
  replaceWithLines: (
    lines: Array<{variantId: string; quantity: number}>,
  ) => Promise<void>;
  clearError: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({children}: {children: React.ReactNode}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const restore = async () => {
      try {
        const cartId = await AsyncStorage.getItem(CART_ID_KEY);
        if (cartId) {
          setLoading(true);
          const existing = await fetchCart(cartId);
          setCart(existing);
        }
      } catch {
        await AsyncStorage.removeItem(CART_ID_KEY);
      } finally {
        setLoading(false);
      }
    };

    restore();
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!cart?.id) {
      return;
    }
    try {
      setLoading(true);
      const next = await fetchCart(cart.id);
      setCart(next);
    } catch (e: any) {
      setError(e?.message ?? 'Unable to refresh cart');
    } finally {
      setLoading(false);
    }
  }, [cart?.id]);

  const applyCustomerSession = useCallback(
    async (customerAccessToken: string) => {
      if (!cart?.id) {
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const next = await updateCartBuyerIdentity(
          cart.id,
          customerAccessToken,
        );
        setCart(next);
        return next;
      } catch (e: any) {
        setError(e?.message ?? 'Unable to apply customer session');
      } finally {
        setLoading(false);
      }
    },
    [cart?.id],
  );

  const clearCart = useCallback(async () => {
    await AsyncStorage.removeItem(CART_ID_KEY);
    setCart(null);
  }, []);

  const addItem = useCallback(
    async (variantId: string, quantity = 1) => {
      try {
        setLoading(true);
        setError(null);
        const next = cart?.id
          ? await addCartLine(cart.id, variantId, quantity)
          : await createCart(variantId, quantity);
        setCart(next);
        await AsyncStorage.setItem(CART_ID_KEY, next.id);
      } catch (e: any) {
        setError(e?.message ?? 'Unable to add item');
      } finally {
        setLoading(false);
      }
    },
    [cart?.id],
  );

  const replaceWithLines = useCallback(
    async (lines: Array<{variantId: string; quantity: number}>) => {
      try {
        setLoading(true);
        setError(null);
        const next = await createCartWithLines(lines);
        setCart(next);
        await AsyncStorage.setItem(CART_ID_KEY, next.id);
      } catch (e: any) {
        setError(e?.message ?? 'Unable to recreate cart');
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const updateItem = useCallback(
    async (lineId: string, quantity: number) => {
      if (!cart?.id) {
        return;
      }

      // Save current cart for potential rollback
      const previousCart = cart;

      // Optimistically update the cart quantity in local state
      setCart(prev => {
        if (!prev) return null;
        return {
          ...prev,
          lines: prev.lines.map(line =>
            line.id === lineId ? {...line, quantity} : line,
          ),
        };
      });

      try {
        setError(null);
        // We do NOT set global loading to true here to keep the UI interactive
        const next = await updateCartLine(cart.id, lineId, quantity);
        setCart(next);
      } catch (e: any) {
        // Roll back on error
        setCart(previousCart);
        setError(e?.message ?? 'Unable to update item');
      }
    },
    [cart, cart?.id],
  );

  const removeItem = useCallback(
    async (lineId: string) => {
      if (!cart?.id) {
        return;
      }

      // Save current cart for potential rollback
      const previousCart = cart;

      // Optimistically remove the item from local state
      setCart(prev => {
        if (!prev) return null;
        return {
          ...prev,
          lines: prev.lines.filter(line => line.id !== lineId),
        };
      });

      try {
        setError(null);
        // We do NOT set global loading to true here to keep the UI interactive
        const next = await removeCartLine(cart.id, lineId);
        setCart(next);
      } catch (e: any) {
        // Roll back on error
        setCart(previousCart);
        setError(e?.message ?? 'Unable to remove item');
      }
    },
    [cart, cart?.id],
  );

  const setNote = useCallback(
    async (note: string) => {
      if (!cart?.id) {
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const next = await updateCartNote(cart.id, note);
        setCart(next);
        return next;
      } catch (e: any) {
        setError(e?.message ?? 'Unable to update cart note');
      } finally {
        setLoading(false);
      }
    },
    [cart?.id],
  );

  const applyDiscountCode = useCallback(
    async (code: string) => {
      if (!cart?.id) {
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const next = await updateCartDiscountCodes(cart.id, code);
        setCart(next);
        return next;
      } catch (e: any) {
        setError(e?.message ?? 'Unable to apply discount code');
      } finally {
        setLoading(false);
      }
    },
    [cart?.id],
  );

  const updateDeliveryAddress = useCallback(
    async (address: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      address1: string;
      address2?: string;
      city: string;
      province?: string;
      country: string;
      zip: string;
    }) => {
      if (!cart?.id) {
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const next = await updateCartDeliveryAddress(cart.id, address);
        setCart(next);
        return next;
      } catch (e: any) {
        setError(e?.message ?? 'Unable to update delivery address');
      } finally {
        setLoading(false);
      }
    },
    [cart?.id],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      loading,
      error,
      clearError,
      refreshCart,
      applyCustomerSession,
      clearCart,
      replaceWithLines,
      addItem,
      updateItem,
      removeItem,
      setNote,
      applyDiscountCode,
      updateDeliveryAddress,
    }),
    [
      addItem,
      applyCustomerSession,
      cart,
      clearCart,
      clearError,
      error,
      loading,
      replaceWithLines,
      refreshCart,
      removeItem,
      setNote,
      applyDiscountCode,
      updateDeliveryAddress,
      updateItem,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
