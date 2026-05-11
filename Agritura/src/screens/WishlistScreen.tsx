import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {fetchProductByHandle} from '../api/shopifyClient';
import {ProductGridCard} from '../components/ProductGridCard';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {Product} from '../types/shopify';
import {useCart} from '../context/CartContext';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

type Props = {
  onOpenProduct: (handle: string) => void;
  onOpenCart: () => void;
};

export function WishlistScreen({onOpenProduct, onOpenCart}: Props) {
  const {t, lang} = useI18n();
  const {colors} = useTheme();
  const {items, toggle, clearWishlist, isWished} = useWishlist();
  const {width} = useWindowDimensions();

  const [localizedItems, setLocalizedItems] = useState<Product[]>(items);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const horizontalPadding = 10;
  const gap = 10;
  const cardWidth = useMemo(() => {
    const available = width - horizontalPadding * 2 - gap * (columns - 1);
    return Math.max(150, Math.floor(available / columns));
  }, [columns, width]);

  const {cart} = useCart();

  const loadLocalized = useCallback(
    async (asRefresh = false) => {
      try {
        if (asRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        if (!items.length) {
          setLocalizedItems([]);
          return;
        }
        const next = await Promise.all(
          items.map(item => fetchProductByHandle(item.handle)),
        );
        setLocalizedItems(next);
      } catch {
        setLocalizedItems(items);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [items],
  );

  useEffect(() => {
    loadLocalized();
  }, [loadLocalized, lang]);

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return localizedItems;
    }
    return localizedItems.filter(
      item =>
        item.title.toLowerCase().includes(normalized) ||
        item.handle.toLowerCase().includes(normalized),
    );
  }, [localizedItems, query]);
  const isSearchActive = query.length > 0;
  return (
    <View style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.title} numberOfLines={1}>
            {t('wishlist')}
          </Text>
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
        <Text style={styles.subtitle} numberOfLines={2}>
          {t('wishlistSubtitle')}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.countText}>
            {filteredItems.length} {t('itemsCount')}
          </Text>
          {items.length ? (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() =>
                Alert.alert(
                  t('clearWishlistConfirmTitle'),
                  t('clearWishlistConfirmText'),
                  [
                    {text: t('cancel')},
                    {
                      text: t('clearWishlist'),
                      onPress: () => {
                        clearWishlist().catch(() => {});
                      },
                    },
                  ],
                )
              }>
              <Text style={styles.clearBtnText}>{t('clearWishlist')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.searchFieldWrap}>
        {isSearchActive ? (
          <TouchableOpacity
            style={styles.searchBackBtn}
            onPress={() => {
              setQuery('');
              Keyboard.dismiss();
            }}>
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
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchProducts')}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          style={[styles.searchInput, {color: colors.text}]}
          autoCorrect={false}
          spellCheck={false}
        />
        {isSearchActive && (
          <TouchableOpacity
            style={styles.searchActionBtn}
            onPress={() => {
              setQuery('');
              Keyboard.dismiss();
            }}>
            <MaterialCommunityIcons name="close" size={20} color="#5D7668" />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <View style={styles.skeletonGrid}>
            {Array.from({length: columns * 2}).map((_, index) => (
              <View
                key={`wishlist-skeleton-${index}`}
                style={[styles.skeletonCard, {width: cardWidth}]}>
                <SkeletonBlock height={140} borderRadius={10} />
                <SkeletonBlock
                  height={12}
                  borderRadius={6}
                  style={styles.skeletonLine}
                />
                <SkeletonBlock
                  height={12}
                  width="55%"
                  borderRadius={6}
                  style={styles.skeletonLine}
                />
              </View>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.content}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          key={`wishlist-grid-${columns}`}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadLocalized(true)}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.empty}>{t('noWishlist')}</Text>
              <Text style={styles.emptyHint}>{t('noWishlistHint')}</Text>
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
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3', paddingTop: 10},
  header: {paddingHorizontal: 14},
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {fontSize: 24, fontWeight: '800', color: '#123022'},
  subtitle: {marginTop: 4, color: '#5A7064'},
  metaRow: {marginTop: 8, flexDirection: 'row', alignItems: 'center'},
  countText: {
    color: '#1D7A43',
    backgroundColor: '#E8F4EE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '700',
  },
  clearBtn: {
    marginLeft: 'auto',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D8E2DB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  clearBtnText: {fontSize: 12, fontWeight: '700', color: '#A13333'},
  searchFieldWrap: {
    marginHorizontal: 14,
    marginTop: 12,
    minHeight: 42,
    borderRadius: 10,
    borderColor: '#D8E2DB',
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 10,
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
  content: {padding: 10, paddingBottom: 24},
  row: {gap: 10, marginBottom: 10},
  loaderWrap: {paddingHorizontal: 10, paddingTop: 10},
  skeletonGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  skeletonCard: {
    borderWidth: 1,
    borderColor: '#D7E3DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  skeletonLine: {marginTop: 8},
  emptyWrap: {alignItems: 'center', marginTop: 36},
  empty: {textAlign: 'center', color: '#5A7064', fontWeight: '700'},
  emptyHint: {
    textAlign: 'center',
    color: '#6D8277',
    marginTop: 6,
    paddingHorizontal: 24,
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
});
