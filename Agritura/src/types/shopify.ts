export type Money = {
  amount: string;
  currencyCode: string;
};

export type ImageNode = {
  id?: string;
  url: string;
  altText?: string | null;
};

export type ProductVariant = {
  id: string;
  title: string;
  sku?: string | null;
  image?: ImageNode | null;
  availableForSale: boolean;
  price: Money;
  compareAtPrice?: Money | null;
  selectedOptions: Array<{name: string; value: string}>;
};

export type Product = {
  id: string;
  title: string;
  handle: string;
  description?: string;
  featuredImage?: ImageNode | null;
  images?: ImageNode[];
  variants?: ProductVariant[];
  relatedProducts?: Product[];
  priceRange: {
    minVariantPrice: Money;
    maxVariantPrice?: Money;
  };
};

export type Collection = {
  id: string;
  handle: string;
  title: string;
  image?: ImageNode | null;
  iconUrl?: string | null;
};

export type MenuItem = {
  id: string;
  title: string;
  type?: string | null;
  url?: string | null;
  resourceId?: string | null;
  items?: MenuItem[];
};

export type Customer = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  phone?: string | null;
  defaultAddress?: CustomerAddress | null;
  addresses?: CustomerAddress[];
};

export type CustomerAddress = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  province?: string | null;
  country?: string | null;
  zip?: string | null;
};

export type CustomerAccessToken = {
  accessToken: string;
  expiresAt: string;
};

export type CustomerOrderLine = {
  id: string;
  title: string;
  quantity: number;
  variantId?: string | null;
  productHandle?: string | null;
  price?: Money | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
};

export type CustomerOrder = {
  id: string;
  orderNumber: number;
  processedAt: string;
  financialStatus?: string | null;
  fulfillmentStatus?: string | null;
  totalPrice: Money;
  shippingCharge?: Money | null;
  shippingMethod?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  trackingCompany?: string | null;
  lineItems: CustomerOrderLine[];
};

export type CartLine = {
  id: string;
  quantity: number;
  merchandise: {
    id: string;
    title: string;
    product: {
      title: string;
      handle: string;
      featuredImage?: ImageNode | null;
    };
    price: Money;
  };
};

export type CartDeliveryOption = {
  handle: string;
  title: string;
  description?: string | null;
  estimatedCost?: Money | null;
};

export type CartDeliveryGroup = {
  id: string;
  selectedDeliveryOption?: CartDeliveryOption | null;
  deliveryOptions: CartDeliveryOption[];
};

export type Cart = {
  id: string;
  checkoutUrl: string;
  note?: string | null;
  discountCodes?: Array<{code: string; applicable: boolean}>;
  totalQuantity: number;
  cost: {
    subtotalAmount: Money;
    totalAmount: Money;
  };
  deliveryGroups: CartDeliveryGroup[];
  lines: CartLine[];
};
