import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from '../components/AppText';
import { AppTextInput } from '../components/AppTextInput';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  EditListingModal,
  ManagedListingCard,
  PromoteListingModal
} from '../components/listing-management';
import { StoreTrustBadgePanel } from '../components/trust-badge/StoreTrustBadgePanel';
import { SubscriptionRingGauge } from '../components/SubscriptionRingGauge';
import { UploadProgressBar, type UploadProgressStage } from '../components/UploadProgressBar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { ErrorNotice } from '../components/ErrorNotice';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { MyStoreScreenSkeleton } from '../components/skeleton';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { resolveApiErrorMessage } from '../lib/api-errors';
import { rowDirection } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import { requestBannerAd } from '../lib/banner-ad-nav';
import { openWebPaymentPage } from '../lib/open-external-web';
import { formatPlanVatBreakdown } from '../lib/plan-pricing';
import { canActivateStorePlanWithoutPayment } from '../lib/store-plan-activation';
import { MediaUploadCancelledError, uploadAdMedia } from '../services/media.service';
import {
  canRenewActiveSubscriptionWithinWindow,
  getListingsUsageColor,
  getSubscriptionPlanListingAllowance,
  getSubscriptionTimeUsage,
  getTimeUsageColor
} from '../lib/subscription-usage';
import { filterPlansForUpgrade, isPaidBillingOption } from '../lib/store-plan-upgrade';
import {
  deleteListingRequest,
  markListingSoldRequest,
  unmarkListingSoldRequest
} from '../services/listings.service';
import { fetchPromotionPlans, type PromotionPlan } from '../services/promotions.service';
import {
  activateStorePaidRequest,
  deleteStoreRequest,
  fetchMyStores,
  fetchStoreAds,
  fetchStorePlans,
  getBillingPeriodLabel,
  renewStoreSubscriptionRequest,
  subscribeStoreRequest,
  STORE_BILLING_PERIODS,
  updateStoreRequest,
  type OwnerStore,
  type StoreBillingPeriod,
  type StorePlan
} from '../services/stores.service';
import type { Listing } from '../types';
import { colors, radius, shadow } from '../theme';

type MyStoreScreenProps = {
  onCreateStore: () => void;
  onOpenListing: (id: string) => void;
  onAddListing: () => void;
};

