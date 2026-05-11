export const SHOPIFY_CONFIG = {
  storeDomain: '4e1cfd-2.myshopify.com',
  storefrontToken: 'ee090c9c2ee1bf1cbefdbbf365ddf9fb',
  apiVersion: '2025-01',
  language: 'EN',
  country: 'US'
};

export const STOREFRONT_ENDPOINT = `https://${SHOPIFY_CONFIG.storeDomain}/api/${SHOPIFY_CONFIG.apiVersion}/graphql.json`;
