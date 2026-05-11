import AsyncStorage from '@react-native-async-storage/async-storage';
import type {Cart, CustomerOrder} from '../types/shopify';

const RECENT_ORDER_KEY = 'recent_local_order_snapshot_v1';

type StoredRecentOrder = {
  customerId?: string | null;
  createdAt: string;
  order: CustomerOrder;
};

function toCustomerOrderFromCart(cart: Cart): CustomerOrder {
  const selectedDelivery = cart.deliveryGroups?.[0]?.selectedDeliveryOption ?? cart.deliveryGroups?.[0]?.deliveryOptions?.[0];
  const shippingCharge = selectedDelivery?.estimatedCost
    ? {
        amount: selectedDelivery.estimatedCost.amount,
        currencyCode: selectedDelivery.estimatedCost.currencyCode
      }
    : null;

  return {
    id: `local_${Date.now()}`,
    orderNumber: Date.now(),
    processedAt: new Date().toISOString(),
    financialStatus: 'PENDING',
    fulfillmentStatus: 'UNFULFILLED',
    totalPrice: {
      amount: cart.cost.totalAmount.amount,
      currencyCode: cart.cost.totalAmount.currencyCode
    },
    shippingCharge,
    shippingMethod: selectedDelivery?.title ?? null,
    trackingNumber: null,
    trackingUrl: null,
    trackingCompany: null,
    lineItems: cart.lines.map(line => ({
      id: line.id,
      title: `${line.merchandise.product.title}${line.merchandise.title ? ` - ${line.merchandise.title}` : ''}`,
      quantity: line.quantity,
      variantId: line.merchandise.id,
      productHandle: line.merchandise.product.handle,
      price: {
        amount: line.merchandise.price.amount,
        currencyCode: line.merchandise.price.currencyCode
      },
      imageUrl: line.merchandise.product.featuredImage?.url ?? null,
      imageAlt: line.merchandise.product.featuredImage?.altText ?? null
    }))
  };
}

export async function saveRecentOrderSnapshot(cart: Cart, customerId?: string | null) {
  const payload: StoredRecentOrder = {
    customerId: customerId ?? null,
    createdAt: new Date().toISOString(),
    order: toCustomerOrderFromCart(cart)
  };
  await AsyncStorage.setItem(RECENT_ORDER_KEY, JSON.stringify(payload));
}

export async function getRecentOrderSnapshot(customerId?: string | null): Promise<CustomerOrder | null> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_ORDER_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as StoredRecentOrder;
    if (!parsed?.order) {
      return null;
    }
    if (customerId && parsed.customerId && parsed.customerId !== customerId) {
      return null;
    }
    return parsed.order;
  } catch {
    return null;
  }
}

export async function clearRecentOrderSnapshot() {
  await AsyncStorage.removeItem(RECENT_ORDER_KEY);
}

