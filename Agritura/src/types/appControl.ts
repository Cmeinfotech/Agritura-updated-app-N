export type HomeBanner = {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  ctaText?: string;
  ctaType?: string;
  ctaValue?: string;
  shape?: 'wide' | 'square' | 'pill' | string;
  active?: boolean;
  priority?: number;
};

export type HomeOffer = {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  active?: boolean;
  priority?: number;
};

export type HomeWidget = {
  id: string;
  title: string;
  subtitle?: string;
  icon?: string;
  shape?: 'wide' | 'square' | 'pill' | string;
  active?: boolean;
  priority?: number;
};

export type HomeDynamicContent = {
  banners: HomeBanner[];
  offers: HomeOffer[];
  widgets: HomeWidget[];
};

export type AppPushCampaign = {
  id: string;
  title: string;
  body: string;
  type: 'offer' | 'discount' | 'event' | 'wishlist_offer' | string;
  createdAt?: string;
};

export type LoyaltyProgramConfig = {
  enabled: boolean;
  pointsPerCurrency: number;
  redeemRate: number;
  minRedeemPoints: number;
  referralBonus: number;
};

export type ShopifyDiscountCodeEntry = {
  id: string;
  code: string;
  title?: string;
  startsAt?: string | null;
  endsAt?: string | null;
};
