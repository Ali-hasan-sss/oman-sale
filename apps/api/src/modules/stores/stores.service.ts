import { StoreBillingPeriod, StoreSubscriptionStatus } from '@prisma/client';

import { ErrorCodes } from '../../shared/constants/error-codes';
import { ApiError } from '../../shared/utils/api-error';
import { getMaxStoresPerUser } from '../../config/store-limits';
import { createSlug } from '../../shared/utils/slug';
import { categoriesRepository } from '../categories/categories.repository';
import { computeStorePlanFinalPrice } from '../store-plans/store-plan-pricing.utils';
import { storePlansRepository } from '../store-plans/store-plans.repository';
import { storeTypesRepository } from '../store-types/store-types.repository';
import { usersService } from '../users/users.service';
import {
  assertAdminFreeBillingPeriod,
  assertValidUpgradeTarget,
  canActivateStorePlanWithoutPayment,
  findActiveNonTrialSubscription
} from './store-plan-activation.utils';
import { checkoutStoreSubscription } from './store-checkout.service';
import { startStoreCreateCheckout, startStoreUpgradeCheckout } from '../checkout/paid-checkout.service';
import type { StoreCreateIntentPayload, StoreUpgradeIntentPayload } from '../checkout/checkout-intent-materialization.service';
import {
  applyStoreListingPromotion,
  resolveStorePlanAllowance
} from './store-listing-promotion.service';
import {
  activateStoreTrialSubscription,
  activateStoreSubscription,
  assertCanRenewActiveSubscription,
  extendStoreSubscription,
  getStoreAccessStatus
} from './store-subscription.utils';
import { storesRepository } from './stores.repository';
import type {
  AdminAssignStorePlanDto,
  CreateStoreDto,
  ListAdminStoresQuery,
  ListStoreSubscriptionsQuery,
  ListStoresQuery,
  SubscribeStoreDto,
  UpdateStoreDto
} from './stores.validation';
import { resolveMediaUrl } from '../../shared/utils/media-reference';
import { resolveStoreMedia, resolveStoreTrustDocs, resolveUserMedia } from '../../shared/utils/resolve-entity-media';
import type { ListAdsQuery } from '../ads/ads.validation';

export class StoresService {
  private buildPaidCheckoutResponse(checkout: Awaited<ReturnType<typeof checkoutStoreSubscription>>) {
    return {
      checkout: {
        activated: checkout.activated,
        paymentUrl: checkout.paymentUrl,
        sessionId: checkout.sessionId
      },
      requiresPayment: !checkout.activated
    };
  }

  private resolveStoreDisplayName(store: { nameAr: string; nameEn: string }, locale: 'ar' | 'en' = 'ar') {
    return (locale === 'en' ? store.nameEn : store.nameAr) || store.nameEn || store.nameAr;
  }

  private mapPublicStoreCard<
    T extends {
      id: string;
      slug: string;
      nameAr: string;
      nameEn: string;
      bioAr: string;
      bioEn: string;
      logoUrl: string | null;
      coverUrl: string | null;
      phone: string | null;
      city?: string | null;
      wilayah?: string | null;
      rootCategory: { id: string; nameAr: string; nameEn: string; slug: string };
      storeType?: { id: string; nameAr: string; nameEn: string; slug: string; icon: string | null } | null;
      _count?: { ads: number };
      trustBadgeStatus?: string | null;
    }
  >(store: T) {
    return resolveStoreMedia({
      id: store.id,
      slug: store.slug,
      nameAr: store.nameAr,
      nameEn: store.nameEn,
      bioAr: store.bioAr,
      bioEn: store.bioEn,
      logoUrl: store.logoUrl,
      coverUrl: store.coverUrl,
      phone: store.phone,
      city: store.city,
      wilayah: store.wilayah,
      rootCategory: store.rootCategory,
      storeType: store.storeType ?? null,
      listingsCount: store._count?.ads ?? 0,
      ...(store.trustBadgeStatus !== undefined ? { trustBadgeStatus: store.trustBadgeStatus } : {})
    });
  }

