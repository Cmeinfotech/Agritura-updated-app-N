import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {fetchCustomerOrders} from '../api/shopifyClient';
import {PageHeader} from '../components/PageHeader';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import type {CustomerOrder} from '../types/shopify';
import {formatDate} from '../utils/locale';
import {formatMoney} from '../utils/money';
import {formatOrderStatus} from '../utils/orderStatus';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

type Props = {
  onBack: () => void;
  onGoCart: () => void;
  onOpenProduct: (handle: string) => void;
};

type OrderFilter = 'all' | 'completed' | 'cancelled';

export function OrdersScreen({onBack, onGoCart, onOpenProduct}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();
  const {token} = useAuth();
  const {replaceWithLines} = useCart();
  const {height: windowHeight} = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatingOrderId, setCreatingOrderId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;

  const getOrderState = (
    order: CustomerOrder,
  ): 'completed' | 'cancelled' | 'other' => {
    const financial = (order.financialStatus ?? '').toUpperCase();
    const fulfillment = (order.fulfillmentStatus ?? '').toUpperCase();
    if (
      financial.includes('VOIDED') ||
      financial.includes('REFUNDED') ||
      fulfillment.includes('CANCELLED')
    ) {
      return 'cancelled';
    }
    if (fulfillment.includes('FULFILLED') || financial.includes('PAID')) {
      return 'completed';
    }
    return 'other';
  };

  const isPaymentPending = (order: CustomerOrder) => {
    const financial = (order.financialStatus ?? '').toUpperCase();
    return (
      financial.includes('PENDING') ||
      financial.includes('AUTHORIZED') ||
      financial.includes('PARTIALLY_PAID') ||
      financial.includes('UNPAID')
    );
  };

  const completedCount = orders.filter(
    order => getOrderState(order) === 'completed',
  ).length;
  const cancelledCount = orders.filter(
    order => getOrderState(order) === 'cancelled',
  ).length;
  const filteredOrders =
    filter === 'completed'
      ? orders.filter(order => getOrderState(order) === 'completed')
      : filter === 'cancelled'
      ? orders.filter(order => getOrderState(order) === 'cancelled')
      : orders;

  const loadOrders = useCallback(
    async (isRefresh = false) => {
      if (!token) {
        setOrders([]);
        setLoading(false);
        return;
      }
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        const next = await fetchCustomerOrders(token);
        setOrders(next);
      } catch (error: any) {
        Alert.alert(t('ordersLoadFailed'), error?.message ?? t('tryAgain'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t, token],
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const onCreateSameOrder = async (order: CustomerOrder) => {
    const lines = order.lineItems
      .filter(line => line.variantId)
      .map(line => ({
        variantId: line.variantId as string,
        quantity: line.quantity,
      }));

    if (!lines.length) {
      Alert.alert(t('orderRecreateFailed'), t('orderNoRecreatableItems'));
      return;
    }

    try {
      setCreatingOrderId(order.id);
      await replaceWithLines(lines);
      onGoCart();
    } catch (error: any) {
      Alert.alert(t('orderRecreateFailed'), error?.message ?? t('tryAgain'));
    } finally {
      setCreatingOrderId(null);
    }
  };

  if (loading) {
    return (
      <SafeAreaView
        style={[
          styles.loadingWrap,
          {backgroundColor: colors.background},
          Platform.OS === 'android'
            ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
            : null,
        ]}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.background}
          translucent={false}
        />
        <View style={styles.inner}>
          <SkeletonBlock height={34} width="48%" borderRadius={8} />
          <SkeletonBlock
            height={44}
            borderRadius={14}
            style={styles.loadingGap}
          />
          {Array.from({length: 3}).map((_, index) => (
            <View
              key={`orders-skeleton-${index}`}
              style={[styles.card, styles.loadingCard]}>
              <SkeletonBlock height={14} width="40%" borderRadius={6} />
              <SkeletonBlock
                height={12}
                width="65%"
                borderRadius={6}
                style={styles.loadingGapSm}
              />
              <SkeletonBlock
                height={18}
                width="30%"
                borderRadius={7}
                style={styles.loadingGapSm}
              />
            </View>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        {backgroundColor: colors.background},
        Platform.OS === 'android'
          ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
          : null,
      ]}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={colors.background}
        translucent={false}
      />
      <ScrollView
        style={[styles.container, {backgroundColor: colors.background}]}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: 24 + androidBottomInset},
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOrders(true)}
          />
        }
        showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <PageHeader title={t('myOrders')} onBack={onBack} />
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[
                styles.filterChip,
                filter === 'all' ? styles.filterChipActive : undefined,
              ]}
              onPress={() => setFilter('all')}>
              <Text
                numberOfLines={1}
                style={[
                  styles.filterChipText,
                  filter === 'all' ? styles.filterChipTextActive : undefined,
                ]}>
                {t('order')} ({orders.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.filterChip,
                filter === 'completed' ? styles.filterChipActive : undefined,
              ]}
              onPress={() => setFilter('completed')}>
              <Text
                numberOfLines={1}
                style={[
                  styles.filterChipText,
                  filter === 'completed'
                    ? styles.filterChipTextActive
                    : undefined,
                ]}>
                {t('completed')} ({completedCount})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.filterChip,
                filter === 'cancelled' ? styles.filterChipActive : undefined,
              ]}
              onPress={() => setFilter('cancelled')}>
              <Text
                numberOfLines={1}
                style={[
                  styles.filterChipText,
                  filter === 'cancelled'
                    ? styles.filterChipTextActive
                    : undefined,
                ]}>
                {t('cancel')} ({cancelledCount})
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.countWrap}>
            <Text style={styles.countText}>
              {filteredOrders.length} {t('itemsCount')}
            </Text>
          </View>

          <View style={styles.brandCard}>
            <View style={styles.brandIcon}>
              <MaterialCommunityIcons
                name="leaf-circle"
                size={26}
                color="#1D7A43"
              />
            </View>
            <View>
              <Text style={styles.brandTitle}>Agritura</Text>
              <Text style={styles.brandSub}>{t('myOrders')}</Text>
            </View>
          </View>

          {!filteredOrders.length ? (
            <View style={styles.card}>
              <Text style={styles.emptyText}>{t('noOrders')}</Text>
            </View>
          ) : (
            filteredOrders.map(order => (
              <View key={order.id} style={styles.card}>
                <TouchableOpacity
                  style={styles.orderHeader}
                  onPress={() =>
                    setExpandedOrderId(prev =>
                      prev === order.id ? null : order.id,
                    )
                  }>
                  <Text style={styles.orderNo}>#{order.orderNumber}</Text>
                  <View style={styles.orderHeaderRight}>
                    <Text style={styles.orderDate}>
                      {formatDate(order.processedAt)}
                    </Text>
                    <Text style={styles.expandIcon}>
                      {expandedOrderId === order.id ? '−' : '+'}
                    </Text>
                  </View>
                </TouchableOpacity>
                <Text style={styles.orderMeta}>
                  {formatOrderStatus(order.financialStatus, t)} •{' '}
                  {formatOrderStatus(order.fulfillmentStatus, t)}
                </Text>
                {isPaymentPending(order) ? (
                  <View style={styles.pendingBadge}>
                    <Text style={styles.pendingBadgeText}>
                      {t('paymentPending')}
                    </Text>
                  </View>
                ) : null}
                <Text style={styles.itemCountText}>
                  {order.lineItems.length} {t('itemsCount')}
                </Text>
                <Text style={styles.orderTotal}>
                  {formatMoney(
                    order.totalPrice.amount,
                    order.totalPrice.currencyCode,
                  )}
                </Text>
                {expandedOrderId === order.id ? (
                  <View style={styles.detailWrap}>
                    <View style={styles.shippingCard}>
                      <View style={styles.shippingRow}>
                        <Text style={styles.shippingLabel}>
                          {t('shippingMethod')}
                        </Text>
                        <Text style={styles.shippingValue}>
                          {order.shippingMethod || t('shippingMethodUnknown')}
                        </Text>
                      </View>
                      <View style={styles.shippingRow}>
                        <Text style={styles.shippingLabel}>
                          {t('shippingCharge')}
                        </Text>
                        <Text style={styles.shippingValue}>
                          {order.shippingCharge
                            ? formatMoney(
                                order.shippingCharge.amount,
                                order.shippingCharge.currencyCode,
                              )
                            : formatMoney('0', order.totalPrice.currencyCode)}
                        </Text>
                      </View>
                      {order.trackingNumber || order.trackingUrl ? (
                        <View style={styles.shippingRow}>
                          <Text style={styles.shippingLabel}>
                            {t('trackOrder')}
                          </Text>
                          <Text style={styles.shippingValue}>
                            {order.trackingNumber || '-'}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {order.trackingUrl ? (
                      <TouchableOpacity
                        style={styles.trackBtn}
                        onPress={() =>
                          Linking.openURL(order.trackingUrl as string).catch(
                            () => {},
                          )
                        }>
                        <Text style={styles.trackBtnText}>
                          {t('trackOrder')}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                    {order.lineItems.map(line => (
                      <TouchableOpacity
                        key={line.id}
                        style={styles.lineRow}
                        activeOpacity={0.7}
                        onPress={() =>
                          line.productHandle &&
                          onOpenProduct(line.productHandle)
                        }>
                        {line.imageUrl ? (
                          <Image
                            source={{uri: line.imageUrl}}
                            style={styles.productImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.imageFallback}>
                            <MaterialCommunityIcons
                              name="image-off-outline"
                              size={16}
                              color="#6A8375"
                            />
                          </View>
                        )}
                        <View style={styles.lineMain}>
                          <Text style={styles.lineTitle} numberOfLines={2}>
                            {line.title}
                          </Text>
                          {line.price ? (
                            <Text style={styles.linePrice}>
                              {formatMoney(
                                line.price.amount,
                                line.price.currencyCode,
                              )}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={styles.lineQty}>x{line.quantity}</Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      style={[
                        styles.primaryButton,
                        creatingOrderId === order.id && styles.buttonDisabled,
                      ]}
                      onPress={() => onCreateSameOrder(order)}
                      disabled={creatingOrderId === order.id}>
                      <Text style={styles.primaryText}>
                        {creatingOrderId === order.id
                          ? t('creatingOrder')
                          : t('createSameOrder')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                <TouchableOpacity
                  style={styles.toggleDetailBtn}
                  onPress={() =>
                    setExpandedOrderId(prev =>
                      prev === order.id ? null : order.id,
                    )
                  }>
                  <Text style={styles.toggleDetailText}>
                    {expandedOrderId === order.id
                      ? t('hideDetails')
                      : t('viewDetails')}
                  </Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#EFF4F0'},
  content: {padding: 16, paddingBottom: 24},
  inner: {width: '100%', maxWidth: 640, alignSelf: 'center'},
  loadingWrap: {flex: 1, padding: 16, backgroundColor: '#EFF4F0'},
  loadingGap: {marginTop: 12},
  loadingGapSm: {marginTop: 8},
  loadingCard: {paddingTop: 12},
  brandCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D8E8DE',
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EAF6EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  brandTitle: {fontSize: 17, fontWeight: '800', color: '#153425'},
  brandSub: {fontSize: 12, color: '#5D7869', marginTop: 1},
  filterRow: {marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  filterChip: {
    borderWidth: 1,
    borderColor: '#C8D8CE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    maxWidth: '100%',
  },
  filterChipActive: {borderColor: '#1D7A43', backgroundColor: '#1D7A43'},
  filterChipText: {fontSize: 12, fontWeight: '700', color: '#1D3A2B'},
  filterChipTextActive: {color: '#FFFFFF'},
  countWrap: {marginTop: 10, alignItems: 'flex-start'},
  countText: {
    color: '#1D7A43',
    backgroundColor: '#E8F4EE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderHeaderRight: {flexDirection: 'row', alignItems: 'center'},
  orderNo: {fontWeight: '800', color: '#1A3D2A'},
  orderDate: {color: '#597266', fontSize: 12},
  expandIcon: {
    fontSize: 20,
    lineHeight: 20,
    marginLeft: 8,
    color: '#1D7A43',
    fontWeight: '700',
  },
  orderMeta: {marginTop: 4, color: '#597266', fontSize: 12},
  pendingBadge: {
    marginTop: 6,
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: '#FFF2D8',
    borderWidth: 1,
    borderColor: '#F2CF85',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pendingBadgeText: {color: '#8B5D00', fontSize: 11, fontWeight: '800'},
  itemCountText: {
    marginTop: 4,
    color: '#4F695D',
    fontSize: 12,
    fontWeight: '700',
  },
  orderTotal: {marginTop: 6, fontWeight: '800', color: '#1D7A43'},
  detailWrap: {marginTop: 4},
  shippingCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    backgroundColor: '#F7FBF8',
    borderRadius: 10,
    padding: 8,
  },
  shippingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  shippingLabel: {color: '#4F695D', fontSize: 12},
  shippingValue: {color: '#1E3A2B', fontSize: 12, fontWeight: '700'},
  trackBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2E5EA9',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  trackBtnText: {color: '#2E5EA9', fontWeight: '700', fontSize: 12},
  lineRow: {marginTop: 8, flexDirection: 'row', alignItems: 'center'},
  productImage: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    backgroundColor: '#F2F7F4',
  },
  imageFallback: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9E8DE',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F7F4',
  },
  lineMain: {flex: 1, marginLeft: 10, marginRight: 8},
  lineTitle: {color: '#2B4739'},
  linePrice: {marginTop: 2, color: '#5D7668', fontSize: 12},
  lineQty: {color: '#5F7A6B', fontWeight: '700'},
  toggleDetailBtn: {marginTop: 8, alignSelf: 'flex-start'},
  toggleDetailText: {color: '#1D7A43', fontWeight: '700', fontSize: 12},
  primaryButton: {
    marginTop: 12,
    backgroundColor: '#1A7A43',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryText: {color: '#FFFFFF', fontWeight: '800'},
  buttonDisabled: {opacity: 0.6},
  emptyText: {color: '#6B8174'},
});