export function MyStoreScreen({ onCreateStore, onOpenListing, onAddListing }: MyStoreScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const text = t.myStore;

  const [store, setStore] = useState<OwnerStore | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [mediaTarget, setMediaTarget] = useState<'logo' | 'cover' | null>(null);
  const [mediaStage, setMediaStage] = useState<UploadProgressStage>('idle');
  const [mediaProgress, setMediaProgress] = useState(0);
  const mediaSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaAbortRef = useRef<AbortController | null>(null);
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [showUpgradePanel, setShowUpgradePanel] = useState(false);
  const [plans, setPlans] = useState<StorePlan[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [selectedUpgradePlanId, setSelectedUpgradePlanId] = useState('');
  const [upgradeBillingPeriod, setUpgradeBillingPeriod] = useState<StoreBillingPeriod>('ONE_MONTH');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [promotingListing, setPromotingListing] = useState<Listing | null>(null);
  const [deletingListing, setDeletingListing] = useState<Listing | null>(null);
  const [isDeletingListing, setIsDeletingListing] = useState(false);
  const [promotionPlans, setPromotionPlans] = useState<PromotionPlan[]>([]);
  const offersText = t.myOffers;

  const activeSubscription = useMemo(() => {
    if (!store) return null;
    const now = Date.now();
    return (
      store.subscriptions.find(
        (subscription) =>
          subscription.isActive &&
          subscription.status === 'ACTIVE' &&
          subscription.endsAt &&
          new Date(subscription.endsAt).getTime() > now
      ) ?? null
    );
  }, [store]);

  const planListingAllowance = useMemo(() => {
    if (!activeSubscription) return 0;
    return getSubscriptionPlanListingAllowance({
      isTrial: activeSubscription.isTrial,
      maxListings: activeSubscription.maxListings,
      trialMaxListings: activeSubscription.plan?.trialMaxListings
    });
  }, [activeSubscription]);

  const listingsUsedCount = store?.listingsConsumed ?? 0;
  const carriedOverListings = activeSubscription?.baselineListings ?? 0;

  const subscriptionTimeUsage = useMemo(() => {
    if (!activeSubscription) return null;
    return getSubscriptionTimeUsage({
      startsAt: activeSubscription.startsAt,
      endsAt: activeSubscription.endsAt,
      billingPeriod: activeSubscription.billingPeriod
    });
  }, [activeSubscription]);

  const isOnActiveTrial = Boolean(store?.accessStatus === 'TRIAL' && activeSubscription?.isTrial);
  const renewReference = store?.subscriptions.find((subscription) => !subscription.isTrial) ?? null;
  const activeNonTrialSubscription =
    activeSubscription && !activeSubscription.isTrial ? activeSubscription : null;

  const canRenewFree = Boolean(
    renewReference?.plan &&
      canActivateStorePlanWithoutPayment(
        renewReference.plan,
        renewReference.billingPeriod,
        Number(renewReference.finalPrice ?? 0)
      )
  );

  const canRenewWithinWindow = Boolean(
    activeNonTrialSubscription?.endsAt &&
      canRenewActiveSubscriptionWithinWindow(activeNonTrialSubscription.endsAt)
  );

  const isExpiredRenewal = Boolean(
    store?.requiresPayment && !isOnActiveTrial && !activeNonTrialSubscription
  );

  const showRenewButton = Boolean(
    renewReference && !isOnActiveTrial && (isExpiredRenewal || canRenewWithinWindow)
  );
  const showUpgradeButton = Boolean(store && (store.accessStatus === 'ACTIVE' || store.accessStatus === 'TRIAL'));

  const upgradePlans = useMemo(() => {
    const currentPlan = activeSubscription?.plan;
    return filterPlansForUpgrade(plans, currentPlan?.id, currentPlan?.sortOrder ?? 0);
  }, [plans, activeSubscription?.plan]);

  const showPayButton = isOnActiveTrial;

  useEffect(() => {
    setSelectedUpgradePlanId((current) => {
      if (current && upgradePlans.some((plan) => plan.id === current)) return current;
      return upgradePlans[0]?.id ?? '';
    });
  }, [upgradePlans]);

  const loadPlans = useCallback(async (rootCategoryId: string) => {
    setIsLoadingPlans(true);
    try {
      const nextPlans = await fetchStorePlans(rootCategoryId);
      setPlans(nextPlans);
    } catch {
      setPlans([]);
    } finally {
      setIsLoadingPlans(false);
    }
  }, []);

  const loadStore = useCallback(async () => {
    setError('');
    setIsLoading(true);
    try {
      const stores = await fetchMyStores();
      const nextStore = stores.find((item) => item.isActive) ?? stores[0] ?? null;
      setStore(nextStore);
      if (nextStore) {
        setLogoUrl(nextStore.logoUrl ?? null);
        setCoverUrl(nextStore.coverUrl ?? null);
        setBioAr(nextStore.bioAr ?? '');
        setBioEn(nextStore.bioEn ?? '');
        const items = await fetchStoreAds(nextStore.id);
        setListings(items);
      }
    } catch {
      setError(text.loadError);
    } finally {
      setIsLoading(false);
    }
  }, [text.loadError]);

  const reloadStoreListings = useCallback(async () => {
    if (!store?.id) return;
    const items = await fetchStoreAds(store.id);
    setListings(items);
  }, [store?.id]);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  useEffect(() => {
    fetchPromotionPlans()
      .then(setPromotionPlans)
      .catch(() => setPromotionPlans([]));
  }, [locale]);

  useEffect(() => {
    if (!showUpgradePanel || !store?.rootCategory?.id) return;
    loadPlans(store.rootCategory.id);
  }, [showUpgradePanel, store?.rootCategory?.id, loadPlans]);

  useEffect(() => {
    if (activeSubscription?.billingPeriod) {
      setUpgradeBillingPeriod(activeSubscription.billingPeriod);
    }
  }, [activeSubscription?.billingPeriod]);

  const isMediaBusy = mediaStage === 'uploading' || mediaStage === 'processing';

  const cancelMediaUpload = () => {
    mediaAbortRef.current?.abort();
    mediaAbortRef.current = null;
    setMediaTarget(null);
    setMediaStage('idle');
    setMediaProgress(0);
    setLogoPreview(null);
    setCoverPreview(null);
  };

  const pickImage = async (target: 'logo' | 'cover') => {
    if (isMediaBusy) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setError('');
    if (mediaSuccessTimer.current) clearTimeout(mediaSuccessTimer.current);
    setMediaTarget(target);
    setMediaProgress(0);
    if (target === 'logo') setLogoPreview(asset.uri);
    else setCoverPreview(asset.uri);

    const controller = new AbortController();
    mediaAbortRef.current = controller;

    try {
      const media = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || `store-${target}-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        kind: 'image',
        folder: 'stores',
        signal: controller.signal,
        onStageChange: setMediaStage,
        onProgress: setMediaProgress
      });
      if (target === 'logo') setLogoUrl(media.key);
      else setCoverUrl(media.key);
      setMediaStage('success');
      setMediaProgress(1);
      mediaSuccessTimer.current = setTimeout(() => {
        setMediaTarget(null);
        setMediaStage('idle');
        setMediaProgress(0);
        setLogoPreview(null);
        setCoverPreview(null);
      }, 1600);
    } catch (caught) {
      setMediaTarget(null);
      setMediaStage('idle');
      setMediaProgress(0);
      if (target === 'logo') setLogoPreview(null);
      else setCoverPreview(null);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setError(text.saveError);
      }
    } finally {
      mediaAbortRef.current = null;
    }
  };

  const saveStore = async () => {
    if (!store) return;
    setError('');
    setMessage('');
    setIsSaving(true);
    try {
      const updated = await updateStoreRequest(store.id, {
        logoUrl: logoUrl ?? undefined,
        coverUrl: coverUrl ?? undefined,
        bioAr,
        bioEn
      });
      setStore((current) => (current ? { ...current, ...updated } : current));
      setMessage(text.saved);
    } catch {
      setError(text.saveError);
    } finally {
      setIsSaving(false);
    }
  };

  const startCheckout = async (
    action: 'activate-paid' | 'subscribe' | 'renew-subscription',
    options?: { planId: string; billingPeriod: StoreBillingPeriod }
  ) => {
    if (!store) return;
    if (action === 'subscribe' && !options?.planId) return;

    setIsPaying(true);
    setError('');
    try {
      const result =
        action === 'activate-paid'
          ? await activateStorePaidRequest(store.id, locale)
          : action === 'renew-subscription'
            ? await renewStoreSubscriptionRequest(store.id, locale)
            : await subscribeStoreRequest(store.id, options!, locale);
      if (result.checkout?.paymentUrl) {
        await openWebPaymentPage(result.checkout.paymentUrl);
        setMessage(t.common.paymentOpenedMessage);
        return;
      }
      setShowUpgradePanel(false);
      await loadStore();
    } catch {
      setError(text.checkoutError);
    } finally {
      setIsPaying(false);
    }
  };

  const getPlanPriceDisplay = (plan: StorePlan, period: StoreBillingPeriod) => {
    const row = plan.pricing.find((pricing) => pricing.billingPeriod === period);
    const basePrice = Number(row?.finalPrice ?? row?.price ?? 0);
    return formatPlanVatBreakdown(basePrice, locale, {
      free: t.common.pricing.free,
      vatShort: t.common.pricing.vatShort
    });
  };

  const toggleListingSold = async (listing: Listing) => {
    setError('');
    try {
      if (listing.isSold) await unmarkListingSoldRequest(listing.id);
      else await markListingSoldRequest(listing.id);
      await reloadStoreListings();
    } catch {
      setError(offersText.actionError);
    }
  };

  const confirmDeleteListing = async () => {
    if (!deletingListing) return;
    setIsDeletingListing(true);
    setError('');
    try {
      await deleteListingRequest(deletingListing.id);
      setDeletingListing(null);
      await reloadStoreListings();
      await loadStore();
    } catch {
      setError(offersText.actionError);
    } finally {
      setIsDeletingListing(false);
    }
  };

  const deleteStore = async () => {
    if (!store) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteStoreRequest(store.id);
      setShowDeleteConfirm(false);
      setMessage(text.deleted);
      await loadStore();
    } catch (caught) {
      setError(resolveApiErrorMessage(caught, {}, text.deleteError));
      setShowDeleteConfirm(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const storeName = store ? (locale === 'en' ? store.nameEn : store.nameAr) : '';
  const textAlign = isRtl ? styles.textRtl : styles.textLtr;

  if (isLoading) {
    return (
      <KeyboardAwareScrollView contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}>
        <MyStoreScreenSkeleton />
      </KeyboardAwareScrollView>
    );
  }

  if (!store) {
    return (
      <View style={[styles.centered, styles.emptyWrap]}>
        <AppText style={[styles.emptyText, textAlign]}>{text.noStore}</AppText>
        <Pressable style={styles.primaryButton} onPress={onCreateStore}>
          <AppText style={styles.primaryButtonText}>{text.createStore}</AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}>
      <AppText style={[styles.title, textAlign]}>{text.title}</AppText>
      <AppText style={[styles.subtitle, textAlign]}>{text.subtitle}</AppText>

      {error ? <ErrorNotice message={error} onDismiss={() => setError('')} /> : null}
      {message ? (
        <View style={styles.successBanner}>
          <AppText style={styles.successText}>{message}</AppText>
        </View>
      ) : null}

      <View style={styles.coverWrap}>
        {coverPreview || coverUrl ? (
          <Image
            source={{ uri: coverPreview || resolveDeviceMediaUrl(coverUrl) || coverUrl || undefined }}
            style={styles.cover}
          />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Ionicons name="image-outline" size={28} color={colors.muted} />
          </View>
        )}
        <Pressable
          style={[styles.coverBtn, isRtl ? styles.coverBtnRtlEnd : styles.coverBtnLtrEnd]}
          onPress={() => void pickImage('cover')}
          disabled={isMediaBusy}
        >
          <AppText style={styles.coverBtnText}>{text.changeCover}</AppText>
        </Pressable>
      </View>

      <View style={[styles.logoRow, rowDirection(isRtl)]}>
        <View style={styles.logoWrap}>
          {logoPreview || logoUrl ? (
            <Image
              source={{ uri: logoPreview || resolveDeviceMediaUrl(logoUrl) || logoUrl || undefined }}
              style={styles.logo}
            />
          ) : (
            <Ionicons name="storefront-outline" size={28} color={colors.brand} />
          )}
        </View>
        <Pressable style={styles.secondaryButton} onPress={() => void pickImage('logo')} disabled={isMediaBusy}>
          <AppText style={styles.secondaryButtonText}>{text.changeLogo}</AppText>
        </Pressable>
      </View>
      {mediaTarget && mediaStage !== 'idle' ? (
        <View style={styles.mediaProgress}>
          <UploadProgressBar
            stage={mediaStage}
            ratio={mediaProgress}
            uploadingLabel={text.uploading}
            processingLabel={text.processing}
            cancelLabel={text.cancelUpload}
            uploadedLabel={text.uploaded}
            onCancel={isMediaBusy ? cancelMediaUpload : undefined}
          />
        </View>
      ) : null}

      <View style={[styles.nameRow, rowDirection(isRtl)]}>
        <AppText style={[styles.storeName, styles.nameRowText, textAlign]} numberOfLines={1}>
          {storeName}
        </AppText>
        {store.trustBadgeApproved ? <VerifiedBadge size="md" /> : null}
      </View>

      <AppText style={[styles.fieldLabel, textAlign]}>{text.bioAr}</AppText>
      <AppTextInput
        value={bioAr}
        onChangeText={setBioAr}
        multiline
        direction="rtl"
        style={[styles.input, styles.textArea]}
      />

      <AppText style={[styles.fieldLabel, textAlign]}>{text.bioEn}</AppText>
      <AppTextInput
        value={bioEn}
        onChangeText={setBioEn}
        multiline
        direction="ltr"
        style={[styles.input, styles.textArea]}
      />

      <Pressable style={[styles.primaryButton, isSaving && styles.buttonDisabled]} onPress={saveStore} disabled={isSaving}>
        {isSaving ? <ActivityIndicator color="#fff" /> : <AppText style={styles.primaryButtonText}>{text.save}</AppText>}
      </Pressable>

      <View style={styles.card}>
        <AppText style={[styles.cardTitle, textAlign]}>{text.subscription}</AppText>
        <AppText style={[styles.statusBadge, textAlign]}>
          {store.accessStatus === 'ACTIVE'
            ? text.statusActive
            : store.accessStatus === 'TRIAL'
              ? text.statusTrial
              : text.statusExpired}
        </AppText>
        {activeSubscription ? (
          <>
            <AppText style={[styles.meta, textAlign]}>
              {text.endsAt}: {activeSubscription.endsAt ? new Date(activeSubscription.endsAt).toLocaleDateString() : '-'}
            </AppText>
            <AppText style={[styles.meta, textAlign]}>
              {text.maxListings}: {planListingAllowance}
              {activeSubscription.isTrial ? ` (${text.statusTrial})` : ''}
            </AppText>
            {activeSubscription.isTrial ? (
              <AppText style={[styles.trialHint, textAlign]}>
                {text.trialLimitHint}: {planListingAllowance} • {text.paidLimitHint}: {activeSubscription.maxListings}
              </AppText>
            ) : null}
            {carriedOverListings > 0 ? (
              <AppText style={[styles.trialHint, textAlign]}>
                {text.listingsBaselineHint}: {carriedOverListings} • {text.listingsPlanAllowanceHint}: {planListingAllowance}
              </AppText>
            ) : null}
            <AppText style={[styles.trialHint, textAlign]}>{text.listingsSlotsStickyHint}</AppText>
            <View style={[styles.gaugeRow, rowDirection(isRtl)]}>
              <SubscriptionRingGauge
                title={text.listingsUsage}
                used={listingsUsedCount}
                total={planListingAllowance}
                usedLabel={text.listingsConsumed}
                remainingLabel={text.listingsRemaining}
                centerValue={`${Math.max(planListingAllowance - listingsUsedCount, 0)}`}
                centerSub={text.listingsRemaining}
                accentColor={getListingsUsageColor(listingsUsedCount, planListingAllowance)}
              />
              {subscriptionTimeUsage ? (
                <SubscriptionRingGauge
                  title={text.subscriptionTime}
                  used={subscriptionTimeUsage.elapsedDays}
                  total={subscriptionTimeUsage.totalDays}
                  usedLabel={text.daysConsumed}
                  remainingLabel={text.daysRemaining}
                  centerValue={`${subscriptionTimeUsage.remainingDays}`}
                  centerSub={text.dayUnit}
                  accentColor={getTimeUsageColor(subscriptionTimeUsage.elapsedRatio)}
                />
              ) : null}
            </View>
          </>
        ) : null}
        {showPayButton || showRenewButton || showUpgradeButton ? (
          <View style={styles.actionStack}>
            {showPayButton ? (
              <Pressable
                style={[styles.primaryButton, isPaying && styles.buttonDisabled]}
                disabled={isPaying}
                onPress={() => startCheckout('activate-paid')}
              >
                <AppText style={styles.primaryButtonText}>{text.payNow}</AppText>
              </Pressable>
            ) : null}
            {showRenewButton ? (
              <Pressable
                style={[styles.primaryButton, (isPaying || !canRenewFree) && styles.buttonDisabled]}
                disabled={isPaying || !canRenewFree}
                onPress={() => startCheckout('renew-subscription')}
              >
                <AppText style={styles.primaryButtonText}>
                  {canRenewFree ? text.renewFree : text.renew}
                </AppText>
              </Pressable>
            ) : null}
            {showUpgradeButton ? (
              <Pressable
                style={[styles.secondaryButton, styles.upgradeButton, isPaying && styles.buttonDisabled]}
                disabled={isPaying}
                onPress={() => setShowUpgradePanel((current) => !current)}
              >
                <AppText style={styles.upgradeButtonText}>
                  {showUpgradePanel ? text.hideUpgrade : text.upgrade}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <Pressable
          style={[styles.secondaryButton, { marginTop: 12 }]}
          onPress={() => requestBannerAd()}
        >
          <AppText style={styles.upgradeButtonText}>{t.common.requestBannerAd}</AppText>
        </Pressable>
        {showUpgradePanel ? (
          <View style={styles.upgradePanel}>
            <AppText style={[styles.upgradeTitle, textAlign]}>{text.upgradeTitle}</AppText>
            {isLoadingPlans ? (
              <ActivityIndicator color={colors.brand} />
            ) : upgradePlans.length === 0 ? (
              <AppText style={[styles.meta, textAlign]}>{text.noPaidUpgradePlans}</AppText>
            ) : (
              <>
                {upgradePlans.map((plan) => {
                  const selected = selectedUpgradePlanId === plan.id;
                  const planName = locale === 'en' ? plan.nameEn : plan.nameAr;
                  return (
                    <View key={plan.id} style={[styles.planCard, selected && styles.planCardSelected]}>
                      <Pressable onPress={() => setSelectedUpgradePlanId(plan.id)}>
                        <AppText style={[styles.planName, textAlign]}>{planName}</AppText>
                      </Pressable>
                      <View style={[styles.billingRow, rowDirection(isRtl)]}>
                        {STORE_BILLING_PERIODS.map((period) => {
                          const row = plan.pricing.find((pricing) => pricing.billingPeriod === period);
                          if (!row) return null;
                          const finalPrice = Number(row.finalPrice ?? row.price ?? 0);
                          if (!isPaidBillingOption(plan, period, finalPrice)) return null;
                          const active = selected && upgradeBillingPeriod === period;
                          return (
                            <Pressable
                              key={period}
                              style={[styles.billingChip, active && styles.billingChipActive]}
                              onPress={() => {
                                setSelectedUpgradePlanId(plan.id);
                                setUpgradeBillingPeriod(period);
                              }}
                            >
                              <AppText style={[styles.billingChipLabel, active && styles.billingChipLabelActive]}>
                                {getBillingPeriodLabel(period, locale)}
                              </AppText>
                              {(() => {
                                const pricing = getPlanPriceDisplay(plan, period);
                                return (
                                  <>
                                    <AppText style={[styles.billingChipPrice, active && styles.billingChipLabelActive]}>
                                      {pricing.main}
                                    </AppText>
                                    {pricing.sub ? (
                                      <AppText style={[styles.billingChipVat, active && styles.billingChipLabelActive]}>
                                        {pricing.sub}
                                      </AppText>
                                    ) : null}
                                  </>
                                );
                              })()}
                              <AppText style={[styles.billingChipMeta, active && styles.billingChipLabelActive]}>
                                {row.maxListings} {text.maxListings}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
                <Pressable
                  style={[styles.darkButton, (isPaying || !selectedUpgradePlanId) && styles.buttonDisabled]}
                  disabled={isPaying || !selectedUpgradePlanId}
                  onPress={() =>
                    startCheckout('subscribe', {
                      planId: selectedUpgradePlanId,
                      billingPeriod: upgradeBillingPeriod
                    })
                  }
                >
                  <AppText style={styles.primaryButtonText}>{text.upgradeSubmit}</AppText>
                </Pressable>
              </>
            )}
          </View>
        ) : null}
      </View>

      {store.subscriptions.length > 0 ? (
        <View style={styles.card}>
          <AppText style={[styles.cardTitle, textAlign]}>{text.subscriptionHistory}</AppText>
          {store.subscriptions.map((subscription) => {
            const planName = locale === 'en' ? subscription.plan?.nameEn : subscription.plan?.nameAr;
            const isCurrent = activeSubscription?.id === subscription.id;
            return (
              <View key={subscription.id} style={[styles.subscriptionRow, isCurrent && styles.subscriptionRowActive]}>
                <AppText style={[styles.listingTitle, textAlign]}>{planName ?? '-'}</AppText>
                <AppText style={[styles.meta, textAlign]}>
                  {text.subscriptionStatus}: {subscription.status}
                  {subscription.isTrial ? ` (${text.statusTrial})` : ''}
                </AppText>
                {subscription.startsAt ? (
                  <AppText style={[styles.meta, textAlign]}>
                    {text.startsAt}: {new Date(subscription.startsAt).toLocaleDateString()}
                  </AppText>
                ) : null}
                {subscription.endsAt ? (
                  <AppText style={[styles.meta, textAlign]}>
                    {text.endsAt}: {new Date(subscription.endsAt).toLocaleDateString()}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.dangerCard}>
        <AppText style={[styles.cardTitle, textAlign, styles.dangerTitle]}>{text.deleteStore}</AppText>
        <AppText style={[styles.meta, textAlign]}>{text.deleteConfirm}</AppText>
        <Pressable style={styles.dangerButton} onPress={() => setShowDeleteConfirm(true)}>
          <AppText style={styles.dangerButtonText}>{text.deleteStore}</AppText>
        </Pressable>
      </View>

      <StoreTrustBadgePanel storeId={store.id} />

      <View style={styles.listingsSection}>
        <View style={[styles.listingsHeader, rowDirection(isRtl)]}>
          <AppText style={[styles.cardTitle, styles.listingsHeaderTitle, textAlign]} numberOfLines={1}>
            {text.storeListings}
          </AppText>
          <Pressable style={styles.addListingButton} onPress={onAddListing}>
            <AppText style={styles.addListingButtonText}>{text.addListing}</AppText>
          </Pressable>
        </View>
        {listings.length === 0 ? (
          <View style={styles.card}>
            <AppText style={[styles.meta, textAlign]}>{text.noListings}</AppText>
          </View>
        ) : (
          listings.map((listing) => (
            <ManagedListingCard
              key={listing.id}
              listing={listing}
              onView={() => onOpenListing(listing.id)}
              onEdit={() => setEditingListing(listing)}
              onPromote={() => setPromotingListing(listing)}
              onToggleSold={() => void toggleListingSold(listing)}
              onDelete={() => setDeletingListing(listing)}
            />
          ))
        )}
      </View>

      {editingListing ? (
        <EditListingModal
          listing={editingListing}
          onClose={() => setEditingListing(null)}
          onSaved={async () => {
            setEditingListing(null);
            setMessage(offersText.updateSuccess);
            await reloadStoreListings();
          }}
          onError={() => setError(offersText.actionError)}
        />
      ) : null}

      {promotingListing ? (
        <PromoteListingModal
          listing={promotingListing}
          plans={promotionPlans}
          onClose={() => setPromotingListing(null)}
          onSaved={async () => {
            setPromotingListing(null);
            setMessage(offersText.promoteSuccess);
            await reloadStoreListings();
          }}
          onPaymentOpened={() => {
            setPromotingListing(null);
            setMessage(offersText.paymentOpened);
          }}
          onError={() => setError(offersText.actionError)}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deletingListing)}
        title={offersText.confirmDeleteTitle}
        message={offersText.confirmDeleteDescription}
        confirmLabel={isDeletingListing ? offersText.saving : offersText.confirmDeleteAction}
        cancelLabel={text.cancel}
        destructive
        onConfirm={() => void confirmDeleteListing()}
        onCancel={() => setDeletingListing(null)}
      />

      <ConfirmDialog
        visible={showDeleteConfirm}
        title={text.deleteStore}
        message={text.deleteConfirm}
        confirmLabel={text.deleteStore}
        cancelLabel={text.cancel}
        destructive
        onConfirm={deleteStore}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyWrap: { gap: 16 },
  emptyText: { color: colors.muted, fontSize: 16, textAlign: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  subtitle: { color: colors.muted, marginBottom: 8 },
  coverWrap: { height: 160, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#eef2f7', ...shadow },
  cover: { width: '100%', height: '100%' },
  coverPlaceholder: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  coverBtn: {
    position: 'absolute',
    bottom: 12,
    backgroundColor: '#fff',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  coverBtnRtlEnd: {
    left: 12
  },
  coverBtnLtrEnd: {
    right: 12
  },
  coverBtnText: { fontWeight: '700', color: colors.brandDark, fontSize: 12 },
  mediaProgress: { marginTop: 12, marginBottom: 4 },
  logoRow: { alignItems: 'center', gap: 12, marginTop: -28, paddingHorizontal: 8 },
  logoWrap: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: '#fff',
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadow
  },
  logo: { width: '100%', height: '100%' },
  storeName: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 8 },
  nameRow: { alignItems: 'center', gap: 8, marginTop: 8 },
  nameRowText: { flex: 1, minWidth: 0 },
  gaugeRow: { gap: 10, marginTop: 12 },
  fieldLabel: { fontWeight: '700', color: colors.ink, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#fff'
  },
  textArea: { minHeight: 88, textAlignVertical: 'top' },
  ltrField: { textAlign: 'left', writingDirection: 'ltr' },
  primaryButton: {
    marginTop: 8,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center'
  },
  primaryButtonText: { color: '#fff', fontWeight: '800' },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff'
  },
  secondaryButtonText: { fontWeight: '700', color: colors.brandDark },
  buttonDisabled: { opacity: 0.7 },
  card: {
    marginTop: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    ...shadow
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  listingsSection: { gap: 4 },
  listingsHeader: { alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, paddingHorizontal: 2 },
  listingsHeaderTitle: { flex: 1, minWidth: 0 },
  addListingButton: { backgroundColor: colors.brandSoft, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  addListingButtonText: { color: colors.brandDark, fontWeight: '800', fontSize: 12 },
  statusBadge: { color: colors.brandDark, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 14 },
  trialHint: {
    color: '#92400e',
    backgroundColor: '#fffbeb',
    borderRadius: radius.md,
    padding: 10,
    fontSize: 13,
    fontWeight: '600'
  },
  actionStack: { gap: 10, marginTop: 8 },
  upgradeButton: { alignItems: 'center' },
  upgradeButtonText: { fontWeight: '800', color: colors.brandDark },
  upgradePanel: { marginTop: 12, gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  upgradeTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  planCard: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: 12,
    gap: 10,
    backgroundColor: '#fff'
  },
  planCardSelected: { borderColor: colors.brand, backgroundColor: '#f0fdf4' },
  planName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  billingRow: { gap: 8 },
  billingChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: 10,
    gap: 4
  },
  billingChipActive: { borderColor: colors.brand, backgroundColor: '#ecfdf5' },
  billingChipLabel: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  billingChipPrice: { fontSize: 15, fontWeight: '800', color: colors.ink },
  billingChipVat: { fontSize: 11, color: colors.muted, marginTop: 2 },
  billingChipMeta: { fontSize: 12, color: colors.muted },
  billingChipLabelActive: { color: colors.brandDark },
  darkButton: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center'
  },
  listingTitle: { fontWeight: '700', color: colors.ink },
  subscriptionRow: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: 12,
    gap: 4,
    marginTop: 4
  },
  subscriptionRowActive: { borderColor: colors.brand, backgroundColor: '#f0fdf4' },
  dangerCard: {
    marginTop: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
    ...shadow
  },
  dangerTitle: { color: colors.danger },
  dangerButton: {
    marginTop: 4,
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center'
  },
  dangerButtonText: { color: '#fff', fontWeight: '800' },
  successBanner: { backgroundColor: '#ecfdf5', borderRadius: radius.md, padding: 12 },
  successText: { color: '#047857', fontWeight: '700' },
  textRtl: { textAlign: 'right', writingDirection: 'rtl' },
  textLtr: { textAlign: 'left', writingDirection: 'ltr' }
});
