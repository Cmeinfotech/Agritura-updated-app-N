import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  Platform,
  RefreshControl,
  ScrollView,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  fetchCollectionProductsPage,
  fetchCollectionSubcategories,
} from '../api/shopifyClient';
import {PageHeader} from '../components/PageHeader';
import {ProductGridCard} from '../components/ProductGridCard';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {Collection, Product} from '../types/shopify';
import {formatMoney} from '../utils/money';

type SortOption = 'best' | 'newest' | 'priceLow' | 'priceHigh';

const categoryProductsCache = new Map<
  string,
  {items: Product[]; endCursor: string | null; hasNextPage: boolean}
>();

type Props = {
  handle: string;
  title: string;
  path?: Array<{title: string; handle?: string | null}>;
  onBack: () => void;
  onOpenCart: () => void;
  onOpenProduct: (
    handle: string,
    sourceState?: {
      handle: string;
      title: string;
      path?: Array<{title: string; handle?: string | null}>;
    },
  ) => void;
};

export function CategoryProductsScreen({
  handle,
  title,
  path,
  onBack,
  onOpenCart,
  onOpenProduct,
}: Props) {
  const {t, lang} = useI18n();
  const {colors} = useTheme();
  const {cart} = useCart();
  const {isWished, toggle} = useWishlist();
  const {width, height: windowHeight} = useWindowDimensions();
  const [activeHandle, setActiveHandle] = useState(handle);
  const [activeTitle, setActiveTitle] = useState(title);
  const [breadcrumbs, setBreadcrumbs] = useState<
    Array<{title: string; handle?: string | null}>
  >(() => (path?.length ? path : [{title, handle}]));
  const [subCategories, setSubCategories] = useState<Collection[]>([]);
  const [sortOption, setSortOption] = useState<SortOption>('best');
  const [activeFilterTab, setActiveFilterTab] = useState<
    'none' | 'sort' | 'price'
  >('none');
  const [priceBounds, setPriceBounds] = useState<{min: number; max: number}>({
    min: 0,
    max: 200,
  });
  const [priceCap, setPriceCap] = useState(200);
  const [loading, setLoading] = useState(
    () => !categoryProductsCache.has(`${activeHandle}:best`),
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<Product[]>(
    () => categoryProductsCache.get(`${activeHandle}:best`)?.items ?? [],
  );
  const [endCursor, setEndCursor] = useState<string | null>(
    () => categoryProductsCache.get(`${activeHandle}:best`)?.endCursor ?? null,
  );
  const [hasNextPage, setHasNextPage] = useState<boolean>(
    () =>
      categoryProductsCache.get(`${activeHandle}:best`)?.hasNextPage ?? true,
  );
  const listRef = React.useRef<FlatList>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({offset: 0, animated: false});
  }, [activeHandle]);

  useEffect(() => {
    setActiveHandle(handle);
    setActiveTitle(title);
    setSortOption('best');
    setSearchQuery('');
    setBreadcrumbs(path?.length ? path : [{title, handle}]);
  }, [handle, path, title]);

  const querySort = useMemo(() => {
    if (sortOption === 'newest') {
      return {sortKey: 'CREATED' as const, reverse: true};
    }
    if (sortOption === 'priceLow') {
      return {sortKey: 'PRICE' as const, reverse: false};
    }
    if (sortOption === 'priceHigh') {
      return {sortKey: 'PRICE' as const, reverse: true};
    }
    return {sortKey: 'BEST_SELLING' as const, reverse: false};
  }, [sortOption]);

  const load = useCallback(async () => {
    const cacheKey = `${activeHandle}:${sortOption}`;
    try {
      setError(null);
      const cached = categoryProductsCache.get(cacheKey);
      if (cached) {
        setProducts(cached.items);
        setEndCursor(cached.endCursor);
        setHasNextPage(cached.hasNextPage);
      } else {
        setLoading(true);
      }
      const firstPage = await fetchCollectionProductsPage({
        handle: activeHandle,
        first: 18,
        after: null,
        sortKey: querySort.sortKey,
        reverse: querySort.reverse,
      });
      setProducts(firstPage.nodes);
      setEndCursor(firstPage.endCursor);
      setHasNextPage(firstPage.hasNextPage);
      categoryProductsCache.set(cacheKey, {
        items: firstPage.nodes,
        endCursor: firstPage.endCursor,
        hasNextPage: firstPage.hasNextPage,
      });
    } catch (e: any) {
      setError(e?.message ?? t('unableLoadStoreData'));
    } finally {
      setLoading(false);
    }
  }, [activeHandle, querySort.reverse, querySort.sortKey, sortOption, t]);

  useEffect(() => {
    load();
  }, [load, lang, sortOption, activeHandle]);

  useEffect(() => {
    let mounted = true;
    fetchCollectionSubcategories(activeHandle)
      .then(items => {
        if (!mounted) {
          return;
        }
        setSubCategories(items);
      })
      .catch(() => {
        if (!mounted) {
          return;
        }
        setSubCategories([]);
      });
    return () => {
      mounted = false;
    };
  }, [activeHandle, lang]);

  const onRefresh = async () => {
    try {
      setRefreshing(true);
      const firstPage = await fetchCollectionProductsPage({
        handle: activeHandle,
        first: 18,
        after: null,
        sortKey: querySort.sortKey,
        reverse: querySort.reverse,
      });
      setProducts(firstPage.nodes);
      setEndCursor(firstPage.endCursor);
      setHasNextPage(firstPage.hasNextPage);
      categoryProductsCache.set(`${activeHandle}:${sortOption}`, {
        items: firstPage.nodes,
        endCursor: firstPage.endCursor,
        hasNextPage: firstPage.hasNextPage,
      });
    } finally {
      setRefreshing(false);
    }
  };

  const loadMore = useCallback(async () => {
    if (loadingMore || refreshing || !hasNextPage || !endCursor) {
      return;
    }
    try {
      setLoadingMore(true);
      const nextPage = await fetchCollectionProductsPage({
        handle: activeHandle,
        first: 18,
        after: endCursor,
        sortKey: querySort.sortKey,
        reverse: querySort.reverse,
      });
      setProducts(prev => {
        const merged = [
          ...prev,
          ...nextPage.nodes.filter(item => !prev.some(p => p.id === item.id)),
        ];
        categoryProductsCache.set(`${activeHandle}:${sortOption}`, {
          items: merged,
          endCursor: nextPage.endCursor,
          hasNextPage: nextPage.hasNextPage,
        });
        return merged;
      });
      setEndCursor(nextPage.endCursor);
      setHasNextPage(nextPage.hasNextPage);
    } finally {
      setLoadingMore(false);
    }
  }, [
    activeHandle,
    endCursor,
    hasNextPage,
    loadingMore,
    querySort.reverse,
    querySort.sortKey,
    refreshing,
    sortOption,
  ]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return products.filter(item => {
      const amount = parseFloat(item.priceRange.minVariantPrice.amount ?? '0');
      if (amount > priceCap) {
        return false;
      }
      if (!query) {
        return true;
      }
      const inTitle = item.title.toLowerCase().includes(query);
      const inHandle = item.handle.toLowerCase().includes(query);
      const inDescription = (item.description ?? '')
        .toLowerCase()
        .includes(query);
      return inTitle || inHandle || inDescription;
    });
  }, [priceCap, products, searchQuery]);

  useEffect(() => {
    if (!products.length) {
      return;
    }
    const amounts = products
      .map(item => Number(item.priceRange.minVariantPrice.amount ?? '0'))
      .filter(v => Number.isFinite(v));
    if (!amounts.length) {
      return;
    }
    const max = Math.max(1, Math.ceil(Math.max(...amounts)));
    setPriceBounds({min: 0, max});
    setPriceCap(max);
  }, [activeHandle, sortOption, products]);

  const priceCurrencyCode =
    products[0]?.priceRange.minVariantPrice.currencyCode ?? 'USD';
  const priceStep = useMemo(
    () => Math.max(1, Math.ceil(priceBounds.max / 8)),
    [priceBounds.max],
  );
  const pricePresets = useMemo(() => {
    const values = [0.25, 0.5, 0.75, 1]
      .map(ratio => Math.max(1, Math.round(priceBounds.max * ratio)))
      .filter((value, index, array) => array.indexOf(value) === index);
    return values;
  }, [priceBounds.max]);

  const adjustPriceCap = useCallback(
    (delta: number) => {
      setPriceCap(current =>
        Math.max(priceBounds.min, Math.min(priceBounds.max, current + delta)),
      );
    },
    [priceBounds.max, priceBounds.min],
  );

  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const horizontalPadding = 14;
  const gutter = 10;
  const cardWidth = useMemo(() => {
    const available = width - horizontalPadding * 2 - gutter * (columns - 1);
    return Math.max(150, Math.floor(available / columns));
  }, [columns, width]);
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;
  const isSearchActive = searchQuery.trim().length > 0;
  const onBackPress = () => {
    if (breadcrumbs.length > 1) {
      const previous = breadcrumbs[breadcrumbs.length - 2];
      if (previous?.handle) {
        setActiveHandle(previous.handle);
        setActiveTitle(previous.title);
        setBreadcrumbs(prev => prev.slice(0, -1));
        setActiveFilterTab('none');
        return;
      }
    }
    onBack();
  };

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
      <View style={styles.headerWrap}>
        <PageHeader
          title={activeTitle}
          onBack={onBackPress}
          rightSlot={
            <TouchableOpacity style={styles.cartShortcut} onPress={onOpenCart}>
              <MaterialCommunityIcons
                name="cart-outline"
                size={22}
                color="#1D7A43"
              />
              {cart?.totalQuantity ? (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>
                    {cart.totalQuantity > 99
                      ? '99+'
                      : String(cart.totalQuantity)}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          }
        />
      </View>
      <View style={styles.stickyFilters}>
        <View style={styles.searchFieldWrap}>
          {isSearchActive ? (
            <TouchableOpacity
              style={styles.searchBackBtn}
              onPress={() => {
                setSearchQuery('');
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
            value={searchQuery}
            onChangeText={setSearchQuery}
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
                setSearchQuery('');
                Keyboard.dismiss();
              }}>
              <MaterialCommunityIcons name="close" size={20} color="#5D7668" />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeFilterTab === 'sort' ? styles.tabBtnActive : undefined,
            ]}
            onPress={() =>
              setActiveFilterTab(prev => (prev === 'sort' ? 'none' : 'sort'))
            }>
            <Text
              style={[
                styles.tabBtnText,
                activeFilterTab === 'sort'
                  ? styles.tabBtnTextActive
                  : undefined,
              ]}>
              {t('sort')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeFilterTab === 'price' ? styles.tabBtnActive : undefined,
            ]}
            onPress={() =>
              setActiveFilterTab(prev => (prev === 'price' ? 'none' : 'price'))
            }>
            <Text
              style={[
                styles.tabBtnText,
                activeFilterTab === 'price'
                  ? styles.tabBtnTextActive
                  : undefined,
              ]}>
              {t('price')}
            </Text>
          </TouchableOpacity>
          <View style={styles.itemsCountPill}>
            <Text style={styles.itemsCountText}>
              {filteredProducts.length} {t('itemsCount')}
            </Text>
          </View>
        </View>

        {activeFilterTab === 'sort' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            {[
              {key: 'best' as const, label: t('sortBest')},
              {key: 'newest' as const, label: t('sortNewest')},
              {key: 'priceLow' as const, label: t('sortPriceLow')},
              {key: 'priceHigh' as const, label: t('sortPriceHigh')},
            ].map(item => (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.chip,
                  sortOption === item.key ? styles.chipActive : undefined,
                ]}
                onPress={() => setSortOption(item.key)}>
                <Text
                  style={[
                    styles.chipText,
                    sortOption === item.key ? styles.chipTextActive : undefined,
                  ]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        {activeFilterTab === 'price' ? (
          <View style={styles.pricePanel}>
            <Text style={styles.priceValue}>
              {t('upTo')} {formatMoney(String(priceCap), priceCurrencyCode)}
            </Text>
            <View style={styles.priceStepperRow}>
              <TouchableOpacity
                style={styles.priceAdjustBtn}
                onPress={() => adjustPriceCap(-priceStep)}>
                <Text style={styles.priceAdjustBtnText}>-</Text>
              </TouchableOpacity>
              <View style={styles.priceCurrentPill}>
                <Text style={styles.priceCurrentText}>
                  {formatMoney(String(priceCap), priceCurrencyCode)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.priceAdjustBtn}
                onPress={() => adjustPriceCap(priceStep)}>
                <Text style={styles.priceAdjustBtnText}>+</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.pricePresetRow}>
              {pricePresets.map(value => (
                <TouchableOpacity
                  key={`price-preset-${value}`}
                  style={[
                    styles.pricePresetChip,
                    value === priceCap
                      ? styles.pricePresetChipActive
                      : undefined,
                  ]}
                  onPress={() => setPriceCap(value)}>
                  <Text
                    style={[
                      styles.pricePresetChipText,
                      value === priceCap
                        ? styles.pricePresetChipTextActive
                        : undefined,
                    ]}>
                    {formatMoney(String(value), priceCurrencyCode)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.priceResetBtn}
              onPress={() => {
                setPriceCap(priceBounds.max);
                setActiveFilterTab('none');
              }}>
              <Text style={styles.priceResetBtnText}>{t('useMaxPrice')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {subCategories.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.subcatRow}>
            {subCategories.map(item => {
              const selected = item.handle === activeHandle;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.subcatItem}
                  onPress={() => {
                    if (item.handle === activeHandle) {
                      return;
                    }
                    setActiveHandle(item.handle);
                    setActiveTitle(item.title);
                    setActiveFilterTab('none');
                    setBreadcrumbs(prev => {
                      const current = prev.length
                        ? prev
                        : [{title: activeTitle, handle: activeHandle}];
                      const existingIdx = current.findIndex(
                        node => node.handle === item.handle,
                      );
                      if (existingIdx >= 0) {
                        return current.slice(0, existingIdx + 1);
                      }
                      const last = current[current.length - 1];
                      if (last?.handle === activeHandle) {
                        return [
                          ...current,
                          {title: item.title, handle: item.handle},
                        ];
                      }
                      return [
                        ...current.slice(0, -1),
                        {title: item.title, handle: item.handle},
                      ];
                    });
                  }}>
                  <View
                    style={[
                      styles.subcatCircle,
                      selected ? styles.subcatCircleActive : undefined,
                    ]}>
                    {item.image?.url ? (
                      <Image
                        source={{uri: item.image.url}}
                        style={styles.subcatImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.subcatImageFallback}>
                        <Text style={styles.subcatInitial}>
                          {item.title.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.subcatText,
                      selected ? styles.subcatTextActive : undefined,
                    ]}
                    numberOfLines={1}>
                    {item.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {breadcrumbs.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pathRow}>
            {breadcrumbs.map((node, index) => {
              const isLast = index === breadcrumbs.length - 1;
              const canClick = Boolean(node.handle) && !isLast;
              return (
                <View
                  key={`${node.title}-${index}`}
                  style={styles.pathItemWrap}>
                  <TouchableOpacity
                    disabled={!canClick}
                    style={styles.pathItem}
                    onPress={() => {
                      if (!node.handle) {
                        return;
                      }
                      setActiveHandle(node.handle);
                      setActiveTitle(node.title);
                      setBreadcrumbs(prev => prev.slice(0, index + 1));
                      setActiveFilterTab('none');
                    }}>
                    <Text
                      style={[
                        styles.pathItemText,
                        isLast ? styles.pathItemTextActive : undefined,
                      ]}
                      numberOfLines={1}>
                      {node.title}
                    </Text>
                  </TouchableOpacity>
                  {!isLast ? <Text style={styles.pathSep}>›</Text> : null}
                </View>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {loading && products.length === 0 ? (
        <View style={styles.center}>
          <View style={styles.skeletonGrid}>
            {Array.from({length: columns * 2}).map((_, index) => (
              <View
                key={`cat-products-skeleton-${index}`}
                style={[styles.skeletonCard, {width: cardWidth}]}>
                <SkeletonBlock height={148} borderRadius={10} />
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
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryBtnText}>{t('tryAgain')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={filteredProducts}
          keyExtractor={item => item.id}
          numColumns={columns}
          key={`category-products-grid-${columns}`}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onEndReachedThreshold={0.3}
          onEndReached={loadMore}
          renderItem={({item}) => (
            <ProductGridCard
              product={item}
              width={cardWidth}
              onPress={() =>
                onOpenProduct(item.handle, {
                  handle: activeHandle,
                  title: activeTitle,
                  path: breadcrumbs,
                })
              }
              showWishlist
              wished={isWished(item.handle)}
              onToggleWishlist={() => toggle(item)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.empty}>{t('noProducts')}</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color="#1D7A43" />
              </View>
            ) : hasNextPage ? (
              <TouchableOpacity style={styles.loadMoreBtn} onPress={loadMore}>
                <Text style={styles.loadMoreText}>{t('loadMoreProducts')}</Text>
              </TouchableOpacity>
            ) : null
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
  },
  cartShortcut: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    // backgroundColor: '#D61F3A',
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {fontSize: 9, color: '#FFFFFF', fontWeight: '800'},
  stickyFilters: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 10,
  },
  searchFieldWrap: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderColor: '#D8E2DB',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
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
  subcatRow: {paddingTop: 6, paddingBottom: 2, paddingHorizontal: 2},
  subcatItem: {width: 92, marginRight: 12, alignItems: 'center'},
  subcatCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#D2E2D8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  subcatCircleActive: {borderColor: '#1D7A43'},
  subcatImage: {width: '100%', height: '100%'},
  subcatImageFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E6EFE9',
  },
  subcatInitial: {fontSize: 24, fontWeight: '800', color: '#4A685A'},
  subcatText: {
    marginTop: 7,
    fontSize: 11,
    color: '#476556',
    textAlign: 'center',
  },
  subcatTextActive: {color: '#1D7A43', fontWeight: '700'},
  pathRow: {paddingTop: 10, paddingBottom: 2},
  pathItemWrap: {flexDirection: 'row', alignItems: 'center'},
  pathItem: {paddingVertical: 2},
  pathItemText: {fontSize: 12, color: '#4A6659', fontWeight: '600'},
  pathItemTextActive: {color: '#1D7A43', fontWeight: '800'},
  pathSep: {marginHorizontal: 6, color: '#86A092', fontWeight: '700'},
  tabsRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 2},
  tabBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 8,
  },
  tabBtnActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F1'},
  tabBtnText: {fontSize: 12, fontWeight: '700', color: '#345747'},
  tabBtnTextActive: {color: '#1D7A43'},
  itemsCountPill: {
    marginLeft: 'auto',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#F4F8F5',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  itemsCountText: {fontSize: 12, fontWeight: '800', color: '#345747'},
  chipRow: {paddingTop: 8, paddingBottom: 4},
  pricePanel: {paddingTop: 8, paddingBottom: 2},
  priceValue: {fontSize: 12, fontWeight: '700', color: '#436253'},
  priceStepperRow: {flexDirection: 'row', alignItems: 'center', marginTop: 8},
  priceAdjustBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceAdjustBtnText: {fontSize: 22, fontWeight: '700', color: '#1D7A43'},
  priceCurrentPill: {
    flex: 1,
    marginHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#F4F8F5',
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  priceCurrentText: {fontSize: 14, fontWeight: '800', color: '#345747'},
  pricePresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  pricePresetChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pricePresetChipActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F1'},
  pricePresetChipText: {fontSize: 12, fontWeight: '700', color: '#345747'},
  pricePresetChipTextActive: {color: '#1D7A43'},
  priceResetBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  priceResetBtnText: {fontSize: 12, fontWeight: '700', color: '#345747'},
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C9DDD0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F1'},
  chipText: {fontSize: 12, fontWeight: '700', color: '#345747'},
  chipTextActive: {color: '#1D7A43'},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  skeletonCard: {
    borderWidth: 1,
    borderColor: '#D7E3DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  skeletonLine: {marginTop: 8},
  errorText: {textAlign: 'center', color: '#A83434'},
  retryBtn: {
    marginTop: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1D7A43',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#ECF8F1',
  },
  retryBtnText: {color: '#1D7A43', fontWeight: '800', fontSize: 12},
  list: {paddingBottom: 24, paddingHorizontal: 14},
  row: {justifyContent: 'space-between', marginBottom: 10},
  emptyCard: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
  },
  empty: {textAlign: 'center', color: '#567062', fontWeight: '600'},
  footerLoader: {paddingVertical: 12},
  loadMoreBtn: {
    marginTop: 10,
    marginBottom: 4,
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1D7A43',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#ECF8F1',
  },
  loadMoreText: {color: '#1D7A43', fontWeight: '800', fontSize: 12},
});
