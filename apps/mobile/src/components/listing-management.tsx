import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from './AppText';
import { AppTextInput } from './AppTextInput';
import { ListingAdMediaPicker } from './ListingAdMediaPicker';
import { ListingCard } from './ListingCard';
import { PrimaryButton } from './PrimaryButton';
import { formatListingDate, formatPrice } from '../data';
import { useI18n } from '../i18n';
import { requestBannerAd } from '../lib/banner-ad-nav';
import { rowDirection } from '../lib/layout-direction';
import { getWilayahsForGovernorate, omanGovernorates } from '../lib/oman-locations';
import { openWebPaymentPage } from '../lib/open-external-web';
import { formatPlanVatBreakdown } from '../lib/plan-pricing';
import { updateListingRequest } from '../services/listings.service';
import {
  fetchPromotionCredits,
  formatFreeCredit,
  getPlanPrice,
  promoteAdRequest,
  type PromotionCredit,
  type PromotionPlan
} from '../services/promotions.service';
import type { Listing } from '../types';
import { colors, radius, shadow } from '../theme';

const platformLogo = require('../../assets/logo-symbol.png');

export function isListingVideo(item: { imageUrl: string; mediaType?: string | null }) {
  if (item.mediaType === 'VIDEO') return true;
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(item.imageUrl);
}

function splitListingMedia(listing: Listing) {
  const images = listing.images ?? [];
  const video = images.find((item) => isListingVideo(item));
  return {
    photos: images.filter((item) => !isListingVideo(item)).map((item) => item.imageUrl),
    video: video?.imageUrl ?? null
  };
}

