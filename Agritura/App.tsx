import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  Alert,
  AppState,
  BackHandler,
  Dimensions,
  Linking,
  Modal,
  PanResponder,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  recordCheckoutLoyalty,
  syncCustomerCart,
  syncCustomerWishlist,
} from './src/api/appControlClient';
import {useAuth} from './src/context/AuthContext';
import {useCart} from './src/context/CartContext';
import {BottomTabs, type TabKey} from './src/components/BottomTabs';
import {CartProvider} from './src/context/CartContext';
import {AuthProvider} from './src/context/AuthContext';
import {LanguageProvider, useI18n} from './src/context/LanguageContext';
import {NotificationProvider} from './src/context/NotificationContext';
import {useWishlist} from './src/context/WishlistContext';
import {WishlistProvider} from './src/context/WishlistContext';
import {ThemeProvider, useTheme} from './src/context/ThemeContext';
import {PoliciesProvider} from './src/context/PoliciesContext';
import {HomeScreen} from './src/screens/HomeScreen';
import {WishlistScreen} from './src/screens/WishlistScreen';
import {CategoryScreen} from './src/screens/CategoryScreen';
import {CartScreen} from './src/screens/CartScreen';
import {AccountScreen} from './src/screens/AccountScreen';
import {LoginScreen} from './src/screens/LoginScreen';
import {SignupScreen} from './src/screens/SignupScreen';
import {ProductDetailScreen} from './src/screens/ProductDetailScreen';
import {CheckoutScreen} from './src/screens/CheckoutScreen';
import {OrderConfirmationScreen} from './src/screens/OrderConfirmationScreen';
import {LanguageSelectionScreen} from './src/screens/LanguageSelectionScreen';
import {AddressesScreen} from './src/screens/AddressesScreen';
import {OrdersScreen} from './src/screens/OrdersScreen';
import {SearchResultsScreen} from './src/screens/SearchResultsScreen';
import {CategoryProductsScreen} from './src/screens/CategoryProductsScreen';
import {NotificationsScreen} from './src/screens/NotificationsScreen';
import {SplashScreen} from './src/screens/SplashScreen';
import {SkeletonBlock} from './src/components/SkeletonBlock';
import {getOrCreateCustomerIdentity} from './src/utils/customerIdentity';
import {saveRecentOrderSnapshot} from './src/utils/recentOrder';
import {CustomerServiceScreen} from './src/screens/CustomerServiceScreen';
import {PolicyScreen} from './src/screens/PolicyScreen';

type CategoryProductsOverlay = {
  name: 'categoryProducts';
  handle: string;
  title: string;
  path?: Array<{title: string; handle?: string | null}>;
};

type OverlayRoute =
  | {
      name: 'product';
      handle: string;
      fromCategoryProducts?: CategoryProductsOverlay;
    }
  | {name: 'checkout'; checkoutUrl: string}
  | {name: 'confirmation'}
  | {name: 'notifications'}
  | {name: 'login'}
  | {name: 'signup'}
  | {name: 'addresses'}
  | {name: 'orders'}
  | {name: 'searchResults'; query: string; tab: 'products' | 'collections'}
  | {name: 'customerService'}
  | {name: 'policy'; type: 'privacy' | 'terms' | 'refund' | 'shipping'}
  | {name: 'cart'}
  | CategoryProductsOverlay
  | null;

const BACK_GESTURE_EDGE_WIDTH = 32;
const BACK_GESTURE_TRIGGER_DISTANCE = 96;

function SwipeBackOverlay({
  backgroundColor,
  children,
  enabled,
  onBack,
}: {
  backgroundColor: string;
  children: React.ReactNode;
  enabled: boolean;
  onBack: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const {width} = useWindowDimensions();

  useEffect(() => {
    translateX.setValue(0);
  }, [enabled, translateX]);

  const resetPosition = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 0,
    }).start();
  }, [translateX]);

  const completeBack = useCallback(() => {
    Animated.timing(translateX, {
      toValue: width,
      duration: 180,
      useNativeDriver: true,
    }).start(({finished}) => {
      translateX.setValue(0);
      if (finished) {
        onBack();
      }
    });
  }, [onBack, translateX, width]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          enabled &&
          Platform.OS === 'ios' &&
          gestureState.x0 <= BACK_GESTURE_EDGE_WIDTH &&
          gestureState.dx > 8 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5,
        onPanResponderMove: (_, gestureState) => {
          translateX.setValue(Math.max(0, gestureState.dx));
        },
        onPanResponderRelease: (_, gestureState) => {
          if (
            gestureState.dx >= BACK_GESTURE_TRIGGER_DISTANCE ||
            gestureState.vx >= 0.75
          ) {
            completeBack();
            return;
          }
          resetPosition();
        },
        onPanResponderTerminate: resetPosition,
      }),
    [completeBack, enabled, resetPosition, translateX],
  );

  return (
    <Animated.View
      style={[styles.overlay, {backgroundColor}, {transform: [{translateX}]}]}
      {...(enabled && Platform.OS === 'ios' ? panResponder.panHandlers : {})}>
      {children}
    </Animated.View>
  );
}

