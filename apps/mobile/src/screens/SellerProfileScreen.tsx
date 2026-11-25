import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from '../components/AppText';
import { EmptyState } from '../components/EmptyState';
import { HeroBannersSection } from '../components/HeroBannersSection';
import { ListingCard } from '../components/ListingCard';
import { StoreDetailSkeleton } from '../components/skeleton';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { rowDirection } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import {
  fetchPublicSeller,
  fetchPublicSellerAds,
  type PublicSeller
} from '../services/user.service';
import type { Listing } from '../types';
import { colors, radius, shadow } from '../theme';

const fallbackLogo = require('../../assets/logo-symbol.png');
const PAGE_SIZE = 12;

type SellerProfileScreenProps = {
  sellerId: string;
  onListingPress: (listingId: string) => void;
};

export function SellerProfileScreen({ sellerId, onListingPress }: SellerProfileScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const text = t.sellerPublic;

  const [seller, setSeller] = useState<PublicSeller | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoadingSeller, setIsLoadingSeller] = useState(true);
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const hasMore = listings.length < total;
  const textAlign = isRtl ? styles.rtl : styles.ltr;
  const memberYear = seller?.createdAt ? new Date(seller.createdAt).getFullYear() : null;
  const coverUri = seller?.coverUrl ? resolveDeviceMediaUrl(seller.coverUrl) || seller.coverUrl : null;
  const avatarUri = seller?.avatar ? resolveDeviceMediaUrl(seller.avatar) || seller.avatar : null;

  const loadSeller = useCallback(async () => {
    setIsLoadingSeller(true);
    setError('');
    try {
      const data = await fetchPublicSeller(sellerId);
      setSeller(data);
    } catch {
      setSeller(null);
      setError(text.notFound);
    } finally {
      setIsLoadingSeller(false);
    }
  }, [sellerId, text.notFound]);

  const loadListings = useCallback(
    async (options?: { page?: number; refresh?: boolean }) => {
      const nextPage = options?.page ?? 1;
      const isRefresh = options?.refresh ?? false;
      if (nextPage === 1) {
        if (isRefresh) setIsRefreshing(true);
        else setIsLoadingListings(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const response = await fetchPublicSellerAds(sellerId, { page: nextPage, limit: PAGE_SIZE });
        setListings((current) => (nextPage === 1 ? response.items : [...current, ...response.items]));
        setTotal(response.total);
        setPage(nextPage);
      } catch {
        if (nextPage === 1) setListings([]);
      } finally {
        setIsLoadingListings(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [sellerId]
  );

  useEffect(() => {
    setPage(1);
    setListings([]);
    void loadSeller();
  }, [loadSeller]);

  useEffect(() => {
    if (!seller) return;
    void loadListings({ page: 1 });
  }, [loadListings, seller]);

  const handleRefresh = () => {
    void loadSeller();
    if (seller) void loadListings({ page: 1, refresh: true });
  };

  const handleLoadMore = () => {
    if (!hasMore || isLoadingMore || isLoadingListings) return;
    void loadListings({ page: page + 1 });
  };

  if (isLoadingSeller) {
    return (
      <View style={styles.loaderWrap}>
        <StoreDetailSkeleton />
      </View>
    );
  }

  if (!seller) {
    return (
      <View style={styles.loaderWrap}>
        <EmptyState title={error || text.notFound} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.brand} />}
    >
      <View style={styles.coverWrap}>
        {coverUri ? (
          <Image source={{ uri: coverUri }} style={styles.cover} />
        ) : (
          <View style={styles.coverFallback}>
            <Image source={fallbackLogo} style={styles.coverFallbackLogo} resizeMode="contain" />
          </View>
        )}
      </View>

      <View style={styles.headerCard}>
        <View style={[styles.identityRow, rowDirection(isRtl)]}>
          <View style={styles.avatarWrap}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <AppText style={styles.avatarInitial}>{seller.fullName.slice(0, 1).toUpperCase()}</AppText>
              </View>
            )}
            {seller.trustBadgeApproved ? (
              <View style={[styles.badgeWrap, isRtl ? { left: -4 } : { right: -4 }]}>
                <VerifiedBadge size="md" />
              </View>
            ) : null}
          </View>
          <View style={styles.identityBody}>
            <AppText style={[styles.kicker, textAlign]}>{text.sellerProfile}</AppText>
            <AppText style={[styles.name, textAlign]}>{seller.fullName}</AppText>
            {seller.bio ? <AppText style={[styles.bio, textAlign]}>{seller.bio}</AppText> : null}
            <View style={[styles.metaRow, rowDirection(isRtl)]}>
              {memberYear ? (
                <View style={[styles.metaChip, rowDirection(isRtl)]}>
                  <Ionicons name="calendar-outline" size={14} color={colors.brand} />
                  <AppText style={styles.metaText}>
                    {text.memberSince} {memberYear}
                  </AppText>
                </View>
              ) : null}
              <View style={[styles.metaChip, rowDirection(isRtl)]}>
                <Ionicons name="grid-outline" size={14} color={colors.brand} />
                <AppText style={styles.metaText}>
                  {seller.listingsCount} {text.listings}
                </AppText>
              </View>
            </View>
            {seller.phone ? (
              <Pressable
                style={[styles.phoneBtn, rowDirection(isRtl)]}
                onPress={() => void Linking.openURL(`tel:${seller.phone}`)}
              >
                <Ionicons name="call-outline" size={16} color={colors.brand} />
                <AppText style={[styles.phoneText, styles.ltrPhone]}>{seller.phone}</AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      <HeroBannersSection placement="LISTING" />

      <View style={[styles.sectionHeader, rowDirection(isRtl)]}>
        <AppText style={[styles.sectionTitle, textAlign]}>{text.sellerListings}</AppText>
        <AppText style={styles.sectionCount}>
          {total} {text.results}
        </AppText>
      </View>

      {isLoadingListings && listings.length === 0 ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 24 }} />
      ) : listings.length === 0 ? (
        <EmptyState title={text.noListings} />
      ) : (
        <View style={styles.grid}>
          {listings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              locale={locale}
              featuredLabel={t.common.featured}
              onPress={() => onListingPress(listing.id)}
            />
          ))}
        </View>
      )}

      {hasMore ? (
        <Pressable style={styles.loadMore} onPress={handleLoadMore} disabled={isLoadingMore}>
          {isLoadingMore ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <AppText style={styles.loadMoreText}>{text.loadMore}</AppText>
          )}
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loaderWrap: { flex: 1, backgroundColor: colors.bg },
  content: { backgroundColor: colors.bg },
  coverWrap: { height: 180, backgroundColor: '#e2e8f0' },
  cover: { width: '100%', height: '100%' },
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft },
  coverFallbackLogo: { width: 72, height: 72, opacity: 0.7 },
  headerCard: {
    marginTop: -36,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: '#fff',
    ...shadow
  },
  identityRow: { gap: 14, alignItems: 'flex-start' },
  avatarWrap: { position: 'relative' },
  avatar: { width: 88, height: 88, borderRadius: 22, borderWidth: 3, borderColor: '#fff' },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#fff',
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarInitial: { color: '#fff', fontSize: 32, fontWeight: '900' },
  badgeWrap: { position: 'absolute', bottom: -2 },
  identityBody: { flex: 1, minWidth: 0 },
  kicker: { color: colors.brand, fontWeight: '800', fontSize: 12, marginBottom: 2 },
  name: { fontSize: 22, fontWeight: '900', color: colors.ink },
  bio: { marginTop: 8, color: colors.muted, lineHeight: 20 },
  metaRow: { flexWrap: 'wrap', gap: 8, marginTop: 10 },
  metaChip: { alignItems: 'center', gap: 4 },
  metaText: { color: colors.ink, fontWeight: '700', fontSize: 12 },
  phoneBtn: { marginTop: 10, alignItems: 'center', gap: 6 },
  phoneText: { color: colors.brand, fontWeight: '800' },
  ltrPhone: { writingDirection: 'ltr', textAlign: 'left' },
  sectionHeader: {
    marginTop: 18,
    marginHorizontal: 16,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: colors.ink },
  sectionCount: { color: colors.muted, fontWeight: '700', fontSize: 12 },
  grid: { paddingHorizontal: 16, gap: 12 },
  loadMore: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    borderRadius: radius.md,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14
  },
  loadMoreText: { color: '#fff', fontWeight: '800' },
  rtl: { textAlign: 'right' },
  ltr: { textAlign: 'left' }
});
