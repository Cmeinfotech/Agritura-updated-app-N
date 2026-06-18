import React, {useEffect, useState} from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {fetchShopifyDiscountCodes} from '../api/appControlClient';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {ShopifyDiscountCodeEntry} from '../types/appControl';
import type {CartLine, Product} from '../types/shopify';
import {formatMoney} from '../utils/money';

type Props = {
  onCheckout: (checkoutUrl: string) => void;
  onOpenProduct: (handle: string) => void;
};

type CartConfirmState = {
  title: string;
  message: string;
  onConfirm: () => Promise<void> | void;
} | null;

export function CartScreen({onCheckout, onOpenProduct}: Props) {
  const {t, lang} = useI18n();
  const {colors} = useTheme();
  const {customer} = useAuth();
  const {
    addItem: addWishlistItem,
    removeItem: removeWishlistItem,
    isWished,
  } = useWishlist();
  const {
    cart,
    updateItem,
    removeItem,
    refreshCart,
    setNote,
    applyDiscountCode,
    loading,
    error,
    clearError,
  } = useCart();
  const [cartNote, setCartNote] = useState('');
  const [offerCode, setOfferCode] = useState('');
  const [offerStatus, setOfferStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [shopifyCodes, setShopifyCodes] = useState<ShopifyDiscountCodeEntry[]>(
    [],
  );
  const [offerDropdownOpen, setOfferDropdownOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<CartConfirmState>(null);
  const [localQtys, setLocalQtys] = useState<Record<string, number>>({});
  const qtyTimers = React.useRef<Record<string, any>>({});

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      Object.values(qtyTimers.current).forEach(clearTimeout);
    };
  }, []);

  const onUpdateQty = (lineId: string, currentQty: number, delta: number) => {
    const startQty = localQtys[lineId] ?? currentQty;
    const nextQty = startQty + delta;

    if (nextQty <= 0) {
      const line = cart?.lines.find(l => l.id === lineId);
      if (line) confirmRemoveItem(line);
      return;
    }

    setLocalQtys(prev => ({...prev, [lineId]: nextQty}));

    if (qtyTimers.current[lineId]) {
      clearTimeout(qtyTimers.current[lineId]);
    }

    qtyTimers.current[lineId] = setTimeout(async () => {
      await updateItem(lineId, nextQty);
      setLocalQtys(prev => {
        const next = {...prev};
        if (next[lineId] === nextQty) {
          delete next[lineId];
        }
        return next;
      });
    }, 500);
  };

  useEffect(() => {
    if (error) {
      const normalized = error.toLowerCase();
      if (
        normalized.includes('discount') ||
        normalized.includes('offer') ||
        normalized.includes('code')
      ) {
        setOfferStatus({type: 'error', text: t('offerCodeInvalid')});
        clearError();
      } else {
        Alert.alert(t('cartErrorTitle'), error, [
          {text: t('ok'), onPress: clearError},
        ]);
      }
    }
  }, [clearError, error, t]);

  useEffect(() => {
    if (cart?.id) {
      refreshCart();
    }
  }, [cart?.id, lang, refreshCart]);

  useEffect(() => {
    setCartNote(cart?.note ?? '');
  }, [cart?.note]);

  useEffect(() => {
    const applicable =
      cart?.discountCodes?.find(item => item.applicable)?.code ?? '';
    setOfferCode(applicable);
  }, [cart?.discountCodes]);

  useEffect(() => {
    let mounted = true;
    fetchShopifyDiscountCodes(customer?.id)
      .then(result => {
        if (!mounted) {
          return;
        }
        setShopifyCodes(result.codes ?? []);
      })
      .catch(() => {
        if (!mounted) {
          return;
        }
        setShopifyCodes([]);
      });
    return () => {
      mounted = false;
    };
  }, [customer?.id]);

  const dropdownOffers = shopifyCodes.map(item => ({
    id: item.id,
    code: item.code,
    subtitle: item.title || '',
  }));

  const onPressCheckout = async () => {
    if (!cart) {
      return;
    }
    const trimmed = cartNote.trim();
    const existing = (cart.note ?? '').trim();
    let checkoutUrl = cart.checkoutUrl;

    if (trimmed !== existing) {
      const nextCart = await setNote(trimmed);
      if (!nextCart) {
        return;
      }
      checkoutUrl = nextCart.checkoutUrl;
    }

    onCheckout(checkoutUrl);
  };

  const onApplyOfferCode = async () => {
    const code = offerCode.trim();
    if (!code) {
      setOfferStatus({type: 'error', text: t('offerCodeRequired')});
      return;
    }

    setOfferStatus(null);
    const next = await applyDiscountCode(code);
    if (!next) {
      return;
    }

    const matched = next.discountCodes?.find(
      item => item.code.toUpperCase() === code.toUpperCase(),
    );
    if (matched?.applicable) {
      setOfferStatus({
        type: 'success',
        text: `${t('offerCodeApplied')}: ${matched.code}`,
      });
      return;
    }

    const applied = next.discountCodes?.find(item => item.applicable);
    if (applied) {
      setOfferStatus({
        type: 'success',
        text: `${t('offerCodeApplied')}: ${applied.code}`,
      });
      return;
    }

    setOfferStatus({type: 'error', text: t('offerCodeInvalid')});
  };

  const lines = cart?.lines ?? [];

  const buildWishlistProduct = (line: CartLine): Product => ({
    id: line.merchandise.product.handle || line.merchandise.id,
    title: line.merchandise.product.title,
    handle: line.merchandise.product.handle,
    description: '',
    featuredImage: line.merchandise.product.featuredImage ?? null,
    images: line.merchandise.product.featuredImage
      ? [line.merchandise.product.featuredImage]
      : [],
    variants: [
      {
        id: line.merchandise.id,
        title: line.merchandise.title,
        availableForSale: true,
        price: line.merchandise.price,
        selectedOptions: [],
      },
    ],
    priceRange: {
      minVariantPrice: line.merchandise.price,
      maxVariantPrice: line.merchandise.price,
    },
  });

  const openConfirm = (nextState: CartConfirmState) => {
    setConfirmState(nextState);
  };

  const closeConfirm = () => {
    setConfirmState(null);
  };

  const confirmRemoveItem = (line: CartLine) => {
    openConfirm({
      title: t('removeCartItemTitle'),
      message: t('removeCartItemMessage'),
      onConfirm: async () => {
        if (Platform.OS === 'android') {
          ToastAndroid.show(t('productRemovedFromCart'), ToastAndroid.SHORT);
        }
        await removeItem(line.id);
      },
    });
  };

  const confirmMoveToWishlist = (line: CartLine) => {
    openConfirm({
      title: t('moveCartItemTitle'),
      message: t('moveCartItemMessage'),
      onConfirm: async () => {
        const promises: Promise<void>[] = [removeItem(line.id)];
        if (!isWished(line.merchandise.product.handle)) {
          promises.push(addWishlistItem(buildWishlistProduct(line)));
        }

        await Promise.all(promises);

        if (Platform.OS === 'android') {
          ToastAndroid.show(t('movedToWishlistFromCart'), ToastAndroid.SHORT);
        }
      },
    });
  };

  const confirmRemoveFromWishlist = (line: CartLine) => {
    openConfirm({
      title: t('removeWishlistItemTitle'),
      message: t('removeWishlistItemMessage'),
      onConfirm: async () => {
        await removeWishlistItem(line.merchandise.product.handle);
      },
    });
  };

  const onPressConfirmOk = async () => {
    if (!confirmState) {
      return;
    }
    const action = confirmState.onConfirm;
    closeConfirm();
    await action();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, {backgroundColor: colors.background}]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}>
      <Text style={styles.title}>{t('yourCart')}</Text>

      {lines.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.empty}>{t('cartEmpty')}</Text>
        </View>
      ) : (
        <FlatList
          data={lines}
          keyExtractor={item => item.id}
          contentContainerStyle={[
            styles.listContent,
            cart ? styles.listContentWithFooter : null,
          ]}
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          keyboardShouldPersistTaps="handled"
          renderItem={({item}) => {
            const wished = isWished(item.merchandise.product.handle);
            return (
              <View style={styles.lineCard}>
                <View style={styles.topRow}>
                  <TouchableOpacity
                    style={styles.lineLeft}
                    activeOpacity={0.85}
                    onPress={() =>
                      onOpenProduct(item.merchandise.product.handle)
                    }>
                    {item.merchandise.product.featuredImage?.url ? (
                      <Image
                        source={{
                          uri: item.merchandise.product.featuredImage.url,
                        }}
                        style={styles.productImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.imageFallback}>
                        <MaterialCommunityIcons
                          name="image-off-outline"
                          size={18}
                          color="#6A8375"
                        />
                      </View>
                    )}
                    <View style={styles.lineInfo}>
                      <Text style={styles.lineTitle} numberOfLines={2}>
                        {item.merchandise.product.title}
                      </Text>
                      <Text style={styles.lineVariant} numberOfLines={1}>
                        {item.merchandise.title}
                      </Text>
                      <Text style={styles.linePrice}>
                        {formatMoney(
                          item.merchandise.price.amount,
                          item.merchandise.price.currencyCode,
                        )}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.qtyRow}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => onUpdateQty(item.id, item.quantity, -1)}>
                      <Text style={styles.qtyBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.qty}>
                      {localQtys[item.id] ?? item.quantity}
                    </Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => onUpdateQty(item.id, item.quantity, 1)}>
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() =>
                      wished
                        ? confirmRemoveFromWishlist(item)
                        : confirmMoveToWishlist(item)
                    }>
                    <MaterialCommunityIcons
                      name={wished ? 'heart' : 'heart-outline'}
                      size={16}
                      color={wished ? '#A12956' : '#1D7A43'}
                    />
                    <Text
                      style={[
                        styles.actionText,
                        wished ? styles.inWishlistText : undefined,
                      ]}>
                      {wished ? t('inWishlist') : t('moveToWishlist')}
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.divider} />

                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => confirmRemoveItem(item)}>
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={16}
                      color="#ef4444"
                    />
                    <Text style={styles.removeText}>{t('remove')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {cart && lines.length > 0 ? (
        <View style={styles.footer}>
          <Text style={styles.totalLabel}>{t('subtotal')}</Text>
          <Text style={styles.totalValue}>
            {formatMoney(
              cart.cost.subtotalAmount.amount,
              cart.cost.subtotalAmount.currencyCode,
            )}
          </Text>
          <Text style={styles.noteLabel}>{t('applyOfferCode')}</Text>
          {dropdownOffers.length ? (
            <View style={styles.offerDropdownWrap}>
              <TouchableOpacity
                style={styles.offerDropdownBtn}
                onPress={() => setOfferDropdownOpen(prev => !prev)}>
                <Text style={styles.offerDropdownText} numberOfLines={1}>
                  {offerCode || t('selectOfferCode')}
                </Text>
                <Text style={styles.offerDropdownIcon}>
                  {offerDropdownOpen ? '▴' : '▾'}
                </Text>
              </TouchableOpacity>
              {offerDropdownOpen ? (
                <View style={styles.offerList}>
                  {dropdownOffers.map(offer => (
                    <TouchableOpacity
                      key={offer.id}
                      style={styles.offerItem}
                      onPress={() => {
                        setOfferCode(offer.code);
                        setOfferDropdownOpen(false);
                      }}>
                      <Text style={styles.offerItemCode} numberOfLines={1}>
                        {offer.code}
                      </Text>
                      {offer.subtitle ? (
                        <Text style={styles.offerItemSub} numberOfLines={1}>
                          {offer.subtitle}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={styles.offerRow}>
            <TextInput
              value={offerCode}
              onChangeText={value => {
                setOfferCode(value);
                if (offerStatus) {
                  setOfferStatus(null);
                }
              }}
              placeholder={t('offerCodePlaceholder')}
              placeholderTextColor="#6D8075"
              style={styles.offerInput}
              autoCapitalize="characters"
              maxLength={64}
            />
            <TouchableOpacity
              style={styles.offerBtn}
              onPress={onApplyOfferCode}
              disabled={loading}>
              <Text style={styles.offerBtnText}>{t('apply')}</Text>
            </TouchableOpacity>
          </View>
          {offerStatus ? (
            <Text
              style={
                offerStatus.type === 'success'
                  ? styles.offerAppliedText
                  : styles.offerErrorText
              }>
              {offerStatus.text}
            </Text>
          ) : null}
          {cart.discountCodes?.find(item => item.applicable) ? (
            <Text style={styles.offerAppliedText}>
              {t('offerCodeApplied')}:{' '}
              {cart.discountCodes.find(item => item.applicable)?.code}
            </Text>
          ) : null}
          <Text style={styles.noteLabel}>{t('cartNote')}</Text>
          <TextInput
            value={cartNote}
            onChangeText={setCartNote}
            placeholder={t('cartNotePlaceholder')}
            placeholderTextColor="#6D8075"
            multiline
            numberOfLines={2}
            textAlignVertical="top"
            style={styles.noteInput}
            maxLength={500}
          />
          <TouchableOpacity
            style={styles.checkoutBtn}
            onPress={onPressCheckout}
            disabled={loading}>
            <Text style={styles.checkoutBtnText}>{t('proceedCheckout')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Modal
        visible={Boolean(confirmState)}
        transparent
        animationType="fade"
        onRequestClose={closeConfirm}>
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <TouchableOpacity
              style={styles.confirmCloseBtn}
              onPress={closeConfirm}
              accessibilityRole="button"
              accessibilityLabel="Close confirmation">
              <MaterialCommunityIcons name="close" size={20} color="#476255" />
            </TouchableOpacity>
            <Text style={styles.confirmTitle}>{confirmState?.title}</Text>
            <Text style={styles.confirmMessage}>{confirmState?.message}</Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={closeConfirm}>
                <Text style={styles.confirmCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmOkBtn}
                onPress={onPressConfirmOk}>
                <Text style={styles.confirmOkText}>{t('ok')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3', padding: 14},
  title: {fontSize: 24, fontWeight: '800', color: '#12271A'},
  listContent: {paddingTop: 14, paddingBottom: 28},
  listContentWithFooter: {paddingBottom: 360},
  // lineCard: {
  //   backgroundColor: '#FFFFFF',
  //   borderRadius: 12,
  //   padding: 12,
  //   marginBottom: 10,
  //   flexDirection: 'row',
  //   justifyContent: 'space-between',
  // },
  lineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  lineLeft: {flexDirection: 'row', flex: 1, marginRight: 8},
  productImage: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    backgroundColor: '#EDF3EE',
    marginRight: 10,
  },
  imageFallback: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    backgroundColor: '#EDF3EE',
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFallbackText: {fontSize: 10, color: '#6B8174', fontWeight: '700'},
  lineInfo: {flex: 1, marginRight: 8, minWidth: 0},
  lineTitle: {fontWeight: '700', color: '#152D20'},
  lineVariant: {marginTop: 3, color: '#4A6054'},
  linePrice: {marginTop: 6, color: '#1D7A43', fontWeight: '700'},
  qtyRow: {flexDirection: 'row', alignItems: 'center'},
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFD5C7',
    backgroundColor: '#ECF6F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontWeight: '800',
    fontSize: 18,
    color: '#1D7A43',
    lineHeight: 20,
  },
  qty: {
    marginHorizontal: 10,
    minWidth: 22,
    textAlign: 'center',
    fontWeight: '800',
    color: '#173728',
  },
  footer: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
  },
  totalLabel: {color: '#53685C'},
  totalValue: {fontSize: 22, fontWeight: '800', color: '#12271A', marginTop: 4},
  noteLabel: {
    marginTop: 10,
    marginBottom: 6,
    color: '#334A3D',
    fontWeight: '700',
  },
  offerDropdownWrap: {marginBottom: 8},
  offerDropdownBtn: {
    borderWidth: 1,
    borderColor: '#D6E3DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F7FBF8',
    flexDirection: 'row',
    alignItems: 'center',
  },
  offerDropdownText: {
    flex: 1,
    minWidth: 0,
    color: '#1E3A2A',
    fontWeight: '600',
  },
  offerDropdownIcon: {marginLeft: 8, color: '#3D5E4B', fontSize: 14},
  offerList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#D6E3DB',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  offerItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF4F0',
  },
  offerItemCode: {fontWeight: '800', color: '#1D7A43'},
  offerItemSub: {marginTop: 2, color: '#5B7467', fontSize: 12},
  offerRow: {flexDirection: 'row', alignItems: 'center', columnGap: 8},
  offerInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#D6E3DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F7FBF8',
    color: '#152D20',
  },
  offerBtn: {
    borderRadius: 10,
    backgroundColor: '#E2ECE5',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  offerBtnText: {fontWeight: '800', color: '#1B6A3D'},
  offerAppliedText: {marginTop: 6, color: '#1D7A43', fontWeight: '700'},
  offerErrorText: {marginTop: 6, color: '#B4232F', fontWeight: '700'},
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 15, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: '#D8E5DD',
  },
  confirmCloseBtn: {
    alignSelf: 'flex-end',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F7F4',
  },
  confirmTitle: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '800',
    color: '#173728',
  },
  confirmMessage: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: '#53695D',
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 18,
  },
  confirmCancelBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D3E0D8',
    backgroundColor: '#F7FBF8',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  confirmCancelText: {
    color: '#496156',
    fontWeight: '700',
  },
  confirmOkBtn: {
    marginLeft: 10,
    borderRadius: 10,
    backgroundColor: '#1D7A43',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  confirmOkText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  noteInput: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#D6E3DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F7FBF8',
    color: '#152D20',
  },
  checkoutBtn: {
    marginTop: 10,
    borderRadius: 10,
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    paddingVertical: 13,
  },
  checkoutBtnText: {color: '#FFFFFF', fontWeight: '800'},
  emptyWrap: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  empty: {color: '#54695D'},
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#EEF4F0',
    marginTop: 10,
    paddingTop: 10,
  },
  actionBtn: {flexDirection: 'row', alignItems: 'center', gap: 6},
  actionText: {fontSize: 13, color: '#1D7A43', fontWeight: '600'},
  inWishlistText: {color: '#A12956'},
  removeText: {fontSize: 13, color: '#ef4444', fontWeight: '600'},
  divider: {width: 1, height: 16, backgroundColor: '#E5E7EB'},
});
