import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  useWindowDimensions,
  View,
  Alert,
  Share,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {fetchProductByHandle, fetchProducts} from '../api/shopifyClient';
import {ProductGridCard} from '../components/ProductGridCard';
import {PageHeader} from '../components/PageHeader';
import {SkeletonBlock} from '../components/SkeletonBlock';
import {useCart} from '../context/CartContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import {useWishlist} from '../context/WishlistContext';
import type {ImageNode, Product, ProductVariant} from '../types/shopify';
import {formatMoney} from '../utils/money';

const MIN_VIEWER_SCALE = 1;
const MAX_VIEWER_SCALE = 4;

const clampScale = (value: number) =>
  Math.max(MIN_VIEWER_SCALE, Math.min(MAX_VIEWER_SCALE, value));

const getTouchDistance = (
  touches: ReadonlyArray<{pageX: number; pageY: number}>,
) => {
  if (touches.length < 2) {
    return 0;
  }
  const [first, second] = touches;
  const deltaX = second.pageX - first.pageX;
  const deltaY = second.pageY - first.pageY;
  return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
};

function ZoomableViewerImage({
  uri,
  width,
  height,
}: {
  uri: string;
  width: number;
  height: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const baseScaleRef = useRef(1);
  const currentScaleRef = useRef(1);
  const pinchDistanceRef = useRef(0);

  const animateToScale = useCallback(
    (nextScale: number) => {
      currentScaleRef.current = nextScale;
      Animated.spring(scale, {
        toValue: nextScale,
        useNativeDriver: true,
        bounciness: 0,
      }).start();
    },
    [scale],
  );

  useEffect(() => {
    baseScaleRef.current = 1;
    currentScaleRef.current = 1;
    pinchDistanceRef.current = 0;
    scale.setValue(1);
  }, [scale, uri]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: event =>
          event.nativeEvent.touches.length === 2,
        onStartShouldSetPanResponderCapture: event =>
          event.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponder: event =>
          event.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponderCapture: event =>
          event.nativeEvent.touches.length === 2,
        onPanResponderGrant: event => {
          const distance = getTouchDistance(event.nativeEvent.touches);
          if (distance > 0) {
            pinchDistanceRef.current = distance;
          }
        },
        onPanResponderMove: event => {
          if (event.nativeEvent.touches.length < 2) {
            return;
          }
          const nextDistance = getTouchDistance(event.nativeEvent.touches);
          if (!pinchDistanceRef.current || !nextDistance) {
            pinchDistanceRef.current = nextDistance;
            return;
          }
          const rawScale =
            baseScaleRef.current * (nextDistance / pinchDistanceRef.current);
          const nextScale = clampScale(rawScale);
          currentScaleRef.current = nextScale;
          scale.setValue(nextScale);
        },
        onPanResponderRelease: () => {
          const settledScale = clampScale(currentScaleRef.current);
          baseScaleRef.current = settledScale;
          if (settledScale <= 1.02) {
            baseScaleRef.current = 1;
            animateToScale(1);
          } else {
            animateToScale(settledScale);
          }
          pinchDistanceRef.current = 0;
        },
        onPanResponderTerminate: () => {
          const settledScale = clampScale(currentScaleRef.current);
          baseScaleRef.current = settledScale <= 1.02 ? 1 : settledScale;
          animateToScale(baseScaleRef.current);
          pinchDistanceRef.current = 0;
        },
      }),
    [animateToScale, scale],
  );

  return (
    <View
      style={[styles.viewerZoomWrap, {width, height}]}
      collapsable={false}
      {...panResponder.panHandlers}>
      <Animated.Image
        source={{uri}}
        style={[
          styles.viewerImage,
          {width: width - 24, height: height - 20},
          {transform: [{scale}]},
        ]}
        resizeMode="contain"
      />
    </View>
  );
}

type Props = {
  handle: string;
  onBack: () => void;
  onOpenCart: () => void;
  onOpenProduct: (nextHandle: string) => void;
  breadcrumbPath?: Array<{title: string; handle?: string | null}>;
  onOpenBreadcrumb?: (
    index: number,
    node: {title: string; handle?: string | null},
  ) => void;
};