function AppShell() {
  const {customer} = useAuth();
  const {cart, clearCart} = useCart();
  const {lang, t} = useI18n();
  const {colors} = useTheme();
  const {height: windowHeight} = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [overlayStack, setOverlayStack] = useState<OverlayRoute[]>([]);
  const overlay =
    overlayStack.length > 0 ? overlayStack[overlayStack.length - 1] : null;
  const [guestId, setGuestId] = useState<string | null>(null);
  const [homeLoaded, setHomeLoaded] = useState(false);
  const [offlinePopupVisible, setOfflinePopupVisible] = useState(false);
  const [apiRefreshSeed, setApiRefreshSeed] = useState(0);
  const homeLoadFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const connectivityCheckRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const wasOfflineRef = useRef(false);
  const previousTabRef = useRef<TabKey>('home');
  const currentTabRef = useRef<TabKey>('home');
  const isBackNavigationRef = useRef(false);
  const previousOverlayRef = useRef<OverlayRoute>(null);

  useEffect(() => {
    getOrCreateCustomerIdentity()
      .then(setGuestId)
      .catch(() => {});
  }, []);

  useEffect(() => {
    homeLoadFallbackRef.current = setTimeout(() => {
      setHomeLoaded(true);
    }, 6000);
    return () => {
      if (homeLoadFallbackRef.current) {
        clearTimeout(homeLoadFallbackRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (homeLoaded && homeLoadFallbackRef.current) {
      clearTimeout(homeLoadFallbackRef.current);
      homeLoadFallbackRef.current = null;
    }
  }, [homeLoaded]);

  const checkNetworkConnectivity = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch('https://clients3.google.com/generate_204', {
        method: 'GET',
        cache: 'no-store',
      });
      return response.ok;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const refreshConnectivity = async () => {
      const online = await checkNetworkConnectivity();
      if (mounted) {
        if (online) {
          setOfflinePopupVisible(false);
          if (wasOfflineRef.current) {
            wasOfflineRef.current = false;
            // Force visible screens to remount and re-run API bootstrap effects.
            setApiRefreshSeed(prev => prev + 1);
          }
        } else {
          wasOfflineRef.current = true;
          setOfflinePopupVisible(true);
        }
      }
    };

    refreshConnectivity().catch(() => {});
    connectivityCheckRef.current = setInterval(() => {
      refreshConnectivity().catch(() => {});
    }, 7000);

    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshConnectivity().catch(() => {});
      }
    });

    return () => {
      mounted = false;
      if (connectivityCheckRef.current) {
        clearInterval(connectivityCheckRef.current);
      }
      appStateSub.remove();
    };
  }, [checkNetworkConnectivity]);

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (!url) {
        return;
      }

      // Match https://agritura.shop/products/handle
      const webMatch = url.match(/agritura\.shop\/products\/([^/?#]+)/i);
      if (webMatch && webMatch[1]) {
        onOpenProduct(webMatch[1]);
        return;
      }

      // Match agritura://product/handle
      const appMatch = url.match(/agritura:\/\/product\/([^/?#]+)/i);
      if (appMatch && appMatch[1]) {
        onOpenProduct(appMatch[1]);
        return;
      }
    };

    Linking.getInitialURL().then(url => {
      if (url) {
        handleUrl(url);
      }
    });

    const sub = Linking.addEventListener('url', ({url}) => {
      handleUrl(url);
    });

    return () => sub.remove();
  }, []);

  const resolvedCustomerId = customer?.id ?? guestId;
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;
  const bottomTabInset =
    Platform.OS === 'android' ? Math.max(androidBottomInset, 14) : 0;
  const showHomeLayer = activeTab === 'home' && !overlay && homeLoaded;
  const showBottomTabs = homeLoaded && !overlay;
  const overlayRefreshKey = useMemo(() => {
    if (!overlay) {
      return 'none';
    }
    switch (overlay.name) {
      case 'product':
        return `product:${overlay.handle}`;
      case 'checkout':
        return `checkout:${overlay.checkoutUrl}`;
      case 'searchResults':
        return `search:${overlay.tab}:${overlay.query}`;
      case 'categoryProducts':
        return `category:${overlay.handle}`;
      case 'policy':
        return `policy:${overlay.type}:${lang}`;
      default:
        return overlay.name;
    }
  }, [lang, overlay]);

  const openNetworkSettings = () => {
    Linking.openSettings().catch(() => {});
  };

  const pushOverlay = useCallback((route: OverlayRoute) => {
    if (!route) return;
    setOverlayStack(prev => [...prev, route]);
  }, []);

  const popOverlay = useCallback(() => {
    setOverlayStack(prev => prev.slice(0, -1));
  }, []);

  const resetOverlay = useCallback((route: OverlayRoute = null) => {
    setOverlayStack(route ? [route] : []);
  }, []);

  const onOpenProduct = (handle: string) =>
    pushOverlay({name: 'product', handle});

  useEffect(() => {
    if (overlay) {
      return;
    }

    if (currentTabRef.current !== activeTab) {
      if (isBackNavigationRef.current) {
        previousTabRef.current = 'home';
        isBackNavigationRef.current = false;
      } else {
        previousTabRef.current = currentTabRef.current;
      }
      currentTabRef.current = activeTab;
    }
  }, [activeTab, overlay]);

  const handleOverlayBack = useCallback(() => {
    popOverlay();
  }, [popOverlay]);

  const handleSystemBack = useCallback(() => {
    if (offlinePopupVisible || !homeLoaded) {
      return true;
    }

    if (overlay) {
      handleOverlayBack();
      return true;
    }

    if (activeTab !== 'home') {
      const nextTab =
        previousTabRef.current !== activeTab ? previousTabRef.current : 'home';
      isBackNavigationRef.current = true;
      setActiveTab(nextTab);
      return true;
    }

    return false;
  }, [activeTab, handleOverlayBack, homeLoaded, offlinePopupVisible, overlay]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleSystemBack,
    );

    return () => {
      subscription.remove();
    };
  }, [handleSystemBack]);

  const overlayAllowsBackGesture = useMemo(() => {
    if (!overlay || Platform.OS !== 'ios') {
      return false;
    }

    return overlay.name !== 'confirmation';
  }, [overlay]);

  const tabScreen = useMemo(() => {
    switch (activeTab) {
      case 'wishlist':
        return (
          <WishlistScreen
            onOpenProduct={onOpenProduct}
            onOpenCart={() => setActiveTab('cart')}
          />
        );
      case 'category':
        return (
          <CategoryScreen
            onOpenProduct={onOpenProduct}
            onOpenCategoryProducts={(handle, title, path) =>
              pushOverlay({name: 'categoryProducts', handle, title, path})
            }
          />
        );
      case 'cart':
        return (
          <CartScreen
            onCheckout={checkoutUrl =>
              pushOverlay({name: 'checkout', checkoutUrl})
            }
            onOpenProduct={onOpenProduct}
          />
        );
      case 'profile':
        return (
          <AccountScreen
            onGoLogin={() => pushOverlay({name: 'login'})}
            onGoSignup={() => pushOverlay({name: 'signup'})}
            onOpenAddresses={() => pushOverlay({name: 'addresses'})}
            onOpenOrders={() => pushOverlay({name: 'orders'})}
            onOpenNotifications={() => pushOverlay({name: 'notifications'})}
            onOpenCustomerService={() => pushOverlay({name: 'customerService'})}
            onOpenPolicy={type => pushOverlay({name: 'policy', type})}
          />
        );
      default:
        return null;
    }
  }, [activeTab]);

  const overlayScreen = useMemo(() => {
    if (!overlay) {
      return null;
    }
    switch (overlay.name) {
      case 'product':
        return (
          <ProductDetailScreen
            handle={overlay.handle}
            breadcrumbPath={overlay.fromCategoryProducts?.path}
            onOpenBreadcrumb={(index, node) => {
              if (!overlay.fromCategoryProducts || !node.handle) {
                return;
              }
              const fullPath = overlay.fromCategoryProducts.path ?? [];
              const nextPath = fullPath.slice(0, index + 1);
              pushOverlay({
                name: 'categoryProducts',
                handle: node.handle,
                title: node.title,
                path: nextPath.length
                  ? nextPath
                  : [{title: node.title, handle: node.handle}],
              });
            }}
            onBack={handleOverlayBack}
            onOpenCart={() => {
              pushOverlay({name: 'cart'});
            }}
            onOpenProduct={handle =>
              pushOverlay({
                name: 'product',
                handle,
                fromCategoryProducts: overlay.fromCategoryProducts,
              })
            }
          />
        );
      case 'checkout':
        return (
          <CheckoutScreen
            checkoutUrl={overlay.checkoutUrl}
            onBack={handleOverlayBack}
            onPaid={() => {
              const cartSnapshot = cart;
              const subtotal = Number(cart?.cost.subtotalAmount.amount ?? 0);
              if (resolvedCustomerId) {
                if (subtotal > 0) {
                  recordCheckoutLoyalty(
                    resolvedCustomerId,
                    subtotal,
                    `order_${Date.now()}`,
                  ).catch(() => {});
                }
              }
              if (cartSnapshot) {
                saveRecentOrderSnapshot(cartSnapshot, resolvedCustomerId).catch(
                  () => {},
                );
              }
              clearCart().catch(() => {});
              Alert.alert(t('orderConfirmed'), t('thankYouPlaced'), [
                {
                  text: t('ok'),
                  onPress: () => {
                    resetOverlay();
                    setActiveTab('home');
                  },
                },
              ]);
            }}
          />
        );
      case 'confirmation':
        return (
          <OrderConfirmationScreen
            onContinue={() => {
              resetOverlay();
              setActiveTab('home');
            }}
          />
        );
      case 'notifications':
        return <NotificationsScreen onBack={handleOverlayBack} />;
      case 'login':
        return (
          <LoginScreen
            onGoAccount={() => {
              resetOverlay();
              setActiveTab('profile');
            }}
            onGoSignup={() => pushOverlay({name: 'signup'})}
            onReturnToShop={() => {
              resetOverlay();
              setActiveTab('home');
            }}
          />
        );
      case 'signup':
        return (
          <SignupScreen
            onGoAccount={() => {
              resetOverlay();
              setActiveTab('profile');
            }}
            onGoLogin={() => pushOverlay({name: 'login'})}
            onReturnToShop={() => {
              resetOverlay();
              setActiveTab('home');
            }}
          />
        );
      case 'addresses':
        return <AddressesScreen onBack={handleOverlayBack} />;
      case 'orders':
        return (
          <OrdersScreen
            onBack={handleOverlayBack}
            onGoCart={() => {
              resetOverlay();
              setActiveTab('cart');
            }}
            onOpenProduct={handle => pushOverlay({name: 'product', handle})}
          />
        );
      case 'searchResults':
        return (
          <SearchResultsScreen
            query={overlay.query}
            tab={overlay.tab}
            onBack={handleOverlayBack}
            onOpenCart={() => {
              pushOverlay({name: 'cart'});
            }}
            onOpenProduct={handle => pushOverlay({name: 'product', handle})}
          />
        );
      case 'categoryProducts':
        return (
          <CategoryProductsScreen
            handle={overlay.handle}
            title={overlay.title}
            path={overlay.path}
            onBack={handleOverlayBack}
            onOpenCart={() => {
              pushOverlay({name: 'cart'});
            }}
            onOpenProduct={(handle, sourceState) =>
              pushOverlay({
                name: 'product',
                handle,
                fromCategoryProducts: {
                  name: 'categoryProducts',
                  handle: sourceState?.handle ?? overlay.handle,
                  title: sourceState?.title ?? overlay.title,
                  path: sourceState?.path ?? overlay.path,
                },
              })
            }
          />
        );
      case 'customerService':
        return <CustomerServiceScreen onBack={handleOverlayBack} />;
      case 'policy':
        return <PolicyScreen type={overlay.type} onBack={handleOverlayBack} />;
      case 'cart':
        return (
          <CartScreen
            onCheckout={checkoutUrl =>
              pushOverlay({name: 'checkout', checkoutUrl})
            }
            onOpenProduct={handle => pushOverlay({name: 'product', handle})}
          />
        );
      default:
        return null;
    }
  }, [cart, clearCart, handleOverlayBack, overlay, resolvedCustomerId, t]);

  return (
    <View style={[styles.root, {backgroundColor: colors.background}]}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={colors.background}
        translucent={false}
      />
      <SafeAreaView
        style={[
          styles.contentSafeArea,
          {backgroundColor: colors.background},
          Platform.OS === 'android'
            ? {
                paddingTop: androidTopInset,
              }
            : null,
        ]}>
        <View
          key={`tab-${apiRefreshSeed}`}
          style={[styles.content, {backgroundColor: colors.background}]}>
          <View
            style={showHomeLayer ? styles.tabVisible : styles.tabHidden}
            pointerEvents={showHomeLayer ? 'auto' : 'none'}>
            <HomeScreen
              onOpenProduct={onOpenProduct}
              onOpenAccount={() => pushOverlay({name: 'notifications'})}
              onOpenCart={() => setActiveTab('cart')}
              onOpenOrders={() => pushOverlay({name: 'orders'})}
              onOpenCategoryProducts={(handle, title, path) =>
                pushOverlay({name: 'categoryProducts', handle, title, path})
              }
              onInitialLoadComplete={() => setHomeLoaded(true)}
              onOpenSearchResults={(tab, query) =>
                pushOverlay({name: 'searchResults', tab, query})
              }
            />
          </View>
          {activeTab !== 'home' && !overlay && homeLoaded ? (
            <View style={styles.tabVisible}>{tabScreen}</View>
          ) : null}
        </View>
        {overlay ? (
          <SwipeBackOverlay
            key={`overlay-${overlayRefreshKey}-${apiRefreshSeed}`}
            backgroundColor={colors.background}
            enabled={overlayAllowsBackGesture}
            onBack={handleOverlayBack}>
            {overlayScreen}
          </SwipeBackOverlay>
        ) : null}
        {!homeLoaded ? (
          <View style={styles.splashOverlay}>
            <SplashScreen />
          </View>
        ) : null}
        {offlinePopupVisible ? (
          <View style={styles.offlineSkeletonOverlay} pointerEvents="none">
            <View style={styles.offlineSkeletonHeader}>
              <SkeletonBlock
                height={42}
                borderRadius={12}
                style={styles.offlineSkeletonLogo}
              />
              <SkeletonBlock
                height={42}
                borderRadius={10}
                style={styles.offlineSkeletonSearch}
              />
              <SkeletonBlock
                height={42}
                borderRadius={12}
                style={styles.offlineSkeletonCart}
              />
            </View>
            <View style={styles.offlineSkeletonBody}>
              <SkeletonBlock
                height={130}
                borderRadius={14}
                style={styles.offlineSkeletonGap}
              />
              <SkeletonBlock
                height={22}
                width="40%"
                borderRadius={8}
                style={styles.offlineSkeletonGap}
              />
              <View style={styles.offlineSkeletonCards}>
                {Array.from({length: 4}).map((_, index) => (
                  <View
                    key={`offline-card-${index}`}
                    style={styles.offlineSkeletonCard}>
                    <SkeletonBlock height={112} borderRadius={10} />
                    <SkeletonBlock
                      height={12}
                      borderRadius={6}
                      style={styles.offlineSkeletonLine}
                    />
                    <SkeletonBlock
                      height={12}
                      width="55%"
                      borderRadius={6}
                      style={styles.offlineSkeletonLine}
                    />
                  </View>
                ))}
              </View>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
      {showBottomTabs ? (
        <BottomTabs
          active={activeTab}
          onChange={setActiveTab}
          bottomInset={bottomTabInset}
        />
      ) : null}
      <Modal
        visible={offlinePopupVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {}}>
        <View style={styles.networkModalBackdrop}>
          <View style={styles.networkModalCard}>
            <View style={styles.networkModalContent}>
              <View style={styles.networkModalIconWrap}>
                <MaterialCommunityIcons
                  name="wifi-off"
                  size={70}
                  color="#1D7A43"
                />
              </View>
              <Text style={styles.networkModalTitle}>
                {t('networkIssueTitle')}
              </Text>
              <Text style={styles.networkModalText}>
                {t('networkIssueMessage')}
              </Text>
              <View style={styles.networkModalActions}>
                <TouchableOpacity
                  style={styles.networkModalPrimaryBtn}
                  onPress={openNetworkSettings}>
                  <Text style={styles.networkModalPrimaryBtnText}>
                    {t('openNetworkSettings')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.networkModalSecondaryBtn}
                  onPress={async () => {
                    const online = await checkNetworkConnectivity();
                    if (online) {
                      setOfflinePopupVisible(false);
                      if (wasOfflineRef.current) {
                        wasOfflineRef.current = false;
                        setApiRefreshSeed(prev => prev + 1);
                      }
                    } else {
                      wasOfflineRef.current = true;
                      setOfflinePopupVisible(true);
                    }
                  }}>
                  <Text style={styles.networkModalSecondaryBtnText}>
                    {t('tryAgain')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function AppDataBridge() {
  const {customer} = useAuth();
  const {items} = useWishlist();
  const {cart} = useCart();
  const [guestId, setGuestId] = useState<string | null>(null);
  const wishlistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getOrCreateCustomerIdentity()
      .then(setGuestId)
      .catch(() => {});
  }, []);

  const resolvedCustomerId = customer?.id ?? guestId;

  useEffect(() => {
    if (!resolvedCustomerId) {
      return;
    }
    if (wishlistTimerRef.current) {
      clearTimeout(wishlistTimerRef.current);
    }
    wishlistTimerRef.current = setTimeout(() => {
      syncCustomerWishlist(
        resolvedCustomerId,
        items.map(item => ({
          id: item.id,
          handle: item.handle,
          title: item.title,
          price: item.priceRange.minVariantPrice.amount,
          currency: item.priceRange.minVariantPrice.currencyCode,
        })),
      ).catch(() => {});
    }, 450);
  }, [items, resolvedCustomerId]);

  useEffect(() => {
    if (!resolvedCustomerId || !cart) {
      return;
    }
    if (cartTimerRef.current) {
      clearTimeout(cartTimerRef.current);
    }
    cartTimerRef.current = setTimeout(() => {
      syncCustomerCart(resolvedCustomerId, {
        lines: cart.lines.map(line => ({
          id: line.id,
          quantity: line.quantity,
          productTitle: line.merchandise.product.title,
          variantTitle: line.merchandise.title,
          price: line.merchandise.price.amount,
        })),
        subtotal: Number(cart.cost.subtotalAmount.amount ?? 0),
        currency: cart.cost.subtotalAmount.currencyCode,
      }).catch(() => {});
    }, 450);
  }, [cart, resolvedCustomerId]);

  return null;
}

function LanguageGate() {
  const {initialized, hasSelectedLanguage} = useI18n();
  const {colors} = useTheme();
  const [ready, setReady] = useState(false);

  if (!initialized) {
    return <View style={[styles.root, {backgroundColor: colors.background}]} />;
  }

  if (!hasSelectedLanguage && !ready) {
    return <LanguageSelectionScreen onDone={() => setReady(true)} />;
  }

  return <AppShell />;
}

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <PoliciesProvider>
            <CartProvider>
              <NotificationProvider>
                <WishlistProvider>
                  <AppDataBridge />
                  <LanguageGate />
                </WishlistProvider>
              </NotificationProvider>
            </CartProvider>
          </PoliciesProvider>
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#F6F8F3'},
  contentSafeArea: {flex: 1},
  content: {flex: 1},
  tabVisible: {flex: 1},
  tabHidden: {display: 'none'},
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F6F8F3',
  },
  splashOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  offlineSkeletonOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F6F8F3',
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  offlineSkeletonHeader: {flexDirection: 'row', alignItems: 'center'},
  offlineSkeletonLogo: {width: 42},
  offlineSkeletonSearch: {flex: 1, marginHorizontal: 10},
  offlineSkeletonCart: {width: 42},
  offlineSkeletonBody: {marginTop: 12},
  offlineSkeletonGap: {marginTop: 10},
  offlineSkeletonCards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  offlineSkeletonCard: {
    width: '48%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7E3DB',
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  offlineSkeletonLine: {marginTop: 8},
  networkModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 16, 11, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  networkModalCard: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(7, 16, 11, 0.22)',
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  networkModalContent: {
    width: '100%',
    height: '80%',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    justifyContent: 'center',
    borderRadius: 10,
  },
  networkModalIconWrap: {
    width: 130,
    height: 130,
    borderRadius: 30,
    backgroundColor: '#E4F1E9',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 24,
  },
  networkModalTitle: {fontSize: 18, fontWeight: '800', color: '#173728'},
  networkModalText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: '#436050',
  },
  networkModalActions: {marginTop: 14, flexDirection: 'row'},
  networkModalPrimaryBtn: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#1D7A43',
    paddingVertical: 11,
    alignItems: 'center',
  },
  networkModalPrimaryBtnText: {color: '#FFFFFF', fontWeight: '800'},
  networkModalSecondaryBtn: {
    marginLeft: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CFE0D6',
    backgroundColor: '#F6FBF8',
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  networkModalSecondaryBtnText: {color: '#325748', fontWeight: '700'},
});
