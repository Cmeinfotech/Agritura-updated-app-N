import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
} from 'react';
import {fetchLocalizedPolicies} from '../api/appControlClient';
import {fetchPolicies, setStorefrontLanguage} from '../api/shopifyClient';
import {useI18n} from './LanguageContext';

type Policy = {
  title: string;
  body: string;
};

type PoliciesState = {
  privacyPolicy: Policy | null;
  termsOfService: Policy | null;
  refundPolicy: Policy | null;
  shippingPolicy: Policy | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

const PoliciesContext = createContext<PoliciesState | undefined>(undefined);

export function PoliciesProvider({children}: {children: React.ReactNode}) {
  const {lang} = useI18n();
  const [privacyPolicy, setPrivacyPolicy] = useState<Policy | null>(null);
  const [termsOfService, setTermsOfService] = useState<Policy | null>(null);
  const [refundPolicy, setRefundPolicy] = useState<Policy | null>(null);
  const [shippingPolicy, setShippingPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPolicies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Clear stale data so the UI doesn't flash old-language content
      setPrivacyPolicy(null);
      setTermsOfService(null);
      setRefundPolicy(null);
      setShippingPolicy(null);

      // Ensure the storefront language is set BEFORE making the API call
      // (fixes race condition where child effects run before parent effects)
      const storefrontLang = lang.toUpperCase() as 'EN' | 'DE' | 'IT';
      setStorefrontLanguage(storefrontLang);

      let data;
      try {
        data = await fetchLocalizedPolicies();
      } catch (error) {
        console.warn('Falling back to storefront policies:', error);
        data = await fetchPolicies();
      }

      setPrivacyPolicy(data.privacyPolicy);
      setTermsOfService(data.termsOfService);
      setRefundPolicy(data.refundPolicy);
      setShippingPolicy(data.shippingPolicy);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load policies');
    } finally {
      setLoading(false);
    }
  }, [lang]);

  // Re-fetch whenever the app language changes
  useEffect(() => {
    loadPolicies();
  }, [lang, loadPolicies]);

  return (
    <PoliciesContext.Provider
      value={{
        privacyPolicy,
        termsOfService,
        refundPolicy,
        shippingPolicy,
        loading,
        error,
        refresh: loadPolicies,
      }}>
      {children}
    </PoliciesContext.Provider>
  );
}

export function usePolicies() {
  const context = useContext(PoliciesContext);
  if (!context) {
    throw new Error('usePolicies must be used inside PoliciesProvider');
  }
  return context;
}
