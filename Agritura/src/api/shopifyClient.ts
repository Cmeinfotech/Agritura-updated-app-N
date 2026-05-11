import {SHOPIFY_CONFIG, STOREFRONT_ENDPOINT} from './shopifyConfig';
import type {
  Cart,
  Collection,
  Customer,
  CustomerAddress,
  CustomerAccessToken,
  CustomerOrder,
  ImageNode,
  MenuItem,
  Product
} from '../types/shopify';

type ProductSortKey = 'BEST_SELLING' | 'CREATED' | 'PRICE';

export type CollectionProductsPage = {
  nodes: Product[];
  hasNextPage: boolean;
  endCursor: string | null;
};

type GraphQLResponse<T> = {
  data?: T;
  errors?: Array<{message: string}>;
};

let storefrontLanguage = SHOPIFY_CONFIG.language;
let storefrontCountry = SHOPIFY_CONFIG.country;

export function setStorefrontLanguage(language: 'EN' | 'DE' | 'IT') {
  storefrontLanguage = language;
}

export function setStorefrontCountry(country: string) {
  storefrontCountry = country;
}

async function storefrontRequest<T>(query: string, variables?: Record<string, unknown>) {
  const response = await fetch(STOREFRONT_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': SHOPIFY_CONFIG.storefrontToken
    },
    body: JSON.stringify({query, variables})
  });

  if (!response.ok) {
    throw new Error(`Shopify request failed (${response.status})`);
  }

  const json = (await response.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    throw new Error(json.errors.map(e => e.message).join(', '));
  }
  if (!json.data) {
    throw new Error('No data returned from Shopify API');
  }

  return json.data;
}

function contextVars() {
  return {
    country: storefrontCountry,
    language: storefrontLanguage
  };
}

type RawCollectionNode = {
  id: string;
  handle: string;
  title: string;
  image?: ImageNode | null;
  iconMeta?: {
    value?: string | null;
    reference?: {
      image?: ImageNode | null;
      url?: string | null;
    } | null;
  } | null;
};

function normalizeRemoteUrl(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) {
    return null;
  }

  const withProtocol = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;

  try {
    const parsed = new URL(withProtocol);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    try {
      return encodeURI(withProtocol);
    } catch {
      return null;
    }
  }
}

