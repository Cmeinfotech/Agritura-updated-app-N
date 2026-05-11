import {APP_CONTROL_CONFIG} from '../config/appControlConfig';
import type {
  AppPushCampaign,
  HomeDynamicContent,
  LoyaltyProgramConfig,
  ShopifyDiscountCodeEntry
} from '../types/appControl';
import type {Lang} from '../i18n/translations';
import {getCurrentLanguage, getCurrentLocale, getLocaleForLang} from '../utils/locale';

type RequestOverrides = {
  language?: Lang;
};

async function request<T>(
  path: string,
  options?: RequestInit,
  overrides?: RequestOverrides,
): Promise<T> {
  const language = overrides?.language ?? getCurrentLanguage();
  const locale = overrides?.language
    ? getLocaleForLang(overrides.language)
    : getCurrentLocale();

  const fullUrl = `${APP_CONTROL_CONFIG.baseUrl}${path}`;
  console.log(`[AppControl] Fetching: ${fullUrl}`);
  
  const response = await fetch(fullUrl, {
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': locale,
      'X-App-Language': language
    },
    ...options
  });

  if (!response.ok) {
    throw new Error(`AppControl request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export async function fetchHomeDynamicContent() {
  return request<HomeDynamicContent>('/api/app/home-content');
}

export async function fetchPushCampaigns() {
  return request<AppPushCampaign[]>('/api/app/push-campaigns');
}

export async function fetchShopifyDiscountCodes(customerId?: string) {
  const query = customerId ? `?customerId=${encodeURIComponent(customerId)}` : '';
  return request<{codes: ShopifyDiscountCodeEntry[]; source: string}>(`/api/app/shopify-discount-codes${query}`);
}

export async function fetchLoyaltyProgram() {
  return request<LoyaltyProgramConfig>('/api/app/loyalty-program');
}

export async function fetchLocalizedPolicies(language?: Lang) {
  return request<{
    privacyPolicy: any;
    termsOfService: any;
    refundPolicy: any;
    shippingPolicy: any;
  }>('/api/app/policies', undefined, {language});
}

export async function syncCustomerWishlist(customerId: string, items: Array<Record<string, unknown>>) {
  await request('/api/app/sync/wishlist', {
    method: 'POST',
    body: JSON.stringify({customerId, items})
  });
}

export async function syncCustomerCart(
  customerId: string,
  payload: {lines: Array<Record<string, unknown>>; subtotal: number; currency: string}
) {
  await request('/api/app/sync/cart', {
    method: 'POST',
    body: JSON.stringify({customerId, ...payload})
  });
}

export async function recordCheckoutLoyalty(customerId: string, subtotal: number, orderId: string) {
  return request<{ok: boolean; pointsEarned: number; totalPoints: number}>('/api/app/loyalty/checkout', {
    method: 'POST',
    body: JSON.stringify({customerId, subtotal, orderId})
  });
}

export async function recordReferral(referrerId: string, referredCustomerId: string) {
  return request<{ok: boolean; pointsEarned: number; totalPoints: number}>('/api/app/loyalty/referral', {
    method: 'POST',
    body: JSON.stringify({referrerId, referredCustomerId})
  });
}

export async function fetchCustomerLoyalty(customerId: string) {
  return request<{points: number; referralCount: number; history: Array<Record<string, unknown>>}>(
    `/api/app/customer/${encodeURIComponent(customerId)}/loyalty`
  );
}
