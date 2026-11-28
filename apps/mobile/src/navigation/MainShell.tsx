import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  View
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenInsetsProvider } from '../context/screen-insets-context';
import { TAB_BAR_FLOAT_GAP, TAB_BAR_SIDE_INSET } from '../hooks/use-screen-insets';

import { AppHeader } from '../components/AppHeader';
import { AnimatedKeyboardLift } from '../components/KeyboardInsets';
import { ChatThreadBar } from '../components/ChatThreadBar';
import { ScreenTransition, type ScreenTransitionKind } from '../components/ScreenTransition';
import { AuthGateModal } from '../components/AuthGateModal';
import { BottomTabBar } from '../components/BottomTabBar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ExitAppModal } from '../components/ExitAppModal';
import { NetworkStatusBar } from '../components/NetworkStatusBar';
import { SideDrawer } from '../components/SideDrawer';
import { SystemNavBackdrop } from '../components/SystemNavBackdrop';
import { SystemStatusBackdrop } from '../components/SystemStatusBackdrop';
import { AssistantChatWidget } from '../components/assistant/AssistantChatWidget';
import { NotificationPermissionModal } from '../components/NotificationPermissionModal';
import { connectChatRealtime, connectNotificationsRealtime, disconnectChatRealtime, useAuthStore, useChatStore, useNotificationsStore } from '../stores';
import {
  getMobilePushPermissionStatus,
  hasPromptedPushPermission,
  markPushPermissionPrompted,
  registerMobilePushToken
} from '../lib/push-registration';
import { useI18n } from '../i18n';
import { registerBannerAdOpener, type BannerAdTarget } from '../lib/banner-ad-nav';
import { AddOfferScreen } from '../screens/AddOfferScreen';
import { BannerAdRequestScreen } from '../screens/BannerAdRequestScreen';
import { AddStoreScreen } from '../screens/AddStoreScreen';
import { MyStoreScreen } from '../screens/MyStoreScreen';
import { AuthScreen } from '../screens/AuthScreen';
import { CompleteProfileScreen } from '../screens/CompleteProfileScreen';
import { ChatConversationScreen } from '../screens/ChatConversationScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { FavoritesScreen } from '../screens/FavoritesScreen';
import { GlobalSearchScreen } from '../screens/GlobalSearchScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { MyOffersScreen } from '../screens/MyOffersScreen';
import { CategoryOffersScreen } from '../screens/CategoryOffersScreen';
import { OffersScreen } from '../screens/OffersScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { LegalScreen } from '../screens/LegalScreen';
import { ListingDetailScreen } from '../screens/ListingDetailScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { NewsScreen } from '../screens/NewsScreen';
import { ArticleDetailScreen } from '../screens/ArticleDetailScreen';
import { LandmarkDetailScreen } from '../screens/LandmarkDetailScreen';
import { LandmarksScreen } from '../screens/LandmarksScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SellerProfileScreen } from '../screens/SellerProfileScreen';
import { StoreDetailScreen } from '../screens/StoreDetailScreen';
import { StoresBrowseScreen } from '../screens/StoresBrowseScreen';
import type { ScreenName } from '../types';
import { colors } from '../theme';

const tabScreens: ScreenName[] = ['home', 'offers', 'myOffers', 'chat'];
const protectedScreens: ScreenName[] = ['myOffers', 'chat', 'addOffer', 'addStore', 'myStore', 'notifications', 'bannerAd'];

type TabKey = (typeof tabScreens)[number];

