'use client';

import { Camera, Eye, Megaphone, Store, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { SiteFooter } from '@/components/home/site-footer';
import { ListingMediaCover } from '@/components/listings/listing-media-cover';
import { UploadProgress } from '@/components/media/upload-progress';
import { SiteHeaderSearch, UserSiteHeader } from '@/components/navigation/user-site-header';
import { MyStorePageSkeleton } from '@/components/stores/my-store-page-skeleton';
import { StorePlanPickerModal, type StorePlanPickerPlan } from '@/components/stores/store-plan-picker-modal';
import { StoreSubscriptionHistory } from '@/components/stores/store-subscription-history';
import { StoreTrustBadgePanel } from '@/components/trust-badge/store-trust-badge-panel';
import { SubscriptionRingGauge } from '@/components/stores/subscription-ring-gauge';
import { api } from '@/lib/api';
import { buildBannerAdRequestUrl } from '@/lib/banner-ad-prefill';
import { resolveApiErrorMessage } from '@/lib/api-errors';
import { consumeStorePaymentReturn, freshFetchHeaders, freshFetchParams } from '@/lib/payment-return';
import { storePendingThawaniSession } from '@/lib/thawani-session';
import { registerMediaPreviewUrl, resolveMediaUrl } from '@/lib/media-url';
import {
  MediaUploadCancelledError,
  abortActiveMediaCompression,
  uploadMediaFile
} from '@/lib/media-upload';
import { useI18n } from '@/lib/i18n';
import { getUserAccessToken, getStoredUser } from '@/lib/user-auth';
import { syncCurrentUser } from '@/lib/sync-current-user';
import { canActivateStorePlanWithoutPayment } from '@/lib/store-plan-activation';
import { filterPlansForUpgrade } from '@/lib/store-plan-upgrade';
import { getBillingPeriodLabel, type StoreBillingPeriod } from '@/lib/store-billing-period';
import {
  canRenewActiveSubscriptionWithinWindow,
  getListingsUsageColor,
  getSubscriptionPlanListingAllowance,
  getSubscriptionTimeUsage,
  getTimeUsageColor
} from '@/lib/subscription-usage';

type StoreSubscription = {
  id: string;
  planId: string;
  status: string;
  isActive: boolean;
  isTrial: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  maxListings: number;
  baselineListings?: number;
  finalPrice: string | number;
  billingPeriod: StoreBillingPeriod;
  plan?: {
    id: string;
    nameAr: string;
    nameEn: string;
    trialMaxListings?: number;
    isAdminFree?: boolean;
    sortOrder?: number;
    descriptionAr?: string;
    descriptionEn?: string;
  };
};

type OwnerStore = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  bioAr?: string;
  bioEn?: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  isActive: boolean;
  accessStatus: 'ACTIVE' | 'TRIAL' | 'TRIAL_EXPIRED' | 'SUBSCRIPTION_EXPIRED' | 'DISABLED';
  requiresPayment: boolean;
  listingsConsumed?: number;
  subscriptions: StoreSubscription[];
  rootCategory?: { id?: string; nameAr?: string; nameEn?: string };
};

type StoreListing = {
  id: string;
  title: string;
  price?: string | number | null;
  currency: string;
  city?: string | null;
  area?: string | null;
  images?: Array<{ imageUrl: string }>;
  category?: { nameAr?: string; nameEn?: string; name?: string };
};