  private mapPublicStoreDetail<
    T extends {
      id: string;
      slug: string;
      nameAr: string;
      nameEn: string;
      bioAr: string;
      bioEn: string;
      logoUrl: string | null;
      coverUrl: string | null;
      phone: string | null;
      rootCategory: { id: string; nameAr: string; nameEn: string; slug: string };
      user?: { id: string; fullName: string; avatar: string | null; isBlocked: boolean } | null;
      _count?: { ads: number };
      trustBadgeStatus?: string | null;
    }
  >(store: T) {
    return {
      ...this.mapPublicStoreCard(store),
      owner:
        store.user && !store.user.isBlocked
          ? {
              id: store.user.id,
              fullName: store.user.fullName,
              avatar: store.user.avatar ? resolveMediaUrl(store.user.avatar) : store.user.avatar
            }
          : null
    };
  }

  private assertPublicStoreAccessible(store: {
    isActive: boolean;
    subscriptions: Array<{
      status: StoreSubscriptionStatus;
      isActive: boolean;
      isTrial: boolean;
      endsAt: Date | null;
    }>;
  }) {
    if (!store.isActive) throw new ApiError(404, 'Store not found');
    const accessStatus = getStoreAccessStatus(store);
    if (accessStatus !== 'ACTIVE' && accessStatus !== 'TRIAL') {
      throw new ApiError(404, 'Store not found');
    }
  }

  private mapStoreForOwner<
    T extends {
      isActive: boolean;
      subscriptions: Array<{
        status: StoreSubscriptionStatus;
        isActive: boolean;
        isTrial: boolean;
        endsAt: Date | null;
        startsAt?: Date | null;
      }>;
    }
  >(store: T) {
    const accessStatus = getStoreAccessStatus(store);
    return resolveStoreMedia({
      ...store,
      accessStatus,
      requiresPayment: accessStatus === 'TRIAL_EXPIRED' || accessStatus === 'SUBSCRIPTION_EXPIRED' || accessStatus === 'DISABLED'
    });
  }

  private findActiveSubscription<
    T extends {
      isActive: boolean;
      status: StoreSubscriptionStatus;
      endsAt: Date | null;
      startsAt?: Date | null;
    }
  >(subscriptions: T[], now = new Date()) {
    return (
      subscriptions.find(
        (subscription) =>
          subscription.isActive &&
          subscription.status === StoreSubscriptionStatus.ACTIVE &&
          subscription.endsAt &&
          subscription.endsAt > now
      ) ?? null
    );
  }

  private async withListingsConsumed<
    T extends {
      id: string;
      isActive: boolean;
      subscriptions: Array<{
        status: StoreSubscriptionStatus;
        isActive: boolean;
        isTrial: boolean;
        endsAt: Date | null;
        startsAt?: Date | null;
      }>;
    }
  >(store: T) {
    const mapped = this.mapStoreForOwner(store);
    const active = this.findActiveSubscription(store.subscriptions);
    const listingsConsumed =
      active?.startsAt != null
        ? await storesRepository.countListingsConsumedSince(store.id, active.startsAt)
        : 0;
    return { ...mapped, listingsConsumed };
  }

  private async assertRootCategory(categoryId: string) {
    const category = await categoriesRepository.findById(categoryId);
    if (!category) throw new ApiError(404, 'Category not found');
    if (category.parentId) throw new ApiError(400, 'Store must belong to a main category');
    return category;
  }

  private async assertStoreType(storeTypeId: string) {
    const storeType = await storeTypesRepository.findById(storeTypeId);
    if (!storeType || !storeType.isActive) throw new ApiError(404, 'Store type not found');
    return storeType;
  }

  private async resolvePricing(planId: string, rootCategoryId: string, billingPeriod: StoreBillingPeriod) {
    const plan = await storePlansRepository.findPlanById(planId);
    if (!plan || !plan.isActive) throw new ApiError(404, 'Store plan not found');

    const pricing = plan.pricing.find(
      (row) => row.categoryId === rootCategoryId && row.billingPeriod === billingPeriod && !row.deletedAt
    );

    if (!pricing) {
      throw new ApiError(400, 'No pricing configured for this plan and category');
    }

    const computed = computeStorePlanFinalPrice(pricing, {
      discountType: plan.discountType,
      discountValue: plan.discountValue,
      isDiscountActive: plan.isDiscountActive
    });
    return { plan, pricing, ...computed };
  }

