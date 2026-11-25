import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from '../components/AppText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import {
  EditListingModal,
  ManagedListingCard,
  PromoteListingModal
} from '../components/listing-management';
import { ListingListSkeleton } from '../components/skeleton';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import {
  deleteListingRequest,
  markListingSoldRequest,
  unmarkListingSoldRequest
} from '../services/listings.service';
import { fetchPromotionPlans, type PromotionPlan } from '../services/promotions.service';
import { useAuthStore, useListingsStore } from '../stores';
import { colors, radius } from '../theme';
import type { Listing } from '../types';

type MyOffersScreenProps = {
  onListingPress: (listingId: string) => void;
  onStorePress?: (slug: string) => void;
};

export function MyOffersScreen({ onListingPress, onStorePress }: MyOffersScreenProps) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const { locale, t, isRtl } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const listings = useListingsStore((state) => state.my);
  const isLoading = useListingsStore((state) => state.isLoadingMy);
  const isRefreshing = useListingsStore((state) => state.isRefreshingMy);
  const hasLoadedMy = useListingsStore((state) => state.hasLoadedMy);
  const loadMy = useListingsStore((state) => state.loadMy);
  const resetMy = useListingsStore((state) => state.resetMy);
  const text = t.myOffers;
  const textAlign = isRtl ? styles.rtl : styles.ltr;

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Listing | null>(null);
  const [promoting, setPromoting] = useState<Listing | null>(null);
  const [deleting, setDeleting] = useState<Listing | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [plans, setPlans] = useState<PromotionPlan[]>([]);

  useEffect(() => {
    if (!accessToken) {
      resetMy();
      return;
    }
    loadMy({ refresh: useListingsStore.getState().hasLoadedMy }).catch(() => undefined);
    fetchPromotionPlans()
      .then(setPlans)
      .catch(() => setPlans([]));
  }, [accessToken, locale, loadMy, resetMy]);

  const handleRefresh = useCallback(() => {
    loadMy({ refresh: true }).catch(() => undefined);
  }, [loadMy]);

  const toggleSold = async (listing: Listing) => {
    setError('');
    try {
      if (listing.isSold) await unmarkListingSoldRequest(listing.id);
      else await markListingSoldRequest(listing.id);
      await loadMy({ refresh: true });
    } catch {
      setError(text.actionError);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteListingRequest(deleting.id);
      setDeleting(null);
      await loadMy({ refresh: true });
    } catch {
      setError(text.actionError);
    } finally {
      setIsDeleting(false);
    }
  };

  const showSkeleton = isLoading && !hasLoadedMy;

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} colors={[colors.brand]} tintColor={colors.brand} />
      }
    >
      <AppText style={[styles.title, textAlign]}>{text.title}</AppText>
      <AppText style={[styles.subtitle, textAlign]}>{text.subtitle}</AppText>
      {message ? (
        <View style={styles.successBanner}>
          <AppText style={[styles.successText, textAlign]}>{message}</AppText>
        </View>
      ) : null}
      {error ? <ErrorNotice message={error} onDismiss={() => setError('')} /> : null}
      {showSkeleton ? (
        <ListingListSkeleton count={4} />
      ) : listings.length === 0 ? (
        <EmptyState message={text.empty} />
      ) : (
        listings.map((listing) => (
          <ManagedListingCard
            key={listing.id}
            listing={listing}
            onView={() => onListingPress(listing.id)}
            onEdit={() => setEditing(listing)}
            onPromote={() => setPromoting(listing)}
            onToggleSold={() => void toggleSold(listing)}
            onDelete={() => setDeleting(listing)}
            onStorePress={onStorePress}
          />
        ))
      )}
      {isRefreshing && listings.length > 0 ? <ActivityIndicator color={colors.brand} style={styles.refreshHint} /> : null}

      {editing ? (
        <EditListingModal
          listing={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setMessage(text.updateSuccess);
            await loadMy({ refresh: true });
          }}
          onError={() => setError(text.actionError)}
        />
      ) : null}

      {promoting ? (
        <PromoteListingModal
          listing={promoting}
          plans={plans}
          onClose={() => setPromoting(null)}
          onSaved={async () => {
            setPromoting(null);
            setMessage(text.promoteSuccess);
            await loadMy({ refresh: true });
          }}
          onPaymentOpened={() => {
            setPromoting(null);
            setMessage(text.paymentOpened);
          }}
          onError={() => setError(text.actionError)}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deleting)}
        title={text.confirmDeleteTitle}
        message={text.confirmDeleteDescription}
        confirmLabel={isDeleting ? text.saving : text.confirmDeleteAction}
        cancelLabel={t.common.cancel}
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, flexGrow: 1 },
  title: { fontSize: 28, fontWeight: '900', color: colors.ink },
  subtitle: { color: colors.muted, marginTop: 6, marginBottom: 16 },
  successBanner: {
    backgroundColor: '#ecfdf5',
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0'
  },
  successText: { color: colors.brandDark, fontWeight: '800' },
  refreshHint: { marginTop: 12 },
  rtl: { textAlign: 'right' },
  ltr: { textAlign: 'left' }
});