function mapCollectionNode(node: RawCollectionNode): Collection {
  const metaValue = node.iconMeta?.value?.trim();
  const iconFromMeta =
    node.iconMeta?.reference?.image?.url ??
    node.iconMeta?.reference?.url ??
    (metaValue && /^https?:\/\//i.test(metaValue) ? metaValue : null);

  return {
    id: node.id,
    handle: node.handle,
    title: node.title,
    image: node.image
      ? {
          ...node.image,
          url: normalizeRemoteUrl(node.image.url) ?? node.image.url
        }
      : null,
    iconUrl: normalizeRemoteUrl(iconFromMeta) ?? null
  };
}

function normalizeProductNode(node: any): Product {
  return {
    ...node,
    images: node?.images?.nodes ?? node?.images ?? [],
    variants: node?.variants?.nodes ?? node?.variants ?? [],
    relatedProducts:
      node?.metafield?.references?.nodes?.map((item: any) => normalizeProductNode(item)) ?? node?.relatedProducts ?? []
  } as Product;
}

export async function fetchCollections(): Promise<Collection[]> {
  const query = `
    query GetCollections($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      collections(first: 100, sortKey: UPDATED_AT, reverse: true) {
        nodes {
          id
          handle
          title
          image {
            id
            url
            altText
          }
          iconMeta: metafield(namespace: "custom", key: "icon") {
            value
            reference {
              __typename
              ... on MediaImage {
                image {
                  id
                  url
                  altText
                }
              }
              ... on GenericFile {
                url
              }
            }
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{collections: {nodes: RawCollectionNode[]}}>(query, contextVars());
  return data.collections.nodes.map(mapCollectionNode);
}

export async function fetchAllCollections(): Promise<Collection[]> {
  const query = `
    query GetAllCollections($first: Int!, $after: String, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      collections(first: $first, after: $after, sortKey: UPDATED_AT, reverse: true) {
        nodes {
          id
          handle
          title
          image {
            id
            url
            altText
          }
          iconMeta: metafield(namespace: "custom", key: "icon") {
            value
            reference {
              __typename
              ... on MediaImage {
                image {
                  id
                  url
                  altText
                }
              }
              ... on GenericFile {
                url
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const all: Collection[] = [];
  let hasNextPage = true;
  let after: string | null = null;
  let safety = 0;

  while (hasNextPage && safety < 20) {
    const pageData: {
      collections: {
        nodes: RawCollectionNode[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
    } = await storefrontRequest<{
      collections: {
        nodes: RawCollectionNode[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
    }>(query, {first: 100, after, ...contextVars()});

    all.push(...(pageData.collections.nodes ?? []).map(mapCollectionNode));
    hasNextPage = Boolean(pageData.collections.pageInfo?.hasNextPage);
    after = pageData.collections.pageInfo?.endCursor ?? null;
    safety += 1;
  }

  return all;
}

function normalizeMenuItems(items: any[] | undefined): MenuItem[] {
  if (!items?.length) {
    return [];
  }
  return items.map(item => ({
    id: String(item?.id ?? `${item?.title ?? 'menu'}-${Math.random().toString(36).slice(2)}`),
    title: String(item?.title ?? ''),
    type: item?.type ?? null,
    url: item?.url ?? null,
    resourceId: item?.resourceId ?? null,
    items: normalizeMenuItems(item?.items)
  }));
}

export async function fetchMenuHierarchy(handles?: string[]): Promise<MenuItem[]> {
  const candidates = handles?.length
    ? handles
    : ['main-menu', 'main-menu-it', 'main-menu-de', 'main-menu-en', 'footer'];

  const query = `
    query GetMenu($handle: String!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      menu(handle: $handle) {
        id
        handle
        items {
          id
          title
          type
          url
          resourceId
          items {
            id
            title
            type
            url
            resourceId
            items {
              id
              title
              type
              url
              resourceId
              items {
                id
                title
                type
                url
                resourceId
              }
            }
          }
        }
      }
    }
  `;

  for (const handle of candidates) {
    try {
      const data = await storefrontRequest<{
        menu: {
          id: string;
          handle: string;
          items: any[];
        } | null;
      }>(query, {handle, ...contextVars()});

      if (data.menu?.items?.length) {
        return normalizeMenuItems(data.menu.items);
      }
    } catch {
      // Try next candidate menu handle.
    }
  }

  return [];
}

export async function fetchProducts(collectionHandle?: string): Promise<Product[]> {
  if (collectionHandle) {
    const query = `
      query GetCollectionProducts($handle: String!, $country: CountryCode, $language: LanguageCode)
      @inContext(country: $country, language: $language) {
        collection(handle: $handle) {
          products(first: 30) {
            nodes {
              id
              title
              handle
              description
              featuredImage {
                id
                url
                altText
              }
              priceRange {
                minVariantPrice {
                  amount
                  currencyCode
                }
                maxVariantPrice {
                  amount
                  currencyCode
                }
              }
              variants(first: 20) {
                nodes {
                  id
                  title
                  availableForSale
                  price {
                    amount
                    currencyCode
                  }
                  selectedOptions {
                    name
                    value
                  }
                }
              }
            }
          }
        }
      }
    `;

    const data = await storefrontRequest<{
      collection: {products: {nodes: Product[]}} | null;
    }>(query, {handle: collectionHandle, ...contextVars()});

    return (data.collection?.products.nodes ?? []).map(normalizeProductNode);
  }

  const query = `
    query GetProducts($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      products(first: 30, sortKey: BEST_SELLING) {
        nodes {
          id
          title
          handle
          description
          featuredImage {
            id
            url
            altText
          }
          priceRange {
            minVariantPrice {
              amount
              currencyCode
            }
            maxVariantPrice {
              amount
              currencyCode
            }
          }
          variants(first: 20) {
            nodes {
              id
              title
              availableForSale
              price {
                amount
                currencyCode
              }
              selectedOptions {
                name
                value
              }
            }
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{products: {nodes: Product[]}}>(query, contextVars());
  return data.products.nodes.map(normalizeProductNode);
}

export async function fetchCollectionProductsPage(params: {
  handle: string;
  first?: number;
  after?: string | null;
  sortKey?: ProductSortKey;
  reverse?: boolean;
}): Promise<CollectionProductsPage> {
  const {handle, first = 18, after = null, sortKey = 'BEST_SELLING', reverse = false} = params;

  const query = `
    query GetCollectionProductsPage(
      $handle: String!
      $first: Int!
      $after: String
      $sortKey: ProductCollectionSortKeys!
      $reverse: Boolean!
      $country: CountryCode
      $language: LanguageCode
    ) @inContext(country: $country, language: $language) {
      collection(handle: $handle) {
        products(first: $first, after: $after, sortKey: $sortKey, reverse: $reverse) {
          nodes {
            id
            title
            handle
            description
            featuredImage {
              id
              url
              altText
            }
            priceRange {
              minVariantPrice {
                amount
                currencyCode
              }
              maxVariantPrice {
                amount
                currencyCode
              }
            }
            variants(first: 20) {
              nodes {
                id
                title
                availableForSale
                price {
                  amount
                  currencyCode
                }
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    collection: {
      products: {
        nodes: Product[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
    } | null;
  }>(query, {handle, first, after, sortKey, reverse, ...contextVars()});

  return {
    nodes: (data.collection?.products.nodes ?? []).map(normalizeProductNode),
    hasNextPage: Boolean(data.collection?.products.pageInfo?.hasNextPage),
    endCursor: data.collection?.products.pageInfo?.endCursor ?? null
  };
}

export async function fetchCollectionSubcategories(handle: string): Promise<Collection[]> {
  const query = `
    query GetCollectionSubcategories($handle: String!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      collection(handle: $handle) {
        metafields(
          identifiers: [
            {namespace: "custom", key: "subcat"},
            {namespace: "global", key: "subcat"}
          ]
        ) {
          key
          references(first: 50) {
            nodes {
              ... on Collection {
                id
                handle
                title
                image {
                  id
                  url
                  altText
                }
              }
            }
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    collection: {
      metafields?: Array<{
        key: string;
        references?: {nodes?: Collection[]};
      } | null>;
    } | null;
  }>(query, {handle, ...contextVars()});

  const fromCustom = data.collection?.metafields?.find(item => item?.key === 'subcat');
  return (fromCustom?.references?.nodes ?? []).filter(Boolean);
}

export async function fetchAllProducts(): Promise<Product[]> {
  const query = `
    query GetAllProducts($first: Int!, $after: String, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      products(first: $first, after: $after, sortKey: BEST_SELLING) {
        nodes {
          id
          title
          handle
          description
          featuredImage {
            id
            url
            altText
          }
          priceRange {
            minVariantPrice {
              amount
              currencyCode
            }
            maxVariantPrice {
              amount
              currencyCode
            }
          }
          variants(first: 20) {
            nodes {
              id
              title
              availableForSale
              price {
                amount
                currencyCode
              }
              selectedOptions {
                name
                value
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const all: Product[] = [];
  let hasNextPage = true;
  let after: string | null = null;
  let safety = 0;

  while (hasNextPage && safety < 20) {
    const pageData: {
      products: {
        nodes: Product[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
    } = await storefrontRequest<{
      products: {
        nodes: Product[];
        pageInfo: {hasNextPage: boolean; endCursor: string | null};
      };
    }>(query, {first: 100, after, ...contextVars()});

    all.push(...(pageData.products.nodes ?? []).map(normalizeProductNode));
    hasNextPage = Boolean(pageData.products.pageInfo?.hasNextPage);
    after = pageData.products.pageInfo?.endCursor ?? null;
    safety += 1;
  }

  return all;
}

export async function fetchProductByHandle(handle: string): Promise<Product> {
  const query = `
    query GetProductByHandle($handle: String!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      product(handle: $handle) {
        id
        title
        handle
        description
        featuredImage {
          id
          url
          altText
        }
        images(first: 10) {
          nodes {
            id
            url
            altText
          }
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
          maxVariantPrice {
            amount
            currencyCode
          }
        }
        variants(first: 50) {
          nodes {
            id
            title
            sku
            image {
              id
              url
              altText
            }
            availableForSale
            price {
              amount
              currencyCode
            }
            compareAtPrice {
              amount
              currencyCode
            }
            selectedOptions {
              name
              value
            }
          }
        }
        metafield(
          namespace: "shopify--discovery--product_recommendation"
          key: "related_products"
        ) {
          references(first: 20) {
            nodes {
              ... on Product {
                id
                title
                handle
                description
                featuredImage {
                  id
                  url
                  altText
                }
                priceRange {
                  minVariantPrice {
                    amount
                    currencyCode
                  }
                  maxVariantPrice {
                    amount
                    currencyCode
                  }
                }
                variants(first: 20) {
                  nodes {
                    id
                    title
                    availableForSale
                    price {
                      amount
                      currencyCode
                    }
                    selectedOptions {
                      name
                      value
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{product: Product | null}>(query, {
    handle,
    ...contextVars()
  });

  if (!data.product) {
    throw new Error('Product not found');
  }

  return normalizeProductNode(data.product);
}

function mapCart(raw: any): Cart {
  return {
    id: raw.id,
    checkoutUrl: raw.checkoutUrl,
    note: raw.note,
    discountCodes: raw.discountCodes ?? [],
    totalQuantity: raw.totalQuantity,
    cost: raw.cost,
    deliveryGroups:
      raw.deliveryGroups?.nodes?.map((group: any) => ({
        id: group.id,
        selectedDeliveryOption: group.selectedDeliveryOption
          ? {
              handle: group.selectedDeliveryOption.handle,
              title: group.selectedDeliveryOption.title,
              description: group.selectedDeliveryOption.description,
              estimatedCost: group.selectedDeliveryOption.estimatedCost
            }
          : null,
        deliveryOptions:
          group.deliveryOptions?.map((option: any) => ({
            handle: option.handle,
            title: option.title,
            description: option.description,
            estimatedCost: option.estimatedCost
          })) ?? []
      })) ?? [],
    lines: raw.lines.nodes
  };
}

function userErrors(errors: Array<{message: string}> | undefined) {
  if (errors?.length) {
    throw new Error(errors[0].message);
  }
}

export async function fetchCart(cartId: string): Promise<Cart> {
  const query = `
    query GetCart($id: ID!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cart(id: $id) {
        id
        checkoutUrl
          note
          discountCodes {
            code
            applicable
          }
          totalQuantity
        cost {
          subtotalAmount {
            amount
            currencyCode
          }
          totalAmount {
            amount
            currencyCode
          }
        }
        deliveryGroups(first: 10) {
          nodes {
            id
            selectedDeliveryOption {
              handle
              title
              description
              estimatedCost {
                amount
                currencyCode
              }
            }
            deliveryOptions {
              handle
              title
              description
              estimatedCost {
                amount
                currencyCode
              }
            }
          }
        }
        lines(first: 100) {
          nodes {
            id
            quantity
            merchandise {
              ... on ProductVariant {
                id
                title
                price {
                  amount
                  currencyCode
                }
                product {
                  title
                  handle
                  featuredImage {
                    url
                    altText
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{cart: any | null}>(query, {id: cartId, ...contextVars()});
  if (!data.cart) {
    throw new Error('Cart not found');
  }
  return mapCart(data.cart);
}

export async function createCart(variantId: string, quantity = 1): Promise<Cart> {
  const mutation = `
    mutation CreateCart($lines: [CartLineInput!], $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartCreate(input: { lines: $lines }) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    lines: [{merchandiseId: variantId, quantity}],
    ...contextVars()
  });
  userErrors(data.cartCreate.userErrors);
  return mapCart(data.cartCreate.cart);
}

export async function createCartWithLines(
  lines: Array<{variantId: string; quantity: number}>
): Promise<Cart> {
  const validLines = lines
    .filter(item => item.variantId && item.quantity > 0)
    .map(item => ({merchandiseId: item.variantId, quantity: item.quantity}));

  if (!validLines.length) {
    throw new Error('No valid line items found for reorder');
  }

  const mutation = `
    mutation CreateCartWithLines($lines: [CartLineInput!], $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartCreate(input: { lines: $lines }) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    lines: validLines,
    ...contextVars()
  });
  userErrors(data.cartCreate.userErrors);
  return mapCart(data.cartCreate.cart);
}

export async function addCartLine(cartId: string, variantId: string, quantity = 1): Promise<Cart> {
  const mutation = `
    mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    lines: [{merchandiseId: variantId, quantity}],
    ...contextVars()
  });

  userErrors(data.cartLinesAdd.userErrors);
  return mapCart(data.cartLinesAdd.cart);
}

export async function updateCartLine(cartId: string, lineId: string, quantity: number): Promise<Cart> {
  const mutation = `
    mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    lines: [{id: lineId, quantity}],
    ...contextVars()
  });

  userErrors(data.cartLinesUpdate.userErrors);
  return mapCart(data.cartLinesUpdate.cart);
}

export async function removeCartLine(cartId: string, lineId: string): Promise<Cart> {
  const mutation = `
    mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    lineIds: [lineId],
    ...contextVars()
  });

  userErrors(data.cartLinesRemove.userErrors);
  return mapCart(data.cartLinesRemove.cart);
}

export async function updateCartBuyerIdentity(
  cartId: string,
  customerAccessToken: string
): Promise<Cart> {
  const mutation = `
    mutation CartBuyerIdentityUpdate(
      $cartId: ID!
      $buyerIdentity: CartBuyerIdentityInput!
      $country: CountryCode
      $language: LanguageCode
    ) @inContext(country: $country, language: $language) {
      cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          deliveryGroups(first: 10) {
            nodes {
              id
              selectedDeliveryOption {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
              deliveryOptions {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    buyerIdentity: {
      customerAccessToken
    },
    ...contextVars()
  });

  userErrors(data.cartBuyerIdentityUpdate.userErrors);
  return mapCart(data.cartBuyerIdentityUpdate.cart);
}

export async function updateCartDeliveryAddress(
  cartId: string,
  address: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    address1: string;
    address2?: string;
    city: string;
    province?: string;
    country: string;
    zip: string;
  }
): Promise<Cart> {
  const mutation = `
    mutation CartBuyerIdentityAddressUpdate(
      $cartId: ID!
      $buyerIdentity: CartBuyerIdentityInput!
      $country: CountryCode
      $language: LanguageCode
    ) @inContext(country: $country, language: $language) {
      cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          deliveryGroups(first: 10) {
            nodes {
              id
              selectedDeliveryOption {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
              deliveryOptions {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    buyerIdentity: {
      deliveryAddressPreferences: [
        {
          deliveryAddress: {
            firstName: address.firstName?.trim() || null,
            lastName: address.lastName?.trim() || null,
            phone: address.phone?.trim() || null,
            address1: address.address1.trim(),
            address2: address.address2?.trim() || null,
            city: address.city.trim(),
            province: address.province?.trim() || null,
            country: address.country.trim(),
            zip: address.zip.trim()
          }
        }
      ]
    },
    ...contextVars()
  });

  userErrors(data.cartBuyerIdentityUpdate.userErrors);
  return mapCart(data.cartBuyerIdentityUpdate.cart);
}

export async function updateCartNote(cartId: string, note: string): Promise<Cart> {
  const mutation = `
    mutation CartNoteUpdate($cartId: ID!, $note: String, $country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      cartNoteUpdate(cartId: $cartId, note: $note) {
        cart {
          id
          checkoutUrl
          note
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    note: note.trim() ? note.trim() : null,
    ...contextVars()
  });

  userErrors(data.cartNoteUpdate.userErrors);
  return mapCart(data.cartNoteUpdate.cart);
}

export async function updateCartDiscountCodes(cartId: string, code: string): Promise<Cart> {
  const mutation = `
    mutation CartDiscountCodesUpdate(
      $cartId: ID!
      $discountCodes: [String!]
      $country: CountryCode
      $language: LanguageCode
    ) @inContext(country: $country, language: $language) {
      cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
        cart {
          id
          checkoutUrl
          note
          discountCodes {
            code
            applicable
          }
          totalQuantity
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
          }
          deliveryGroups(first: 10) {
            nodes {
              id
              selectedDeliveryOption {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
              deliveryOptions {
                handle
                title
                description
                estimatedCost {
                  amount
                  currencyCode
                }
              }
            }
          }
          lines(first: 100) {
            nodes {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  price {
                    amount
                    currencyCode
                  }
                  product {
                    title
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
              }
            }
          }
        }
        userErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<any>(mutation, {
    cartId,
    discountCodes: code.trim() ? [code.trim()] : [],
    ...contextVars()
  });

  userErrors(data.cartDiscountCodesUpdate.userErrors);
  return mapCart(data.cartDiscountCodesUpdate.cart);
}

export async function loginCustomer(email: string, password: string): Promise<CustomerAccessToken> {
  const mutation = `
    mutation CustomerAccessTokenCreate($input: CustomerAccessTokenCreateInput!) {
      customerAccessTokenCreate(input: $input) {
        customerAccessToken {
          accessToken
          expiresAt
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerAccessTokenCreate: {
      customerAccessToken: CustomerAccessToken | null;
      customerUserErrors: Array<{message: string}>;
    };
  }>(mutation, {input: {email, password}});

  const {customerAccessToken, customerUserErrors} = data.customerAccessTokenCreate;
  if (!customerAccessToken) {
    throw new Error(customerUserErrors[0]?.message ?? 'Unable to login');
  }

  return customerAccessToken;
}

export async function signupCustomer(input: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}) {
  const mutation = `
    mutation CustomerCreate($input: CustomerCreateInput!) {
      customerCreate(input: $input) {
        customer {
          id
          email
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerCreate: {
      customer: {id: string; email: string} | null;
      customerUserErrors: Array<{message: string}>;
    };
  }>(mutation, {input});

  if (!data.customerCreate.customer) {
    throw new Error(data.customerCreate.customerUserErrors[0]?.message ?? 'Unable to sign up');
  }

  return data.customerCreate.customer;
}

export async function fetchCustomer(token: string): Promise<Customer> {
  const query = `
    query Customer($token: String!) {
      customer(customerAccessToken: $token) {
        id
        firstName
        lastName
        email
        phone
        defaultAddress {
          id
        }
        addresses(first: 20) {
          nodes {
            id
            firstName
            lastName
            phone
            address1
            address2
            city
            province
            country
            zip
          }
        }
      }
    }
  `;

  const data = await storefrontRequest<{customer: any | null}>(query, {token});
  if (!data.customer) {
    throw new Error('Session expired. Please login again.');
  }
  return {
    ...data.customer,
    addresses: data.customer.addresses?.nodes ?? []
  };
}

function extractCustomerUserError(
  errors: Array<{message: string}> | undefined,
  fallback: string
): never {
  if (errors?.length) {
    throw new Error(errors[0].message);
  }
  throw new Error(fallback);
}

export async function updateCustomerProfile(
  token: string,
  input: {firstName?: string; lastName?: string; phone?: string}
): Promise<Customer> {
  const mutation = `
    mutation CustomerUpdate($token: String!, $customer: CustomerUpdateInput!) {
      customerUpdate(customerAccessToken: $token, customer: $customer) {
        customer {
          id
          firstName
          lastName
          email
          phone
          defaultAddress {
            id
          }
          addresses(first: 20) {
            nodes {
              id
              firstName
              lastName
              phone
              address1
              address2
              city
              province
              country
              zip
            }
          }
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerUpdate: {customer: any | null; customerUserErrors: Array<{message: string}>};
  }>(mutation, {token, customer: input});

  if (!data.customerUpdate.customer) {
    extractCustomerUserError(data.customerUpdate.customerUserErrors, 'Unable to update profile');
  }

  return {
    ...data.customerUpdate.customer,
    addresses: data.customerUpdate.customer.addresses?.nodes ?? []
  };
}

export async function createCustomerAddress(
  token: string,
  address: Omit<CustomerAddress, 'id'>
): Promise<CustomerAddress> {
  const mutation = `
    mutation CustomerAddressCreate($token: String!, $address: MailingAddressInput!) {
      customerAddressCreate(customerAccessToken: $token, address: $address) {
        customerAddress {
          id
          firstName
          lastName
          phone
          address1
          address2
          city
          province
          country
          zip
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerAddressCreate: {
      customerAddress: CustomerAddress | null;
      customerUserErrors: Array<{message: string}>;
    };
  }>(mutation, {token, address});

  if (!data.customerAddressCreate.customerAddress) {
    extractCustomerUserError(data.customerAddressCreate.customerUserErrors, 'Unable to add address');
  }
  return data.customerAddressCreate.customerAddress;
}

export async function updateCustomerAddress(
  token: string,
  id: string,
  address: Omit<CustomerAddress, 'id'>
): Promise<CustomerAddress> {
  const mutation = `
    mutation CustomerAddressUpdate($token: String!, $id: ID!, $address: MailingAddressInput!) {
      customerAddressUpdate(customerAccessToken: $token, id: $id, address: $address) {
        customerAddress {
          id
          firstName
          lastName
          phone
          address1
          address2
          city
          province
          country
          zip
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerAddressUpdate: {
      customerAddress: CustomerAddress | null;
      customerUserErrors: Array<{message: string}>;
    };
  }>(mutation, {token, id, address});

  if (!data.customerAddressUpdate.customerAddress) {
    extractCustomerUserError(data.customerAddressUpdate.customerUserErrors, 'Unable to update address');
  }
  return data.customerAddressUpdate.customerAddress;
}

export async function deleteCustomerAddress(token: string, id: string): Promise<void> {
  const mutation = `
    mutation CustomerAddressDelete($token: String!, $id: ID!) {
      customerAddressDelete(customerAccessToken: $token, id: $id) {
        deletedCustomerAddressId
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerAddressDelete: {
      deletedCustomerAddressId: string | null;
      customerUserErrors: Array<{message: string}>;
    };
  }>(mutation, {token, id});

  if (!data.customerAddressDelete.deletedCustomerAddressId) {
    extractCustomerUserError(data.customerAddressDelete.customerUserErrors, 'Unable to delete address');
  }
}

export async function setDefaultCustomerAddress(token: string, addressId: string): Promise<Customer> {
  const mutation = `
    mutation CustomerDefaultAddressUpdate($token: String!, $addressId: ID!) {
      customerDefaultAddressUpdate(customerAccessToken: $token, addressId: $addressId) {
        customer {
          id
          firstName
          lastName
          email
          phone
          defaultAddress {
            id
          }
          addresses(first: 20) {
            nodes {
              id
              firstName
              lastName
              phone
              address1
              address2
              city
              province
              country
              zip
            }
          }
        }
        customerUserErrors {
          message
        }
      }
    }
  `;

  const data = await storefrontRequest<{
    customerDefaultAddressUpdate: {customer: any | null; customerUserErrors: Array<{message: string}>};
  }>(mutation, {token, addressId});

  if (!data.customerDefaultAddressUpdate.customer) {
    extractCustomerUserError(
      data.customerDefaultAddressUpdate.customerUserErrors,
      'Unable to set default address'
    );
  }
  return {
    ...data.customerDefaultAddressUpdate.customer,
    addresses: data.customerDefaultAddressUpdate.customer.addresses?.nodes ?? []
  };
}

export async function fetchCustomerOrders(token: string): Promise<CustomerOrder[]> {
  const primaryQuery = `
    query CustomerOrders($token: String!) {
      customer(customerAccessToken: $token) {
        orders(first: 20, reverse: true) {
          nodes {
            id
            orderNumber
            processedAt
            financialStatus
            fulfillmentStatus
            totalPriceV2 {
              amount
              currencyCode
            }
            totalShippingPriceV2 {
              amount
              currencyCode
            }
            successfulFulfillments(first: 1) {
              trackingInfo {
                number
                url
                company
              }
            }
            lineItems(first: 50) {
              nodes {
                title
                quantity
                variant {
                  id
                  title
                  image {
                    url
                    altText
                  }
                  product {
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
                originalTotalPrice {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  `;

  const fallbackQuery = `
    query CustomerOrdersFallback($token: String!) {
      customer(customerAccessToken: $token) {
        orders(first: 20, reverse: true) {
          nodes {
            id
            orderNumber
            processedAt
            financialStatus
            fulfillmentStatus
            totalPriceV2 {
              amount
              currencyCode
            }
            totalShippingPriceV2 {
              amount
              currencyCode
            }
            lineItems(first: 50) {
              nodes {
                title
                quantity
                variant {
                  id
                  title
                  image {
                    url
                    altText
                  }
                  product {
                    handle
                    featuredImage {
                      url
                      altText
                    }
                  }
                }
                originalTotalPrice {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  `;

  let data: {customer: any | null};
  try {
    data = await storefrontRequest<{customer: any | null}>(primaryQuery, {token});
  } catch {
    data = await storefrontRequest<{customer: any | null}>(fallbackQuery, {token});
  }
  const nodes = data.customer?.orders?.nodes ?? [];

  return nodes.map((order: any) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    processedAt: order.processedAt,
    financialStatus: order.financialStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    totalPrice: order.totalPriceV2,
    shippingCharge: order.totalShippingPriceV2 ?? null,
    shippingMethod: order.shippingLine?.title ?? null,
    trackingNumber: order.successfulFulfillments?.[0]?.trackingInfo?.[0]?.number ?? null,
    trackingUrl: order.successfulFulfillments?.[0]?.trackingInfo?.[0]?.url ?? null,
    trackingCompany: order.successfulFulfillments?.[0]?.trackingInfo?.[0]?.company ?? null,
    lineItems: (order.lineItems?.nodes ?? []).map((line: any, index: number) => ({
      id: `${order.id}_${index}`,
      title: line.title,
      quantity: line.quantity,
      variantId: line.variant?.id,
      productHandle: line.variant?.product?.handle,
      price: line.originalTotalPrice,
      imageUrl: line.variant?.image?.url ?? line.variant?.product?.featuredImage?.url ?? null,
      imageAlt: line.variant?.image?.altText ?? line.variant?.product?.featuredImage?.altText ?? null
    }))
  }));
}
export async function fetchPolicies() {
  const query = `
    query GetPolicies($country: CountryCode, $language: LanguageCode)
    @inContext(country: $country, language: $language) {
      shop {
        privacyPolicy {
          title
          body
        }
        termsOfService {
          title
          body
        }
        refundPolicy {
          title
          body
        }
        shippingPolicy {
          title
          body
        }
      }
    }
  `;

  const vars = contextVars();
  
  const data = await storefrontRequest<{
    shop: {
      privacyPolicy: any;
      termsOfService: any;
      refundPolicy: any;
      shippingPolicy: any;
    };
  }>(query, vars); 

  return data.shop;
}