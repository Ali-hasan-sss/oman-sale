import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { AppText } from '../components/AppText';
import { EmptyState } from '../components/EmptyState';
import { ListingCard } from '../components/ListingCard';
import { ListingListSkeleton } from '../components/skeleton';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { removeFavoriteRequest } from '../services/listings.service';
import { useAuthStore, useListingsStore } from '../stores';
import type { Listing } from '../types';
import { colors } from '../theme';

type FavoritesScreenProps = {
  onListingPress: (listingId: string) => void;
  onStorePress?: (slug: string) => void;
};

export function FavoritesScreen({ onListingPress, onStorePress }: FavoritesScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const accessToken = useAuthStore((state) => state.accessToken);
  const favorites = useListingsStore((state) => state.favorites);
  const isLoading = useListingsStore((state) => state.isLoadingFavorites);
  const isRefreshing = useListingsStore((state) => state.isRefreshingFavorites);
  const hasLoadedFavorites = useListingsStore((state) => state.hasLoadedFavorites);
  const loadFavorites = useListingsStore((state) => state.loadFavorites);
  const resetFavorites = useListingsStore((state) => state.resetFavorites);
  const removeFavoriteLocally = useListingsStore((state) => state.removeFavoriteLocally);
  const restoreFavoriteLocally = useListingsStore((state) => state.restoreFavoriteLocally);
  const pendingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!accessToken) {
      resetFavorites();
      return;
    }
    loadFavorites({ refresh: useListingsStore.getState().hasLoadedFavorites }).catch(() => undefined);
  }, [accessToken, locale, loadFavorites, resetFavorites]);

  const handleRefresh = useCallback(() => {
    loadFavorites({ refresh: true }).catch(() => undefined);
  }, [loadFavorites]);

  const removeFavorite = useCallback(
    async (listing: Listing) => {
      if (!accessToken || pendingIdsRef.current.has(listing.id)) return;

      pendingIdsRef.current.add(listing.id);
      removeFavoriteLocally(listing.id);

      try {
        await removeFavoriteRequest(listing.id);
      } catch {
        restoreFavoriteLocally(listing);
      } finally {
        pendingIdsRef.current.delete(listing.id);
      }
    },
    [accessToken, removeFavoriteLocally, restoreFavoriteLocally]
  );

  const showSkeleton = isLoading && !hasLoadedFavorites;

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}
      refreshControl={
        accessToken ? (
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[colors.brand]}
            tintColor={colors.brand}
          />
        ) : undefined
      }
    >
      <AppText style={[styles.title, isRtl ? styles.rtl : styles.ltr]}>{t.common.favorites}</AppText>
      {!accessToken ? (
        <EmptyState message={t.common.loginRequiredHint} />
      ) : showSkeleton ? (
        <ListingListSkeleton count={4} />
      ) : favorites.length === 0 ? (
        <EmptyState message={t.offers.empty} />
      ) : (
        favorites.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            locale={locale}
            featuredLabel={t.common.featured}
            favorited
            onToggleFavorite={() => void removeFavorite(listing)}
            onPress={() => onListingPress(listing.id)}
            onStorePress={onStorePress}
          />
        ))
      )}
      {isRefreshing && favorites.length > 0 ? (
        <ActivityIndicator color={colors.brand} style={styles.refreshHint} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    flexGrow: 1
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 16
  },
  refreshHint: {
    marginTop: 12
  },
  rtl: {
    textAlign: 'right'
  },
  ltr: {
    textAlign: 'left'
  }
});
