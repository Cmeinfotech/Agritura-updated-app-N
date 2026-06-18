import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {fetchHomeDynamicContent} from '../api/appControlClient';
import {
  fetchAllCollections,
  fetchAllProducts,
  fetchCustomerOrders,
  fetchMenuHierarchy,
  fetchProducts,
} from '../api/shopifyClient';
import {ProductGridCard} from '../components/ProductGridCard';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useNotifications} from '../context/NotificationContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {HomeDynamicContent} from '../types/appControl';
import type {
  Collection,
  CustomerOrder,
  MenuItem,
  Product,
} from '../types/shopify';
import {formatMoney} from '../utils/money';
import {formatDate, formatDateTime} from '../utils/locale';
import {formatOrderStatus} from '../utils/orderStatus';
import {getRecentOrderSnapshot} from '../utils/recentOrder';
import {
  setCachedSearchCollections,
  setCachedSearchProducts,
} from '../utils/searchIndexCache';

type Props = {
  onOpenProduct: (handle: string) => void;
  onOpenAccount: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenCategoryProducts: (
    handle: string,
    title: string,
    path?: Array<{title: string; handle?: string | null}>,
  ) => void;
  onInitialLoadComplete?: () => void;
  onOpenSearchResults: (tab: SearchTab, query: string) => void;
};

type SearchTab = 'products' | 'collections';