  async listPlansForCategory(rootCategoryId: string, userId?: string) {
    const plans = await storePlansRepository.listPlans({ categoryId: rootCategoryId, includeInactive: false });

    const mapPlan = (plan: (typeof plans)[number], trialAvailable?: boolean) => {
      const planDiscount = {
        discountType: plan.discountType,
        discountValue: plan.discountValue,
        isDiscountActive: plan.isDiscountActive
      };

      return {
        ...plan,
        ...(trialAvailable !== undefined && { trialAvailable }),
        pricing: plan.pricing.map((row) => {
          const computed = computeStorePlanFinalPrice(row, planDiscount);
          return { ...row, ...computed };
        })
      };
    };

    if (!userId) {
      return plans.map((plan) => mapPlan(plan));
    }

    const trialUsage = await Promise.all(
      plans.map((plan) => storesRepository.hasUserUsedPlanTrial(userId, plan.id))
    );

    return plans.map((plan, index) =>
      mapPlan(plan, plan.trialDays > 0 && !trialUsage[index])
    );
  }

  list(query: ListStoresQuery) {
    return storesRepository.listPublic(query).then((result) => ({
      ...result,
      items: result.items.map((store) => this.mapPublicStoreCard(store))
    }));
  }

  async getBySlug(slug: string) {
    const store = await storesRepository.findBySlug(slug);
    if (!store) throw new ApiError(404, 'Store not found');
    this.assertPublicStoreAccessible(store);
    return this.mapPublicStoreDetail(store);
  }

  async listPublicAdsBySlug(slug: string, query: ListAdsQuery) {
    const store = await storesRepository.findBySlug(slug);
    if (!store) throw new ApiError(404, 'Store not found');
    this.assertPublicStoreAccessible(store);
    return storesRepository.listPublicAds(store.id, query);
  }

  async getMine(userId: string) {
    const stores = await storesRepository.listForUser(userId);
    return Promise.all(stores.map((store) => this.withListingsConsumed(store)));
  }

  async getByIdForOwner(id: string, userId: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');
    if (store.userId !== userId) throw new ApiError(403, 'Forbidden');
    return this.withListingsConsumed(store);
  }

  async create(userId: string, dto: CreateStoreDto, locale: 'ar' | 'en' = 'ar') {
    await this.assertCanCreateStore(userId);
    if (dto.phone) {
      await usersService.assertPhoneVerifiedForAction(userId, dto.phone);
    }
    await this.assertRootCategory(dto.rootCategoryId);
    await this.assertStoreType(dto.storeTypeId);
    const resolved = await this.resolvePricing(dto.planId, dto.rootCategoryId, dto.billingPeriod);

    const trialEligible =
      resolved.plan.trialDays > 0 && !(await storesRepository.hasUserUsedPlanTrial(userId, dto.planId));
    const activationMode = dto.activationMode ?? (trialEligible ? 'trial' : 'plan');

    const subscriptionData = {
      planId: dto.planId,
      pricingId: resolved.pricing.id,
      billingPeriod: dto.billingPeriod,
      basePrice: resolved.basePrice,
      discountAmount: resolved.discountAmount,
      finalPrice: resolved.finalPrice,
      maxListings: resolved.pricing.maxListings
    };

    if (activationMode === 'trial') {
      if (!trialEligible) {
        throw new ApiError(400, 'Trial is not available for this plan', ErrorCodes.VALIDATION_FAILED);
      }

      const { store, subscription } = await storesRepository.create(userId, dto, subscriptionData);
      await activateStoreTrialSubscription(subscription.id, resolved.plan.trialDays);
      return {
        store: await storesRepository.findById(store.id),
        subscription,
        checkout: { activated: true },
        requiresPayment: false,
        isFreePlan: false,
        isTrial: true
      };
    }

    assertAdminFreeBillingPeriod(resolved.plan, dto.billingPeriod);

    if (canActivateStorePlanWithoutPayment(resolved.plan, dto.billingPeriod, resolved.finalPrice)) {
      const { store, subscription } = await storesRepository.create(userId, dto, subscriptionData);
      await activateStoreSubscription(subscription.id);
      return {
        store: await storesRepository.findById(store.id),
        subscription,
        checkout: { activated: true },
        requiresPayment: false,
        isFreePlan: true,
        isTrial: false
      };
    }

    const payload: StoreCreateIntentPayload = {
      dto,
      subscription: subscriptionData
    };

    const checkout = await startStoreCreateCheckout({
      userId,
      payload,
      storeName: this.resolveStoreDisplayName(
        { nameAr: dto.nameAr, nameEn: dto.nameEn },
        locale
      ),
      locale
    });

    return {
      checkout: {
        activated: checkout.paid,
        paymentUrl: checkout.paymentUrl,
        sessionId: checkout.sessionId
      },
      requiresPayment: !checkout.paid,
      isFreePlan: false,
      isTrial: false
    };
  }

