import React from 'react';
import {
  Image,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ProductQuickAddButton} from './ProductQuickAddButton';
import type {Product} from '../types/shopify';
import {useTheme} from '../context/ThemeContext';
import {formatMoney} from '../utils/money';

type Props = {
  product: Product;
  width: number;
  onPress: () => void;
  showWishlist?: boolean;
  wished?: boolean;
  onToggleWishlist?: () => void;
  style?: StyleProp<ViewStyle>;
};

export const ProductGridCard = React.memo(
  ({
    product,
    width,
    onPress,
    showWishlist = false,
    wished = false,
    onToggleWishlist,
    style,
  }: Props) => {
    const {colors} = useTheme();

    return (
      <TouchableOpacity
        style={[
          styles.card,
          {width, backgroundColor: colors.surface, borderColor: colors.border},
          style,
        ]}
        onPress={onPress}>
        <View style={[styles.imageWrap, {backgroundColor: colors.surface}]}>
          {product.featuredImage?.url ? (
            <Image
              source={{uri: product.featuredImage.url}}
              style={styles.image}
              resizeMode="contain"
            />
          ) : (
            <View style={[styles.image, styles.fallback]} />
          )}
          {showWishlist ? (
            <TouchableOpacity style={styles.wishBtn} onPress={onToggleWishlist}>
              <MaterialCommunityIcons
                name={wished ? 'heart' : 'heart-outline'}
                size={16}
                style={[
                  styles.wishIcon,
                  wished ? styles.wishIconActive : styles.wishIconInactive,
                ]}
              />
            </TouchableOpacity>
          ) : null}
        </View>
        <Text style={[styles.title, {color: colors.text}]} numberOfLines={2}>
          {product.title}
        </Text>
        <View style={styles.priceRow}>
          <Text
            style={[styles.price, {color: colors.primary}]}
            numberOfLines={1}>
            {formatMoney(
              product.priceRange.minVariantPrice.amount,
              product.priceRange.minVariantPrice.currencyCode,
            )}
          </Text>
          <ProductQuickAddButton
            product={product}
            size={24}
            iconSize={14}
            style={styles.quickAddBtn}
          />
        </View>
      </TouchableOpacity>
    );
  },
);

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    paddingBottom: 10,
    overflow: 'hidden',
    minHeight: 250,
  },
  imageWrap: {
    height: 150,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  image: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  fallback: {backgroundColor: '#E1E8E3'},
  wishBtn: {
    position: 'absolute',
    right: 6,
    top: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 4,
    zIndex: 10,
  },
  wishIcon: {},
  wishIconActive: {color: '#CC2E62'},
  wishIconInactive: {color: '#B8C2BC'},
  title: {
    paddingHorizontal: 10,
    paddingTop: 8,
    fontWeight: '700',
    minHeight: 40,
  },
  priceRow: {
    marginTop: 'auto',
    paddingTop: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  price: {flex: 1, fontWeight: '700'},
  quickAddBtn: {},
});