export function MainShell() {
  const { t, isRtl } = useI18n();
  const safeInsets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const acknowledgeSessionExpired = useAuthStore((state) => state.acknowledgeSessionExpired);
  const logout = useAuthStore((state) => state.logout);
  const chatUnreadCount = useChatStore((state) => state.unreadCount);
  const notificationUnreadCount = useNotificationsStore((state) => state.unreadCount);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [pushPermissionOpen, setPushPermissionOpen] = useState(false);
  const [screen, setScreen] = useState<ScreenName>('home');
  const [lastTab, setLastTab] = useState<TabKey>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [pendingScreen, setPendingScreen] = useState<ScreenName | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedStoreSlug, setSelectedStoreSlug] = useState<string | null>(null);
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(null);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string | null>(null);
  const [bannerAdTarget, setBannerAdTarget] = useState<BannerAdTarget>({});
  const [navTransition, setNavTransition] = useState<ScreenTransitionKind>('tab');
  const drawerOpenRef = useRef(drawerOpen);
  const screenHistoryRef = useRef<ScreenName[]>(['home']);
  drawerOpenRef.current = drawerOpen;

  const pushScreen = (next: ScreenName) => {
    if (next === screen) return;
    setNavTransition('push');
    screenHistoryRef.current = [...screenHistoryRef.current, next];
    setScreen(next);
  };

  const resetToTab = (next: TabKey) => {
    setLastTab(next);
    setNavTransition('tab');
    screenHistoryRef.current = [next];
    setScreen(next);
  };

  const navigate = (next: ScreenName) => {
    if (needsProfileCompletion && next !== 'completeProfile' && next !== 'login' && next !== 'register') {
      setPendingScreen(next);
      pushScreen('completeProfile');
      return;
    }

    if (protectedScreens.includes(next) && !user) {
      setPendingScreen(next);
      setAuthGateOpen(true);
      return;
    }

    if (tabScreens.includes(next)) {
      resetToTab(next as TabKey);
      return;
    }

    pushScreen(next);
  };

  const openListingDetail = (listingId: string) => {
    if (screen === 'listingDetail' && selectedListingId !== listingId) {
      setNavTransition('push');
    }
    setSelectedListingId(listingId);
    if (screen !== 'listingDetail') {
      pushScreen('listingDetail');
    }
  };

  const openChatConversation = (conversationId: string) => {
    setSelectedConversationId(conversationId);
    if (screen !== 'chatConversation') {
      pushScreen('chatConversation');
    }
  };

  const openCategoryOffers = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    if (screen !== 'categoryOffers') {
      pushScreen('categoryOffers');
    }
  };

  const openArticleDetail = (slug: string) => {
    setSelectedArticleSlug(slug);
    if (screen !== 'articleDetail') {
      pushScreen('articleDetail');
    }
  };

  const openLandmarkDetail = (idOrSlug: string) => {
    if (screen === 'landmarkDetail' && selectedLandmarkId !== idOrSlug) {
      setNavTransition('push');
    }
    setSelectedLandmarkId(idOrSlug);
    if (screen !== 'landmarkDetail') {
      pushScreen('landmarkDetail');
    }
  };

  const openStoreDetail = (slug: string) => {
    if (screen === 'storeDetail' && selectedStoreSlug !== slug) {
      setNavTransition('push');
    }
    setSelectedStoreSlug(slug);
    if (screen !== 'storeDetail') {
      pushScreen('storeDetail');
    }
  };

  const openSellerProfile = (sellerId: string) => {
    if (screen === 'sellerProfile' && selectedSellerId !== sellerId) {
      setNavTransition('push');
    }
    setSelectedSellerId(sellerId);
    if (screen !== 'sellerProfile') {
      pushScreen('sellerProfile');
    }
  };

  const goBack = () => {
    if (screenHistoryRef.current.length <= 1) return false;
    setNavTransition('pop');
    const previous = screenHistoryRef.current.slice(0, -1);
    screenHistoryRef.current = previous;
    const target = previous[previous.length - 1] ?? 'home';
    setScreen(target);
    if (target !== 'listingDetail') setSelectedListingId(null);
    if (target !== 'chatConversation') setSelectedConversationId(null);
    if (target !== 'categoryOffers') setSelectedCategoryId(null);
    if (target !== 'storeDetail') setSelectedStoreSlug(null);
    if (target !== 'sellerProfile') setSelectedSellerId(null);
    if (target !== 'landmarkDetail') setSelectedLandmarkId(null);
    if (tabScreens.includes(target)) setLastTab(target as TabKey);
    return true;
  };

  const handleAuthSuccess = (options?: { profileCompleted?: boolean }) => {
    if (options?.profileCompleted === false) {
      pushScreen('completeProfile');
      return;
    }

    setAuthGateOpen(false);

    if (pendingScreen) {
      const next = pendingScreen;
      setPendingScreen(null);
      if (tabScreens.includes(next)) {
        resetToTab(next as TabKey);
      } else {
        setNavTransition('push');
        const withoutAuth = screenHistoryRef.current.filter((name) => name !== 'login' && name !== 'register');
        screenHistoryRef.current =
          withoutAuth[withoutAuth.length - 1] === next ? withoutAuth : [...withoutAuth, next];
        setScreen(next);
      }
      return;
    }

    // Session-expiry / guest login: pop auth and restore the previous screen.
    const top = screenHistoryRef.current[screenHistoryRef.current.length - 1];
    if (top === 'login' || top === 'register' || top === 'completeProfile') {
      goBack();
      return;
    }

    resetToTab('home');
  };

  const needsProfileCompletion = Boolean(user && user.profileCompleted === false);

  useEffect(() => {
    if (!isHydrated || !accessToken || !user) return;
    if (user.profileCompleted === false && screen !== 'completeProfile' && screen !== 'login' && screen !== 'register') {
      pushScreen('completeProfile');
    }
  }, [accessToken, isHydrated, screen, user?.profileCompleted]);

  useEffect(() => {
    if (!isHydrated || !sessionExpired) return;
    acknowledgeSessionExpired();
    if (screen === 'login' || screen === 'register') return;
    // Remember current screen so login success can restore it (and listing/chat ids stay in state).
    setPendingScreen(screen);
    pushScreen('login');
  }, [acknowledgeSessionExpired, isHydrated, screen, sessionExpired]);

  useEffect(() => {
    if (!accessToken) {
      disconnectChatRealtime();
      setPushPermissionOpen(false);
      return;
    }

    connectChatRealtime();
    connectNotificationsRealtime();

    let cancelled = false;
    void (async () => {
      const status = await getMobilePushPermissionStatus();
      if (cancelled) return;

      if (status === 'granted') {
        void registerMobilePushToken({ requestPermission: false });
        return;
      }

      if (status !== 'undetermined') return;

      const prompted = await hasPromptedPushPermission();
      if (!cancelled && !prompted) {
        setPushPermissionOpen(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    if (screen === 'notifications' && accessToken) {
      void useNotificationsStore.getState().refresh();
    }
  }, [screen, accessToken]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exitConfirmOpen) {
        setExitConfirmOpen(false);
        return true;
      }
      if (logoutConfirmOpen) {
        setLogoutConfirmOpen(false);
        return true;
      }
      if (pushPermissionOpen) {
        setPushPermissionOpen(false);
        void markPushPermissionPrompted();
        return true;
      }
      if (drawerOpenRef.current) {
        setDrawerOpen(false);
        return true;
      }
      if (authGateOpen) {
        setAuthGateOpen(false);
        setPendingScreen(null);
        return true;
      }
      if (goBack()) return true;

      // Root of current stack: return to home from other tabs before exiting.
      if (screen !== 'home') {
        resetToTab('home');
        return true;
      }

      setExitConfirmOpen(true);
      return true;
    });

    return () => subscription.remove();
  }, [authGateOpen, exitConfirmOpen, logoutConfirmOpen, pushPermissionOpen, screen]);

  const tabBarActiveScreen = tabScreens.includes(screen) ? screen : lastTab;
  const isChatConversation = screen === 'chatConversation';
  const hideTabBar =
    isChatConversation ||
    screen === 'articleDetail' ||
    screen === 'completeProfile' ||
    screen === 'login' ||
    screen === 'register';
  const hideAppHeader = isChatConversation;
  const hideAssistant =
    isChatConversation || screen === 'login' || screen === 'register' || screen === 'completeProfile';

  useEffect(() => {
    registerBannerAdOpener((target) => {
      setBannerAdTarget(target);
      navigate('bannerAd');
    });
    return () => registerBannerAdOpener(null);
  });

  const homeScreenProps = {
    onBrowseOffers: () => navigate('offers'),
    onListingPress: openListingDetail,
    onCategoryPress: openCategoryOffers,
    onCreateStore: () => navigate('addStore'),
    onBrowseNews: () => navigate('news'),
    onArticlePress: openArticleDetail,
    onOpenTerms: () => pushScreen('terms'),
    onOpenPrivacy: () => pushScreen('privacy'),
    onOpenRefund: () => pushScreen('refund'),
    onBrowseStores: () => pushScreen('storesBrowse'),
    onStorePress: openStoreDetail,
    onDestinationPress: openLandmarkDetail,
    onBrowseLandmarks: () => pushScreen('landmarks'),
    onAddListing: () => navigate('addOffer')
  };

  const content = useMemo(() => {
    switch (screen) {
      case 'home':
        return <HomeScreen {...homeScreenProps} />;
      case 'categoryOffers':
        return selectedCategoryId ? (
          <CategoryOffersScreen
            key={selectedCategoryId}
            categoryId={selectedCategoryId}
            onListingPress={openListingDetail}
            onStorePress={openStoreDetail}
          />
        ) : (
          <HomeScreen {...homeScreenProps} />
        );
      case 'storesBrowse':
        return <StoresBrowseScreen onStorePress={openStoreDetail} onAddStore={() => navigate('addStore')} />;
      case 'storeDetail':
        return selectedStoreSlug ? (
          <StoreDetailScreen slug={selectedStoreSlug} onListingPress={openListingDetail} />
        ) : (
          <StoresBrowseScreen onStorePress={openStoreDetail} onAddStore={() => navigate('addStore')} />
        );
      case 'sellerProfile':
        return selectedSellerId ? (
          <SellerProfileScreen sellerId={selectedSellerId} onListingPress={openListingDetail} />
        ) : (
          <HomeScreen {...homeScreenProps} />
        );
      case 'offers':
        return <OffersScreen onListingPress={openListingDetail} onStorePress={openStoreDetail} />;
      case 'myOffers':
        return <MyOffersScreen onListingPress={openListingDetail} onStorePress={openStoreDetail} />;
      case 'chat':
        return <ChatScreen onConversationPress={openChatConversation} />;
      case 'chatConversation':
        return selectedConversationId ? (
          <ChatConversationScreen
            conversationId={selectedConversationId}
            onBack={goBack}
            onOpenListing={openListingDetail}
          />
        ) : (
          <ChatScreen onConversationPress={openChatConversation} />
        );
      case 'addOffer':
        return <AddOfferScreen onPublished={() => resetToTab('myOffers')} />;
      case 'addStore':
        return <AddStoreScreen onCreated={() => pushScreen('myStore')} onAlreadyHasStore={() => pushScreen('myStore')} />;
      case 'myStore':
        return (
          <MyStoreScreen
            onCreateStore={() => pushScreen('addStore')}
            onOpenListing={openListingDetail}
            onAddListing={() => navigate('addOffer')}
          />
        );
      case 'login':
        return (
          <AuthScreen
            mode="login"
            onSwitchMode={() => {
              setNavTransition('push');
              screenHistoryRef.current = [...screenHistoryRef.current.slice(0, -1), 'register'];
              setScreen('register');
            }}
            onSuccess={handleAuthSuccess}
          />
        );
      case 'register':
        return (
          <AuthScreen
            mode="register"
            onSwitchMode={() => {
              setNavTransition('push');
              screenHistoryRef.current = [...screenHistoryRef.current.slice(0, -1), 'login'];
              setScreen('login');
            }}
            onSuccess={handleAuthSuccess}
          />
        );
      case 'completeProfile':
        return (
          <CompleteProfileScreen
            onSuccess={() => handleAuthSuccess({ profileCompleted: true })}
            onNeedsLogin={() => pushScreen('login')}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            onLogin={() => pushScreen('login')}
            onManageStore={() => pushScreen('myStore')}
            onCreateStore={() => pushScreen('addStore')}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            onOpenTerms={() => pushScreen('terms')}
            onOpenPrivacy={() => pushScreen('privacy')}
            onOpenRefund={() => pushScreen('refund')}
          />
        );
      case 'terms':
        return <LegalScreen kind="terms" />;
      case 'privacy':
        return <LegalScreen kind="privacy" />;
      case 'refund':
        return <LegalScreen kind="refund" />;
      case 'bannerAd':
        return (
          <BannerAdRequestScreen
            placement={bannerAdTarget.placement}
            linkUrl={bannerAdTarget.linkUrl}
            imageUrl={bannerAdTarget.imageUrl}
            textAr={bannerAdTarget.textAr}
            textEn={bannerAdTarget.textEn}
            onDone={goBack}
          />
        );
      case 'notifications':
        return <NotificationsScreen />;
      case 'news':
        return <NewsScreen onOpenArticle={openArticleDetail} />;
      case 'landmarks':
        return <LandmarksScreen onOpenLandmark={openLandmarkDetail} />;
      case 'landmarkDetail':
        return selectedLandmarkId ? (
          <LandmarkDetailScreen idOrSlug={selectedLandmarkId} />
        ) : (
          <HomeScreen {...homeScreenProps} />
        );
      case 'articleDetail':
        return selectedArticleSlug ? (
          <ArticleDetailScreen
            slug={selectedArticleSlug}
            onLoginRequired={() => {
              setPendingScreen('articleDetail');
              setAuthGateOpen(true);
            }}
          />
        ) : (
          <NewsScreen onOpenArticle={openArticleDetail} />
        );
      case 'favorites':
        return <FavoritesScreen onListingPress={openListingDetail} onStorePress={openStoreDetail} />;
      case 'search':
        return (
          <GlobalSearchScreen
            onListingPress={openListingDetail}
            onStorePress={openStoreDetail}
            onCategoryPress={openCategoryOffers}
            onArticlePress={openArticleDetail}
            onLandmarkPress={openLandmarkDetail}
            onOpenScreen={navigate}
            onBrowseOffers={() => pushScreen('offers')}
            onBrowseStores={() => pushScreen('storesBrowse')}
            onBrowseNews={() => pushScreen('news')}
          />
        );
      case 'listingDetail':
        return selectedListingId ? (
          <ListingDetailScreen
            listingId={selectedListingId}
            onBack={goBack}
            onLoginRequired={() => {
              setPendingScreen('listingDetail');
              setAuthGateOpen(true);
            }}
            onOpenListing={openListingDetail}
            onOpenChat={openChatConversation}
            onOpenStore={openStoreDetail}
            onOpenSeller={openSellerProfile}
          />
        ) : (
          <HomeScreen {...homeScreenProps} />
        );
      default:
        return <HomeScreen {...homeScreenProps} />;
    }
  }, [screen, user, selectedListingId, selectedConversationId, selectedCategoryId, selectedStoreSlug, selectedSellerId, selectedArticleSlug, selectedLandmarkId, bannerAdTarget]);

  const handleLogoutConfirm = () => {
    setLogoutConfirmOpen(false);
    void logout();
    resetToTab('home');
  };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    RNStatusBar.setTranslucent(true);
    if (isChatConversation) {
      RNStatusBar.setBackgroundColor(colors.surface);
      RNStatusBar.setBarStyle('dark-content');
    } else {
      RNStatusBar.setBackgroundColor('transparent');
      RNStatusBar.setBarStyle('dark-content');
    }
  }, [isChatConversation]);

  return (
    <View style={styles.root}>
      {!isChatConversation ? <SystemStatusBackdrop /> : null}
      <SafeAreaView style={styles.safe} edges={['left', 'right']}>
        <StatusBar style="dark" translucent backgroundColor="transparent" />

        <ScreenInsetsProvider withTabBar={!hideTabBar} withHeader={!hideAppHeader}>
          {isChatConversation ? (
            <View style={styles.chatStage}>
              <View style={styles.body}>
                <ScreenTransition
                  screenKey={`${screen}-${selectedListingId ?? ''}-${selectedConversationId ?? ''}-${selectedCategoryId ?? ''}-${selectedStoreSlug ?? ''}-${selectedSellerId ?? ''}-${selectedArticleSlug ?? ''}-${selectedLandmarkId ?? ''}`}
                  transition={navTransition}
                  isRtl={isRtl}
                >
                  {content}
                </ScreenTransition>
              </View>
              <ChatThreadBar
                onBack={goBack}
                onPeerPress={(target) => {
                  if (target.kind === 'store') openStoreDetail(target.storeSlug);
                  else openSellerProfile(target.sellerId);
                }}
              />
            </View>
          ) : (
            <View style={styles.body}>
              <ScreenTransition
                screenKey={`${screen}-${selectedListingId ?? ''}-${selectedConversationId ?? ''}-${selectedCategoryId ?? ''}-${selectedStoreSlug ?? ''}-${selectedSellerId ?? ''}-${selectedArticleSlug ?? ''}-${selectedLandmarkId ?? ''}`}
                transition={navTransition}
                isRtl={isRtl}
              >
                {content}
              </ScreenTransition>
            </View>
          )}
        </ScreenInsetsProvider>

        <ConfirmDialog
          visible={logoutConfirmOpen}
          title={t.common.logoutConfirmTitle}
          message={t.common.logoutConfirmMessage}
          confirmLabel={t.common.logout}
          cancelLabel={t.common.cancel}
          onConfirm={handleLogoutConfirm}
          onCancel={() => setLogoutConfirmOpen(false)}
          destructive
        />

        <ExitAppModal
          visible={exitConfirmOpen}
          onCancel={() => setExitConfirmOpen(false)}
          onConfirm={() => {
            setExitConfirmOpen(false);
            BackHandler.exitApp();
          }}
        />

        <AuthGateModal
          visible={authGateOpen}
          onClose={() => {
            setAuthGateOpen(false);
            setPendingScreen(null);
          }}
          onLogin={() => {
            setAuthGateOpen(false);
            pushScreen('login');
          }}
          onRegister={() => {
            setAuthGateOpen(false);
            pushScreen('register');
          }}
        />

        <NotificationPermissionModal
          visible={pushPermissionOpen}
          onAllow={() => {
            setPushPermissionOpen(false);
            void markPushPermissionPrompted();
            void registerMobilePushToken({ requestPermission: true });
          }}
          onLater={() => {
            setPushPermissionOpen(false);
            void markPushPermissionPrompted();
          }}
        />
      </SafeAreaView>

      {!hideAppHeader ? (
        <View
          style={[styles.headerDock, { top: safeInsets.top }]}
          pointerEvents="box-none"
        >
          <NetworkStatusBar />
          <AppHeader
            onMenuPress={() => setDrawerOpen(true)}
            onSearchPress={() => pushScreen('search')}
            onNotificationsPress={() => navigate('notifications')}
            onAccountPress={() => {
              if (user) navigate('profile');
              else navigate('login');
            }}
            notificationUnreadCount={notificationUnreadCount}
            isAuthenticated={Boolean(user)}
            userAvatar={user?.avatar}
            userName={user?.fullName}
          />
        </View>
      ) : null}

      <SystemNavBackdrop />

      {!hideTabBar ? (
        <AnimatedKeyboardLift
          enabled={
            screen !== 'search' &&
            screen !== 'addOffer' &&
            screen !== 'bannerAd' &&
            screen !== 'addStore' &&
            screen !== 'login' &&
            screen !== 'register'
          }
          style={[
            styles.tabBarDock,
            {
              left: TAB_BAR_SIDE_INSET,
              right: TAB_BAR_SIDE_INSET,
              bottom: Math.max(safeInsets.bottom, 8) + TAB_BAR_FLOAT_GAP
            }
          ]}
        >
          <BottomTabBar
            activeScreen={tabBarActiveScreen}
            onChange={(tab) => navigate(tab)}
            onAddPress={() => navigate('addOffer')}
            chatUnreadCount={chatUnreadCount}
          />
        </AnimatedKeyboardLift>
      ) : null}

      <SideDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onLogoutRequest={() => setLogoutConfirmOpen(true)}
        onNavigate={(next) => {
          if (
            next === 'profile' ||
            next === 'settings' ||
            next === 'favorites' ||
            next === 'storesBrowse' ||
            next === 'landmarks' ||
            next === 'terms' ||
            next === 'privacy' ||
            next === 'refund'
          ) {
            pushScreen(next);
            return;
          }
          navigate(next);
        }}
      />

      <AssistantChatWidget
        hidden={hideAssistant}
        onListingPress={openListingDetail}
        onStorePress={openStoreDetail}
        onArticlePress={openArticleDetail}
        onLandmarkPress={openLandmarkDetail}
        onNavigate={navigate}
        onLogin={() => pushScreen('login')}
        onRegister={() => pushScreen('register')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: colors.background
  },
  safe: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: 'transparent'
  },
  body: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: 'transparent'
  },
  chatStage: {
    flex: 1,
    position: 'relative'
  },
  headerDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 40
  },
  tabBarDock: {
    position: 'absolute',
    zIndex: 40
  }
});