  async update(id: string, userId: string, dto: UpdateStoreDto) {
    const store = await this.getByIdForOwner(id, userId);

    if (dto.slug && dto.slug !== store.slug) {
      const nextSlug = createSlug(dto.slug);
      const existing = await storesRepository.slugTaken(nextSlug, id);
      if (existing) throw new ApiError(409, 'Store slug already exists');
    }

    if (dto.storeTypeId) {
      await this.assertStoreType(dto.storeTypeId);
    }

    return storesRepository.update(id, dto);
  }

  async remove(id: string, userId: string) {
    await this.getByIdForOwner(id, userId);
    await this.softDeleteStore(id);
    return { id, deleted: true };
  }

  async renewSubscription(id: string, userId: string, locale: 'ar' | 'en' = 'ar') {
    const store = await this.getByIdForOwner(id, userId);
    const now = new Date();

    const activePaid = store.subscriptions.find(
      (subscription) =>
        subscription.isActive &&
        subscription.status === StoreSubscriptionStatus.ACTIVE &&
        !subscription.isTrial &&
        subscription.endsAt &&
        new Date(subscription.endsAt) > now
    );

    if (activePaid) {
      assertCanRenewActiveSubscription(new Date(activePaid.endsAt!));

      const plan = await storePlansRepository.findPlanById(activePaid.planId);
      if (!plan) throw new ApiError(404, 'Store plan not found');

      if (
        !canActivateStorePlanWithoutPayment(
          plan,
          activePaid.billingPeriod,
          Number(activePaid.finalPrice)
        )
      ) {
        const checkout = await checkoutStoreSubscription({
          userId,
          subscriptionId: activePaid.id,
          storeName: this.resolveStoreDisplayName(store, locale),
          finalPrice: Number(activePaid.finalPrice),
          locale,
          paymentAction: 'renew',
          flow: 'manage'
        });

        return {
          store: await storesRepository.findById(id).then((row) => (row ? this.withListingsConsumed(row) : row)),
          subscription: activePaid,
          ...this.buildPaidCheckoutResponse(checkout)
        };
      }

      const updated = await extendStoreSubscription(activePaid.id);
      if (!updated) {
        throw new ApiError(400, 'Could not renew subscription', ErrorCodes.VALIDATION_FAILED);
      }

      return {
        store: await storesRepository.findById(id).then((row) => (row ? this.withListingsConsumed(row) : row)),
        subscription: updated,
        checkout: { activated: true },
        requiresPayment: false
      };
    }

    const reference = store.subscriptions.find((subscription) => !subscription.isTrial);
    if (!reference) {
      throw new ApiError(400, 'No subscription to renew', ErrorCodes.VALIDATION_FAILED);
    }

    return this.subscribe(id, userId, {
      planId: reference.planId,
      billingPeriod: reference.billingPeriod
    }, locale);
  }

  private async assertCanCreateStore(userId: string) {
    const maxStores = getMaxStoresPerUser();
    const existingCount = await storesRepository.countForUser(userId);
    if (existingCount >= maxStores) {
      throw new ApiError(
        409,
        'User already has the maximum number of stores allowed',
        ErrorCodes.STORE_LIMIT_REACHED,
        { maxStores }
      );
    }
  }

  private async softDeleteStore(id: string) {
    await storesRepository.deactivateActiveSubscriptions(id);
    await storesRepository.setStoreAdsActive(id, false);
    return storesRepository.softDelete(id);
  }

