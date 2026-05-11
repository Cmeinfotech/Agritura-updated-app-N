import React, {useEffect, useMemo, useState} from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {fetchAllCollections, fetchAllProducts} from '../api/shopifyClient';
import {PageHeader} from '../components/PageHeader';
import {ProductGridCard} from '../components/ProductGridCard';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {Collection, Product} from '../types/shopify';
import {
  getCachedSearchCollections,
  getCachedSearchProducts,
  setCachedSearchCollections,
  setCachedSearchProducts
} from '../utils/searchIndexCache';

type SearchTab = 'products' | 'collections';

type Props = {
  query: string;
  tab: SearchTab;
  onBack: () => void;
  onOpenCart: () => void;
  onOpenProduct: (handle: string) => void;
};

export function SearchResultsScreen({query, tab, onBack, onOpenCart, onOpenProduct}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();
  const {cart} = useCart();
  const {toggle} = useWishlist();
  const {width, height: windowHeight} = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [allProducts, setAllProducts] = useState<Product[]>(() => getCachedSearchProducts() ?? []);
  const [allCollections, setAllCollections] = useState<Collection[]>(() => getCachedSearchCollections() ?? []);

  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const horizontalPadding = 14;
  const gap = 10;
  const cardWidth = useMemo(() => {
    const available = width - horizontalPadding * 2 - gap * (columns - 1);
    return Math.max(150, Math.floor(available / columns));
  }, [columns, width]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const cachedProducts = getCachedSearchProducts();
      const cachedCollections = getCachedSearchCollections();

      if (tab === 'products' && cachedProducts) {
        setAllProducts(cachedProducts);
        setLoading(false);
        return;
      }
      if (tab === 'collections' && cachedCollections) {
        setAllCollections(cachedCollections);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        if (tab === 'products') {
          const products = await fetchAllProducts();
          if (!mounted) {
            return;
          }
          setCachedSearchProducts(products);
          setAllProducts(products);
        } else {
          const collections = await fetchAllCollections();
          if (!mounted) {
            return;
          }
          setCachedSearchCollections(collections);
          setAllCollections(collections);
        }
      } catch {
        if (!mounted) {
          return;
        }
        if (tab === 'products') {
          setAllProducts([]);
        } else {
          setAllCollections([]);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, [tab]);

  const normalizedQuery = query.trim().toLowerCase();
  const productResults = useMemo(
    () =>
      allProducts.filter(
        p => p.title.toLowerCase().includes(normalizedQuery) || p.handle.toLowerCase().includes(normalizedQuery)
      ),
    [allProducts, normalizedQuery]
  );
  const collectionResults = useMemo(
    () =>
      allCollections.filter(
        c => c.title.toLowerCase().includes(normalizedQuery) || c.handle.toLowerCase().includes(normalizedQuery)
      ),
    [allCollections, normalizedQuery]
  );

  const title = tab === 'products' ? t('productsLabel') : t('collectionsLabel');
  const androidTopInset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(Dimensions.get('screen').height - windowHeight - androidTopInset, 0)
      : 0;

  return (
    <SafeAreaView
      style={[
        styles.container,
        {backgroundColor: colors.background},
        Platform.OS === 'android'
          ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
          : null
      ]}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} translucent={false} />
      <View style={styles.headerWrap}>
        <PageHeader
          title={`${title}: "${query}"`}
          onBack={onBack}
          rightSlot={
            <TouchableOpacity style={styles.cartShortcut} onPress={onOpenCart}>
              <MaterialCommunityIcons name="cart-outline" size={22} color="#1D7A43" />
              {cart?.totalQuantity ? (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cart.totalQuantity > 99 ? '99+' : String(cart.totalQuantity)}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          }
        />
      </View>
      {loading ? (
        <View style={styles.loaderWrap}>
          {tab === 'products' ? (
            <View style={styles.skeletonGrid}>
              {Array.from({length: columns * 2}).map((_, index) => (
                <View key={`search-skeleton-${index}`} style={[styles.skeletonCard, {width: cardWidth}]}>
                  <SkeletonBlock height={148} borderRadius={10} />
                  <SkeletonBlock height={12} borderRadius={6} style={styles.skeletonLine} />
                  <SkeletonBlock height={12} width="55%" borderRadius={6} style={styles.skeletonLine} />
                </View>
              ))}
            </View>
          ) : (
            Array.from({length: 6}).map((_, index) => (
              <View key={`search-skeleton-${index}`} style={styles.skeletonRow}>
                <SkeletonBlock width={52} height={52} borderRadius={8} />
                <View style={styles.skeletonMeta}>
                  <SkeletonBlock height={14} borderRadius={6} />
                  <SkeletonBlock height={12} width="60%" borderRadius={6} style={styles.skeletonMetaGap} />
                </View>
                <SkeletonBlock width={20} height={20} borderRadius={10} />
              </View>
            ))
          )}
        </View>
      ) : tab === 'products' ? (
        <FlatList
          data={productResults}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          key={`search-grid-${columns}`}
          showsVerticalScrollIndicator={false}
          renderItem={({item}) => (
            <ProductGridCard
              product={item}
              width={cardWidth}
              onPress={() => onOpenProduct(item.handle)}
              showWishlist
              onToggleWishlist={() => toggle(item)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.empty, {color: colors.textMuted}]}>{t('noProducts')}</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={collectionResults}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({item}) => (
            <View style={styles.collectionRow}>
              {item.image?.url ? (
                <Image source={{uri: item.image.url}} style={styles.thumb} resizeMode="cover" />
              ) : (
                <View style={styles.thumbFallback}>
                  <MaterialCommunityIcons name="view-grid-outline" size={22} color="#698273" />
                </View>
              )}
              <View style={styles.productMeta}>
                <Text style={[styles.productTitle, {color: colors.text}]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.collectionHandle, {color: colors.textMuted}]}>{item.handle}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.empty, {color: colors.textMuted}]}>{t('noCollectionsFound')}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  headerWrap: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 12
  },
  cartShortcut: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#D61F3A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3
  },
  cartBadgeText: {fontSize: 9, color: '#FFFFFF', fontWeight: '800'},
  loaderWrap: {paddingTop: 4, paddingHorizontal: 14},
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  skeletonCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE9E2',
    borderRadius: 12,
    padding: 10
  },
  skeletonLine: {marginTop: 8},
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE9E2',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10
  },
  skeletonMeta: {flex: 1, marginLeft: 10, marginRight: 8},
  skeletonMetaGap: {marginTop: 8},
  listContent: {paddingBottom: 30, paddingTop: 2, paddingHorizontal: 14},
  row: {justifyContent: 'space-between', marginBottom: 10},
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE9E2',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10
  },
  thumb: {width: 52, height: 52, borderRadius: 8, backgroundColor: '#F1F6F3'},
  thumbFallback: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#F1F6F3',
    alignItems: 'center',
    justifyContent: 'center'
  },
  thumbFallbackText: {fontSize: 10, color: '#6C8376', fontWeight: '700'},
  productMeta: {flex: 1, marginLeft: 10, marginRight: 8},
  productTitle: {fontWeight: '700'},
  collectionHandle: {marginTop: 3, color: '#5E786A', fontSize: 12},
  emptyWrap: {paddingTop: 30},
  empty: {textAlign: 'center'}
});
