import React, {useEffect, useMemo, useState} from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import type {Product, ProductVariant} from '../types/shopify';
import {formatMoney} from '../utils/money';

type Props = {
  product: Product;
  size?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
};

function isSelectableVariantProduct(variants: ProductVariant[]) {
  return variants.length > 1;
}

function getVariantLabel(variant: ProductVariant) {
  if (variant.title?.trim() && variant.title !== 'Default Title') {
    return variant.title;
  }
  const optionLabel = (variant.selectedOptions ?? [])
    .map(option => option.value?.trim())
    .filter(Boolean)
    .join(' / ');
  return optionLabel;
}

export function ProductQuickAddButton({
  product,
  size = 24,
  iconSize = 14,
  style,
}: Props) {
  const {colors} = useTheme();
  const {t} = useI18n();
  const {addItem} = useCart();
  const [adding, setAdding] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);

  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const hasVariantChoices = isSelectableVariantProduct(variants);
  const firstAvailableVariant = useMemo(
    () => variants.find(variant => variant.availableForSale) ?? variants[0],
    [variants],
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    firstAvailableVariant?.id ?? null,
  );

  useEffect(() => {
    setSelectedVariantId(firstAvailableVariant?.id ?? null);
  }, [firstAvailableVariant?.id, product.id]);

  const selectedVariant = useMemo(
    () =>
      variants.find(variant => variant.id === selectedVariantId) ??
      firstAvailableVariant,
    [firstAvailableVariant, selectedVariantId, variants],
  );
  const canOpenOrAdd = Boolean(firstAvailableVariant?.id) && !adding;
  const isDirectAddDisabled =
    !firstAvailableVariant?.availableForSale || !canOpenOrAdd;
  const isModalAddDisabled =
    !selectedVariant?.availableForSale || !selectedVariant?.id || adding;

  const showAddedFeedback = () => {
    if (Platform.OS === 'android') {
      ToastAndroid.show(t('productAddedToCart'), ToastAndroid.SHORT);
      return;
    }
    Alert.alert(t('addToCart'), t('productAddedToCart'));
  };

  const addVariant = async (variant?: ProductVariant) => {
    if (!variant?.id || !variant.availableForSale || adding) {
      return;
    }
    try {
      setAdding(true);
      addItem(variant.id, 1);
      showAddedFeedback();
      setSheetVisible(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        style={[
          styles.quickAddBtn,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: colors.border,
            backgroundColor: canOpenOrAdd ? colors.primary : colors.surfaceSoft,
          },
          style,
        ]}
        onPress={() => {
          if (hasVariantChoices) {
            if (canOpenOrAdd) {
              setSheetVisible(true);
            }
            return;
          }
          addVariant(firstAvailableVariant);
        }}
        disabled={hasVariantChoices ? !canOpenOrAdd : isDirectAddDisabled}
        accessibilityRole="button"
        accessibilityLabel={hasVariantChoices ? t('variants') : t('addToCart')}>
        <MaterialCommunityIcons
          name={hasVariantChoices ? 'tune-variant' : 'cart-plus'}
          size={iconSize}
          color={canOpenOrAdd ? '#FFFFFF' : colors.textMuted}
        />
      </TouchableOpacity>

      {hasVariantChoices ? (
        <Modal
          transparent
          visible={sheetVisible}
          animationType="fade"
          onRequestClose={() => setSheetVisible(false)}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setSheetVisible(false)}>
            <Pressable
              style={[styles.sheetCard, {backgroundColor: colors.surface}]}
              onPress={() => {}}>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleWrap}>
                  <Text
                    style={[styles.sheetTitle, {color: colors.text}]}
                    numberOfLines={2}>
                    {product.title}
                  </Text>
                  <Text
                    style={[styles.sheetSubtitle, {color: colors.textMuted}]}>
                    {t('variants')}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.closeBtn, {borderColor: colors.border}]}
                  onPress={() => setSheetVisible(false)}>
                  <MaterialCommunityIcons
                    name="close"
                    size={16}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.variantList}
                contentContainerStyle={styles.variantGrid}>
                {variants.map(variant => {
                  const active = selectedVariant?.id === variant.id;
                  return (
                    <TouchableOpacity
                      key={variant.id}
                      style={[
                        styles.variantChip,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                        active
                          ? {
                              borderColor: colors.primary,
                              backgroundColor: colors.surfaceSoft,
                            }
                          : undefined,
                        !variant.availableForSale
                          ? styles.variantChipDisabled
                          : undefined,
                      ]}
                      onPress={() => setSelectedVariantId(variant.id)}>
                      <Text
                        style={[
                          styles.variantText,
                          {color: active ? colors.primary : colors.text},
                        ]}
                        numberOfLines={2}>
                        {getVariantLabel(variant) || t('defaultVariant')}
                      </Text>
                      <Text
                        style={[
                          styles.variantMeta,
                          {
                            color: variant.availableForSale
                              ? colors.textMuted
                              : colors.danger,
                          },
                        ]}>
                        {variant.availableForSale
                          ? formatMoney(
                              variant.price.amount,
                              variant.price.currencyCode,
                            )
                          : t('outOfStock')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity
                style={[
                  styles.sheetAddBtn,
                  isModalAddDisabled
                    ? styles.sheetAddBtnDisabled
                    : {backgroundColor: colors.primary},
                ]}
                onPress={() => addVariant(selectedVariant)}
                disabled={isModalAddDisabled}>
                <Text style={styles.sheetAddText}>
                  {selectedVariant?.availableForSale
                    ? t('addToCart')
                    : t('outOfStock')}
                </Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  quickAddBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#10261B66',
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '78%',
    borderRadius: 18,
    padding: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sheetTitleWrap: {flex: 1, paddingRight: 10},
  sheetTitle: {fontSize: 17, fontWeight: '800'},
  sheetSubtitle: {marginTop: 4, fontSize: 12, fontWeight: '700'},
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  variantList: {maxHeight: 280},
  variantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  variantChip: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 76,
    justifyContent: 'space-between',
  },
  variantChipDisabled: {opacity: 0.55},
  variantText: {fontWeight: '700', fontSize: 14},
  variantMeta: {marginTop: 4, fontSize: 12, fontWeight: '600'},
  sheetAddBtn: {
    marginTop: 16,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetAddBtnDisabled: {backgroundColor: '#A9BCB0'},
  sheetAddText: {color: '#FFFFFF', fontSize: 14, fontWeight: '800'},
});