  async activatePaid(id: string, userId: string, locale: 'ar' | 'en' = 'ar') {
    const store = await this.getByIdForOwner(id, userId);
    const activeTrial = store.subscriptions.find(
      (subscription) =>
        subscription.isActive &&
        subscription.isTrial &&
        subscription.status === StoreSubscriptionStatus.ACTIVE
    );

    if (!activeTrial) {
      throw new ApiError(400, 'No active trial subscription to activate');
    }

    const trialPlan = await storePlansRepository.findPlanById(activeTrial.planId);
    if (!trialPlan) throw new ApiError(404, 'Store plan not found');

    assertAdminFreeBillingPeriod(trialPlan, activeTrial.billingPeriod);

    if (
      canActivateStorePlanWithoutPayment(
        trialPlan,
        activeTrial.billingPeriod,
        Number(activeTrial.finalPrice)
      )
    ) {
      await activateStoreSubscription(activeTrial.id);
      return {
        store: await storesRepository.findById(id).then((row) => (row ? this.withListingsConsumed(row) : row)),
        subscription: activeTrial,
        checkout: { activated: true },
        requiresPayment: false
      };
    }

    const checkout = await checkoutStoreSubscription({
      userId,
      subscriptionId: activeTrial.id,
      storeName: this.resolveStoreDisplayName(store, locale),
      finalPrice: Number(activeTrial.finalPrice),
      locale,
      paymentAction: 'activate',
      flow: 'manage'
    });

    return {
      store: await storesRepository.findById(id).then((row) => (row ? this.withListingsConsumed(row) : row)),
      subscription: activeTrial,
      ...this.buildPaidCheckoutResponse(checkout)
    };
  }

  async subscribe(id: string, userId: string, dto: SubscribeStoreDto, _locale: 'ar' | 'en' = 'ar') {
    const store = await this.getByIdForOwner(id, userId);
    const resolved = await this.resolvePricing(dto.planId, store.rootCategoryId, dto.billingPeriod);

    const activeSub = findActiveNonTrialSubscription(store.subscriptions);
    if (activeSub?.plan) {
      assertValidUpgradeTarget(activeSub, resolved.plan, dto.billingPeriod, resolved.finalPrice);
    }

    assertAdminFreeBillingPeriod(resolved.plan, dto.billingPeriod);

    assertAdminFreeBillingPeriod(resolved.plan, dto.billingPeriod);

    if (!canActivateStorePlanWithoutPayment(resolved.plan, dto.billingPeriod, resolved.finalPrice)) {
      const payload: StoreUpgradeIntentPayload = {
        storeId: id,
        subscription: {
          planId: dto.planId,
          pricingId: resolved.pricing.id,
          billingPeriod: dto.billingPeriod,
          basePrice: resolved.basePrice,
          discountAmount: resolved.discountAmount,
          finalPrice: resolved.finalPrice,
          maxListings: resolved.pricing.maxListings
        }
      };

      const checkout = await startStoreUpgradeCheckout({
        userId,
        payload,
        storeName: this.resolveStoreDisplayName(store, _locale),
        locale: _locale
      });

      return {
        ...this.buildPaidCheckoutResponse({
          activated: checkout.paid,
          paymentUrl: checkout.paymentUrl,
          sessionId: checkout.sessionId
        }),
        isFreePlan: false
      };
    }

    await storesRepository.deactivateActiveSubscriptions(id);

    const subscription = await storesRepository.createSubscription(id, {
      planId: dto.planId,
      pricingId: resolved.pricing.id,
      billingPeriod: dto.billingPeriod,
      basePrice: resolved.basePrice,
      discountAmount: resolved.discountAmount,
      finalPrice: resolved.finalPrice,
      maxListings: resolved.pricing.maxListings
    });

    await activateStoreSubscription(subscription.id);

    return {
      subscription,
      checkout: { activated: true },
      requiresPayment: false,
      isFreePlan: true
    };
  }

  async assertCanPublishAsStore(userId: string, storeId: string) {
    const store = await storesRepository.findById(storeId);
    if (!store || store.userId !== userId) {
      throw new ApiError(403, 'You can only publish listings for your own store');
    }

    const accessStatus = getStoreAccessStatus(store);
    if (accessStatus !== 'ACTIVE' && accessStatus !== 'TRIAL') {
      throw new ApiError(403, 'Store subscription is not active');
    }

    if (!store.isActive) {
      throw new ApiError(403, 'Store is not active');
    }

    const activeSubscription = this.findActiveSubscription(store.subscriptions);

    if (!activeSubscription?.startsAt) {
      throw new ApiError(403, 'No active store subscription found');
    }

    const planAllowance = resolveStorePlanAllowance({
      isTrial: activeSubscription.isTrial,
      maxListings: activeSubscription.maxListings,
      plan: activeSubscription.plan
    });
    const listingsConsumed = await storesRepository.countListingsConsumedSince(
      storeId,
      activeSubscription.startsAt
    );

    if (listingsConsumed >= planAllowance) {
      throw new ApiError(
        400,
        'Store listing limit reached for your current plan',
        ErrorCodes.STORE_LISTING_LIMIT_REACHED
      );
    }

    return store;
  }

