import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import type {WebViewNavigation} from 'react-native-webview/lib/WebViewTypes';
import {PageHeader} from '../components/PageHeader';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useKeyboardAwareScroll} from '../hooks/useKeyboardAwareScroll';
import type {CustomerAddress} from '../types/shopify';
import {formatMoney} from '../utils/money';

type Props = {
  checkoutUrl: string;
  onBack: () => void;
  onPaid: () => void;
};

type Mode = 'payment';
type PaymentMethod = 'card' | 'paypal' | 'wallet';

type CheckoutInfo = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  province: string;
  zip: string;
  country: string;
};

function formatAddressLine(address: CustomerAddress) {
  const name = [address.firstName, address.lastName].filter(Boolean).join(' ').trim();
  const line1 = address.address1?.trim() ?? '';
  const city = [address.city, address.province, address.zip].filter(Boolean).join(', ').trim();
  const country = address.country?.trim() ?? '';
  return [name, line1, city, country].filter(Boolean).join(' • ');
}

function isInformationValid(info: CheckoutInfo) {
  return Boolean(
    info.email.trim() &&
      info.firstName.trim() &&
      info.lastName.trim() &&
      info.address1.trim() &&
      info.city.trim() &&
      info.zip.trim() &&
      info.country.trim()
  );
}

function isCompletedCheckoutUrl(url: string) {
  const value = url.toLowerCase();
  return (
    value.includes('/thank_you') ||
    value.includes('/thank-you') ||
    value.includes('/orders/') ||
    value.includes('/order_status') ||
    value.includes('order_status_url=')
  );
}