function parseCollectionHandle(url?: string | null): string | null {
  if (!url) {
    return null;
  }
  const match = url.match(/\/collections\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function buildTopCategoryCollections(
  menuItems: MenuItem[],
  collections: Collection[],
): Collection[] {
  if (!menuItems.length || !collections.length) {
    return [];
  }

  const byId = new Map(collections.map(item => [item.id, item]));
  const byHandle = new Map(collections.map(item => [item.handle, item]));
  const byTitle = new Map(
    collections.map(item => [item.title.trim().toLowerCase(), item]),
  );
  const seen = new Set<string>();
  const result: Collection[] = [];

  for (const item of menuItems) {
    const fromUrl = parseCollectionHandle(item.url);
    const fromId = item.resourceId
      ? byId.get(item.resourceId)?.handle ?? null
      : null;
    const fromTitle =
      byTitle.get(item.title.trim().toLowerCase())?.handle ?? null;
    const handle = fromUrl ?? fromId ?? fromTitle;

    if (!handle || seen.has(handle)) {
      continue;
    }

    const collection = byHandle.get(handle);
    if (!collection) {
      continue;
    }

    result.push({
      ...collection,
      id: `menu-${item.id}`,
      title: item.title?.trim() ? item.title : collection.title,
    });
    seen.add(handle);
  }

  return result;
}

function isSvgUrl(url?: string | null): boolean {
  if (!url) {
    return false;
  }

  const normalized = url.split('?')[0]?.toLowerCase() ?? '';
  return normalized.endsWith('.svg');
}

export function HomeScreen({
  onOpenProduct,
  onOpenAccount,
  onOpenCart,
  onOpenOrders,
  onOpenCategoryProducts,
  onInitialLoadComplete,
  onOpenSearchResults,
}: Props) {
  const {width} = useWindowDimensions();
  const {t} = useI18n();
  const {colors} = useTheme();
  const {token, customer} = useAuth();
  const {cart} = useCart();
  const {unreadCount} = useNotifications();
  const {isWished, toggle} = useWishlist();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [topCategoryCollections, setTopCategoryCollections] = useState<
    Collection[]
  >([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [activeCollection, setActiveCollection] = useState<string>('');
  const [searchTab, setSearchTab] = useState<SearchTab>('products');
  const [search, setSearch] = useState('');
  const [searchPopupVisible, setSearchPopupVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dynamicContent, setDynamicContent] = useState<HomeDynamicContent>({
    banners: [],
    offers: [],
    widgets: [],
  });
  const [openOrder, setOpenOrder] = useState<CustomerOrder | null>(null);
  const [orderPopupVisible, setOrderPopupVisible] = useState(false);
  const [failedCollectionIcons, setFailedCollectionIcons] = useState<
    Record<string, boolean>
  >({});
  const initialLoadReported = useRef(false);

  const isPaymentPending = (order: CustomerOrder) => {
    const financial = (order.financialStatus ?? '').toUpperCase();
    return (
      financial.includes('PENDING') ||
      financial.includes('AUTHORIZED') ||
      financial.includes('PARTIALLY_PAID') ||
      financial.includes('UNPAID')
    );
  };

  const loadCurrentOrder = useCallback(async () => {
    const isHiddenOrder = (order: CustomerOrder) => {
      const financial = (order.financialStatus ?? '').toUpperCase();
      const fulfillment = (order.fulfillmentStatus ?? '').toUpperCase();
      return (
        financial.includes('VOIDED') ||
        financial.includes('REFUNDED') ||
        fulfillment.includes('CANCELLED') ||
        fulfillment.includes('RETURN')
      );
    };

    if (!token) {
      setOpenOrder(null);
      return;
    }

    try {
      const orders = await fetchCustomerOrders(token);
      // Orders are returned latest first from Shopify.
      const nextVisibleOrder =
        orders.find(order => !isHiddenOrder(order)) ?? null;
      if (nextVisibleOrder) {
        setOpenOrder(nextVisibleOrder);
        return;
      }
      const localFallback = await getRecentOrderSnapshot(customer?.id);
      if (localFallback && !isHiddenOrder(localFallback)) {
        setOpenOrder(localFallback);
        return;
      }
      setOpenOrder(null);
    } catch {
      const localFallback = await getRecentOrderSnapshot(customer?.id);
      if (localFallback && !isHiddenOrder(localFallback)) {
        setOpenOrder(localFallback);
        return;
      }
      setOpenOrder(null);
    }
  }, [customer?.id, token]);

  const load = useCallback(
    async (refresh = false, collectionHandle?: string) => {
      try {
        if (refresh) {
          setRefreshing(true);
          setTimeout(() => setRefreshing(false), 500);
        } else {
          setLoading(true);
        }
        setError(null);
        const [collectionData, productData, appMenuData] = await Promise.all([
          fetchAllCollections(),
          fetchProducts(collectionHandle),
          fetchMenuHierarchy(['App-Menu']),
        ]);
        setCollections(collectionData);
        setCachedSearchCollections(collectionData);
        setProducts(productData);
        const menuMappedCollections = buildTopCategoryCollections(
          appMenuData,
          collectionData,
        );
        setTopCategoryCollections(
          menuMappedCollections.length ? menuMappedCollections : collectionData,
        );
      } catch (e: any) {
        setError(e?.message ?? t('unableLoadStoreData'));
      } finally {
        setLoading(false);
        if (!refresh) {
          setRefreshing(false);
        }
      }
    },
    [t],
  );

  const loadAllProducts = useCallback(async () => {
    try {
      const nextAll = await fetchAllProducts();
      setAllProducts(nextAll);
      setCachedSearchProducts(nextAll);
    } catch {
      // Keep current screen usable even if full search index fails.
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!loading && !initialLoadReported.current) {
      initialLoadReported.current = true;
      onInitialLoadComplete?.();
    }
  }, [loading, onInitialLoadComplete]);

  useEffect(() => {
    loadAllProducts();
  }, [loadAllProducts]);

  const loadDynamic = useCallback(async () => {
    try {
      const data = await fetchHomeDynamicContent();
      setDynamicContent(data);
    } catch {
      // Keep app usable even when local admin server is not running.
    }
  }, []);

  useEffect(() => {
    loadDynamic();
  }, [loadDynamic]);

  useEffect(() => {
    loadCurrentOrder();
    const id = setInterval(() => {
      loadCurrentOrder();
    }, 15000);
    return () => clearInterval(id);
  }, [loadCurrentOrder]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return products;
    }
    return allProducts.filter(
      p =>
        p.title.toLowerCase().includes(query) ||
        p.handle.toLowerCase().includes(query),
    );
  }, [allProducts, products, search]);

  const searchSuggestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return [];
    }
    return allProducts.filter(
      p =>
        p.title.toLowerCase().includes(query) ||
        p.handle.toLowerCase().includes(query),
    );
  }, [allProducts, search]);

  const collectionSuggestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return [];
    }
    return collections.filter(
      c =>
        c.title.toLowerCase().includes(query) ||
        c.handle.toLowerCase().includes(query),
    );
  }, [collections, search]);

  const visibleProductSuggestions = useMemo(
    () => searchSuggestions.slice(0, 7),
    [searchSuggestions],
  );

  const visibleCollectionSuggestions = useMemo(
    () => collectionSuggestions.slice(0, 7),
    [collectionSuggestions],
  );

  const featuredCollections = useMemo(
    () => topCategoryCollections.slice(0, 8),
    [topCategoryCollections],
  );
  const recommended = useMemo(
    () => filteredProducts.slice(0, 10),
    [filteredProducts],
  );
  const trending = useMemo(
    () => [...filteredProducts].reverse().slice(0, 8),
    [filteredProducts],
  );

  const bannerCardWidth = Math.max(260, Math.round(width * 0.8));
  const bannerCardHeight = Math.round((bannerCardWidth * 791) / 1920);
  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const horizontalPadding = 10;
  const gutter = 10;
  const cardWidth = useMemo(() => {
    const available = width - horizontalPadding * 2 - gutter * (columns - 1);
    return Math.max(150, Math.floor(available / columns));
  }, [columns, width]);
  const onCollectionPress = async (handle: string) => {
    setActiveCollection(handle);
    const selected = featuredCollections.find(item => item.handle === handle);
    onOpenCategoryProducts(handle, selected?.title ?? t('categories'), [
      {title: selected?.title ?? t('categories'), handle},
    ]);
  };

  const closeSearchOverlay = (clear = true) => {
    Keyboard.dismiss();
    setSearchPopupVisible(false);
    if (clear) {
      setSearch('');
    }
  };

  const isSearchActive = searchPopupVisible || search.length > 0;

  return (
    <View style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={styles.homeSurface}>
        <View style={[styles.topBar, {backgroundColor: colors.background}]}>
          <TouchableOpacity
            style={[
              styles.logoWrap,
              unreadCount === 0 ? styles.logoWrapInactive : undefined,
            ]}
            onPress={() => {
              if (unreadCount > 0) {
                onOpenAccount();
              }
            }}
            activeOpacity={unreadCount > 0 ? 0.7 : 1}>
            <Image
              source={require('../../assets/app-icon-1024.png')}
              style={styles.logoImage}
              resizeMode="cover"
            />
            {unreadCount > 0 ? (
              <View style={styles.topIconBadge}>
                <Text style={styles.topIconBadgeText}>
                  {unreadCount > 99 ? '99+' : String(unreadCount)}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <View style={styles.searchWrap}>
            <View style={styles.searchFieldWrap}>
              {isSearchActive ? (
                <TouchableOpacity
                  style={styles.searchBackBtn}
                  onPress={() => closeSearchOverlay()}>
                  <MaterialCommunityIcons
                    name="arrow-left"
                    size={20}
                    color="#1D7A43"
                  />
                </TouchableOpacity>
              ) : (
                <MaterialCommunityIcons
                  name="magnify"
                  size={20}
                  color="#6A8275"
                  style={styles.searchLeadIcon}
                />
              )}
              <TextInput
                placeholder={t('searchProducts')}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                cursorColor={colors.primary}
                style={[styles.search, {color: colors.text}]}
                value={search}
                autoCorrect={false}
                spellCheck={false}
                onFocus={() => {
                  if (search.trim().length > 0) {
                    setSearchPopupVisible(true);
                  }
                }}
                onChangeText={value => {
                  setSearch(value);
                  setSearchTab('products');
                  setSearchPopupVisible(value.trim().length > 0);
                }}
              />
              {isSearchActive ? (
                <TouchableOpacity
                  style={styles.searchActionBtn}
                  onPress={() => closeSearchOverlay()}>
                  <MaterialCommunityIcons
                    name="close"
                    size={20}
                    color="#5D7668"
                  />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.searchActionBtn}>
                  <MaterialCommunityIcons
                    name="microphone-outline"
                    size={19}
                    color="#6A8275"
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <TouchableOpacity style={styles.cartShortcut} onPress={onOpenCart}>
            <MaterialCommunityIcons
              name="cart-outline"
              size={22}
              color="#1D7A43"
            />
            {cart?.totalQuantity ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>
                  {cart.totalQuantity > 99 ? '99+' : String(cart.totalQuantity)}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        <FlatList
          data={trending}
          keyExtractor={item => item.id}
          numColumns={columns}
          scrollEnabled={!searchPopupVisible}
          columnWrapperStyle={columns > 1 ? styles.columnWrap : undefined}
          key={`grid-${columns}`}
          contentContainerStyle={styles.listContent}
          style={{backgroundColor: colors.background}}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                load(true);
                loadDynamic();
                loadCurrentOrder();
                loadAllProducts();
              }}
            />
          }
          ListHeaderComponent={
            <View>
              {dynamicContent.banners.length ? (
                <FlatList
                  horizontal
                  data={dynamicContent.banners}
                  keyExtractor={item => item.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dynamicBannerRow}
                  renderItem={({item}) => (
                    <TouchableOpacity
                      style={[
                        styles.dynamicBannerCard,
                        {width: bannerCardWidth, height: bannerCardHeight},
                      ]}>
                      {item.imageUrl ? (
                        <Image
                          source={{uri: item.imageUrl}}
                          style={styles.dynamicBannerImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.dynamicBannerImageFallback} />
                      )}
                      <View style={styles.dynamicBannerOverlay}>
                        <Text style={styles.dynamicBannerTitle}>
                          {item.title}
                        </Text>
                        {item.subtitle ? (
                          <Text
                            style={styles.dynamicBannerSubtitle}
                            numberOfLines={2}>
                            {item.subtitle}
                          </Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  )}
                />
              ) : null}
              {openOrder ? (
                <View style={styles.openOrderCard}>
                  <View style={styles.openOrderHeader}>
                    <Text style={styles.openOrderTitle}>
                      {t('order')} #{openOrder.orderNumber}
                    </Text>
                    <Text style={styles.openOrderDate}>
                      {formatDate(openOrder.processedAt)}
                    </Text>
                  </View>
                  {isPaymentPending(openOrder) ? (
                    <View style={styles.pendingBadge}>
                      <Text style={styles.pendingBadgeText}>
                        {t('paymentPending')}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={styles.openOrderMeta}>
                    {formatOrderStatus(openOrder.financialStatus, t)} •{' '}
                    {formatOrderStatus(openOrder.fulfillmentStatus, t)}
                  </Text>
                  <View style={styles.openOrderFooter}>
                    <Text style={styles.openOrderTotal}>
                      {formatMoney(
                        openOrder.totalPrice.amount,
                        openOrder.totalPrice.currencyCode,
                      )}
                    </Text>
                    <Text style={styles.openOrderItems}>
                      {openOrder.lineItems.length} {t('itemsCount')}
                    </Text>
                  </View>
                  <View style={styles.openOrderActions}>
                    <TouchableOpacity
                      style={styles.openOrderBtn}
                      onPress={() => setOrderPopupVisible(true)}>
                      <Text style={styles.openOrderBtnText}>
                        {t('viewDetails')}
                      </Text>
                    </TouchableOpacity>
                    {openOrder.trackingUrl ? (
                      <TouchableOpacity
                        style={styles.trackBtn}
                        onPress={() =>
                          Linking.openURL(
                            openOrder.trackingUrl as string,
                          ).catch(() => {})
                        }>
                        <Text style={styles.trackBtnText}>
                          {t('trackOrder')}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ) : null}
              {openOrder ? (
                <Modal
                  visible={orderPopupVisible}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setOrderPopupVisible(false)}>
                  <View style={styles.orderModalBackdrop}>
                    <View style={styles.orderModalCard}>
                      <Text style={styles.orderModalTitle}>
                        {t('order')} #{openOrder.orderNumber}
                      </Text>
                      <Text style={styles.orderModalMeta}>
                        {formatDateTime(openOrder.processedAt)}
                      </Text>
                      <Text style={styles.orderModalMeta}>
                        {formatOrderStatus(openOrder.financialStatus, t)} •{' '}
                        {formatOrderStatus(openOrder.fulfillmentStatus, t)}
                      </Text>
                      {isPaymentPending(openOrder) ? (
                        <View style={styles.pendingBadge}>
                          <Text style={styles.pendingBadgeText}>
                            {t('paymentPending')}
                          </Text>
                        </View>
                      ) : null}
                      <Text style={styles.orderModalItems}>
                        {openOrder.lineItems.length} {t('itemsCount')}
                      </Text>
                      <Text style={styles.orderModalTotal}>
                        {formatMoney(
                          openOrder.totalPrice.amount,
                          openOrder.totalPrice.currencyCode,
                        )}
                      </Text>
                      <View style={styles.orderModalShippingCard}>
                        <View style={styles.orderModalShippingRow}>
                          <Text style={styles.orderModalShippingLabel}>
                            {t('shippingMethod')}
                          </Text>
                          <Text style={styles.orderModalShippingValue}>
                            {openOrder.shippingMethod ||
                              t('shippingMethodUnknown')}
                          </Text>
                        </View>
                        <View style={styles.orderModalShippingRow}>
                          <Text style={styles.orderModalShippingLabel}>
                            {t('shippingCharge')}
                          </Text>
                          <Text style={styles.orderModalShippingValue}>
                            {openOrder.shippingCharge
                              ? formatMoney(
                                  openOrder.shippingCharge.amount,
                                  openOrder.shippingCharge.currencyCode,
                                )
                              : formatMoney(
                                  '0',
                                  openOrder.totalPrice.currencyCode,
                                )}
                          </Text>
                        </View>
                      </View>
                      <ScrollView
                        style={styles.orderModalScroll}
                        contentContainerStyle={styles.orderModalScrollContent}
                        showsVerticalScrollIndicator={false}>
                        {openOrder.lineItems.map(line => (
                          <View key={line.id} style={styles.orderModalLineRow}>
                            {line.imageUrl ? (
                              <Image
                                source={{uri: line.imageUrl}}
                                style={styles.orderModalLineImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.orderModalLineFallback}>
                                <MaterialCommunityIcons
                                  name="image-off-outline"
                                  size={18}
                                  color="#6A8375"
                                />
                              </View>
                            )}
                            <View style={styles.orderModalLineMain}>
                              <Text
                                style={styles.orderModalLineTitle}
                                numberOfLines={2}>
                                {line.title}
                              </Text>
                              {line.price ? (
                                <Text style={styles.orderModalLinePrice}>
                                  {formatMoney(
                                    line.price.amount,
                                    line.price.currencyCode,
                                  )}
                                </Text>
                              ) : null}
                            </View>
                            <Text style={styles.orderModalLineQty}>
                              x{line.quantity}
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                      <View style={styles.orderModalButtons}>
                        <TouchableOpacity
                          style={styles.orderModalPrimary}
                          onPress={() => {
                            setOrderPopupVisible(false);
                            onOpenOrders();
                          }}>
                          <Text style={styles.orderModalPrimaryText}>
                            {t('myOrders')}
                          </Text>
                        </TouchableOpacity>
                        {openOrder.trackingUrl ? (
                          <TouchableOpacity
                            style={styles.orderModalTrack}
                            onPress={() =>
                              Linking.openURL(
                                openOrder.trackingUrl as string,
                              ).catch(() => {})
                            }>
                            <Text style={styles.orderModalTrackText}>
                              {t('trackOrder')}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          style={styles.orderModalClose}
                          onPress={() => setOrderPopupVisible(false)}>
                          <Text style={styles.orderModalCloseText}>
                            {t('ok')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </Modal>
              ) : null}
              {dynamicContent.offers.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.offerRow}>
                  {dynamicContent.offers.map(offer => (
                    <View key={offer.id} style={styles.offerCard}>
                      <Text style={styles.offerTitle}>{offer.title}</Text>
                      {offer.subtitle ? (
                        <Text style={styles.offerSubtitle}>
                          {offer.subtitle}
                        </Text>
                      ) : null}
                      {offer.badge ? (
                        <Text style={styles.offerBadge}>{offer.badge}</Text>
                      ) : null}
                    </View>
                  ))}
                </ScrollView>
              ) : null}

              {dynamicContent.widgets.length ? (
                <FlatList
                  horizontal
                  data={dynamicContent.widgets}
                  keyExtractor={item => item.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.widgetRow}
                  renderItem={({item}) => (
                    <View
                      style={[
                        styles.widgetCard,
                        item.shape === 'pill' ? styles.widgetPill : undefined,
                      ]}>
                      <Text style={styles.widgetTitle}>{item.title}</Text>
                      {item.subtitle ? (
                        <Text style={styles.widgetSubtitle}>
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </View>
                  )}
                />
              ) : null}

              <Text style={styles.sectionTitle}>{t('shopByCollection')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.collectionCardsWrap}>
                {featuredCollections.map(collection => {
                  const iconBlockedOnIos =
                    Platform.OS === 'ios' && isSvgUrl(collection.iconUrl);
                  const shouldUseIcon =
                    Boolean(collection.iconUrl) &&
                    !iconBlockedOnIos &&
                    !failedCollectionIcons[collection.handle];
                  const imageUri = shouldUseIcon
                    ? collection.iconUrl
                    : collection.image?.url ?? null;

                  return (
                    <TouchableOpacity
                      key={collection.id}
                      style={[
                        styles.collectionCircleItem,
                        activeCollection === collection.handle
                          ? styles.collectionCircleItemActive
                          : undefined,
                      ]}
                      onPress={() => onCollectionPress(collection.handle)}>
                      {imageUri ? (
                        <View
                          style={[
                            styles.collectionCircleImageWrap,
                            activeCollection === collection.handle
                              ? styles.collectionCircleImageWrapActive
                              : undefined,
                          ]}>
                          <Image
                            source={{uri: imageUri}}
                            style={styles.collectionCircleImage}
                            resizeMode="contain"
                            onError={() => {
                              if (shouldUseIcon) {
                                setFailedCollectionIcons(prev => ({
                                  ...prev,
                                  [collection.handle]: true,
                                }));
                              }
                            }}
                          />
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.collectionCircleImageFallback,
                            activeCollection === collection.handle
                              ? styles.collectionCircleImageWrapActive
                              : undefined,
                          ]}>
                          <Text style={styles.collectionInitial}>
                            {collection.title.slice(0, 1).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <Text
                        style={styles.collectionCircleName}
                        numberOfLines={1}>
                        {collection.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.sectionHeader}>
                <Text style={styles.inlineSectionTitle}>{t('forYou')}</Text>
                <Text style={styles.sectionMeta}>
                  {recommended.length} {t('itemsCount')}
                </Text>
              </View>
              <FlatList
                horizontal
                data={recommended}
                keyExtractor={item => `rec-${item.id}`}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recommendationWrap}
                renderItem={({item, index}) => (
                  <ProductGridCard
                    product={item}
                    width={cardWidth}
                    onPress={() => onOpenProduct(item.handle)}
                    showWishlist
                    wished={isWished(item.handle)}
                    onToggleWishlist={() => toggle(item)}
                    style={
                      index < recommended.length - 1
                        ? styles.recommendationCard
                        : undefined
                    }
                  />
                )}
              />

              <View style={styles.sectionHeader}>
                <Text style={styles.inlineSectionTitle}>
                  {t('trendingNow')}
                </Text>
                {loading ? (
                  <ActivityIndicator size="small" color="#1D7A43" />
                ) : (
                  <Text style={styles.sectionMeta}>
                    {trending.length} {t('itemsCount')}
                  </Text>
                )}
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {trending.length === 0 && !loading ? (
                <Text style={styles.empty}>{t('noProducts')}</Text>
              ) : null}
            </View>
          }
          renderItem={({item}) => (
            <ProductGridCard
              product={item}
              width={cardWidth}
              onPress={() => onOpenProduct(item.handle)}
              showWishlist
              wished={isWished(item.handle)}
              onToggleWishlist={() => toggle(item)}
            />
          )}
          ListFooterComponent={<View style={{height: 24}} />}
          ListEmptyComponent={
            <View style={styles.centerLoader}>
              {loading ? (
                <View style={styles.homeSkeletonGrid}>
                  {Array.from({length: columns * 2}).map((_, index) => (
                    <View
                      key={`home-skeleton-${index}`}
                      style={[styles.homeSkeletonCard, {width: cardWidth}]}>
                      <SkeletonBlock height={148} borderRadius={10} />
                      <SkeletonBlock
                        height={12}
                        borderRadius={6}
                        style={styles.homeSkeletonLine}
                      />
                      <SkeletonBlock
                        height={12}
                        width="55%"
                        borderRadius={6}
                        style={styles.homeSkeletonLine}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.empty}>{t('noProducts')}</Text>
              )}
            </View>
          }
        />

        {searchPopupVisible && search.trim().length > 0 ? (
          <View style={styles.searchOverlayFull}>
            <View style={styles.suggestionWrap}>
              <View style={styles.suggestionTabs}>
                <TouchableOpacity
                  style={[
                    styles.suggestionTab,
                    searchTab === 'products'
                      ? styles.suggestionTabActive
                      : undefined,
                  ]}
                  onPress={() => {
                    setSearchTab('products');
                  }}>
                  <Text
                    style={[
                      styles.suggestionTabText,
                      searchTab === 'products'
                        ? styles.suggestionTabTextActive
                        : undefined,
                    ]}>
                    {t('productsLabel')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.suggestionTab,
                    searchTab === 'collections'
                      ? styles.suggestionTabActive
                      : undefined,
                  ]}
                  onPress={() => {
                    setSearchTab('collections');
                  }}>
                  <Text
                    style={[
                      styles.suggestionTabText,
                      searchTab === 'collections'
                        ? styles.suggestionTabTextActive
                        : undefined,
                    ]}>
                    {t('collectionsLabel')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.searchOverlayClose}
                  onPress={() => closeSearchOverlay()}>
                  <Text style={styles.searchOverlayCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.searchOverlayList}>
                {searchTab === 'products' ? (
                  visibleProductSuggestions.length ? (
                    visibleProductSuggestions.map(item => (
                      <TouchableOpacity
                        key={`suggest-${item.id}`}
                        style={styles.suggestionItem}
                        onPress={() => {
                          closeSearchOverlay();
                          onOpenProduct(item.handle);
                        }}>
                        {item.featuredImage?.url ? (
                          <Image
                            source={{uri: item.featuredImage.url}}
                            style={styles.suggestionImage}
                            resizeMode="contain"
                          />
                        ) : (
                          <View style={styles.suggestionImageFallback}>
                            <MaterialCommunityIcons
                              name="image-off-outline"
                              size={18}
                              color="#698273"
                            />
                          </View>
                        )}
                        <View style={styles.suggestionMeta}>
                          <Text
                            style={styles.suggestionTitle}
                            numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.suggestionPrice}>
                            {formatMoney(
                              item.priceRange.minVariantPrice.amount,
                              item.priceRange.minVariantPrice.currencyCode,
                            )}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))
                  ) : (
                    <View style={styles.suggestionEmpty}>
                      <Text style={styles.suggestionEmptyText}>
                        {t('noProducts')}
                      </Text>
                    </View>
                  )
                ) : visibleCollectionSuggestions.length ? (
                  visibleCollectionSuggestions.map(item => (
                    <TouchableOpacity
                      key={`suggest-collection-${item.id}`}
                      style={styles.suggestionItem}
                      onPress={() => {
                        closeSearchOverlay();
                        onCollectionPress(item.handle);
                      }}>
                      {item.image?.url ? (
                        <Image
                          source={{uri: item.image.url}}
                          style={styles.suggestionImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.suggestionImageFallback}>
                          <MaterialCommunityIcons
                            name="view-grid-outline"
                            size={18}
                            color="#698273"
                          />
                        </View>
                      )}
                      <View style={styles.suggestionMeta}>
                        <Text style={styles.suggestionTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.suggestionPrice}>
                          {t('collectionType')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))
                ) : (
                  <View style={styles.suggestionEmpty}>
                    <Text style={styles.suggestionEmptyText}>
                      {t('noCollectionsFound')}
                    </Text>
                  </View>
                )}
              </View>
              {(searchTab === 'products' &&
                searchSuggestions.length > visibleProductSuggestions.length) ||
              (searchTab === 'collections' &&
                collectionSuggestions.length >
                  visibleCollectionSuggestions.length) ? (
                <TouchableOpacity
                  style={styles.showAllBtn}
                  onPress={() => {
                    closeSearchOverlay();
                    onOpenSearchResults(searchTab, search.trim());
                  }}>
                  <Text style={styles.showAllBtnText}>
                    {t('showAllResults')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  homeSurface: {flex: 1},
  topBar: {
    marginHorizontal: 14,
    marginTop: 14,
    marginBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    zIndex: 80,
    backgroundColor: '#F6F8F3',
  },
  logoWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    marginRight: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D6E4DC',
    backgroundColor: '#FFFFFF',
    position: 'relative',
  },
  logoWrapInactive: {opacity: 0.75},
  logoImage: {width: '100%', height: '100%'},
  topIconBadge: {
    position: 'absolute',
    right: 2,
    top: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D61F3A',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    zIndex: 2,
  },
  topIconBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  searchWrap: {flex: 1, minWidth: 0},
  searchFieldWrap: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderColor: '#D8E2DB',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  search: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 10,
    minHeight: 42,
  },
  searchLeadIcon: {marginLeft: 12, marginRight: 4},
  searchActionBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  searchBackBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  cartShortcut: {
    width: 42,
    height: 42,
    borderRadius: 12,
    marginLeft: 10,
    borderWidth: 1,
    borderColor: '#D0E0D6',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {fontSize: 9, color: '#FFFFFF', fontWeight: '800'},
  searchOverlayFull: {
    position: 'absolute',
    top: 66,
    left: 14,
    right: 14,
    bottom: 0,
    zIndex: 120,
  },
  suggestionWrap: {
    borderWidth: 1,
    borderColor: '#D8E5DD',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#102B1B',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: {width: 0, height: 8},
    elevation: 8,
  },
  searchOverlayList: {},
  suggestionTabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 6,
    alignItems: 'center',
  },
  suggestionTab: {
    marginRight: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFE0D5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F7FBF8',
  },
  suggestionTabActive: {
    backgroundColor: '#1D7A43',
    borderColor: '#1D7A43',
  },
  suggestionTabText: {fontWeight: '700', fontSize: 12, color: '#1F3B2B'},
  suggestionTabTextActive: {color: '#FFFFFF'},
  searchOverlayClose: {
    marginLeft: 'auto',
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F7F4',
  },
  searchOverlayCloseText: {fontSize: 18, lineHeight: 18, color: '#4A685A'},
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF4F0',
  },
  suggestionImage: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#F1F6F3',
    borderWidth: 1,
    borderColor: '#DCE8E1',
  },
  suggestionImageFallback: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#F1F6F3',
    borderWidth: 1,
    borderColor: '#DCE8E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionImageFallbackText: {
    fontSize: 9,
    color: '#6C8376',
    fontWeight: '700',
  },
  suggestionMeta: {flex: 1, marginLeft: 10},
  suggestionTitle: {color: '#173728', fontWeight: '700'},
  suggestionPrice: {
    marginTop: 3,
    color: '#1D7A43',
    fontSize: 12,
    fontWeight: '700',
  },
  suggestionEmpty: {paddingHorizontal: 12, paddingVertical: 12},
  suggestionEmptyText: {color: '#5F786A', fontSize: 12},
  showAllBtn: {
    margin: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1D7A43',
    backgroundColor: '#EAF7EE',
    alignItems: 'center',
    paddingVertical: 10,
  },
  showAllBtnText: {color: '#1D7A43', fontWeight: '800'},
  openOrderCard: {
    marginHorizontal: 14,
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFD9C8',
    backgroundColor: '#EAF7EE',
    padding: 12,
  },
  openOrderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  openOrderTitle: {fontWeight: '800', color: '#173728'},
  openOrderDate: {color: '#4A6557', fontSize: 12},
  openOrderMeta: {marginTop: 6, color: '#35624A', fontSize: 12},
  openOrderFooter: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  openOrderTotal: {fontWeight: '800', color: '#1D7A43'},
  openOrderItems: {color: '#4A6557', fontSize: 12},
  openOrderActions: {marginTop: 10, flexDirection: 'row', alignItems: 'center'},
  openOrderBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1D7A43',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  openOrderBtnText: {color: '#1D7A43', fontWeight: '700', fontSize: 12},
  trackBtn: {
    marginLeft: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2E5EA9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  trackBtnText: {color: '#2E5EA9', fontWeight: '700', fontSize: 12},
  pendingBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: '#FFF2D8',
    borderWidth: 1,
    borderColor: '#F2CF85',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pendingBadgeText: {color: '#8B5D00', fontSize: 11, fontWeight: '800'},
  orderModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 21, 14, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  orderModalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D8E6DE',
  },
  orderModalTitle: {fontSize: 17, fontWeight: '800', color: '#173728'},
  orderModalMeta: {marginTop: 6, color: '#4E695C', fontSize: 12},
  orderModalItems: {
    marginTop: 6,
    color: '#4E695C',
    fontSize: 12,
    fontWeight: '700',
  },
  orderModalTotal: {
    marginTop: 8,
    color: '#1D7A43',
    fontSize: 18,
    fontWeight: '800',
  },
  orderModalShippingCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    backgroundColor: '#F7FBF8',
    borderRadius: 10,
    padding: 8,
  },
  orderModalShippingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderModalShippingLabel: {color: '#4F695D', fontSize: 12},
  orderModalShippingValue: {color: '#1E3A2B', fontSize: 12, fontWeight: '700'},
  orderModalScroll: {marginTop: 10, maxHeight: 220},
  orderModalScrollContent: {paddingBottom: 4},
  orderModalLineRow: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E4EEE8',
    borderRadius: 10,
    backgroundColor: '#FBFDFC',
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  orderModalLineImage: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    backgroundColor: '#F2F7F4',
  },
  orderModalLineFallback: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F7F4',
  },
  orderModalLineFallbackText: {
    fontSize: 9,
    color: '#6A8375',
    fontWeight: '700',
  },
  orderModalLineMain: {flex: 1, marginLeft: 10, marginRight: 8},
  orderModalLineTitle: {color: '#2B4739', fontSize: 13},
  orderModalLinePrice: {marginTop: 2, color: '#5D7668', fontSize: 12},
  orderModalLineQty: {color: '#5F7A6B', fontWeight: '700'},
  orderModalButtons: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  orderModalPrimary: {
    borderRadius: 999,
    backgroundColor: '#1D7A43',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  orderModalPrimaryText: {color: '#FFFFFF', fontWeight: '800', fontSize: 12},
  orderModalTrack: {
    marginLeft: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2E5EA9',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  orderModalTrackText: {color: '#2E5EA9', fontWeight: '700', fontSize: 12},
  orderModalClose: {
    marginLeft: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C8D8CE',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  orderModalCloseText: {color: '#4E695C', fontWeight: '700', fontSize: 12},
  sectionTitle: {
    marginHorizontal: 14,
    marginTop: 14,
    fontSize: 18,
    fontWeight: '800',
    color: '#163727',
  },
  inlineSectionTitle: {fontSize: 18, fontWeight: '800', color: '#163727'},
  sectionMeta: {color: '#5B7869', fontSize: 12},
  sectionHeader: {
    marginHorizontal: 14,
    marginTop: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collectionCardsWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  dynamicBannerRow: {paddingHorizontal: 14, paddingTop: 10},
  dynamicBannerCard: {
    borderRadius: 14,
    overflow: 'hidden',
    marginRight: 12,
    backgroundColor: '#D8E8DD',
    borderWidth: 1,
    borderColor: '#C6DBCE',
    shadowColor: '#0A2A1A',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 5},
    elevation: 3,
  },
  dynamicBannerImage: {width: '100%', height: '100%'},
  dynamicBannerImageFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: '#CDE3D6',
  },
  dynamicBannerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 11,
    backgroundColor: 'rgba(9, 27, 18, 0.6)',
  },
  dynamicBannerTitle: {color: '#FFFFFF', fontWeight: '800', fontSize: 15},
  dynamicBannerSubtitle: {
    color: '#D6ECE0',
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
  },
  offerRow: {paddingHorizontal: 14, paddingTop: 10},
  offerCard: {
    minWidth: 160,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7E3DB',
    padding: 10,
    marginRight: 10,
  },
  offerTitle: {fontWeight: '800', color: '#173728'},
  offerSubtitle: {marginTop: 4, color: '#4B6658', fontSize: 12},
  offerBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#E8F4EE',
    color: '#1D7A43',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '700',
  },
  widgetRow: {paddingHorizontal: 14, paddingTop: 10},
  widgetCard: {
    minWidth: 150,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7E3DB',
    padding: 10,
    marginRight: 10,
  },
  widgetPill: {borderRadius: 999, paddingHorizontal: 14},
  widgetTitle: {fontWeight: '800', color: '#173728'},
  widgetSubtitle: {marginTop: 4, color: '#4B6658', fontSize: 12},
  collectionCircleItem: {
    width: 80,
    marginRight: 4,
    alignItems: 'center',
  },
  collectionCircleItemActive: {},
  collectionCircleImageWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#1D7A43',
    backgroundColor: '#E8F4EE',
    overflow: 'hidden',
    padding: 18,
  },
  collectionCircleImageWrapActive: {
    borderColor: '#145A31',
    backgroundColor: '#DDF0E5',
  },
  collectionCircleImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E8F4EE',
    tintColor: '#1D7A43',
  },
  collectionCircleImageFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#1D7A43',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8F4EE',
  },
  collectionInitial: {fontWeight: '800', fontSize: 22, color: '#1D7A43'},
  collectionCircleName: {
    marginTop: 8,
    color: '#244636',
    fontWeight: '700',
    fontSize: 12,
    textAlign: 'center',
    width: '100%',
  },
  recommendationWrap: {paddingHorizontal: 10},
  recommendationCard: {marginRight: 10},
  error: {color: '#B53434', paddingHorizontal: 14, paddingVertical: 4},
  listContent: {padding: 10, paddingBottom: 30},
  columnWrap: {gap: 10, marginBottom: 10},
  fallback: {backgroundColor: '#E0E8E2'},
  empty: {textAlign: 'center', marginTop: 30, color: '#4D6357'},
  centerLoader: {paddingVertical: 30},
  homeSkeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  homeSkeletonCard: {
    borderWidth: 1,
    borderColor: '#D7E3DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  homeSkeletonLine: {marginTop: 8},
  wishIcon: {},
  wishIconActive: {color: '#CC2E62'},
  wishIconInactive: {color: '#B8C2BC'},
});