export function ProductDetailScreen({
  handle,
  onBack,
  onOpenCart,
  onOpenProduct,
  breadcrumbPath,
  onOpenBreadcrumb,
}: Props) {
  const {width, height: windowHeight} = useWindowDimensions();
  const {t} = useI18n();
  const {colors} = useTheme();
  const {isWished, toggle} = useWishlist();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null,
  );
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [viewerImageIndex, setViewerImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const {addItem, cart} = useCart();
  const galleryScrollRef = useRef<ScrollView | null>(null);
  const viewerScrollRef = useRef<ScrollView | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [showGoToCart, setShowGoToCart] = useState(false);

  const onToggleWishlist = () => {
    if (!product) {
      return;
    }
    toggle(product);
  };

  const onShare = async () => {
    if (!product) {
      return;
    }
    try {
      const shopifyUrl = `https://4e1cfd-2.myshopify.com/products/${product.handle}`;
      const appLink = `agritura://product/${product.handle}`;
      const message = `${product.title}\n\nOpen in App: ${appLink}\n\nView on Web: ${shopifyUrl}`;

      await Share.share({
        title: product.title,
        message: message,
        url: shopifyUrl,
      });
    } catch (error: any) {
      // Quietly ignore or handle cancellation
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchProductByHandle(handle);
        setProduct(data);
        const metafieldRelated = (data.relatedProducts ?? []).filter(
          item => item.handle !== data.handle,
        );
        if (metafieldRelated.length) {
          setRelatedProducts(metafieldRelated.slice(0, 8));
        } else {
          fetchProducts()
            .then(items => {
              const nextRelated = items
                .filter(item => item.handle !== data.handle)
                .slice(0, 8);
              setRelatedProducts(nextRelated);
            })
            .catch(() => {
              setRelatedProducts([]);
            });
        }
        setSelectedVariantId(data.variants?.[0]?.id ?? null);
        setQuantity(1);
        setActiveImageIndex(0);
        setViewerImageIndex(0);
        setDescriptionExpanded(false);
        setImageViewerVisible(false);
        setShowGoToCart(false);
      } catch (e: any) {
        setError(e?.message ?? t('unableLoadProductDetails'));
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [handle]);

  const selectedVariant = useMemo<ProductVariant | undefined>(() => {
    if (!product?.variants?.length) {
      return undefined;
    }
    return (
      product.variants.find(v => v.id === selectedVariantId) ??
      product.variants[0]
    );
  }, [product?.variants, selectedVariantId]);
  const hasMultipleVariants = (product?.variants?.length ?? 0) > 1;

  const galleryImages = useMemo<ImageNode[]>(() => {
    if (!product) {
      return [];
    }
    const nodes = [
      ...(product.images ?? []),
      ...(product.featuredImage ? [product.featuredImage] : []),
      ...((product.variants ?? [])
        .map(variant => variant.image)
        .filter(Boolean) as ImageNode[]),
    ];
    const seen = new Set<string>();
    return (nodes.filter(Boolean) as ImageNode[]).filter(image => {
      const key = image.id ?? image.url;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }, [product]);

  const galleryWidth = width - 28;
  const galleryHeight = Math.min(
    430,
    Math.max(260, Math.round(galleryWidth * 0.88)),
  );
  const relatedCardWidth = Math.min(
    180,
    Math.max(148, Math.floor((width - 38) / 2)),
  );
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;
  const viewerImageHeight = Math.max(
    280,
    windowHeight - 170 - androidTopInset - androidBottomInset,
  );
  const actionBarBottomPadding = 14 + androidBottomInset;
  const contentBottomPadding = 124 + androidBottomInset;

  useEffect(() => {
    if (!selectedVariant?.image?.url || !galleryImages.length) {
      return;
    }
    const nextIndex = galleryImages.findIndex(
      image => image.url === selectedVariant.image?.url,
    );
    if (nextIndex < 0) {
      return;
    }
    setActiveImageIndex(nextIndex);
    galleryScrollRef.current?.scrollTo({
      x: nextIndex * galleryWidth,
      animated: true,
    });
  }, [
    galleryImages,
    galleryWidth,
    selectedVariant?.id,
    selectedVariant?.image?.url,
  ]);

  const onAddToCart = async () => {
    if (!selectedVariant) {
      return;
    }
    if (showGoToCart) {
      onOpenCart();
      return;
    }

    // Set state immediately for instant feedback
    setShowGoToCart(true);

    // Sync with server in background
    addItem(selectedVariant.id, quantity).catch(e => {
      // Revert state if it fails critically
      setShowGoToCart(false);
      const msg = e?.message ?? t('unableSignup'); // Fallback error
      Alert.alert(t('cartErrorTitle'), msg);
    });

    if (Platform.OS === 'android') {
      ToastAndroid.show(t('productAddedToCart'), ToastAndroid.SHORT);
    }
  };

  const onGalleryEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!galleryImages.length) {
      return;
    }
    const index = Math.round(event.nativeEvent.contentOffset.x / galleryWidth);
    const bounded = Math.max(0, Math.min(index, galleryImages.length - 1));
    setActiveImageIndex(bounded);
  };

  const onPressGalleryDot = (index: number) => {
    setActiveImageIndex(index);
    galleryScrollRef.current?.scrollTo({
      x: index * galleryWidth,
      animated: true,
    });
  };

  const openImageViewer = (index: number) => {
    setViewerImageIndex(index);
    setImageViewerVisible(true);
  };

  const closeImageViewer = () => {
    setImageViewerVisible(false);
  };

  const onViewerEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!galleryImages.length) {
      return;
    }
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    const bounded = Math.max(0, Math.min(index, galleryImages.length - 1));
    setViewerImageIndex(bounded);
  };

  const onPressViewerDot = (index: number) => {
    setViewerImageIndex(index);
    viewerScrollRef.current?.scrollTo({
      x: index * width,
      animated: true,
    });
  };

  useEffect(() => {
    if (!imageViewerVisible) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      viewerScrollRef.current?.scrollTo({
        x: viewerImageIndex * width,
        animated: false,
      });
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [imageViewerVisible, viewerImageIndex, width]);

  if (loading) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          {backgroundColor: colors.background},
          Platform.OS === 'android'
            ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
            : null,
        ]}>
        <View style={styles.content}>
          <PageHeader title={t('loadingProduct')} onBack={onBack} />
          <SkeletonBlock
            height={galleryHeight}
            borderRadius={16}
            style={styles.skeletonGap}
          />
          <SkeletonBlock
            height={96}
            borderRadius={14}
            style={styles.skeletonGap}
          />
          <SkeletonBlock
            height={140}
            borderRadius={14}
            style={styles.skeletonGap}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!product || error) {
    return (
      <SafeAreaView
        style={[
          styles.container,
          Platform.OS === 'android'
            ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
            : null,
        ]}>
        <View style={[styles.content, {backgroundColor: colors.background}]}>
          <PageHeader title={t('productNotFound')} onBack={onBack} />
        </View>
        <View style={styles.center}>
          <Text style={styles.error}>{error ?? t('productNotFound')}</Text>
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
      <View style={[styles.headerWrap, {backgroundColor: colors.background}]}>
        <PageHeader
          title={product.title}
          onBack={onBack}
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
      <ScrollView
        style={[styles.container, {backgroundColor: colors.background}]}
        contentContainerStyle={[
          styles.content,
          {paddingTop: 10, paddingBottom: contentBottomPadding},
        ]}>
        {breadcrumbPath?.length ? (
          <View style={styles.breadcrumbCard}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.breadcrumbRow}>
              {breadcrumbPath.map((node, index) => {
                const isLast = index === breadcrumbPath.length - 1;
                const clickable =
                  Boolean(node.handle) && !isLast && Boolean(onOpenBreadcrumb);
                return (
                  <View
                    key={`${node.title}-${index}`}
                    style={styles.breadcrumbItemWrap}>
                    <TouchableOpacity
                      disabled={!clickable}
                      onPress={() => onOpenBreadcrumb?.(index, node)}
                      style={[
                        styles.breadcrumbTap,
                        isLast ? styles.breadcrumbTapActive : undefined,
                      ]}>
                      <Text
                        style={[
                          styles.breadcrumbText,
                          clickable
                            ? styles.breadcrumbTextClickable
                            : undefined,
                          isLast ? styles.breadcrumbTextActive : undefined,
                        ]}
                        numberOfLines={1}>
                        {node.title}
                      </Text>
                    </TouchableOpacity>
                    {!isLast ? (
                      <Text style={styles.breadcrumbSep}>›</Text>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.galleryWrap}>
          <ScrollView
            ref={galleryScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onGalleryEnd}
            onScrollEndDrag={onGalleryEnd}
            snapToInterval={galleryWidth}
            decelerationRate="fast">
            {galleryImages.map((image, index) => (
              <TouchableOpacity
                key={image.id ?? image.url}
                activeOpacity={0.96}
                onPress={() => openImageViewer(index)}>
                <Image
                  source={{uri: image.url}}
                  style={[
                    styles.galleryImage,
                    {width: galleryWidth, height: galleryHeight},
                  ]}
                  resizeMode="contain"
                />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {galleryImages.length > 1 ? (
            <View style={styles.dotsRow}>
              {galleryImages.map((img, index) => (
                <TouchableOpacity
                  key={`${img.id ?? img.url}-dot`}
                  style={[
                    styles.dot,
                    index === activeImageIndex ? styles.dotActive : undefined,
                  ]}
                  onPress={() => onPressGalleryDot(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('viewImage')} ${index + 1}`}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={styles.summaryPriceCol}>
              <Text style={styles.summaryProductTitle} numberOfLines={2}>
                {product.title}
              </Text>
              {selectedVariant ? (
                <Text style={styles.price}>
                  {formatMoney(
                    selectedVariant.price.amount,
                    selectedVariant.price.currencyCode,
                  )}
                </Text>
              ) : null}
              {selectedVariant ? (
                <Text style={styles.stockState}>
                  {selectedVariant.availableForSale
                    ? t('inStock')
                    : t('outOfStock')}
                </Text>
              ) : null}
            </View>
            <View style={styles.actionButtonsWrap}>
              <TouchableOpacity style={styles.shareInlineBtn} onPress={onShare}>
                <MaterialCommunityIcons
                  name="share-variant"
                  size={16}
                  color="#1D7A43"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.wishInlineBtn}
                onPress={onToggleWishlist}>
                <View style={styles.wishInlineRow}>
                  <MaterialCommunityIcons
                    name={isWished(product.handle) ? 'heart' : 'heart-outline'}
                    size={13}
                    style={[
                      styles.wishInlineIcon,
                      isWished(product.handle)
                        ? styles.wishIconActive
                        : styles.wishIconInactive,
                    ]}
                  />
                  <Text
                    style={[
                      styles.wishInlineText,
                      isWished(product.handle)
                        ? styles.wishInlineTextActive
                        : styles.wishInlineTextInactive,
                    ]}>
                    {isWished(product.handle)
                      ? t('inWishlist')
                      : t('addWishlist')}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {(product.variants ?? []).length ? (
          <View style={styles.sectionCard}>
            {hasMultipleVariants ? (
              <Text style={styles.sectionTitle}>{t('variants')}</Text>
            ) : null}
            {hasMultipleVariants ? (
              <View style={styles.variantWrap}>
                {(product.variants ?? []).map(variant => (
                  <TouchableOpacity
                    key={variant.id}
                    style={[
                      styles.variantChip,
                      selectedVariant?.id === variant.id
                        ? styles.variantChipActive
                        : undefined,
                    ]}
                    onPress={() => {
                      setSelectedVariantId(variant.id);
                      setShowGoToCart(false);
                    }}>
                    <Text
                      style={[
                        styles.variantText,
                        selectedVariant?.id === variant.id
                          ? styles.variantTextActive
                          : undefined,
                      ]}>
                      {variant.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            {selectedVariant ? (
              <View
                style={[
                  styles.variantInfoRow,
                  !hasMultipleVariants
                    ? styles.variantInfoRowSingle
                    : undefined,
                ]}>
                {hasMultipleVariants ? (
                  <>
                    <Text style={styles.variantInfoLabel} numberOfLines={1}>
                      {t('selectedVariant')}: {selectedVariant.title}
                    </Text>
                    <Text style={styles.variantInfoPipe}> | </Text>
                    <Text style={styles.variantInfoValue} numberOfLines={1}>
                      {t('variantCode')}:{' '}
                      {selectedVariant.sku?.trim() ? selectedVariant.sku : '-'}
                    </Text>
                  </>
                ) : null}
                {!hasMultipleVariants ? (
                  <Text style={styles.variantInfoValue}>
                    {t('variantCode')}:{' '}
                    {selectedVariant.sku?.trim() ? selectedVariant.sku : '-'}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {product.description ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{t('descriptionLabel')}</Text>
            <Text
              style={styles.description}
              numberOfLines={descriptionExpanded ? undefined : 4}>
              {product.description}
            </Text>
            {product.description.trim().length > 140 ? (
              <TouchableOpacity
                style={styles.readMoreBtn}
                onPress={() => setDescriptionExpanded(prev => !prev)}
                accessibilityRole="button"
                accessibilityLabel={
                  descriptionExpanded ? t('readLess') : t('readMore')
                }>
                <Text style={styles.readMoreText}>
                  {descriptionExpanded ? t('readLess') : t('readMore')}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {relatedProducts.length ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{t('relatedProducts')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.relatedRow}>
              {relatedProducts.map(item => (
                <View key={item.id} style={styles.relatedCardWrap}>
                  <ProductGridCard
                    product={item}
                    width={relatedCardWidth}
                    onPress={() => onOpenProduct(item.handle)}
                    showWishlist
                    wished={isWished(item.handle)}
                    onToggleWishlist={() => toggle(item)}
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.stickyActionBar,
          {paddingBottom: actionBarBottomPadding},
        ]}>
        <View style={styles.qtyWrap}>
          <Text style={styles.qtyLabel}>{t('quantityShort')}</Text>
          <View style={styles.qtyControl}>
            <TouchableOpacity
              style={styles.qtyBtn}
              onPress={() => {
                setQuantity(q => Math.max(1, q - 1));
                setShowGoToCart(false);
              }}
              disabled={quantity <= 1}>
              <Text
                style={[
                  styles.qtyBtnText,
                  quantity <= 1 ? styles.qtyBtnTextDisabled : undefined,
                ]}>
                -
              </Text>
            </TouchableOpacity>
            <Text style={styles.qtyValue}>{quantity}</Text>
            <TouchableOpacity
              style={styles.qtyBtn}
              onPress={() => {
                setQuantity(q => Math.min(99, q + 1));
                setShowGoToCart(false);
              }}>
              <Text style={styles.qtyBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.primaryBtn,
            !selectedVariant?.availableForSale
              ? styles.primaryBtnDisabled
              : undefined,
          ]}
          onPress={onAddToCart}
          disabled={!selectedVariant?.availableForSale}>
          <View style={styles.primaryBtnContent}>
            <MaterialCommunityIcons
              name={showGoToCart ? 'cart' : 'cart-outline'}
              size={20}
              color="#FFFFFF"
              style={styles.primaryBtnIcon}
            />
            <Text style={styles.primaryBtnText}>
              {showGoToCart ? t('goToCart') : t('addToCart')}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      <Modal
        visible={imageViewerVisible}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={closeImageViewer}>
        <View style={styles.viewerContainer}>
          <SafeAreaView style={styles.viewerSafeArea}>
            <View style={styles.viewerHeader}>
              <Text style={[styles.viewerCounter, {color: '#1D7A43'}]}>
                {galleryImages.length
                  ? `${viewerImageIndex + 1}/${galleryImages.length}`
                  : ''}
              </Text>
              <TouchableOpacity
                style={styles.viewerCloseBtn}
                onPress={closeImageViewer}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color="#1D7A43"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={viewerScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={onViewerEnd}
              onScrollEndDrag={onViewerEnd}
              snapToInterval={width}
              decelerationRate="fast">
              {galleryImages.map(image => (
                <ZoomableViewerImage
                  key={`${image.id ?? image.url}-viewer`}
                  uri={image.url}
                  width={width}
                  height={viewerImageHeight}
                />
              ))}
            </ScrollView>

            {galleryImages.length > 1 ? (
              <View style={styles.dotsRow}>
                {galleryImages.map((img, index) => (
                  <TouchableOpacity
                    key={`${img.id ?? img.url}-viewer-dot`}
                    style={[
                      styles.dot,
                      index === viewerImageIndex ? styles.dotActive : undefined,
                    ]}
                    onPress={() => onPressViewerDot(index)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('viewImage')} ${index + 1}`}
                  />
                ))}
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  headerWrap: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    zIndex: 10,
  },
  content: {padding: 14, paddingBottom: 124},
  galleryWrap: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7E3DC',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  galleryImage: {
    backgroundColor: '#EDF3EF',
  },
  galleryZoomBtn: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: '#D7E3DC',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  galleryZoomBtnText: {
    color: '#1D7A43',
    fontSize: 12,
    fontWeight: '800',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#BFD1C6',
  },
  dotActive: {width: 18, backgroundColor: '#1D7A43'},
  breadcrumbCard: {
    marginTop: 2,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D9E6DE',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  breadcrumbRow: {paddingVertical: 2},
  breadcrumbItemWrap: {flexDirection: 'row', alignItems: 'center'},
  breadcrumbTap: {paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8},
  breadcrumbTapActive: {backgroundColor: '#ECF8F1'},
  breadcrumbText: {fontSize: 12, color: '#5C7568', fontWeight: '600'},
  breadcrumbTextClickable: {color: '#2C5443'},
  breadcrumbTextActive: {color: '#1D7A43', fontWeight: '800'},
  breadcrumbSep: {
    marginHorizontal: 2,
    color: '#89A497',
    fontWeight: '700',
    fontSize: 13,
  },
  summaryCard: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D7E3DC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  price: {color: '#1D7A43', fontWeight: '800', fontSize: 22},
  stockState: {marginTop: 2, color: '#4A6759', fontSize: 12, fontWeight: '700'},
  cartShortcut: {
    width: 42,
    height: 42,
    borderRadius: 12,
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
  wishIcon: {},
  wishIconActive: {color: '#A12956'},
  wishIconInactive: {color: '#B8C2BC'},
  summaryTopRow: {flexDirection: 'row', alignItems: 'center'},
  summaryPriceCol: {flex: 1, minWidth: 0},
  summaryProductTitle: {
    color: '#1C3A2C',
    fontWeight: '800',
    fontSize: 15,
    marginBottom: 4,
  },
  wishInlineBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#ECF4EF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  shareInlineBtn: {
    marginRight: 8,
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#ECF4EF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },
  wishInlineRow: {flexDirection: 'row', alignItems: 'center'},
  wishInlineIcon: {marginRight: 5},
  wishInlineText: {color: '#A12956', fontWeight: '700', fontSize: 12},
  wishInlineTextActive: {color: '#A12956'},
  wishInlineTextInactive: {color: '#5C7568'},
  sectionCard: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D7E3DC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sectionTitle: {color: '#1B3C2E', fontWeight: '800', fontSize: 14},
  description: {marginTop: 8, color: '#455A4E', lineHeight: 22},
  readMoreText: {color: '#1D7A43', fontSize: 13, fontWeight: '800'},
  readMoreBtn: {marginTop: 8, alignSelf: 'flex-start'},
  relatedRow: {paddingTop: 10, paddingBottom: 2, paddingRight: 2},
  relatedCardWrap: {marginRight: 10},
  variantWrap: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 10},
  variantChip: {
    borderColor: '#B8CBBE',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  variantChipActive: {backgroundColor: '#1D7A43', borderColor: '#1D7A43'},
  variantText: {fontWeight: '600', color: '#213A2D'},
  variantTextActive: {color: '#FFFFFF'},
  variantInfoRow: {
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#E2ECE6',
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  variantInfoRowSingle: {
    marginTop: 0,
    borderTopWidth: 0,
    paddingTop: 0,
    justifyContent: 'flex-end',
  },
  variantInfoLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#4D665A',
  },
  variantInfoPipe: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4D665A',
    marginHorizontal: 2,
  },
  variantInfoValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D7A43',
    flexShrink: 0,
  },
  primaryBtn: {
    marginTop: 0,
    borderRadius: 12,
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    paddingVertical: 13,
    flex: 1,
  },
  primaryBtnDisabled: {backgroundColor: '#A9BCB0'},
  primaryBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnIcon: {marginRight: 6},
  primaryBtnText: {color: '#FFFFFF', fontWeight: '800'},
  stickyActionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    borderTopColor: '#D7E3DC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyWrap: {marginRight: 10, flexDirection: 'row', alignItems: 'center'},
  qtyLabel: {fontSize: 12, fontWeight: '700', color: '#6A8275', marginRight: 8},
  qtyControl: {
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C8D9CF',
    backgroundColor: '#F8FBF9',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontSize: 20,
    lineHeight: 20,
    color: '#1D7A43',
    fontWeight: '800',
  },
  qtyBtnTextDisabled: {color: '#A4B8AC'},
  qtyValue: {
    minWidth: 28,
    textAlign: 'center',
    fontWeight: '800',
    color: '#1E3B2E',
    fontSize: 15,
  },
  skeletonGap: {marginTop: 12},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F8F3',
    padding: 14,
  },
  muted: {color: '#50665A'},
  error: {color: '#B03838', textAlign: 'center'},
  viewerContainer: {
    flex: 1,
    backgroundColor: '#EDF3EF',
  },
  viewerSafeArea: {
    flex: 1,
    backgroundColor: '#EDF3EF',
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 8,
  },
  viewerCounter: {
    color: '#E8F2EC',
    fontSize: 14,
    fontWeight: '700',
  },
  viewerCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E9F5EE',
  },
  viewerZoomWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImage: {
    backgroundColor: 'transparent',
  },
});