export function CheckoutScreen({checkoutUrl, onBack, onPaid}: Props) {
  const {height: windowHeight} = useWindowDimensions();
  const {t} = useI18n();
  const {customer, token} = useAuth();
  const {cart, applyCustomerSession, updateDeliveryAddress, refreshCart} = useCart();
  const {scrollRef, scrollToFocusedInput} = useKeyboardAwareScroll(Platform.OS === 'ios' ? 112 : 72);

  const completedRef = useRef(false);
  const syncedTokenRef = useRef<string | null>(null);

  const resolvedDefaultAddress =
    customer?.addresses?.find(address => address.id === customer?.defaultAddress?.id) ?? null;

  const [mode, setMode] = useState<Mode>('payment');
  const [syncingSession, setSyncingSession] = useState(false);
  const [resolvedCheckoutUrl, setResolvedCheckoutUrl] = useState(checkoutUrl);
  const [shippingMethodHandle, setShippingMethodHandle] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    customer?.defaultAddress?.id ?? null
  );
  const [addressDropdownOpen, setAddressDropdownOpen] = useState(false);
  const [addressSearch, setAddressSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const androidTopInset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(Dimensions.get('screen').height - windowHeight - androidTopInset, 0)
      : 0;

  const [info, setInfo] = useState<CheckoutInfo>({
    email: customer?.email ?? '',
    firstName: customer?.firstName ?? '',
    lastName: customer?.lastName ?? '',
    phone: customer?.phone ?? '',
    address1: resolvedDefaultAddress?.address1 ?? '',
    address2: resolvedDefaultAddress?.address2 ?? '',
    city: resolvedDefaultAddress?.city ?? '',
    province: resolvedDefaultAddress?.province ?? '',
    zip: resolvedDefaultAddress?.zip ?? '',
    country: resolvedDefaultAddress?.country ?? '',
  });

  useEffect(() => {
    setResolvedCheckoutUrl(prev => (prev === checkoutUrl ? prev : checkoutUrl));
  }, [checkoutUrl]);

  useEffect(() => {
    setInfo(prev => ({
      ...prev,
      email: prev.email || customer?.email || '',
      firstName: prev.firstName || customer?.firstName || '',
      lastName: prev.lastName || customer?.lastName || '',
      phone: prev.phone || customer?.phone || '',
      address1: prev.address1 || resolvedDefaultAddress?.address1 || '',
      address2: prev.address2 || resolvedDefaultAddress?.address2 || '',
      city: prev.city || resolvedDefaultAddress?.city || '',
      province: prev.province || resolvedDefaultAddress?.province || '',
      zip: prev.zip || resolvedDefaultAddress?.zip || '',
      country: prev.country || resolvedDefaultAddress?.country || '',
    }));
  }, [customer, resolvedDefaultAddress]);

  useEffect(() => {
    setSelectedAddressId(customer?.defaultAddress?.id ?? null);
  }, [customer?.defaultAddress?.id]);

  useEffect(() => {
    if (!resolvedDefaultAddress) {
      return;
    }
    setInfo(prev => ({
      ...prev,
      firstName: resolvedDefaultAddress.firstName ?? prev.firstName,
      lastName: resolvedDefaultAddress.lastName ?? prev.lastName,
      phone: resolvedDefaultAddress.phone ?? prev.phone,
      address1: resolvedDefaultAddress.address1 ?? '',
      address2: resolvedDefaultAddress.address2 ?? '',
      city: resolvedDefaultAddress.city ?? '',
      province: resolvedDefaultAddress.province ?? '',
      zip: resolvedDefaultAddress.zip ?? '',
      country: resolvedDefaultAddress.country ?? '',
    }));
  }, [resolvedDefaultAddress]);

  const applyAddressToInfo = (address: CustomerAddress) => {
    setSelectedAddressId(address.id);
    setAddressDropdownOpen(false);
    setAddressSearch('');
    setInfo(prev => ({
      ...prev,
      firstName: address.firstName ?? prev.firstName,
      lastName: address.lastName ?? prev.lastName,
      phone: address.phone ?? prev.phone,
      address1: address.address1 ?? '',
      address2: address.address2 ?? '',
      city: address.city ?? '',
      province: address.province ?? '',
      zip: address.zip ?? '',
      country: address.country ?? '',
    }));
  };

  useEffect(() => {
    const sync = async () => {
      if (!token || !cart?.id || syncedTokenRef.current === token) {
        return;
      }
      syncedTokenRef.current = token;
      try {
        setSyncingSession(true);
        const nextCart = await applyCustomerSession(token);
        if (nextCart?.checkoutUrl && nextCart.checkoutUrl !== resolvedCheckoutUrl) {
          setResolvedCheckoutUrl(nextCart.checkoutUrl);
        }
      } finally {
        setSyncingSession(false);
      }
    };

    sync();
  }, [token, cart?.id, applyCustomerSession, resolvedCheckoutUrl]);

  useEffect(() => {
    if (cart?.id) {
      refreshCart();
    }
  }, [cart?.id, refreshCart]);

  const deliveryOptions = useMemo(
    () => cart?.deliveryGroups?.[0]?.deliveryOptions ?? [],
    [cart?.deliveryGroups]
  );

  const selectedDeliveryOption = useMemo(() => {
    if (!deliveryOptions.length) {
      return null;
    }
    if (shippingMethodHandle) {
      const matched = deliveryOptions.find(option => option.handle === shippingMethodHandle);
      if (matched) {
        return matched;
      }
    }
    return cart?.deliveryGroups?.[0]?.selectedDeliveryOption ?? deliveryOptions[0];
  }, [cart?.deliveryGroups, deliveryOptions, shippingMethodHandle]);

  useEffect(() => {
    if (!selectedDeliveryOption?.handle) {
      return;
    }
    setShippingMethodHandle(prev => (prev === selectedDeliveryOption.handle ? prev : selectedDeliveryOption.handle));
  }, [selectedDeliveryOption?.handle]);

  const subtotal = cart?.cost.subtotalAmount
    ? formatMoney(cart.cost.subtotalAmount.amount, cart.cost.subtotalAmount.currencyCode)
    : '-';

  const shippingCharge = useMemo(() => {
    const amount = selectedDeliveryOption?.estimatedCost?.amount;
    const currencyCode = selectedDeliveryOption?.estimatedCost?.currencyCode;
    if (!amount || !currencyCode) {
      return '-';
    }
    return formatMoney(amount, currencyCode);
  }, [selectedDeliveryOption?.estimatedCost?.amount, selectedDeliveryOption?.estimatedCost?.currencyCode]);

  const host = useMemo(() => {
    try {
      return new URL(resolvedCheckoutUrl).host;
    } catch {
      return 'Shopify Checkout';
    }
  }, [resolvedCheckoutUrl]);

  const selectedAddress = useMemo(
    () => customer?.addresses?.find(address => address.id === selectedAddressId) ?? null,
    [customer?.addresses, selectedAddressId]
  );

  const filteredAddresses = useMemo(() => {
    const all = customer?.addresses ?? [];
    const q = addressSearch.trim().toLowerCase();
    if (!q) {
      return all;
    }
    return all.filter(address => formatAddressLine(address).toLowerCase().includes(q));
  }, [addressSearch, customer?.addresses]);

  const completeCheckout = () => {
    if (completedRef.current) {
      return;
    }
    completedRef.current = true;
    onPaid();
  };

  const onNavChange = (navState: WebViewNavigation) => {
    const url = navState.url ?? '';
    if (isCompletedCheckoutUrl(url)) {
      completeCheckout();
    }
  };

  const onShouldStartCheckoutRequest = (request: any) => {
    const url = request?.url ?? '';
    if (isCompletedCheckoutUrl(url)) {
      completeCheckout();
      return false;
    }
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('about:blank')) {
      return true;
    }
    Alert.alert(t('checkout'), t('externalPaymentBlocked'));
    return false;
  };

  const onCheckoutMessage = (event: any) => {
    if (completedRef.current) {
      return;
    }
    try {
      const payload = JSON.parse(event?.nativeEvent?.data ?? '{}');
      const currentUrl = String(payload?.url ?? '');
      const title = String(payload?.title ?? '').toLowerCase();
      const bodyHint = String(payload?.hint ?? '').toLowerCase();
      if (
        isCompletedCheckoutUrl(currentUrl) ||
        bodyHint.includes('shopify-section-order-status') ||
        title.includes('thank') ||
        title.includes('danke') ||
        title.includes('grazie')
      ) {
        completeCheckout();
      }
    } catch {
      // ignore malformed postMessage payload
    }
  };

  const proceedToPayment = async () => {
    if (!isInformationValid(info)) {
      Alert.alert(t('missingFields'), t('checkoutRequiredFields'));
      return;
    }

    try {
      setSubmitting(true);
      const nextCart = await updateDeliveryAddress({
        firstName: info.firstName,
        lastName: info.lastName,
        phone: info.phone,
        address1: info.address1,
        address2: info.address2,
        city: info.city,
        province: info.province,
        country: info.country,
        zip: info.zip,
      });

      if (!nextCart?.deliveryGroups?.[0]?.deliveryOptions?.length) {
        Alert.alert(t('checkout'), t('shippingMethodsUnavailable'));
        return;
      }

      setMode('payment');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'payment') {
    return (
      <SafeAreaView
        style={[
          styles.container,
          Platform.OS === 'android'
            ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
            : null,
        ]}>
        <StatusBar barStyle="dark-content" backgroundColor="#F6F8F3" translucent={false} />
        <View style={styles.header}>
          <PageHeader title={t('secureCheckout')} subtitle={host} onBack={onBack} />
        </View>

        <WebView
          source={{uri: resolvedCheckoutUrl}}
          onNavigationStateChange={onNavChange}
          onShouldStartLoadWithRequest={onShouldStartCheckoutRequest}
          onMessage={onCheckoutMessage}
          setSupportMultipleWindows={false}
          originWhitelist={['*']}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          injectedJavaScript={`
            (function() {
              try {
                var payload = {
                  url: window.location.href || '',
                  title: document.title || '',
                  hint: document.body && document.body.innerHTML ? document.body.innerHTML.slice(0, 4000) : ''
                };
                window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(payload));
              } catch (e) {}
            })();
            true;
          `}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loaderWrap}>
              <ActivityIndicator size="large" color="#1D7A43" />
            </View>
          )}
        />

        {syncingSession ? (
          <View style={[styles.syncBadge, {bottom: 12 + androidBottomInset}]}>
            <Text style={styles.syncBadgeText}>{t('syncingSession')}</Text>
          </View>
        ) : null}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        Platform.OS === 'android'
          ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
          : null,
      ]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F6F8F3" translucent={false} />
      <View style={styles.header}>
        <PageHeader title={t('checkout')} subtitle={t('checkoutReview')} onBack={onBack} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, {paddingBottom: 24 + androidBottomInset + 92}]}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('checkoutContact')}</Text>
          {customer?.addresses?.length ? (
            <View style={styles.savedAddressBlock}>
              <Text style={styles.savedAddressLabel}>{t('savedAddresses')}</Text>
              <TouchableOpacity
                style={styles.savedAddressDropdown}
                onPress={() => setAddressDropdownOpen(prev => !prev)}>
                <Text style={styles.savedAddressDropdownText} numberOfLines={1}>
                  {selectedAddress ? formatAddressLine(selectedAddress) : t('selectAddress')}
                </Text>
                <Text style={styles.savedAddressDropdownIcon}>{addressDropdownOpen ? '▴' : '▾'}</Text>
              </TouchableOpacity>

              {addressDropdownOpen ? (
                <View style={styles.savedAddressList}>
                  <TextInput
                    value={addressSearch}
                    onChangeText={setAddressSearch}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('searchAddress')}
                    placeholderTextColor="#6E8478"
                    style={styles.savedAddressSearch}
                  />
                  {filteredAddresses.length ? (
                    filteredAddresses.map(address => {
                      const selected = selectedAddressId === address.id;
                      return (
                        <TouchableOpacity
                          key={address.id}
                          style={[styles.savedAddressCard, selected && styles.savedAddressCardActive]}
                          onPress={() => applyAddressToInfo(address)}>
                          <View style={styles.savedAddressDotWrap}>
                            <View style={[styles.savedAddressDot, selected && styles.savedAddressDotActive]} />
                          </View>
                          <Text style={styles.savedAddressText} numberOfLines={2}>
                            {formatAddressLine(address)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    <Text style={styles.noAddressResult}>{t('noAddressResult')}</Text>
                  )}
                </View>
              ) : null}
            </View>
          ) : null}

          <TextInput
            value={info.email}
            onChangeText={value => setInfo(prev => ({...prev, email: value}))}
            onFocus={scrollToFocusedInput}
            style={styles.input}
            placeholder={t('email')}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <View style={styles.gridRow}>
            <TextInput
              value={info.firstName}
              onChangeText={value => setInfo(prev => ({...prev, firstName: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('firstName')}
            />
            <TextInput
              value={info.lastName}
              onChangeText={value => setInfo(prev => ({...prev, lastName: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('lastName')}
            />
          </View>

          <TextInput
            value={info.phone}
            onChangeText={value => setInfo(prev => ({...prev, phone: value}))}
            onFocus={scrollToFocusedInput}
            style={styles.input}
            placeholder={t('phone')}
            keyboardType="phone-pad"
          />

          <Text style={[styles.cardTitle, styles.sectionGap]}>{t('shippingAddress')}</Text>

          <TextInput
            value={info.address1}
            onChangeText={value => setInfo(prev => ({...prev, address1: value}))}
            onFocus={scrollToFocusedInput}
            style={styles.input}
            placeholder={t('addressLine1')}
          />
          <TextInput
            value={info.address2}
            onChangeText={value => setInfo(prev => ({...prev, address2: value}))}
            onFocus={scrollToFocusedInput}
            style={styles.input}
            placeholder={t('addressLine2')}
          />

          <View style={styles.gridRow}>
            <TextInput
              value={info.city}
              onChangeText={value => setInfo(prev => ({...prev, city: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('city')}
            />
            <TextInput
              value={info.province}
              onChangeText={value => setInfo(prev => ({...prev, province: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('province')}
            />
          </View>

          <View style={styles.gridRow}>
            <TextInput
              value={info.zip}
              onChangeText={value => setInfo(prev => ({...prev, zip: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('zip')}
            />
            <TextInput
              value={info.country}
              onChangeText={value => setInfo(prev => ({...prev, country: value}))}
              onFocus={scrollToFocusedInput}
              style={[styles.input, styles.gridInput]}
              placeholder={t('country')}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('shippingMethod')}</Text>
          {deliveryOptions.length ? (
            deliveryOptions.map(option => {
              const active = selectedDeliveryOption?.handle === option.handle;
              return (
                <TouchableOpacity
                  key={option.handle}
                  style={[styles.optionCard, active && styles.optionCardActive]}
                  onPress={() => setShippingMethodHandle(option.handle)}>
                  <View style={{flex: 1, minWidth: 0}}>
                    <Text style={styles.optionTitle}>{option.title}</Text>
                    {option.description ? (
                      <Text style={styles.optionSub} numberOfLines={2}>
                        {option.description}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.optionPrice}>
                    {option.estimatedCost?.amount && option.estimatedCost.currencyCode
                      ? formatMoney(option.estimatedCost.amount, option.estimatedCost.currencyCode)
                      : '-'}
                  </Text>
                </TouchableOpacity>
              );
            })
          ) : (
            <Text style={styles.paymentHint}>{t('shippingMethodsUnavailable')}</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('paymentMethod')}</Text>
          <TouchableOpacity
            style={[styles.optionCard, paymentMethod === 'card' && styles.optionCardActive]}
            onPress={() => setPaymentMethod('card')}>
            <Text style={styles.optionTitle}>{t('paymentCard')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.optionCard, paymentMethod === 'paypal' && styles.optionCardActive]}
            onPress={() => setPaymentMethod('paypal')}>
            <Text style={styles.optionTitle}>{t('paymentPayPal')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.optionCard, paymentMethod === 'wallet' && styles.optionCardActive]}
            onPress={() => setPaymentMethod('wallet')}>
            <Text style={styles.optionTitle}>{t('paymentWallet')}</Text>
          </TouchableOpacity>
          <Text style={styles.paymentHint}>{t('paymentRedirectHint')}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('reviewOrder')}</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('subtotal')}</Text>
            <Text style={styles.summaryValue}>{subtotal}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('shippingCharge')}</Text>
            <Text style={styles.summaryValue}>{shippingCharge}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('shippingMethod')}</Text>
            <Text style={styles.summaryValue} numberOfLines={1}>
              {selectedDeliveryOption?.title ?? t('shippingMethodUnknown')}
            </Text>
          </View>

          <View style={styles.reviewDivider} />

          {cart?.lines.map(line => (
            <View key={line.id} style={styles.reviewLine}>
              {line.merchandise.product.featuredImage?.url ? (
                <Image source={{uri: line.merchandise.product.featuredImage.url}} style={styles.reviewImage} />
              ) : (
                <View style={styles.reviewImagePlaceholder}>
                  <Text style={styles.reviewImagePlaceholderText}>IMG</Text>
                </View>
              )}
              <View style={styles.reviewInfo}>
                <Text style={styles.reviewTitle} numberOfLines={1}>
                  {line.merchandise.product.title}
                </Text>
                <Text style={styles.reviewVariant} numberOfLines={1}>
                  {line.merchandise.title} x{line.quantity}
                </Text>
              </View>
              <Text style={styles.reviewPrice}>
                {formatMoney(line.merchandise.price.amount, line.merchandise.price.currencyCode)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, {paddingBottom: 14 + androidBottomInset}]}>
        <TouchableOpacity style={styles.primaryBtn} onPress={proceedToPayment} disabled={submitting}>
          <Text style={styles.primaryBtnText}>{submitting ? t('loadingProducts') : t('completeSecurePayment')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  flex: {flex: 1},
  header: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#D8E4DC',
  },
  content: {padding: 14, paddingBottom: 24, rowGap: 12},
  card: {
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E3DB',
    padding: 12,
  },
  cardTitle: {fontSize: 16, fontWeight: '800', color: '#143324', marginBottom: 10},
  savedAddressBlock: {marginBottom: 10},
  savedAddressLabel: {fontWeight: '700', color: '#2D4A3A', marginBottom: 8},
  savedAddressDropdown: {
    borderWidth: 1,
    borderColor: '#D4E2DA',
    borderRadius: 10,
    backgroundColor: '#F7FBF8',
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  savedAddressDropdownText: {flex: 1, minWidth: 0, color: '#1A382A', fontWeight: '600'},
  savedAddressDropdownIcon: {marginLeft: 8, color: '#3D5E4B', fontSize: 14},
  savedAddressList: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D4E2DA',
    borderRadius: 10,
    backgroundColor: '#FBFDFC',
    padding: 8,
  },
  savedAddressSearch: {
    borderWidth: 1,
    borderColor: '#D4E2DA',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    color: '#133122',
  },
  savedAddressCard: {
    borderWidth: 1,
    borderColor: '#D4E2DA',
    borderRadius: 10,
    backgroundColor: '#F7FBF8',
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  savedAddressCardActive: {
    borderColor: '#1D7A43',
    backgroundColor: '#ECF8F0',
  },
  savedAddressDotWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  savedAddressDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#7D9889',
  },
  savedAddressDotActive: {
    borderColor: '#1D7A43',
    backgroundColor: '#1D7A43',
  },
  savedAddressText: {flex: 1, minWidth: 0, color: '#1A382A', fontWeight: '600', fontSize: 12},
  noAddressResult: {paddingVertical: 10, textAlign: 'center', color: '#617A6B', fontSize: 12},
  sectionGap: {marginTop: 10},
  input: {
    borderWidth: 1,
    borderColor: '#D4E2DA',
    backgroundColor: '#F7FBF8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    color: '#133122',
  },
  gridRow: {flexDirection: 'row', columnGap: 10},
  gridInput: {flex: 1, minWidth: 0},
  optionCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D4E2DA',
    backgroundColor: '#F7FBF8',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 10,
  },
  optionCardActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F0'},
  optionTitle: {fontSize: 15, fontWeight: '700', color: '#173728'},
  optionSub: {marginTop: 2, color: '#537060'},
  optionPrice: {fontWeight: '800', color: '#1D7A43'},
  paymentHint: {marginTop: 2, color: '#567365', fontSize: 12},
  summaryRow: {flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8},
  summaryLabel: {color: '#4F6A5A', fontWeight: '600'},
  summaryValue: {color: '#133122', fontWeight: '800', maxWidth: '58%', textAlign: 'right'},
  reviewDivider: {height: 1, backgroundColor: '#DDE9E2', marginVertical: 8},
  reviewLine: {flexDirection: 'row', alignItems: 'center', marginBottom: 10},
  reviewImage: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D7E4DC',
    backgroundColor: '#EEF4F0',
    marginRight: 10,
  },
  reviewImagePlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D7E4DC',
    backgroundColor: '#EEF4F0',
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewImagePlaceholderText: {fontSize: 9, color: '#607A6B', fontWeight: '700'},
  reviewInfo: {flex: 1, minWidth: 0, marginRight: 8},
  reviewTitle: {fontWeight: '700', color: '#1A382A'},
  reviewVariant: {marginTop: 2, color: '#567365', fontSize: 12},
  reviewPrice: {fontWeight: '700', color: '#1D7A43'},
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#D8E4DC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  primaryBtn: {
    borderRadius: 11,
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    paddingVertical: 13,
  },
  primaryBtnText: {color: '#FFFFFF', fontWeight: '800'},
  loaderWrap: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  syncBadge: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: '#1D7A43',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  syncBadgeText: {color: '#FFFFFF', fontSize: 12, fontWeight: '700'},
});