export function ActionChip({
  icon,
  label,
  onPress,
  danger
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { isRtl } = useI18n();
  return (
    <Pressable
      style={[styles.actionChip, rowDirection(isRtl), danger && styles.actionChipDanger]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={16} color={danger ? colors.danger : colors.brandDark} />
      <AppText style={[styles.actionChipText, danger && styles.actionChipTextDanger]}>{label}</AppText>
    </Pressable>
  );
}

type ManagedListingCardProps = {
  listing: Listing;
  onView: () => void;
  onEdit: () => void;
  onPromote: () => void;
  onToggleSold: () => void;
  onDelete: () => void;
  onStorePress?: (slug: string) => void;
};

export function ManagedListingCard({
  listing,
  onView,
  onEdit,
  onPromote,
  onToggleSold,
  onDelete,
  onStorePress
}: ManagedListingCardProps) {
  const { locale, t, isRtl } = useI18n();
  const text = t.myOffers;

  const expiresLabel = listing.expiresAt
    ? `${text.expiresIn} ${Math.max(
        0,
        Math.ceil((new Date(listing.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      )} ${text.days}`
    : text.noExpiry;

  return (
    <View style={styles.managedCard}>
      <ListingCard
        listing={listing}
        locale={locale}
        featuredLabel={t.common.featured}
        embedded
        emptyCoverSource={platformLogo}
        onPress={onView}
        onStorePress={onStorePress}
      />
      <View style={styles.cardFooter}>
        <View style={[styles.metaRow, rowDirection(isRtl)]}>
          {listing.isSold ? <AppText style={styles.sold}>{text.soldBadge}</AppText> : null}
          {listing.isActive === false ? <AppText style={styles.inactive}>{text.inactiveBadge}</AppText> : null}
          <AppText style={styles.metaChip}>
            {listing.promotion ? listing.promotion.plan?.badgeLabel || text.featuredAd : text.normalAd}
          </AppText>
          <AppText style={styles.metaChip}>
            {listing.views ?? 0} {text.views}
          </AppText>
          {listing.createdAt ? (
            <AppText style={styles.metaChip}>
              {text.publishedAt}: {formatListingDate(listing.createdAt, locale)}
            </AppText>
          ) : null}
          <AppText style={styles.metaChip}>{expiresLabel}</AppText>
        </View>
        <View style={[styles.actions, rowDirection(isRtl)]}>
          <ActionChip icon="eye-outline" label={text.view} onPress={onView} />
          <ActionChip icon="create-outline" label={text.edit} onPress={onEdit} />
          <ActionChip icon="trending-up-outline" label={text.promote} onPress={onPromote} />
          <ActionChip
            icon="images-outline"
            label={t.common.requestBannerAd}
            onPress={() =>
              requestBannerAd({
                linkUrl: `/listing/${listing.id}`,
                imageUrl: listing.images?.find((item) => !isListingVideo(item))?.imageUrl,
                textAr: listing.title,
                textEn: listing.title
              })
            }
          />
          <ActionChip
            icon="checkmark-circle-outline"
            label={listing.isSold ? text.unmarkSold : text.markSold}
            onPress={onToggleSold}
          />
          <ActionChip icon="trash-outline" label={text.delete} danger onPress={onDelete} />
        </View>
      </View>
    </View>
  );
}

export function EditListingModal({
  listing,
  onClose,
  onSaved,
  onError
}: {
  listing: Listing;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: () => void;
}) {
  const { locale, t, isRtl } = useI18n();
  const text = t.myOffers;
  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description ?? '');
  const [price, setPrice] = useState(listing.price != null ? String(listing.price) : '');
  const [city, setCity] = useState(listing.city ?? '');
  const [wilayah, setWilayah] = useState(listing.wilayah ?? '');
  const initialMedia = useMemo(() => splitListingMedia(listing), [listing]);
  const [imageUrls, setImageUrls] = useState(initialMedia.photos);
  const [videoUrl, setVideoUrl] = useState<string | null>(initialMedia.video);
  const [isSaving, setIsSaving] = useState(false);
  const [isMediaUploading, setIsMediaUploading] = useState(false);
  const wilayahOptions = useMemo(() => (city ? getWilayahsForGovernorate(city) : []), [city]);
  const textAlign = isRtl ? styles.rtl : styles.ltr;

  const submit = async () => {
    if (isMediaUploading || isSaving) return;
    setIsSaving(true);
    try {
      await updateListingRequest(listing.id, {
        title,
        description,
        price: price ? Number(price) : undefined,
        city: city || undefined,
        wilayah: wilayah || undefined,
        imageUrls,
        videoUrl
      });
      await onSaved();
    } catch {
      onError();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <ScrollView style={styles.modalCard} contentContainerStyle={styles.modalContent}>
          <AppText style={[styles.modalTitle, textAlign]}>{text.editTitle}</AppText>
          <AppText style={[styles.fieldLabel, textAlign]}>{t.addOffer.titleField}</AppText>
          <AppTextInput value={title} onChangeText={setTitle} style={styles.input} />
          <AppText style={[styles.fieldLabel, textAlign]}>{t.addOffer.description}</AppText>
          <AppTextInput value={description} onChangeText={setDescription} multiline style={[styles.input, styles.textarea]} />
          <AppText style={[styles.fieldLabel, textAlign]}>{t.addOffer.price}</AppText>
          <AppTextInput value={price} onChangeText={setPrice} keyboardType="decimal-pad" style={styles.input} />
          <AppText style={[styles.fieldLabel, textAlign]}>{t.addOffer.city}</AppText>
          <ScrollView horizontal contentContainerStyle={[styles.chipRow, rowDirection(isRtl)]}>
            {omanGovernorates.map((item) => (
              <Pressable
                key={item.value}
                style={[styles.chip, city === item.value && styles.chipActive]}
                onPress={() => {
                  setCity(item.value);
                  setWilayah('');
                }}
              >
                <AppText style={[styles.chipText, city === item.value && styles.chipTextActive]}>
                  {locale === 'en' ? item.en : item.ar}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
          {city ? (
            <>
              <AppText style={[styles.fieldLabel, textAlign]}>{t.addOffer.wilayah}</AppText>
              <ScrollView horizontal contentContainerStyle={[styles.chipRow, rowDirection(isRtl)]}>
                {wilayahOptions.map((item) => (
                  <Pressable
                    key={item.value}
                    style={[styles.chip, wilayah === item.value && styles.chipActive]}
                    onPress={() => setWilayah(item.value)}
                  >
                    <AppText style={[styles.chipText, wilayah === item.value && styles.chipTextActive]}>
                      {locale === 'en' ? item.en : item.ar}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
          <ListingAdMediaPicker
            imageUrls={imageUrls}
            videoUrl={videoUrl}
            onImageUrlsChange={setImageUrls}
            onVideoUrlChange={setVideoUrl}
            onUploadingChange={setIsMediaUploading}
            disabled={isSaving}
            isRtl={isRtl}
            labels={{
              images: t.addOffer.images,
              uploadTitle: t.addOffer.uploadTitle,
              uploadHint: t.addOffer.uploadHint,
              video: t.addOffer.video,
              videoTitle: t.addOffer.videoTitle,
              videoHint: t.addOffer.videoHint,
              uploading: t.addOffer.uploading,
              processing: t.addOffer.processing,
              cancelUpload: t.addOffer.cancelUpload,
              uploaded: t.addOffer.uploaded,
              removeImage: t.addOffer.removeImage,
              uploadError: t.addOffer.uploadError,
              videoTooLarge: t.addOffer.videoTooLarge
            }}
          />
          <View style={styles.modalActions}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <AppText style={styles.cancelText}>{t.common.cancel}</AppText>
            </Pressable>
            <PrimaryButton
              label={isMediaUploading ? t.addOffer.uploading : isSaving ? text.saving : text.save}
              onPress={() => void submit()}
              loading={isSaving}
              disabled={isMediaUploading}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

export function PromoteListingModal({
  listing,
  plans,
  onClose,
  onSaved,
  onPaymentOpened,
  onError
}: {
  listing: Listing;
  plans: PromotionPlan[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onPaymentOpened: () => void;
  onError: () => void;
}) {
  const { locale, t, isRtl } = useI18n();
  const text = t.myOffers;
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [days, setDays] = useState(7);
  const [isSaving, setIsSaving] = useState(false);
  const [credits, setCredits] = useState<PromotionCredit[]>([]);
  const selectedPlan = plans.find((plan) => plan.id === planId);
  const selectedCredit = listing.store?.id
    ? undefined
    : credits.find((credit) => credit.planId === planId && credit.remaining > 0);

  useEffect(() => {
    if (listing.store?.id) return;
    fetchPromotionCredits()
      .then(setCredits)
      .catch(() => setCredits([]));
  }, [listing.store?.id]);
  const textAlign = isRtl ? styles.rtl : styles.ltr;
  const durationOptions = [
    { days: 7, label: t.addOffer.oneWeek },
    { days: 14, label: t.addOffer.twoWeeks },
    { days: 30, label: t.addOffer.oneMonth }
  ];

  const submit = async () => {
    if (!planId) return;
    setIsSaving(true);
    try {
      const result = await promoteAdRequest({ adId: listing.id, planId, days }, locale);
      if (result.checkout?.paymentUrl) {
        await openWebPaymentPage(result.checkout.paymentUrl);
        onPaymentOpened();
        return;
      }
      await onSaved();
    } catch {
      onError();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <ScrollView style={styles.modalCard} contentContainerStyle={styles.modalContent}>
          <AppText style={[styles.modalTitle, textAlign]}>{text.promoteTitle}</AppText>
          <AppText style={[styles.fieldLabel, textAlign]}>{formatPrice(listing.price, listing.currency, locale)}</AppText>
          {plans.map((plan) => {
            const active = plan.id === planId;
            const credit = listing.store?.id
              ? undefined
              : credits.find((item) => item.planId === plan.id && item.remaining > 0);
            const pricing = formatPlanVatBreakdown(credit ? 0 : getPlanPrice(plan, days), locale, {
              free: t.common.pricing.free,
              vatShort: t.common.pricing.vatShort
            });
            return (
              <Pressable key={plan.id} style={[styles.planCard, active && styles.planCardActive]} onPress={() => setPlanId(plan.id)}>
                <AppText style={styles.planName}>{locale === 'en' ? plan.nameEn : plan.nameAr}</AppText>
                <AppText style={styles.planPrice}>{pricing.main}</AppText>
                {credit ? (
                  <AppText style={styles.planPrice}>
                    {formatFreeCredit(t.addOffer.freePlanCredit, credit.remaining)}
                  </AppText>
                ) : null}
              </Pressable>
            );
          })}
          {selectedCredit ? (
            <AppText style={[styles.fieldLabel, textAlign]}>
              {formatFreeCredit(t.addOffer.freePlanCredit, selectedCredit.remaining)}
            </AppText>
          ) : (
            <View style={[styles.chipRow, rowDirection(isRtl)]}>
              {durationOptions.map((option) => (
                <Pressable
                  key={option.days}
                  style={[styles.chip, days === option.days && styles.chipActive]}
                  onPress={() => setDays(option.days)}
                >
                  <AppText style={[styles.chipText, days === option.days && styles.chipTextActive]}>{option.label}</AppText>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.modalActions}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <AppText style={styles.cancelText}>{t.common.cancel}</AppText>
            </Pressable>
            <PrimaryButton
              label={isSaving ? text.saving : text.promoteNow}
              onPress={() => void submit()}
              loading={isSaving}
              disabled={!selectedPlan}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  managedCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: 16,
    ...shadow
  },
  cardFooter: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line
  },
  metaRow: { flexWrap: 'wrap', gap: 8 },
  metaChip: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    overflow: 'hidden'
  },
  sold: {
    color: '#92400e',
    backgroundColor: '#fef3c7',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontWeight: '800',
    fontSize: 12
  },
  inactive: {
    color: colors.danger,
    backgroundColor: '#fef2f2',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontWeight: '800',
    fontSize: 12
  },
  actions: { flexWrap: 'wrap', gap: 8 },
  actionChip: {
    flexGrow: 1,
    minWidth: '30%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 10
  },
  actionChipDanger: { backgroundColor: '#fef2f2' },
  actionChipText: { color: colors.brandDark, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  actionChipTextDanger: { color: colors.danger },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 16 },
  modalCard: { maxHeight: '90%', backgroundColor: colors.surface, borderRadius: radius.lg },
  modalContent: { padding: 16, gap: 8 },
  modalTitle: { fontSize: 20, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  fieldLabel: { fontWeight: '800', color: colors.ink, marginTop: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.background
  },
  textarea: { minHeight: 90, textAlignVertical: 'top' },
  chipRow: { flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontWeight: '700', color: colors.ink, fontSize: 12 },
  chipTextActive: { color: '#fff' },
  modalActions: { gap: 8, marginTop: 12 },
  cancelButton: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { fontWeight: '800', color: colors.muted },
  planCard: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 12 },
  planCardActive: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  planName: { fontWeight: '800', color: colors.ink },
  planPrice: { marginTop: 4, fontWeight: '800', color: colors.brandDark },
  rtl: { textAlign: 'right' },
  ltr: { textAlign: 'left' }
});