  async applyStoreListingPromotion(adId: string, storeId: string) {
    return applyStoreListingPromotion(adId, storeId);
  }

  private mapStoreForAdmin<
    T extends {
      isActive: boolean;
      subscriptions: Array<{
        status: StoreSubscriptionStatus;
        isActive: boolean;
        isTrial: boolean;
        endsAt: Date | null;
      }>;
      _count?: { ads: number };
      user?: { avatar?: string | null } | null;
    }
  >(store: T) {
    const accessStatus = getStoreAccessStatus(store);
    const resolved = resolveStoreMedia(store);

    return resolveStoreTrustDocs({
      ...resolved,
      accessStatus,
      listingsCount: store._count?.ads ?? 0,
      user: store.user ? resolveUserMedia(store.user) : store.user
    });
  }

  async listForAdmin(query: ListAdminStoresQuery) {
    const result = await storesRepository.listForAdmin(query);
    return {
      ...result,
      items: result.items.map((store) => this.mapStoreForAdmin(store))
    };
  }

  async getByIdForAdmin(id: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');
    const listingsCount = await storesRepository.countActiveListings(id);
    const active = this.findActiveSubscription(store.subscriptions);
    const listingsConsumed =
      active?.startsAt != null
        ? await storesRepository.countListingsConsumedSince(id, active.startsAt)
        : 0;
    return {
      ...this.mapStoreForAdmin({ ...store, _count: { ads: listingsCount } }),
      listingsConsumed
    };
  }

  async activateForAdmin(id: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');

    await storesRepository.setActive(id, true);
    await storesRepository.setStoreAdsActive(id, true);
    return this.getByIdForAdmin(id);
  }

  async deactivateForAdmin(id: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');

    await storesRepository.setActive(id, false);
    await storesRepository.setStoreAdsActive(id, false);
    return this.getByIdForAdmin(id);
  }

  async assignPlanForAdmin(id: string, dto: AdminAssignStorePlanDto) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');

    const resolved = await this.resolvePricing(dto.planId, store.rootCategoryId, dto.billingPeriod);
    await storesRepository.deactivateActiveSubscriptions(id);

    const subscription = await storesRepository.createSubscription(id, {
      planId: dto.planId,
      pricingId: resolved.pricing.id,
      billingPeriod: dto.billingPeriod,
      basePrice: resolved.basePrice,
      discountAmount: resolved.discountAmount,
      finalPrice: resolved.finalPrice,
      maxListings: resolved.pricing.maxListings
    });

    await activateStoreSubscription(subscription.id);
    return this.getByIdForAdmin(id);
  }

  async renewSubscriptionForAdmin(id: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');

    const now = new Date();
    const subscription = store.subscriptions.find(
      (row) =>
        row.isActive &&
        row.status === StoreSubscriptionStatus.ACTIVE &&
        !row.isTrial &&
        row.endsAt &&
        row.endsAt > now
    );

    if (!subscription) {
      throw new ApiError(400, 'No active paid subscription to renew', ErrorCodes.VALIDATION_FAILED);
    }

    assertCanRenewActiveSubscription(subscription.endsAt!);

    const updated = await extendStoreSubscription(subscription.id);
    if (!updated) {
      throw new ApiError(404, 'Subscription not found');
    }

    return this.getByIdForAdmin(id);
  }

  async removeForAdmin(id: string) {
    const store = await storesRepository.findById(id);
    if (!store) throw new ApiError(404, 'Store not found');
    await this.softDeleteStore(id);
    return { id, deleted: true };
  }

  async listAds(storeId: string, userId: string, query: ListAdsQuery) {
    await this.getByIdForOwner(storeId, userId);
    return storesRepository.listAds(storeId, query);
  }

  async listSubscriptionsForOwner(storeId: string, userId: string, query: ListStoreSubscriptionsQuery) {
    await this.getByIdForOwner(storeId, userId);
    const result = await storesRepository.listSubscriptions(storeId, query);
    return {
      items: result.items,
      total: result.total,
      page: result.page,
      limit: result.limit,
      hasMore: result.page * result.limit < result.total
    };
  }
}

export const storesService = new StoresService();
