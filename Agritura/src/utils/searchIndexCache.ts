import type {Collection, Product} from '../types/shopify';

type SearchIndexCache = {
  products: Product[] | null;
  collections: Collection[] | null;
};

const cache: SearchIndexCache = {
  products: null,
  collections: null
};

export function getCachedSearchProducts() {
  return cache.products;
}

export function setCachedSearchProducts(products: Product[]) {
  cache.products = products;
}

export function getCachedSearchCollections() {
  return cache.collections;
}

export function setCachedSearchCollections(collections: Collection[]) {
  cache.collections = collections;
}
