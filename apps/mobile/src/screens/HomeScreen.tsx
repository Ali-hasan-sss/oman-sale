import { useCallback, useEffect, useState } from 'react';
import { InteractionManager, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { usePreservedScroll } from '../hooks/use-preserved-scroll';

import { EmptyState } from '../components/EmptyState';
import { HeroBannersSection } from '../components/HeroBannersSection';
import { HomeArticlesSection } from '../components/HomeArticlesSection';
import { HomeCategoriesSection } from '../components/HomeCategoriesSection';
import { HomeCreateStoreBanner } from '../components/HomeCreateStoreBanner';
import { HomeHeroSection } from '../components/HomeHeroSection';
import { HomeTourismSection } from '../components/HomeTourismSection';
import { HomeWhySection } from '../components/HomeWhySection';
import { ListingCard } from '../components/ListingCard';
import { SectionTitle } from '../components/SectionTitle';
import { ViewAllButton } from '../components/ViewAllButton';
import { ListingListSkeleton } from '../components/skeleton';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { useListingsStore } from '../stores';
import { colors } from '../theme';

type HomeScreenProps = {
  onBrowseOffers: () => void;
  onListingPress: (listingId: string) => void;
  onCategoryPress: (categoryId: string) => void;
  onCreateStore: () => void;
  onBrowseNews: () => void;
  onArticlePress: (slug: string) => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenRefund: () => void;
  onStorePress: (slug: string) => void;
  onDestinationPress: (idOrSlug: string) => void;
  onBrowseLandmarks: () => void;
  onAddListing?: () => void;
};

export function HomeScreen({
  onBrowseOffers,
  onListingPress,
  onCategoryPress,
  onCreateStore,
  onBrowseNews,
  onArticlePress,
  onOpenTerms,
  onOpenPrivacy,
  onOpenRefund,
  onStorePress,
  onDestinationPress,
  onBrowseLandmarks,
  onAddListing
}: HomeScreenProps) {
  const { locale, t } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const preservedScroll = usePreservedScroll('home');
  const listings = useListingsStore((state) => state.latest);
  const isLoading = useListingsStore((state) => state.isLoadingLatest);
  const isRefreshing = useListingsStore((state) => state.isRefreshingLatest);
  const hasLoadedLatest = useListingsStore((state) => state.hasLoadedLatest);
  const loadLatest = useListingsStore((state) => state.loadLatest);
  // Mount below-the-fold after the enter transition so home feels as light as other tabs.
  const [showDeferred, setShowDeferred] = useState(false);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setShowDeferred(true);
    });
    return () => task.cancel();
  }, []);

  useEffect(() => {
    if (!showDeferred) return;
    const { hasLoadedLatest } = useListingsStore.getState();
    loadLatest({ refresh: hasLoadedLatest }).catch(() => undefined);
  }, [locale, loadLatest, showDeferred]);

  const handleRefresh = useCallback(() => {
    loadLatest({ refresh: true }).catch(() => undefined);
  }, [loadLatest]);

  const showLatestSkeleton = (isLoading && !hasLoadedLatest) || !showDeferred;

  return (
    <ScrollView
      ref={preservedScroll.ref}
      contentOffset={preservedScroll.contentOffset}
      onLayout={preservedScroll.onLayout}
      onScroll={preservedScroll.onScroll}
      onContentSizeChange={preservedScroll.onContentSizeChange}
      scrollEventThrottle={preservedScroll.scrollEventThrottle}
      style={preservedScroll.hiddenStyle}
      contentContainerStyle={[styles.content, { paddingBottom: scrollBottomPadding }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          colors={[colors.brand]}
          tintColor={colors.brand}
          progressViewOffset={scrollTopPadding}
        />
      }
    >
      <HomeHeroSection
        onBrowseOffers={onBrowseOffers}
        onAddListing={onAddListing}
        deferHeavy
        bleedTopInset={scrollTopPadding}
      />
      <HeroBannersSection />
      <HomeCreateStoreBanner onCreateStore={onCreateStore} />
      <HomeCategoriesSection onCategoryPress={onCategoryPress} onBrowseOffers={onBrowseOffers} />
      {showDeferred ? <HeroBannersSection placement="HOME_BELOW_CATEGORIES" /> : null}

      <View style={styles.section}>
        <SectionTitle title={t.home.latest} />
        {showLatestSkeleton ? (
          <ListingListSkeleton count={3} />
        ) : listings.length === 0 ? (
          <EmptyState message={t.offers.empty} />
        ) : (
          <>
            {listings.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                locale={locale}
                featuredLabel={t.common.featured}
                layout="vertical"
                onPress={() => onListingPress(item.id)}
                onStorePress={onStorePress}
              />
            ))}
            <ViewAllButton label={t.common.viewAll} onPress={onBrowseOffers} />
          </>
        )}
      </View>

      {showDeferred ? (
        <>
          <HomeArticlesSection onOpenArticle={onArticlePress} onBrowseNews={onBrowseNews} />
          <HeroBannersSection placement="HOME_BELOW_ARTICLES" />
          <HomeTourismSection
            onDestinationPress={onDestinationPress}
            onBrowseLandmarks={onBrowseLandmarks}
          />
          <HomeWhySection
            bottomInset={0}
            onBrowseNews={onBrowseNews}
            onOpenTerms={onOpenTerms}
            onOpenPrivacy={onOpenPrivacy}
            onOpenRefund={onOpenRefund}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    backgroundColor: colors.background
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 18
  }
});
