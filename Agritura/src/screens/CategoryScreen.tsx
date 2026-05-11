import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import {fetchAllCollections, fetchCollectionProductsPage, fetchMenuHierarchy} from '../api/shopifyClient';
import {ProductQuickAddButton} from '../components/ProductQuickAddButton';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import type {Collection, MenuItem, Product} from '../types/shopify';
import {formatMoney} from '../utils/money';

const categoryScreenCache: {
  collections: Collection[];
  menuTree: CategoryNode[];
  selectedRootId: string | null;
} = {
  collections: [],
  menuTree: [],
  selectedRootId: null
};

const categoryPreviewProductsCache = new Map<string, Product[]>();

type Props = {
  onOpenProduct: (handle: string) => void;
  onOpenCategoryProducts: (
    handle: string,
    title: string,
    path?: Array<{title: string; handle?: string | null}>
  ) => void;
};

type CategoryNode = {
  id: string;
  title: string;
  handle: string | null;
  children: CategoryNode[];
};

function parseCollectionHandle(url?: string | null): string | null {
  if (!url) {
    return null;
  }
  const match = url.match(/\/collections\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function buildCategoryTree(menuItems: MenuItem[], collections: Collection[]): CategoryNode[] {
  const byId = new Map(collections.map(item => [item.id, item.handle]));
  const byTitle = new Map(collections.map(item => [item.title.trim().toLowerCase(), item.handle]));

  const walk = (items: MenuItem[]): CategoryNode[] =>
    items
      .map(item => {
        const fromUrl = parseCollectionHandle(item.url);
        const fromId = item.resourceId ? (byId.get(item.resourceId) ?? null) : null;
        const fromTitle = byTitle.get(item.title.trim().toLowerCase()) ?? null;
        const handle = fromUrl ?? fromId ?? fromTitle;
        const children = walk(item.items ?? []);

        if (!handle && !children.length) {
          return null;
        }

        return {
          id: item.id,
          title: item.title,
          handle,
          children
        } as CategoryNode;
      })
      .filter((item): item is CategoryNode => Boolean(item));

  return walk(menuItems);
}

function fallbackTreeFromCollections(collections: Collection[]): CategoryNode[] {
  return collections.map(item => ({
    id: item.id,
    title: item.title,
    handle: item.handle,
    children: []
  }));
}

export function CategoryScreen({onOpenProduct, onOpenCategoryProducts}: Props) {
  const {t, lang} = useI18n();
  const {colors} = useTheme();
  const {width} = useWindowDimensions();

  const [collections, setCollections] = useState<Collection[]>(categoryScreenCache.collections);
  const [menuTree, setMenuTree] = useState<CategoryNode[]>(categoryScreenCache.menuTree);
  const [selectedRootId, setSelectedRootId] = useState<string | null>(categoryScreenCache.selectedRootId);

  const [active, setActive] = useState<string>('all');
  const [initializing, setInitializing] = useState(
    () => !(categoryScreenCache.collections.length && categoryScreenCache.menuTree.length)
  );
  const [error, setError] = useState<string | null>(null);
  const [previewProducts, setPreviewProducts] = useState<Product[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const contentScrollRef = React.useRef<ScrollView>(null);

  useEffect(() => {
    contentScrollRef.current?.scrollTo({y: 0, animated: false});
  }, [selectedRootId]);

  const collectionByHandle = useMemo(() => new Map(collections.map(item => [item.handle, item])), [collections]);
  const collectionByTitle = useMemo(
    () => new Map(collections.map(item => [item.title.trim().toLowerCase(), item])),
    [collections]
  );

  const subColumns = width >= 980 ? 3 : 2;
  const subCardWidthPercent = subColumns === 3 ? '31.5%' : '48.5%';

  const loadCollectionsAndProducts = useCallback(
    async () => {
      try {
        setError(null);
        if (!(categoryScreenCache.collections.length && categoryScreenCache.menuTree.length)) {
          setInitializing(true);
        }

        const [cs, menuItems] = await Promise.all([fetchAllCollections(), fetchMenuHierarchy()]);

        setCollections(cs);

        const builtTree = buildCategoryTree(menuItems, cs);
        const tree = builtTree.length ? builtTree : fallbackTreeFromCollections(cs);
        setMenuTree(tree);
        categoryScreenCache.collections = cs;
        categoryScreenCache.menuTree = tree;

        if (tree.length) {
          setSelectedRootId(current => {
            const next = current ?? categoryScreenCache.selectedRootId ?? tree[0].id;
            categoryScreenCache.selectedRootId = next;
            return next;
          });
        } else {
          setSelectedRootId(null);
          categoryScreenCache.selectedRootId = null;
        }
      } catch (e: any) {
        setError(e?.message ?? t('unableLoadStoreData'));
      } finally {
        setInitializing(false);
      }
    },
    [t]
  );

  useEffect(() => {
    loadCollectionsAndProducts();
  }, [lang, loadCollectionsAndProducts]);

  const onSelectCategory = async (selected: string, title?: string) => {
    const rootTitle = selectedRoot?.title;
    const rootHandle = selectedRoot?.handle;
    const nextPath = [
      ...(rootTitle ? [{title: rootTitle, handle: rootHandle}] : []),
      {title: title ?? collections.find(item => item.handle === selected)?.title ?? t('categories'), handle: selected}
    ];

    if (selected === active) {
      onOpenCategoryProducts(
        selected,
        title ?? collections.find(item => item.handle === selected)?.title ?? t('categories'),
        nextPath
      );
      return;
    }
    setActive(selected);
    onOpenCategoryProducts(
      selected,
      title ?? collections.find(item => item.handle === selected)?.title ?? t('categories'),
      nextPath
    );
  };

  const selectedRoot = useMemo(
    () => menuTree.find(item => item.id === selectedRootId) ?? menuTree[0] ?? null,
    [menuTree, selectedRootId]
  );

  const subCategories = useMemo(() => {
    if (!selectedRoot) {
      return [];
    }
    // Strict second-level menu items only (direct children of selected root).
    const direct = selectedRoot.children.filter(item => item.handle && item.handle !== selectedRoot.handle);
    if (direct.length) {
      return direct;
    }
    // Fallback only when no direct handle exists.
    return selectedRoot.handle ? [selectedRoot] : [];
  }, [selectedRoot]);

  const previewCategory = useMemo(() => {
    if (!subCategories.length) {
      return selectedRoot?.handle ? {handle: selectedRoot.handle, title: selectedRoot.title} : null;
    }
    const activeNode = subCategories.find(item => item.handle === active);
    if (activeNode?.handle) {
      return {handle: activeNode.handle, title: activeNode.title};
    }
    const firstNode = subCategories[0];
    return firstNode?.handle ? {handle: firstNode.handle, title: firstNode.title} : null;
  }, [active, selectedRoot, subCategories]);

  useEffect(() => {
    const handle = previewCategory?.handle;
    if (!handle) {
      setPreviewProducts([]);
      setPreviewLoading(false);
      return;
    }

    let mounted = true;
    const cacheKey = `${lang}:${handle}`;
    const cached = categoryPreviewProductsCache.get(cacheKey);
    if (cached) {
      setPreviewProducts(cached);
      setPreviewLoading(false);
      return;
    }

    setPreviewLoading(true);
    fetchCollectionProductsPage({
      handle,
      first: 20,
      after: null,
      sortKey: 'BEST_SELLING',
      reverse: false
    })
      .then(page => {
        if (!mounted) {
          return;
        }
        const nextProducts = page.nodes.slice(0, 20);
        categoryPreviewProductsCache.set(cacheKey, nextProducts);
        setPreviewProducts(nextProducts);
      })
      .catch(() => {
        if (!mounted) {
          return;
        }
        setPreviewProducts([]);
      })
      .finally(() => {
        if (mounted) {
          setPreviewLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [lang, previewCategory]);

  const resolveNodeImage = useCallback(
    (node: CategoryNode): string | undefined => {
      if (node.handle) {
        const byHandle = collectionByHandle.get(node.handle)?.image?.url;
        if (byHandle) {
          return byHandle;
        }
      }
      const byTitle = collectionByTitle.get(node.title.trim().toLowerCase())?.image?.url;
      if (byTitle) {
        return byTitle;
      }
      for (const child of node.children) {
        const childImage = resolveNodeImage(child);
        if (childImage) {
          return childImage;
        }
      }
      return undefined;
    },
    [collectionByHandle, collectionByTitle]
  );

  const renderHeader = () => (
    <View style={styles.pageContent}>
      <View style={styles.hero}>
        <Text style={styles.title}>{t('categories')}</Text>
      </View>

      <View style={styles.splitWrap}>
        <ScrollView style={styles.rootList} showsVerticalScrollIndicator={true} nestedScrollEnabled>
          <View style={styles.rootListInner}>
            {menuTree.map(root => {
              const selected = selectedRoot?.id === root.id;
              const imageUrl = resolveNodeImage(root);
            return (
              <TouchableOpacity
                key={root.id}
                style={[styles.rootCard, selected ? styles.rootCardActive : undefined]}
                onPress={() => {
                  setSelectedRootId(root.id);
                }}>
                  {imageUrl ? (
                    <Image source={{uri: imageUrl}} style={styles.rootImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.rootImageFallback}>
                      <Text style={styles.rootInitial}>{root.title.slice(0, 1).toUpperCase()}</Text>
                    </View>
                  )}
                  <Text style={[styles.rootLabel, selected ? styles.rootLabelActive : undefined]} numberOfLines={2}>
                    {root.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.secondLevelPane}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>{selectedRoot?.title ?? t('categories')}</Text>
          </View>

          <ScrollView
            ref={contentScrollRef}
            style={styles.secondLevelScroll}
            contentContainerStyle={styles.secondLevelContent}
            nestedScrollEnabled>
            <View style={styles.subGrid}>
              {subCategories.map(node => {
                const handle = node.handle as string;
                const selected = handle === active;
                const imageUrl = resolveNodeImage(node);

                return (
                  <TouchableOpacity
                    key={node.id}
                    style={[
                      styles.subCard,
                      {width: subCardWidthPercent},
                      selected ? styles.subCardActive : undefined
                    ]}
                    onPress={() => onSelectCategory(handle, node.title)}>
                    {imageUrl ? (
                      <Image source={{uri: imageUrl}} style={styles.subCardImage} resizeMode="cover" />
                    ) : (
                      <View style={styles.subCardFallback}>
                        <Text style={styles.subCardInitial}>{node.title.slice(0, 1).toUpperCase()}</Text>
                      </View>
                    )}
                    <View style={styles.subCardBody}>
                      <Text style={[styles.subCardTitle, selected ? styles.subCardTitleActive : undefined]} numberOfLines={2}>
                        {node.title}
                      </Text>
                      <Text style={styles.subCardHint}>{t('tapToViewProducts')}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.previewSection}>
              <View style={styles.previewDividerWrap}>
                <View style={styles.previewDivider} />
                <Text style={styles.previewLabel}>{t('productsLabel')}</Text>
              </View>

              <Text style={styles.previewTitle}>{previewCategory?.title ?? selectedRoot?.title ?? t('productsLabel')}</Text>

              {previewLoading ? (
                <View style={styles.previewGrid}>
                  {Array.from({length: Math.min(6, subColumns * 2)}).map((_, index) => (
                    <View
                      key={`category-preview-skeleton-${index}`}
                      style={[styles.previewSkeletonCard, {width: subCardWidthPercent}]}>
                      <SkeletonBlock height={148} borderRadius={10} />
                      <SkeletonBlock height={12} borderRadius={6} style={styles.previewSkeletonLine} />
                      <SkeletonBlock height={12} width="55%" borderRadius={6} style={styles.previewSkeletonLine} />
                    </View>
                  ))}
                </View>
              ) : previewProducts.length ? (
                <View style={styles.previewGrid}>
                  {previewProducts.map(product => (
                    <TouchableOpacity
                      key={product.id}
                      style={[styles.previewProductCard, {width: subCardWidthPercent}]}
                      onPress={() => onOpenProduct(product.handle)}
                    >
                      {product.featuredImage?.url ? (
                        <Image source={{uri: product.featuredImage.url}} style={styles.previewProductImage} resizeMode="contain" />
                      ) : (
                        <View style={styles.previewProductFallback} />
                      )}
                      <View style={styles.previewProductBody}>
                        <Text style={styles.previewProductTitle} numberOfLines={2}>
                          {product.title}
                        </Text>
                        <View style={styles.previewPriceRow}>
                          <Text style={styles.previewProductPrice} numberOfLines={1}>
                            {formatMoney(
                              product.priceRange.minVariantPrice.amount,
                              product.priceRange.minVariantPrice.currencyCode
                            )}
                          </Text>
                          <ProductQuickAddButton product={product} size={24} iconSize={13} />
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.previewEmptyCard}>
                  <Text style={styles.previewEmptyText}>{t('noProducts')}</Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>

    </View>
  );

  if (initializing) {
    return (
      <View style={styles.center}>
        <View style={styles.skeletonShell}>
          <SkeletonBlock height={26} width="35%" borderRadius={8} />
          <View style={styles.skeletonSplit}>
            <View style={styles.skeletonLeft}>
              {Array.from({length: 10}).map((_, i) => (
                <SkeletonBlock key={`cat-left-${i}`} height={74} borderRadius={12} style={styles.skeletonGap} />
              ))}
            </View>
            <View style={styles.skeletonRight}>
              <SkeletonBlock height={20} width="42%" borderRadius={7} />
              <View style={styles.skeletonGrid}>
                {Array.from({length: 4}).map((_, i) => (
                  <SkeletonBlock key={`cat-right-${i}`} height={124} borderRadius={12} style={styles.skeletonGridItem} />
                ))}
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => loadCollectionsAndProducts()}>
          <Text style={styles.retryBtnText}>{t('tryAgain')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, {backgroundColor: colors.background}]}>
      {renderHeader()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  pageContent: {flex: 1, paddingBottom: 12},
  hero: {paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8},
  title: {fontSize: 24, fontWeight: '800', color: '#123022'},
  subtitle: {marginTop: 4, color: '#5A7467', fontSize: 12},
  splitWrap: {
    marginHorizontal: 14,
    flex: 1,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  rootList: {
    width: '30%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF'
  },
  rootListInner: {padding: 10},
  rootCard: {
    width: '100%',
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden'
  },
  rootCardActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F1'},
  rootImage: {width: '100%', height: 78, backgroundColor: '#DFEAE3'},
  rootImageFallback: {
    width: '100%',
    height: 78,
    backgroundColor: '#DFEAE3',
    alignItems: 'center',
    justifyContent: 'center'
  },
  rootInitial: {fontSize: 22, fontWeight: '800', color: '#4C695A'},
  rootLabel: {paddingHorizontal: 8, paddingVertical: 8, color: '#2A4A3B', fontWeight: '700', fontSize: 12},
  rootLabelActive: {color: '#1D7A43'},
  secondLevelPane: {
    width: '70%',
    paddingLeft: 10
  },
  secondLevelScroll: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF'
  },
  sectionHead: {paddingHorizontal: 0, paddingVertical: 6},
  sectionTitle: {fontSize: 18, fontWeight: '800', color: '#173A2B'},
  secondLevelContent: {paddingBottom: 12},
  subGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    justifyContent: 'space-between'
  },
  subCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginBottom: 10
  },
  subCardActive: {borderColor: '#1D7A43', backgroundColor: '#ECF8F1'},
  subCardImage: {width: '100%', height: 86, backgroundColor: '#DFEAE3'},
  subCardFallback: {
    width: '100%',
    height: 86,
    backgroundColor: '#DFEAE3',
    alignItems: 'center',
    justifyContent: 'center'
  },
  subCardInitial: {fontSize: 24, fontWeight: '800', color: '#4C695A'},
  subCardBody: {paddingHorizontal: 10, paddingVertical: 8},
  subCardTitle: {color: '#1D3F31', fontWeight: '700', lineHeight: 16},
  subCardTitleActive: {color: '#1D7A43'},
  subCardHint: {marginTop: 3, fontSize: 11, color: '#607B6E'},
  previewSection: {
    paddingHorizontal: 12,
    paddingTop: 6
  },
  previewDividerWrap: {
    marginBottom: 10
  },
  previewDivider: {
    height: 1,
    backgroundColor: '#DDE7E1',
    marginBottom: 10
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#607B6E',
    textTransform: 'uppercase',
    letterSpacing: 0.6
  },
  previewTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#173A2B',
    marginBottom: 10
  },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between'
  },
  previewProductCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginBottom: 10,
    minHeight: 190
  },
  previewProductImage: {
    width: '100%',
    height: 86,
    backgroundColor: '#FFFFFF'
  },
  previewProductFallback: {
    width: '100%',
    height: 86,
    backgroundColor: '#FFFFFF'
  },
  previewProductBody: {paddingHorizontal: 10, paddingVertical: 8, flex: 1},
  previewProductTitle: {color: '#1D3F31', fontWeight: '700', lineHeight: 16, minHeight: 32},
  previewPriceRow: {marginTop: 'auto', paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8},
  previewProductPrice: {flex: 1, color: '#1D7A43', fontWeight: '700'},
  previewSkeletonCard: {marginBottom: 10},
  previewSkeletonLine: {marginTop: 8},
  previewEmptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1E2D8',
    backgroundColor: '#F8FBF8',
    paddingHorizontal: 12,
    paddingVertical: 16
  },
  previewEmptyText: {color: '#5E7568', textAlign: 'center', fontWeight: '600'},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F8F3',
    padding: 16
  },
  centerText: {marginTop: 8, color: '#4D6357'},
  skeletonShell: {width: '100%', maxWidth: 980},
  skeletonSplit: {flexDirection: 'row', marginTop: 12},
  skeletonLeft: {width: '30%', paddingRight: 10},
  skeletonRight: {width: '70%', paddingLeft: 10},
  skeletonGap: {marginBottom: 10},
  skeletonGrid: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 10},
  skeletonGridItem: {width: '48%', marginBottom: 10, marginRight: '2%'},
  errorText: {textAlign: 'center', color: '#A83434'},
  retryBtn: {
    marginTop: 12,
    borderRadius: 10,
    backgroundColor: '#1D7A43',
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  retryBtnText: {color: '#FFFFFF', fontWeight: '700'}
});