const labels = {
  ar: {
    title: 'متجري',
    subtitle: 'إدارة صورة المتجر والغلاف ومراقبة الاشتراك وعروض المتجر',
    noStore: 'لا يوجد متجر مرتبط بحسابك.',
    createStore: 'إنشاء متجر',
    storeInfo: 'بيانات المتجر',
    logo: 'شعار المتجر',
    cover: 'غلاف المتجر',
    changeLogo: 'تغيير الشعار',
    changeCover: 'تغيير الغلاف',
    removeLogo: 'إزالة الشعار',
    removeCover: 'إزالة الغلاف',
    compressing: 'جاري ضغط الصورة...',
    uploading: 'جاري الرفع...',
    processing: 'جاري المعالجة...',
    cancelUpload: 'إلغاء الرفع',
    uploaded: 'تم الرفع',
    bioAr: 'نبذة (عربي)',
    bioEn: 'نبذة (إنجليزي)',
    save: 'حفظ التغييرات',
    saving: 'جاري الحفظ...',
    saved: 'تم تحديث المتجر بنجاح.',
    saveError: 'تعذر تحديث المتجر.',
    subscription: 'الاشتراك',
    statusActive: 'نشط',
    statusTrial: 'تجريبي',
    statusExpired: 'منتهي',
    statusDisabled: 'معطّل',
    endsAt: 'ينتهي في',
    maxListings: 'حد العروض',
    listingsUsed: 'عروض نشطة',
    listingsConsumed: 'مستهلكة',
    listingsRemaining: 'متبقية',
    listingsUsage: 'استخدام العروض',
    subscriptionTime: 'مدة الاشتراك',
    daysConsumed: 'مستهلكة',
    daysRemaining: 'متبقية',
    dayUnit: 'يوم',
    upgrade: 'ترقية الخطة',
    upgradeTitle: 'ترقية الخطة',
    upgradeSubmit: 'متابعة للترقية',
    upgradeFree: 'تفعيل الخطة مجاناً',
    renewPlan: 'تجديد الخطة',
    renewFree: 'تجديد مجاني',
    paidLimitHint: 'حد العروض بعد الدفع',
    trialLimitHint: 'حد الفترة التجريبية',
    loadingPlans: 'جاري تحميل الخطط...',
    noPlans: 'لا توجد خطط أخرى متاحة حالياً.',
    noPaidUpgradePlans: 'لا توجد خطط مدفوعة أعلى متاحة للترقية حالياً.',
    freePlan: 'مجاناً',
    trialBadge: 'تجربة مجانية',
    trialDays: 'يوم',
    selectPlan: 'اختيار الخطة',
    selectPeriod: 'اختر مدة الاشتراك',
    selectPeriodHint: 'حدّد مدة الاشتراك المناسبة لمتجرك.',
    discount: 'خصم',
    vatShort: 'ضريبة القيمة المضافة',
    storeListings: 'عروض المتجر',
    noListings: 'لا توجد عروض منشورة من المتجر بعد.',
    addListing: 'إضافة عرض من المتجر',
    viewListing: 'عرض',
    promoteBanner: 'ترويج بالبنر',
    loadError: 'تعذر تحميل بيانات المتجر.',
    checkoutError: 'تعذر إتمام العملية.',
    adminFreeBadge: 'مجانية (شهر واحد)',
    paymentComingSoon: 'سيتم توفر التفعيل المدفوع قريباً.',
    activateFree: 'تفعيل الاشتراك (مجاني)',
    activatePaid: 'تفعيل الاشتراك المدفوع',
    subscriptionHistory: 'سجل الاشتراكات',
    subscriptionHistoryEmpty: 'لا يوجد سجل اشتراكات بعد.',
    subscriptionHistoryLoading: 'جاري تحميل السجل...',
    loadMoreSubscriptions: 'تحميل الاشتراكات السابقة',
    currentSubscriptionBadge: 'الحالي',
    viewInvoice: 'عرض الفاتورة',
    invoiceTitle: 'فاتورة الاشتراك',
    invoiceNumber: 'رقم الفاتورة',
    invoiceDate: 'تاريخ الفاتورة',
    secondPartyTitle: 'الطرف الثاني',
    storeOwnerLabel: 'صاحب المتجر',
    storeNameLabel: 'اسم المتجر',
    invoiceProduct: 'المنتج',
    unitPrice: 'السعر',
    subtotal: 'المجموع الفرعي',
    vatTotal: 'ضريبة القيمة المضافة (5%)',
    grandTotal: 'المجموع الكلي',
    freeLabel: 'مجاني',
    vatShortLabel: 'ض.ق.م',
    platformInfo: 'معلومات المنصة',
    platformEmail: 'البريد الإلكتروني',
    platformWebsite: 'الموقع الإلكتروني',
    platformTaxNumber: 'الرقم الضريبي',
    platformCommercialRegistration: 'السجل التجاري',
    platformLicense: 'License',
    downloadInvoicePdf: 'تحميل PDF',
    downloadingInvoice: 'جاري التحميل...',
    startsAt: 'يبدأ في',
    subscriptionStatus: 'الحالة',
    cancel: 'إلغاء',
    submitting: 'جاري المعالجة...',
    upgradeConfirmTitle: 'تأكيد ترقية الخطة',
    upgradeConfirmDescription:
      'سيتم إنهاء الاشتراك الحالي وتفعيل الخطة الجديدة. لن تُحذف إعلاناتك السابقة، لكن مستوى التمييز المعروض سيتبع خطة الاشتراك الجديدة فقط.',
    upgradeConfirm: 'تأكيد الترقية',
    listingLimitReached:
      'وصلت إلى حد العروض في خطتك الحالية. العروض المنشورة ستبقى ظاهرة، لكن لا يمكن إضافة عروض جديدة إلا بعد ترقية الخطة أو بدء فترة اشتراك جديدة. حذف العروض لا يحرر الحصة.',
    listingsBaselineHint: 'عروض سابقة ظاهرة',
    listingsSlotsStickyHint: 'حذف العرض لا يحرر حصة الخطة خلال فترة الاشتراك الحالية.',
    listingsPlanAllowanceHint: 'عروض جديدة في الخطة',
    listingsTotalHint: 'الإجمالي المسموح',
    storeCreateSuccess: 'تم إنشاء المتجر وتفعيل الاشتراك بنجاح.',
    storeUpgradeSuccess: 'تم ترقية خطة المتجر بنجاح.',
    storeRenewSuccess: 'تم تجديد اشتراك المتجر بنجاح.'
  },
  en: {
    title: 'My Store',
    subtitle: 'Manage your store branding, subscription and store listings',
    noStore: 'You do not have a store yet.',
    createStore: 'Create store',
    storeInfo: 'Store details',
    logo: 'Store logo',
    cover: 'Store cover',
    changeLogo: 'Change logo',
    changeCover: 'Change cover',
    removeLogo: 'Remove logo',
    removeCover: 'Remove cover',
    compressing: 'Compressing image...',
    uploading: 'Uploading...',
    processing: 'Processing...',
    cancelUpload: 'Cancel upload',
    uploaded: 'Uploaded',
    bioAr: 'Bio (Arabic)',
    bioEn: 'Bio (English)',
    save: 'Save changes',
    saving: 'Saving...',
    saved: 'Store updated successfully.',
    saveError: 'Could not update store.',
    subscription: 'Subscription',
    statusActive: 'Active',
    statusTrial: 'Trial',
    statusExpired: 'Expired',
    statusDisabled: 'Disabled',
    endsAt: 'Ends on',
    maxListings: 'Listing limit',
    listingsUsed: 'Active listings',
    listingsConsumed: 'Used',
    listingsRemaining: 'Remaining',
    listingsUsage: 'Listing usage',
    subscriptionTime: 'Subscription period',
    daysConsumed: 'Elapsed',
    daysRemaining: 'Remaining',
    dayUnit: 'days',
    upgrade: 'Upgrade plan',
    upgradeTitle: 'Upgrade plan',
    upgradeSubmit: 'Continue upgrade',
    upgradeFree: 'Activate plan for free',
    renewPlan: 'Renew plan',
    renewFree: 'Free renewal',
    paidLimitHint: 'Listing limit after payment',
    trialLimitHint: 'Trial listing limit',
    loadingPlans: 'Loading plans...',
    noPlans: 'No other plans are available right now.',
    noPaidUpgradePlans: 'No higher paid plans are available for upgrade right now.',
    freePlan: 'Free',
    trialBadge: 'Free trial',
    trialDays: 'days',
    selectPlan: 'Select plan',
    selectPeriod: 'Choose subscription period',
    selectPeriodHint: 'Pick the subscription period that works best for your store.',
    discount: 'Discount',
    vatShort: 'VAT',
    storeListings: 'Store listings',
    noListings: 'No store listings yet.',
    addListing: 'Add store listing',
    viewListing: 'View',
    promoteBanner: 'Promote with banner',
    loadError: 'Could not load store data.',
    checkoutError: 'Could not complete the request.',
    adminFreeBadge: 'Free (1 month)',
    paymentComingSoon: 'Paid activation will be available soon.',
    activateFree: 'Activate subscription (free)',
    activatePaid: 'Activate paid subscription',
    subscriptionHistory: 'Subscription history',
    subscriptionHistoryEmpty: 'No subscription history yet.',
    subscriptionHistoryLoading: 'Loading history...',
    loadMoreSubscriptions: 'Load previous subscriptions',
    currentSubscriptionBadge: 'Current',
    viewInvoice: 'View invoice',
    invoiceTitle: 'Subscription invoice',
    invoiceNumber: 'Invoice no.',
    invoiceDate: 'Invoice date',
    secondPartyTitle: 'Second party',
    storeOwnerLabel: 'Store owner',
    storeNameLabel: 'Store name',
    invoiceProduct: 'Product',
    unitPrice: 'Price',
    subtotal: 'Subtotal',
    vatTotal: 'VAT (5%)',
    grandTotal: 'Grand total',
    freeLabel: 'Free',
    vatShortLabel: 'VAT',
    platformInfo: 'Platform information',
    platformEmail: 'Email',
    platformWebsite: 'Website',
    platformTaxNumber: 'Tax number',
    platformCommercialRegistration: 'Commercial registration',
    platformLicense: 'License',
    downloadInvoicePdf: 'Download PDF',
    downloadingInvoice: 'Downloading...',
    startsAt: 'Starts on',
    subscriptionStatus: 'Status',
    cancel: 'Cancel',
    submitting: 'Processing...',
    upgradeConfirmTitle: 'Confirm plan upgrade',
    upgradeConfirmDescription:
      'Your current subscription will end and the new plan will be activated. Your existing listings will stay published, but their promotion level will follow the new subscription plan only.',
    upgradeConfirm: 'Confirm upgrade',
    listingLimitReached:
      'You have reached your plan listing limit. Published listings stay visible, but you cannot add new ones until you upgrade or start a new subscription period. Deleting listings does not free slots.',
    listingsBaselineHint: 'Previous listings still visible',
    listingsSlotsStickyHint: 'Deleting a listing does not free a plan slot during the current subscription period.',
    listingsPlanAllowanceHint: 'New listings in plan',
    listingsTotalHint: 'Total allowed',
    storeCreateSuccess: 'Your store was created and the subscription is active.',
    storeUpgradeSuccess: 'Your store plan was upgraded successfully.',
    storeRenewSuccess: 'Your store subscription was renewed successfully.'
  }
} as const;

