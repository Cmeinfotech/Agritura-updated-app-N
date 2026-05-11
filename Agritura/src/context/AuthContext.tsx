import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomer,
  loginCustomer,
  setDefaultCustomerAddress,
  signupCustomer,
  updateCustomerAddress,
  updateCustomerProfile
} from '../api/shopifyClient';
import type {Customer, CustomerAddress} from '../types/shopify';

const TOKEN_KEY = 'shopify_customer_access_token';

type AuthContextValue = {
  loading: boolean;
  customer: Customer | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshCustomer: () => Promise<void>;
  updateProfile: (input: {firstName?: string; lastName?: string; phone?: string}) => Promise<void>;
  createAddress: (address: Omit<CustomerAddress, 'id'>) => Promise<void>;
  updateAddress: (id: string, address: Omit<CustomerAddress, 'id'>) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const storedToken = await AsyncStorage.getItem(TOKEN_KEY);
        if (storedToken) {
          setToken(storedToken);
          const profile = await fetchCustomer(storedToken);
          setCustomer(profile);
        }
      } catch {
        await AsyncStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setCustomer(null);
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      customer,
      token,
      login: async (email, password) => {
        const auth = await loginCustomer(email.trim(), password);
        await AsyncStorage.setItem(TOKEN_KEY, auth.accessToken);
        setToken(auth.accessToken);
        const profile = await fetchCustomer(auth.accessToken);
        setCustomer(profile);
      },
      signup: async input => {
        await signupCustomer(input);
        const auth = await loginCustomer(input.email.trim(), input.password);
        await AsyncStorage.setItem(TOKEN_KEY, auth.accessToken);
        setToken(auth.accessToken);
        const profile = await fetchCustomer(auth.accessToken);
        setCustomer(profile);
      },
      logout: async () => {
        await AsyncStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setCustomer(null);
      },
      refreshCustomer: async () => {
        if (!token) {
          return;
        }
        const profile = await fetchCustomer(token);
        setCustomer(profile);
      },
      updateProfile: async input => {
        if (!token) {
          throw new Error('Please login again.');
        }
        const profile = await updateCustomerProfile(token, input);
        setCustomer(profile);
      },
      createAddress: async address => {
        if (!token) {
          throw new Error('Please login again.');
        }
        await createCustomerAddress(token, address);
        const profile = await fetchCustomer(token);
        setCustomer(profile);
      },
      updateAddress: async (id, address) => {
        if (!token) {
          throw new Error('Please login again.');
        }
        await updateCustomerAddress(token, id, address);
        const profile = await fetchCustomer(token);
        setCustomer(profile);
      },
      deleteAddress: async id => {
        if (!token) {
          throw new Error('Please login again.');
        }
        await deleteCustomerAddress(token, id);
        const profile = await fetchCustomer(token);
        setCustomer(profile);
      },
      setDefaultAddress: async id => {
        if (!token) {
          throw new Error('Please login again.');
        }
        const profile = await setDefaultCustomerAddress(token, id);
        setCustomer(profile);
      }
    }),
    [loading, customer, token]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
