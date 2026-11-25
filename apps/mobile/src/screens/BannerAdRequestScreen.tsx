import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  View,
  type ScrollView as ScrollViewType
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { AppText } from '../components/AppText';
import { AppTextInput } from '../components/AppTextInput';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { UploadProgressBar, type UploadProgressStage } from '../components/UploadProgressBar';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { API_ENDPOINTS, http, type ApiEnvelope } from '../lib/api';
import { resolveApiErrorMessage } from '../lib/api-errors';
import type { BannerAdTarget } from '../lib/banner-ad-nav';
import { insetEnd } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import { MediaUploadCancelledError, uploadAdMedia } from '../services/media.service';
import { colors, radius, shadow } from '../theme';

/** Matches homepage hero banner aspect (990×250). */
const BANNER_ASPECT = 990 / 250;
const TEXT_MAX_LENGTH = 200;
const LINK_MAX_LENGTH = 500;

const FIELD_ORDER = ['image', 'linkUrl', 'textAr', 'textEn', 'durationDays'] as const;
type BannerField = (typeof FIELD_ORDER)[number];

function firstInvalidField(errors: Record<string, string>) {
  return FIELD_ORDER.find((field) => errors[field]) ?? Object.keys(errors)[0];
}

function isValidHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Absolute http(s) URL or in-app relative path like `/listing/:id`. */
function isValidBannerLink(value: string) {
  if (value.startsWith('/') && value.length > 1 && !value.startsWith('//')) return true;
  return isValidHttpUrl(value);
}