const fallbackImage = '/logo.png';

export function MyStorePage() {
  const router = useRouter();
  const { dir, locale, localizedPath, m } = useI18n();
  const text = labels[locale];
  const [store, setStore] = useState<OwnerStore | null>(null);
  const [listings, setListings] = useState<StoreListing[]>([]);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [mediaTarget, setMediaTarget] = useState<'logo' | 'cover' | null>(null);
  const [mediaStage, setMediaStage] = useState<'idle' | 'compressing' | 'uploading' | 'processing' | 'success'>('idle');
  const [mediaProgress, setMediaProgress] = useState(0);
  const mediaSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaAbortRef = useRef<AbortController | null>(null);
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [pendingUpgrade, setPendingUpgrade] = useState<{
    planId: string;
    billingPeriod: StoreBillingPeriod;
  } | null>(null);
  const [plans, setPlans] = useState<StorePlanPickerPlan[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [ownerName, setOwnerName] = useState(() => getStoredUser()?.fullName ?? '');

  const authHeaders = useMemo(() => {
    const token = getUserAccessToken();
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  }, []);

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
  const canAddListing = Boolean(
    activeSubscription &&
      store?.accessStatus !== 'SUBSCRIPTION_EXPIRED' &&
      store?.accessStatus !== 'TRIAL_EXPIRED' &&
      store?.accessStatus !== 'DISABLED' &&
      listingsUsedCount < planListingAllowance
  );
  const isAtListingPlanLimit = Boolean(activeSubscription && listingsUsedCount >= planListingAllowance);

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

  const trialCanActivateFree = Boolean(
    activeSubscription?.plan &&
      canActivateStorePlanWithoutPayment(
        activeSubscription.plan,
        activeSubscription.billingPeriod,
        Number(activeSubscription.finalPrice)
      )
  );

  const canRenewFree = Boolean(
    renewReference?.plan &&
      canActivateStorePlanWithoutPayment(
        renewReference.plan,
        renewReference.billingPeriod,
        Number(renewReference.finalPrice)
      )
  );

  const activeNonTrialSubscription =
    activeSubscription && !activeSubscription.isTrial ? activeSubscription : null;

  const canRenewWithinWindow = Boolean(
    activeNonTrialSubscription?.endsAt &&
      canRenewActiveSubscriptionWithinWindow(activeNonTrialSubscription.endsAt)
  );

  const isExpiredRenewal = Boolean(
    store?.requiresPayment && !isOnActiveTrial && !activeNonTrialSubscription
  );

  const showActivateFreeButton = isOnActiveTrial && trialCanActivateFree;
  const showActivatePaidButton = isOnActiveTrial && !trialCanActivateFree;
  const showRenewButton = Boolean(
    renewReference && !isOnActiveTrial && (isExpiredRenewal || canRenewWithinWindow)
  );
  const showUpgradeButton = Boolean(store && (store.accessStatus === 'ACTIVE' || store.accessStatus === 'TRIAL'));

  const upgradePlans = useMemo(
    () =>
      filterPlansForUpgrade<StorePlanPickerPlan>(
        plans,
        activeSubscription?.plan?.id,
        activeSubscription?.plan?.sortOrder ?? 0
      ),
    [plans, activeSubscription?.plan?.id, activeSubscription?.plan?.sortOrder]
  );

  const pickerLabels = {
    selectPeriod: text.selectPeriod,
    selectPeriodHint: text.selectPeriodHint,
    freePlan: text.freePlan,
    maxListings: text.maxListings,
    vatShort: text.vatShort,
    discount: text.discount,
    trialBadge: text.trialBadge,
    trialDays: text.trialDays,
    adminFreeBadge: text.adminFreeBadge,
    selectPlan: text.selectPlan,
    noPlans: text.noPlans,
    cancel: text.cancel,
    submitting: text.submitting
  };

  const loadPlans = async (rootCategoryId: string) => {
    setIsLoadingPlans(true);
    try {
      const response = await api.get<{ data: StorePlanPickerPlan[] }>('/stores/plans', {
        headers: authHeaders,
        params: { rootCategoryId }
      });
      setPlans(response.data.data);
    } catch {
      setPlans([]);
    } finally {
      setIsLoadingPlans(false);
    }
  };

  const loadStore = useCallback(
    async (options?: { refresh?: boolean; successMessage?: string }) => {
      setError('');
      setIsLoading(true);
      try {
        const response = await api.get<{ data: OwnerStore[] }>('/stores/me', {
          headers: { ...authHeaders, ...freshFetchHeaders },
          params: freshFetchParams(Boolean(options?.refresh))
        });
        const nextStore = response.data.data.find((item) => item.isActive) ?? response.data.data[0] ?? null;
        setStore(nextStore);
        if (nextStore) {
          setLogoUrl(nextStore.logoUrl ?? null);
          setCoverUrl(nextStore.coverUrl ?? null);
          setBioAr(nextStore.bioAr ?? '');
          setBioEn(nextStore.bioEn ?? '');
          const adsResponse = await api.get<{ data: { items: StoreListing[] } }>(`/stores/${nextStore.id}/ads`, {
            headers: { ...authHeaders, ...freshFetchHeaders },
            params: { page: 1, limit: 20, ...freshFetchParams(Boolean(options?.refresh)) }
          });
          setListings(adsResponse.data.data.items);
        }
        if (options?.successMessage) {
          setMessage(options.successMessage);
        }
      } catch {
        setError(text.loadError);
      } finally {
        setIsLoading(false);
      }
    },
    [authHeaders, text.loadError]
  );

  useEffect(() => {
    const token = getUserAccessToken();
    if (!token) {
      router.replace(localizedPath('/login'));
      return;
    }

    const paymentReturn = consumeStorePaymentReturn();
    const successMessage =
      paymentReturn?.action === 'create'
        ? text.storeCreateSuccess
        : paymentReturn?.action === 'renew'
          ? text.storeRenewSuccess
          : paymentReturn
            ? text.storeUpgradeSuccess
            : undefined;

    void loadStore({ refresh: Boolean(paymentReturn), successMessage });
    void syncCurrentUser(token).then((user) => {
      if (user?.fullName) setOwnerName(user.fullName);
    });
  }, [
    loadStore,
    localizedPath,
    router,
    text.storeCreateSuccess,
    text.storeRenewSuccess,
    text.storeUpgradeSuccess
  ]);

  useEffect(() => {
    if (!upgradeModalOpen || !store?.rootCategory?.id) return;
    loadPlans(store.rootCategory.id);
  }, [upgradeModalOpen, store?.rootCategory?.id]);

  const isMediaBusy = mediaStage === 'compressing' || mediaStage === 'uploading' || mediaStage === 'processing';

  const cancelMediaUpload = () => {
    abortActiveMediaCompression();
    mediaAbortRef.current?.abort();
    mediaAbortRef.current = null;
    setMediaTarget(null);
    setMediaStage('idle');
    setMediaProgress(0);
  };

  const uploadImage = async (event: ChangeEvent<HTMLInputElement>, target: 'logo' | 'cover') => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isMediaBusy) return;

    setError('');
    if (mediaSuccessTimer.current) clearTimeout(mediaSuccessTimer.current);
    setMediaTarget(target);
    setMediaProgress(0);
    const controller = new AbortController();
    mediaAbortRef.current = controller;

    try {
      const result = await uploadMediaFile(file, 'stores', {
        signal: controller.signal,
        onStageChange: setMediaStage,
        onProgress: setMediaProgress
      });
      registerMediaPreviewUrl(result.key, result.url);
      if (target === 'logo') setLogoUrl(result.key);
      else setCoverUrl(result.key);
      setMediaStage('success');
      setMediaProgress(1);
      mediaSuccessTimer.current = setTimeout(() => {
        setMediaTarget(null);
        setMediaStage('idle');
        setMediaProgress(0);
      }, 1600);
    } catch (caught) {
      setMediaTarget(null);
      setMediaStage('idle');
      setMediaProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setError(text.saveError);
      }
    } finally {
      mediaAbortRef.current = null;
    }
  };

  const saveStore = async (event: FormEvent) => {
    event.preventDefault();
    if (!store) return;
    setError('');
    setMessage('');
    setIsSaving(true);
    try {
      const response = await api.patch<{ data: OwnerStore }>(
        `/stores/${store.id}`,
        { logoUrl: logoUrl ?? undefined, coverUrl: coverUrl ?? undefined, bioAr, bioEn },
        { headers: authHeaders }
      );
      setStore((current) => (current ? { ...current, ...response.data.data } : current));
      setMessage(text.saved);
    } catch {
      setError(text.saveError);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubscriptionAction = async (
    endpoint: 'activate-paid' | 'subscribe' | 'renew-subscription',
    options?: { planId: string; billingPeriod: StoreBillingPeriod }
  ) => {
    if (!store) return;

    setIsPaying(true);
    setError('');
    try {
      const path =
        endpoint === 'activate-paid'
          ? `/stores/${store.id}/activate-paid`
          : endpoint === 'renew-subscription'
            ? `/stores/${store.id}/renew-subscription`
            : `/stores/${store.id}/subscribe`;

      const body =
        endpoint === 'subscribe' && options
          ? { planId: options.planId, billingPeriod: options.billingPeriod }
          : undefined;

      const response = await api.post<{
        data: { checkout?: { paymentUrl?: string; sessionId?: string; activated?: boolean } };
      }>(
        path,
        body,
        { headers: authHeaders, params: { locale } }
      );

      const checkout = response.data.data.checkout;
      if (checkout?.paymentUrl) {
        if (checkout.sessionId) storePendingThawaniSession(checkout.sessionId);
        window.location.href = checkout.paymentUrl;
        return;
      }

      setUpgradeModalOpen(false);
      await loadStore();
    } catch (actionError) {
      setError(
        resolveApiErrorMessage(
          actionError,
          {
            PAYMENT_COMING_SOON: m.errors.PAYMENT_COMING_SOON,
            SUBSCRIPTION_RENEWAL_TOO_EARLY: m.errors.SUBSCRIPTION_RENEWAL_TOO_EARLY,
            SUBSCRIPTION_FREE_PLAN_UPGRADE_NOT_ALLOWED: m.errors.SUBSCRIPTION_FREE_PLAN_UPGRADE_NOT_ALLOWED,
            SUBSCRIPTION_SAME_PLAN_NOT_ALLOWED: m.errors.SUBSCRIPTION_SAME_PLAN_NOT_ALLOWED,
            SUBSCRIPTION_DOWNGRADE_NOT_ALLOWED: m.errors.SUBSCRIPTION_DOWNGRADE_NOT_ALLOWED
          },
          text.checkoutError
        )
      );
    } finally {
      setIsPaying(false);
    }
  };

  const openUpgradeModal = () => {
    setError('');
    setUpgradeModalOpen(true);
  };

  const statusLabel = (status: OwnerStore['accessStatus']) => {
    if (status === 'ACTIVE') return text.statusActive;
    if (status === 'TRIAL') return text.statusTrial;
    if (status === 'DISABLED') return text.statusDisabled;
    return text.statusExpired;
  };

  const storeName = store ? (locale === 'en' ? store.nameEn : store.nameAr) : '';
  const inputClass = 'w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:ring-2 focus:ring-green-500';

  return (
    <div className="site-page-shell bg-gray-50" dir={dir}>
      <UserSiteHeader>
        <SiteHeaderSearch />
      </UserSiteHeader>

      <main className="site-container site-page-main site-page-main--wide min-w-0">
        <section className="mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-ink-950 p-8 text-white shadow-lg">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
              <Store size={32} />
            </div>
            <div>
              <h1 className="text-3xl font-black">{text.title}</h1>
              <p className="text-white/80">{text.subtitle}</p>
            </div>
          </div>
        </section>

        {isLoading ? (
          <MyStorePageSkeleton />
        ) : !store ? (
          <div className="rounded-3xl bg-white p-10 text-center shadow-sm">
            <p className="mb-6 text-gray-600">{text.noStore}</p>
            <Link href={localizedPath('/stores/create')} className="inline-flex rounded-xl bg-green-600 px-6 py-3 font-bold text-white">
              {text.createStore}
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <form onSubmit={saveStore} className="space-y-6">
              <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
                <div className="relative h-48 bg-slate-100">
                  <img src={coverUrl ? resolveMediaUrl(coverUrl) : fallbackImage} alt={storeName} className={`h-full w-full ${coverUrl ? 'object-cover' : 'object-contain p-8'}`} />
                  <label
                    className={`absolute bottom-4 end-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/95 px-4 py-2 text-sm font-bold shadow ${
                      isMediaBusy ? 'pointer-events-none opacity-70' : ''
                    }`}
                  >
                    <Upload size={16} />
                    {text.changeCover}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => void uploadImage(event, 'cover')}
                      className="hidden"
                      disabled={isMediaBusy}
                    />
                  </label>
                  {coverUrl ? (
                    <button
                      type="button"
                      onClick={() => setCoverUrl(null)}
                      disabled={isMediaBusy}
                      className="absolute top-4 start-4 rounded-xl bg-white/95 px-4 py-2 text-sm font-bold shadow disabled:opacity-60"
                    >
                      {text.removeCover}
                    </button>
                  ) : null}
                </div>
                <div className="p-6 md:p-8">
                  <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end">
                    <div className="relative -mt-16 h-28 w-28 overflow-hidden rounded-2xl border-4 border-white bg-white shadow">
                      <img src={logoUrl ? resolveMediaUrl(logoUrl) : fallbackImage} alt={storeName} className={`h-full w-full ${logoUrl ? 'object-cover' : 'object-contain p-3'}`} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <label
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-bold text-white ${
                          isMediaBusy ? 'pointer-events-none opacity-70' : ''
                        }`}
                      >
                        <Camera size={16} />
                        {text.changeLogo}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(event) => void uploadImage(event, 'logo')}
                          className="hidden"
                          disabled={isMediaBusy}
                        />
                      </label>
                      {logoUrl ? (
                        <button
                          type="button"
                          onClick={() => setLogoUrl(null)}
                          disabled={isMediaBusy}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-60"
                        >
                          <X size={16} />
                          {text.removeLogo}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {mediaTarget && mediaStage !== 'idle' ? (
                    <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <UploadProgress
                        stage={mediaStage}
                        ratio={mediaProgress}
                        compressingLabel={text.compressing}
                        uploadingLabel={text.uploading}
                        processingLabel={text.processing}
                        cancelLabel={text.cancelUpload}
                        uploadedLabel={text.uploaded}
                        onCancel={isMediaBusy ? cancelMediaUpload : undefined}
                      />
                    </div>
                  ) : null}

                  <h2 className="mb-2 text-2xl font-black">{storeName}</h2>
                  <p className="mb-6 text-sm text-slate-500">
                    {(locale === 'en' ? store.rootCategory?.nameEn : store.rootCategory?.nameAr) ?? ''}
                  </p>

                  <div className="grid gap-5">
                    <Field label={text.bioAr}>
                      <textarea value={bioAr} onChange={(event) => setBioAr(event.target.value)} className={`${inputClass} min-h-28 resize-none`} maxLength={2000} />
                    </Field>
                    <Field label={text.bioEn}>
                      <textarea value={bioEn} onChange={(event) => setBioEn(event.target.value)} className={`${inputClass} min-h-28 resize-none`} maxLength={2000} dir="ltr" />
                    </Field>
                  </div>

                  {error ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">{error}</p> : null}
                  {message ? <p className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700">{message}</p> : null}

                  <button type="submit" disabled={isSaving} className="mt-6 rounded-xl bg-green-600 px-6 py-3 font-bold text-white disabled:opacity-70">
                    {isSaving ? text.saving : text.save}
                  </button>
                </div>
              </div>

              <section className="rounded-3xl bg-white p-6 shadow-sm md:p-8">
                <div className="mb-6 flex items-center justify-between gap-4">
                  <h2 className="text-2xl font-black">{text.storeListings}</h2>
                  {canAddListing ? (
                    <Link href={localizedPath('/add-listing')} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">
                      {text.addListing}
                    </Link>
                  ) : (
                    <span className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-bold text-slate-500" title={text.listingLimitReached}>
                      {text.addListing}
                    </span>
                  )}
                </div>
                {isAtListingPlanLimit ? (
                  <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {text.listingLimitReached}
                  </p>
                ) : null}
                {listings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-gray-500">{text.noListings}</p>
                ) : (
                  <div className="space-y-4">
                    {listings.map((listing) => {
                      const categoryName =
                        (locale === 'en' ? listing.category?.nameEn : listing.category?.nameAr) ?? listing.category?.name ?? '';
                      const bannerAdHref = buildBannerAdRequestUrl(localizedPath, {
                        listingId: listing.id,
                        title: listing.title,
                        imageUrl: listing.images?.[0]?.imageUrl
                      });

                      return (
                        <div
                          key={listing.id}
                          className="flex flex-col gap-4 rounded-2xl border border-gray-100 p-4 sm:flex-row"
                        >
                          <ListingMediaCover
                            items={listing.images}
                            alt={listing.title}
                            fallbackSrc={fallbackImage}
                            className="h-24 w-full shrink-0 rounded-xl sm:w-28"
                            imageClassName="h-24 w-full rounded-xl sm:w-28"
                          />
                          <div className="min-w-0 flex-1">
                            <h3 className="font-bold">{listing.title}</h3>
                            <p className="text-sm text-gray-500">{categoryName}</p>
                            <p className="mt-1 font-bold text-green-600">
                              {listing.price ? `${listing.price} ${listing.currency}` : '-'}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Link
                                href={localizedPath(`/listing/${listing.id}`)}
                                className="inline-flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200"
                              >
                                <Eye size={16} />
                                {text.viewListing}
                              </Link>
                              <Link
                                href={bannerAdHref}
                                className="inline-flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm font-medium text-brand-700 transition hover:bg-brand-100"
                              >
                                <Megaphone size={16} />
                                {text.promoteBanner}
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </form>

            <aside className="space-y-6">
              <div className="rounded-3xl bg-white p-6 shadow-sm md:p-8">
                <h2 className="mb-4 text-2xl font-black">{text.subscription}</h2>
                <div className="mb-4 inline-flex rounded-full bg-green-50 px-3 py-1 text-sm font-bold text-green-700">
                  {statusLabel(store.accessStatus)}
                </div>
                {activeSubscription ? (
                  <div className="space-y-4 text-sm text-gray-600">
                    <div>
                      <p className="font-bold text-gray-900">
                        {locale === 'en' ? activeSubscription.plan?.nameEn : activeSubscription.plan?.nameAr}
                      </p>
                      <p className="mt-1">
                        {getBillingPeriodLabel(activeSubscription.billingPeriod, locale)}
                        {activeSubscription.isTrial ? ` • ${text.statusTrial}` : ''}
                      </p>
                      <p className="mt-1">
                        {text.endsAt}:{' '}
                        {activeSubscription.endsAt
                          ? new Date(activeSubscription.endsAt).toLocaleDateString(locale === 'ar' ? 'ar-OM' : 'en-GB')
                          : '-'}
                      </p>
                    </div>

                    {activeSubscription.isTrial ? (
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                        {text.trialLimitHint}: {planListingAllowance} • {text.paidLimitHint}: {activeSubscription.maxListings}
                      </p>
                    ) : null}

                    {carriedOverListings > 0 ? (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                        {text.listingsBaselineHint}: {carriedOverListings} • {text.listingsPlanAllowanceHint}:{' '}
                        {planListingAllowance}
                      </p>
                    ) : null}

                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-700">{text.listingsSlotsStickyHint}</p>

                    <div className="grid grid-cols-2 gap-3">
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
                    </div>
                  </div>
                ) : null}

                {showActivatePaidButton ? (
                  <button
                    type="button"
                    disabled={isPaying}
                    onClick={() => handleSubscriptionAction('activate-paid')}
                    className="w-full rounded-xl bg-green-600 px-4 py-3 font-bold text-white disabled:opacity-70"
                  >
                    {text.activatePaid}
                  </button>
                ) : null}

                <div className="mt-6 space-y-3">
                  {showActivateFreeButton ? (
                    <button
                      type="button"
                      disabled={isPaying}
                      onClick={() => handleSubscriptionAction('activate-paid')}
                      className="w-full rounded-xl bg-green-600 px-4 py-3 font-bold text-white disabled:opacity-70"
                    >
                      {text.activateFree}
                    </button>
                  ) : null}

                  {showRenewButton ? (
                    <button
                      type="button"
                      disabled={isPaying}
                      onClick={() => handleSubscriptionAction('renew-subscription')}
                      className="w-full rounded-xl border border-green-600 bg-white px-4 py-3 font-bold text-green-700 disabled:opacity-60"
                    >
                      {canRenewFree ? text.renewFree : text.renewPlan}
                    </button>
                  ) : null}

                  {showUpgradeButton ? (
                    <button
                      type="button"
                      disabled={isPaying}
                      onClick={openUpgradeModal}
                      className="w-full rounded-xl bg-green-600 px-4 py-3 font-bold text-white disabled:opacity-70"
                    >
                      {text.upgrade}
                    </button>
                  ) : null}
                </div>
              </div>

              <StoreTrustBadgePanel storeId={store.id} />

              <StoreSubscriptionHistory
                storeId={store.id}
                locale={locale}
                activeSubscriptionId={activeSubscription?.id}
                userName={ownerName}
                storeName={storeName}
                authHeaders={authHeaders}
                labels={{
                  title: text.subscriptionHistory,
                  startsAt: text.startsAt,
                  endsAt: text.endsAt,
                  maxListings: text.maxListings,
                  loadMore: text.loadMoreSubscriptions,
                  loading: text.subscriptionHistoryLoading,
                  empty: text.subscriptionHistoryEmpty,
                  currentBadge: text.currentSubscriptionBadge,
                  viewInvoice: text.viewInvoice,
                  invoice: {
                    title: text.invoiceTitle,
                    invoiceNumber: text.invoiceNumber,
                    invoiceDate: text.invoiceDate,
                    secondPartyTitle: text.secondPartyTitle,
                    storeOwnerLabel: text.storeOwnerLabel,
                    storeNameLabel: text.storeNameLabel,
                    product: text.invoiceProduct,
                    unitPrice: text.unitPrice,
                    subtotal: text.subtotal,
                    vatTotal: text.vatTotal,
                    grandTotal: text.grandTotal,
                    free: text.freeLabel,
                    maxListings: text.maxListings,
                    platformInfo: text.platformInfo,
                    email: text.platformEmail,
                    website: text.platformWebsite,
                    taxNumber: text.platformTaxNumber,
                    commercialRegistration: text.platformCommercialRegistration,
                    license: text.platformLicense,
                    downloadPdf: text.downloadInvoicePdf,
                    downloading: text.downloadingInvoice,
                    close: text.cancel
                  }
                }}
              />
            </aside>
          </div>
        )}

        <StorePlanPickerModal
          open={upgradeModalOpen}
          onClose={() => setUpgradeModalOpen(false)}
          title={text.upgradeTitle}
          submitLabel={text.upgradeSubmit}
          freeSubmitLabel={text.upgradeFree}
          locale={locale}
          plans={upgradePlans}
          isLoading={isLoadingPlans}
          isSubmitting={isPaying}
          paidOnly
          noPlansHint={text.noPaidUpgradePlans}
          labels={pickerLabels}
          onSubmit={(planId, billingPeriod) => setPendingUpgrade({ planId, billingPeriod })}
        />

        {pendingUpgrade ? (
          <ConfirmationDialog
            title={text.upgradeConfirmTitle}
            description={text.upgradeConfirmDescription}
            confirmLabel={text.upgradeConfirm}
            cancelLabel={text.cancel}
            isConfirming={isPaying}
            onCancel={() => setPendingUpgrade(null)}
            onConfirm={() => {
              const selection = pendingUpgrade;
              setPendingUpgrade(null);
              handleSubscriptionAction('subscribe', selection);
            }}
          />
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="block">
      <span className="mb-2 block font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}