function extractMediaKey(uploaded: unknown): string {
  if (!uploaded || typeof uploaded !== 'object') return '';
  const record = uploaded as Record<string, unknown>;
  for (const candidate of [record.key, record.url, record.reference, record.imageUrl]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  if (record.data && typeof record.data === 'object') return extractMediaKey(record.data);
  if (record.result && typeof record.result === 'object') return extractMediaKey(record.result);
  return '';
}

type BannerPricing = {
  pricePerDay: number;
  minDays: number;
  maxDays: number;
  isActive?: boolean;
};

type CheckoutPayload = {
  request?: { id: string };
  checkout: { paid?: boolean; paymentUrl?: string; sessionId?: string };
};

type BannerAdRequestScreenProps = BannerAdTarget & {
  onDone: () => void;
};

function formatOmr(value: number) {
  return new Intl.NumberFormat('en-OM', { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(value);
}

function paymentReturnKind(url: string) {
  if (url.includes('/banner-ad/success')) return 'success' as const;
  if (url.includes('/banner-ad/cancel')) return 'cancel' as const;
  return null;
}

function sessionIdFromUrl(url: string) {
  const match = url.match(/[?&]session_id=([^&#]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

export function BannerAdRequestScreen({
  placement = 'HOME_BELOW_HERO',
  linkUrl: initialLink = '',
  imageUrl: initialImage = '',
  textAr: initialTextAr = '',
  textEn: initialTextEn = '',
  onDone
}: BannerAdRequestScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const isAr = locale === 'ar';
  const textAlign = isRtl ? 'right' : 'left';
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const [pricing, setPricing] = useState<BannerPricing | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setImageRefState] = useState(() => (initialImage ?? '').trim());
  const imageKeyRef = useRef((initialImage ?? '').trim());
  const setImageRef = useCallback((value: string) => {
    const next = value.trim();
    imageKeyRef.current = next;
    setImageRefState(next);
  }, []);
  const [previewUrl, setPreviewUrl] = useState(() => {
    const seed = initialImage?.trim() ?? '';
    return seed ? resolveDeviceMediaUrl(seed) || seed : '';
  });
  const [linkUrl, setLinkUrl] = useState(initialLink);
  const [textAr, setTextAr] = useState(initialTextAr);
  const [textEn, setTextEn] = useState(initialTextEn);
  const [durationDays, setDurationDays] = useState(7);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BannerField, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadProgressStage>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [paymentUrl, setPaymentUrl] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [phase, setPhase] = useState<'form' | 'pay' | 'success' | 'cancelled' | 'failed'>('form');
  const handledReturn = useRef(false);
  const webRef = useRef<WebView>(null);
  const scrollViewRef = useRef<ScrollViewType>(null);
  const contentRef = useRef<View>(null);
  const fieldNodes = useRef<Partial<Record<BannerField, View | null>>>({});
  const uploadAbortRef = useRef<AbortController | null>(null);
  const uploadSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const uploading = uploadStage === 'uploading' || uploadStage === 'processing';
  const previewText = (isAr ? textAr : textEn).trim() || (isAr ? textEn : textAr).trim();

  const copy = isAr
    ? {
        title: 'طلب بنر إعلاني',
        subtitle: 'ارفع صورة الإعلان، ثم أكمل الدفع عبر ثواني داخل التطبيق.',
        image: 'صورة الإعلان',
        preview: 'معاينة البنر',
        pick: 'اختيار صورة',
        change: 'تغيير الصورة',
        link: 'رابط الإعلان عند النقر',
        textAr: 'نص الإعلان بالعربية',
        textEn: 'نص الإعلان بالإنجليزية',
        days: 'عدد الأيام',
        perDay: 'السعر لليوم',
        total: 'الإجمالي',
        submit: 'متابعة الدفع',
        uploading: 'جاري رفع الصورة...',
        processing: 'جاري معالجة الصورة...',
        uploaded: 'تم رفع الصورة',
        cancelUpload: 'إلغاء',
        loading: 'جاري تحميل السعر...',
        unavailable: 'الإعلان في هذا البنر غير متاح حالياً.',
        imageRequired: 'اختر صورة الإعلان أولاً.',
        imageUploading: 'انتظر حتى يكتمل رفع الصورة.',
        linkRequired: 'أدخل رابط الإعلان.',
        linkInvalid: 'أدخل رابطاً صالحاً (https://... أو مسار داخل التطبيق مثل /listing/...).',
        linkTooLong: 'الرابط طويل جداً (الحد 500 حرف).',
        textTooLong: `نص الإعلان طويل جداً (الحد ${TEXT_MAX_LENGTH} حرف).`,
        daysInvalid: 'عدد الأيام غير صالح.',
        validationFailed: 'تحقق من الحقول المطلوبة ثم حاول مرة أخرى.',
        payTitle: 'الدفع عبر ثواني',
        success: 'تم استلام الدفع. سيُراجع الإعلان ثم يُنشر.',
        cancelled: 'تم إلغاء الدفع. يمكنك المحاولة مرة أخرى.',
        failed: 'تعذر تأكيد الدفع. إذا اكتمل الدفع ستصلك النتيجة بعد قليل.',
        done: 'تم',
        retry: 'العودة للنموذج'
      }
    : {
        title: 'Banner ad request',
        subtitle: 'Upload the ad image, then pay with Thawani inside the app.',
        image: 'Ad image',
        preview: 'Banner preview',
        pick: 'Choose image',
        change: 'Change image',
        link: 'Click-through link',
        textAr: 'Ad text in Arabic',
        textEn: 'Ad text in English',
        days: 'Number of days',
        perDay: 'Price per day',
        total: 'Total',
        submit: 'Continue to payment',
        uploading: 'Uploading image...',
        processing: 'Processing image...',
        uploaded: 'Image uploaded',
        cancelUpload: 'Cancel',
        loading: 'Loading price...',
        unavailable: 'Advertising in this banner is currently unavailable.',
        imageRequired: 'Choose an ad image first.',
        imageUploading: 'Wait until the image upload finishes.',
        linkRequired: 'Enter the ad link.',
        linkInvalid: 'Enter a valid URL (https://... or an in-app path like /listing/...).',
        linkTooLong: 'The link is too long (max 500 characters).',
        textTooLong: `Ad text is too long (max ${TEXT_MAX_LENGTH} characters).`,
        daysInvalid: 'Number of days is invalid.',
        validationFailed: 'Check the required fields and try again.',
        payTitle: 'Thawani payment',
        success: 'Payment received. The ad will be reviewed, then published.',
        cancelled: 'Payment was cancelled. You can try again.',
        failed: 'Could not confirm the payment. If it completed, the result will follow shortly.',
        done: 'Done',
        retry: 'Back to the form'
      };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    http
      .get<ApiEnvelope<BannerPricing>>(API_ENDPOINTS.bannerRequests.pricing, { params: { placement } })
      .then((response) => {
        if (cancelled) return;
        setPricing(response.data.data);
        setDurationDays(response.data.data.minDays || 1);
        if (response.data.data.isActive === false) {
          setError(isAr ? 'الإعلان في هذا البنر غير متاح حالياً.' : 'Advertising in this banner is currently unavailable.');
        }
      })
      .catch(() => {
        if (!cancelled) setError(isAr ? 'تعذر تحميل السعر.' : 'Could not load the price.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAr, placement]);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      if (uploadSuccessTimer.current) clearTimeout(uploadSuccessTimer.current);
    };
  }, []);

  const total = useMemo(() => {
    if (!pricing) return 0;
    return Number((pricing.pricePerDay * durationDays).toFixed(3));
  }, [durationDays, pricing]);

  const clearFieldError = (field: BannerField) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const scrollToField = useCallback((field?: string) => {
    Keyboard.dismiss();

    const runScroll = () => {
      const node = (field && fieldNodes.current[field as BannerField]) || null;
      const content = contentRef.current;
      if (!node || !content) {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }

      content.measureInWindow((_contentX, contentY) => {
        node.measureInWindow((_fieldX, fieldY) => {
          scrollViewRef.current?.scrollTo({
            y: Math.max(fieldY - contentY - 12, 0),
            animated: true
          });
        });
      });
    };

    requestAnimationFrame(runScroll);
    setTimeout(runScroll, 80);
    setTimeout(runScroll, 320);
  }, []);

  const validateForm = () => {
    const errors: Partial<Record<BannerField, string>> = {};
    const minDays = pricing?.minDays ?? 1;
    const maxDays = pricing?.maxDays ?? 365;
    const trimmedLink = linkUrl.trim();

    if (uploading) {
      errors.image = copy.imageUploading;
    } else if (!imageKeyRef.current.trim()) {
      errors.image = copy.imageRequired;
    }

    if (!trimmedLink) {
      errors.linkUrl = copy.linkRequired;
    } else if (trimmedLink.length > LINK_MAX_LENGTH) {
      errors.linkUrl = copy.linkTooLong;
    } else if (!isValidBannerLink(trimmedLink)) {
      errors.linkUrl = copy.linkInvalid;
    }

    if (textAr.trim().length > TEXT_MAX_LENGTH) {
      errors.textAr = copy.textTooLong;
    }
    if (textEn.trim().length > TEXT_MAX_LENGTH) {
      errors.textEn = copy.textTooLong;
    }

    if (!Number.isInteger(durationDays) || durationDays < minDays || durationDays > maxDays) {
      errors.durationDays = `${copy.daysInvalid} (${minDays}–${maxDays})`;
    }

    return errors;
  };

  const flashUploadSuccess = () => {
    setUploadStage('success');
    setUploadProgress(1);
    if (uploadSuccessTimer.current) clearTimeout(uploadSuccessTimer.current);
    uploadSuccessTimer.current = setTimeout(() => {
      setUploadStage('idle');
      setUploadProgress(0);
    }, 1200);
  };

  const cancelUpload = () => {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setUploadStage('idle');
    setUploadProgress(0);
  };

  const pickImage = async () => {
    if (uploading) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(isAr ? 'يلزم السماح بالوصول إلى الصور.' : 'Photo access is required.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];

    setPreviewUrl(asset.uri);
    setImageRef('');
    setError('');
    clearFieldError('image');
    setUploadProgress(0);
    if (uploadSuccessTimer.current) clearTimeout(uploadSuccessTimer.current);

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadStage('uploading');

    try {
      const uploaded = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || 'banner.jpg',
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        kind: 'image',
        folder: 'banners',
        signal: controller.signal,
        onStageChange: (stage) => setUploadStage(stage),
        onProgress: setUploadProgress
      });
      const mediaKey = extractMediaKey(uploaded);
      if (!mediaKey) {
        throw new Error(isAr ? 'تعذر حفظ مرجع الصورة بعد الرفع.' : 'Upload finished without a media reference.');
      }
      // Keep the local asset URI for preview — remote/media keys often fail to render in Image.
      setImageRef(mediaKey);
      setPreviewUrl(asset.uri);
      clearFieldError('image');
      flashUploadSuccess();
    } catch (uploadError) {
      setUploadStage('idle');
      setUploadProgress(0);
      setImageRef('');
      if (uploadError instanceof MediaUploadCancelledError) {
        setError('');
      } else {
        setError(resolveApiErrorMessage(uploadError, t.errors, isAr ? 'تعذر رفع الصورة.' : 'Could not upload the image.'));
      }
    } finally {
      uploadAbortRef.current = null;
    }
  };

  const finishReturn = async (kind: 'success' | 'cancel', url: string) => {
    const resolvedSession = sessionIdFromUrl(url) || sessionId;
    try {
      if (kind === 'success') {
        if (!resolvedSession) throw new Error('missing session');
        await http.post(API_ENDPOINTS.bannerRequests.confirmPayment, { sessionId: resolvedSession });
        setPhase('success');
        return;
      }
      if (resolvedSession) {
        await http.post(API_ENDPOINTS.bannerRequests.cancelPayment, { sessionId: resolvedSession }).catch(() => undefined);
      }
      setPhase('cancelled');
    } catch (confirmError) {
      setError(resolveApiErrorMessage(confirmError, t.errors, copy.failed));
      setPhase('failed');
    }
  };

  const interceptNavigation = (url: string) => {
    const kind = paymentReturnKind(url);
    if (!kind || handledReturn.current) return false;
    handledReturn.current = true;
    webRef.current?.stopLoading();
    void finishReturn(kind, url);
    return true;
  };

  const submit = async () => {
    setError('');
    if (pricing?.isActive === false) {
      setFieldErrors({});
      setError(copy.unavailable);
      scrollToField();
      return;
    }

    const nextErrors = validateForm();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError(copy.validationFailed);
      scrollToField(firstInvalidField(nextErrors as Record<string, string>));
      return;
    }

    setSubmitting(true);
    try {
      const response = await http.post<ApiEnvelope<CheckoutPayload>>(
        API_ENDPOINTS.bannerRequests.create,
        {
          placement,
          imageUrl: imageKeyRef.current.trim(),
          linkUrl: linkUrl.trim(),
          textAr: textAr.trim() || undefined,
          textEn: textEn.trim() || undefined,
          durationDays
        },
        { params: { locale } }
      );
      const checkout = response.data.data.checkout;
      if (checkout.paid || !checkout.paymentUrl) {
        setPhase('success');
        return;
      }
      handledReturn.current = false;
      setSessionId(checkout.sessionId || '');
      setPaymentUrl(checkout.paymentUrl);
      setPhase('pay');
    } catch (submitError) {
      setError(resolveApiErrorMessage(submitError, t.errors, isAr ? 'تعذر إرسال الطلب.' : 'Could not submit the request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const changeDays = (delta: number) => {
    clearFieldError('durationDays');
    setDurationDays((current) => {
      const min = pricing?.minDays ?? 1;
      const max = pricing?.maxDays ?? 90;
      return Math.min(max, Math.max(min, current + delta));
    });
  };

  const fieldErrorStyle = (fieldError?: string) => (fieldError ? styles.inputError : undefined);

  if (phase === 'pay' && paymentUrl) {
    return (
      <View style={styles.payScreen}>
        <AppText style={styles.payTitle}>{copy.payTitle}</AppText>
        <WebView
          ref={webRef}
          source={{ uri: paymentUrl }}
          style={styles.webview}
          startInLoadingState
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(request) => !interceptNavigation(request.url)}
          onNavigationStateChange={(state: WebViewNavigation) => {
            interceptNavigation(state.url);
          }}
        />
      </View>
    );
  }

  if (phase === 'success' || phase === 'cancelled' || phase === 'failed') {
    const message = phase === 'success' ? copy.success : phase === 'cancelled' ? copy.cancelled : error || copy.failed;
    return (
      <View style={[styles.result, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}>
        <AppText style={[styles.title, { textAlign }]}>{copy.title}</AppText>
        <AppText style={[styles.resultText, { textAlign }]}>{message}</AppText>
        {error && phase !== 'failed' ? <AppText style={styles.error}>{error}</AppText> : null}
        <Pressable style={styles.primary} onPress={phase === 'cancelled' ? () => setPhase('form') : onDone}>
          <AppText style={styles.primaryText}>{phase === 'cancelled' ? copy.retry : copy.done}</AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      ref={scrollViewRef}
      contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View
        ref={contentRef}
        collapsable={false}
        onStartShouldSetResponder={() => false}
      >
        <AppText style={[styles.title, { textAlign }]}>{copy.title}</AppText>
        <AppText style={[styles.subtitle, { textAlign }]}>{copy.subtitle}</AppText>
        {loading ? <ActivityIndicator color={colors.brand} style={styles.loader} /> : null}
        {error ? <AppText style={[styles.error, { textAlign }]}>{error}</AppText> : null}

        <View
          collapsable={false}
          ref={(node) => {
            fieldNodes.current.image = node;
          }}
        >
          <AppText style={[styles.label, { textAlign }]}>{copy.preview}</AppText>
          <Pressable
            style={[styles.previewCard, fieldErrors.image ? styles.previewError : undefined]}
            onPress={() => void pickImage()}
            disabled={uploading || submitting}
            accessibilityRole="button"
            accessibilityLabel={previewUrl ? copy.change : copy.pick}
          >
            {previewUrl ? (
              <Image source={{ uri: previewUrl }} style={styles.previewImage} resizeMode="cover" />
            ) : (
              <View style={styles.previewPlaceholder}>
                <Ionicons name="image-outline" size={28} color={fieldErrors.image ? colors.danger : colors.muted} />
                <AppText style={[styles.previewPlaceholderText, { textAlign: 'center' }]}>{copy.pick}</AppText>
              </View>
            )}
            {previewUrl && previewText ? (
              <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} style={styles.textOverlay} pointerEvents="none">
                <AppText style={[styles.bannerText, isRtl ? styles.rtl : styles.ltr]} numberOfLines={2}>
                  {previewText}
                </AppText>
              </LinearGradient>
            ) : null}
            <View style={[styles.pickIconBtn, insetEnd(isRtl, 10)]} pointerEvents="none">
              <Ionicons name={previewUrl ? 'camera' : 'add'} size={18} color="#fff" />
            </View>
          </Pressable>
          {fieldErrors.image ? (
            <AppText style={[styles.fieldError, { textAlign }]}>{fieldErrors.image}</AppText>
          ) : null}
        </View>

        {uploadStage !== 'idle' ? (
          <View style={styles.progressWrap}>
            <UploadProgressBar
              stage={uploadStage}
              ratio={uploadProgress}
              uploadingLabel={copy.uploading}
              processingLabel={copy.processing}
              uploadedLabel={copy.uploaded}
              cancelLabel={copy.cancelUpload}
              onCancel={uploading ? cancelUpload : undefined}
              compact
            />
          </View>
        ) : null}

        <View
          collapsable={false}
          ref={(node) => {
            fieldNodes.current.linkUrl = node;
          }}
        >
          <AppText style={[styles.label, { textAlign }]}>{copy.link} *</AppText>
          <AppTextInput
            value={linkUrl}
            onChangeText={(value) => {
              setLinkUrl(value);
              clearFieldError('linkUrl');
            }}
            autoCapitalize="none"
            keyboardType="url"
            direction="ltr"
            style={[styles.input, fieldErrorStyle(fieldErrors.linkUrl)]}
          />
          {fieldErrors.linkUrl ? (
            <AppText style={[styles.fieldError, { textAlign }]}>{fieldErrors.linkUrl}</AppText>
          ) : null}
        </View>

        <View
          collapsable={false}
          ref={(node) => {
            fieldNodes.current.textAr = node;
          }}
        >
          <AppText style={[styles.label, { textAlign }]}>{copy.textAr}</AppText>
          <AppTextInput
            value={textAr}
            onChangeText={(value) => {
              setTextAr(value);
              clearFieldError('textAr');
            }}
            direction="rtl"
            style={[styles.input, fieldErrorStyle(fieldErrors.textAr)]}
            placeholder={isAr ? 'يظهر فوق صورة البنر' : 'Shown over the banner image'}
          />
          {fieldErrors.textAr ? (
            <AppText style={[styles.fieldError, { textAlign }]}>{fieldErrors.textAr}</AppText>
          ) : null}
        </View>

        <View
          collapsable={false}
          ref={(node) => {
            fieldNodes.current.textEn = node;
          }}
        >
          <AppText style={[styles.label, { textAlign }]}>{copy.textEn}</AppText>
          <AppTextInput
            value={textEn}
            onChangeText={(value) => {
              setTextEn(value);
              clearFieldError('textEn');
            }}
            direction="ltr"
            style={[styles.input, fieldErrorStyle(fieldErrors.textEn)]}
            placeholder="Shown over the banner image"
          />
          {fieldErrors.textEn ? (
            <AppText style={[styles.fieldError, { textAlign }]}>{fieldErrors.textEn}</AppText>
          ) : null}
        </View>

        <View
          collapsable={false}
          ref={(node) => {
            fieldNodes.current.durationDays = node;
          }}
        >
          <AppText style={[styles.label, { textAlign }]}>{copy.days} *</AppText>
          <View style={[styles.daysRow, fieldErrors.durationDays ? styles.daysRowError : undefined]}>
            <Pressable style={styles.step} onPress={() => changeDays(-1)}>
              <AppText style={styles.stepText}>-</AppText>
            </Pressable>
            <AppText style={styles.daysValue}>{durationDays}</AppText>
            <Pressable style={styles.step} onPress={() => changeDays(1)}>
              <AppText style={styles.stepText}>+</AppText>
            </Pressable>
          </View>
          {fieldErrors.durationDays ? (
            <AppText style={[styles.fieldError, { textAlign }]}>{fieldErrors.durationDays}</AppText>
          ) : null}
        </View>

        <View style={styles.priceCard}>
          <AppText style={[styles.priceCardTitle, { textAlign }]}>
            {isAr ? 'ملخص التكلفة' : 'Cost summary'}
          </AppText>
          <View style={styles.priceCardRow}>
            <AppText style={styles.priceLabel}>{copy.perDay}</AppText>
            <AppText style={styles.priceValue}>
              {pricing ? `${formatOmr(pricing.pricePerDay)} ${isAr ? 'ر.ع' : 'OMR'}` : '—'}
            </AppText>
          </View>
          <View style={styles.priceCardDivider} />
          <View style={styles.priceCardRow}>
            <AppText style={styles.totalLabel}>{copy.total}</AppText>
            <AppText style={styles.totalValue}>
              {pricing ? `${formatOmr(total)} ${isAr ? 'ر.ع' : 'OMR'}` : '—'}
            </AppText>
          </View>
          {pricing ? (
            <AppText style={[styles.priceHint, { textAlign }]}>
              {isAr
                ? `${durationDays} يوم × ${formatOmr(pricing.pricePerDay)} ر.ع`
                : `${durationDays} day(s) × ${formatOmr(pricing.pricePerDay)} OMR`}
            </AppText>
          ) : null}
        </View>

        <Pressable
          style={[styles.primary, (submitting || loading || uploading) && styles.disabled]}
          disabled={submitting || loading || uploading}
          onPress={() => void submit()}
        >
          <AppText style={styles.primaryText}>{submitting ? (isAr ? 'جاري المعالجة...' : 'Processing...') : copy.submit}</AppText>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.ink
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 16,
    color: colors.muted,
    lineHeight: 22
  },
  label: {
    marginTop: 12,
    marginBottom: 6,
    fontWeight: '800',
    color: colors.ink
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.surface
  },
  previewCard: {
    width: '100%',
    aspectRatio: BANNER_ASPECT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.line
  },
  previewError: {
    borderColor: colors.danger,
    borderWidth: 2
  },
  inputError: {
    borderColor: colors.danger
  },
  fieldError: {
    marginTop: 6,
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600'
  },
  daysRowError: {
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 12,
    padding: 6,
    alignSelf: 'flex-start'
  },
  previewImage: {
    ...StyleSheet.absoluteFillObject
  },
  previewPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16
  },
  previewPlaceholderText: {
    color: colors.muted,
    fontWeight: '700'
  },
  pickIconBtn: {
    position: 'absolute',
    top: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    ...shadow
  },
  textOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  bannerText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18
  },
  progressWrap: {
    marginTop: 10
  },
  daysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  step: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepText: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.brandDark
  },
  daysValue: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.ink,
    minWidth: 32,
    textAlign: 'center'
  },
  priceCard: {
    marginTop: 18,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10
  },
  priceCardTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.brandDark,
    marginBottom: 2
  },
  priceCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  priceCardDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(17,112,62,0.25)'
  },
  priceLabel: {
    color: colors.muted,
    fontWeight: '700',
    fontSize: 14
  },
  priceValue: {
    color: colors.ink,
    fontWeight: '800',
    fontSize: 15
  },
  totalLabel: {
    color: colors.ink,
    fontWeight: '900',
    fontSize: 16
  },
  totalValue: {
    color: colors.brandDark,
    fontWeight: '900',
    fontSize: 20
  },
  priceHint: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600'
  },
  primary: {
    marginTop: 20,
    backgroundColor: colors.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center'
  },
  primaryText: {
    color: '#fff',
    fontWeight: '900'
  },
  error: {
    color: colors.danger,
    fontWeight: '700',
    marginBottom: 8
  },
  loader: {
    marginVertical: 12
  },
  disabled: {
    opacity: 0.6
  },
  payScreen: {
    flex: 1
  },
  payTitle: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontWeight: '900',
    color: colors.ink
  },
  webview: {
    flex: 1,
    backgroundColor: '#fff'
  },
  result: {
    flex: 1,
    padding: 20,
    justifyContent: 'center'
  },
  resultText: {
    marginTop: 12,
    color: colors.ink,
    lineHeight: 24,
    fontSize: 16
  },
  rtl: {
    textAlign: 'right'
  },
  ltr: {
    textAlign: 'left'
  }
});
