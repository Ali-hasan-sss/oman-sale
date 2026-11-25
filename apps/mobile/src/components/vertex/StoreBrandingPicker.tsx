import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '../AppText';
import { UploadProgressBar, type UploadProgressStage } from '../UploadProgressBar';
import { useI18n } from '../../i18n';
import { resolveDeviceMediaUrl } from '../../lib/media-url';
import { MediaUploadCancelledError, uploadAdMedia } from '../../services/media.service';
import { colors } from '../../theme';

type StoreBrandingPickerProps = {
  logoUrl: string;
  coverUrl: string;
  onLogoChange: (value: string) => void;
  onCoverChange: (value: string) => void;
};

/**
 * Cover + logo picker laid out like the store card (wide cover, square logo overlapping
 * its corner). Images upload immediately via multipart with progress feedback.
 */
export function StoreBrandingPicker({ logoUrl, coverUrl, onLogoChange, onCoverChange }: StoreBrandingPickerProps) {
  const { locale, isRtl } = useI18n();
  const [busy, setBusy] = useState<'logo' | 'cover' | null>(null);
  const [stage, setStage] = useState<UploadProgressStage>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [localPreviews, setLocalPreviews] = useState<{ logo?: string; cover?: string }>({});
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const t =
    locale === 'en'
      ? {
          title: 'Store photo & cover',
          hint: 'Square logo and a wide cover. You can change both later from My store.',
          addCover: 'Add a cover image',
          changeCover: 'Change cover',
          logo: 'Store photo',
          uploading: 'Uploading...',
          processing: 'Processing...',
          cancelUpload: 'Cancel upload',
          uploaded: 'Uploaded',
          failed: 'Upload failed. Please try again.'
        }
      : {
          title: 'صورة المتجر والغلاف',
          hint: 'شعار مربع وغلاف عريض. يمكنك تغييرهما لاحقًا من صفحة متجري.',
          addCover: 'أضف صورة الغلاف',
          changeCover: 'تغيير الغلاف',
          logo: 'صورة المتجر',
          uploading: 'جاري الرفع...',
          processing: 'جاري المعالجة...',
          cancelUpload: 'إلغاء الرفع',
          uploaded: 'تم الرفع',
          failed: 'تعذر رفع الصورة. حاول مرة أخرى.'
        };

  const isBusy = stage === 'uploading' || stage === 'processing';

  const flashSuccess = (target: 'logo' | 'cover') => {
    setBusy(target);
    setStage('success');
    setProgress(1);
    if (successTimer.current) clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => {
      setBusy(null);
      setStage('idle');
      setProgress(0);
    }, 1600);
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(null);
    setStage('idle');
    setProgress(0);
  };

  const pick = async (target: 'logo' | 'cover') => {
    if (isBusy) return;
    setError('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: target === 'logo' ? [1, 1] : [3, 1],
      quality: 0.7
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    if (successTimer.current) clearTimeout(successTimer.current);
    setBusy(target);
    setProgress(0);
    setLocalPreviews((current) => ({ ...current, [target]: asset.uri }));
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const media = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || `store-${target}-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        kind: 'image',
        folder: 'stores',
        signal: controller.signal,
        onStageChange: setStage,
        onProgress: setProgress
      });
      if (target === 'logo') onLogoChange(media.key);
      else onCoverChange(media.key);
      flashSuccess(target);
    } catch (caught) {
      setBusy(null);
      setStage('idle');
      setProgress(0);
      setLocalPreviews((current) => {
        const next = { ...current };
        delete next[target];
        return next;
      });
      if (!(caught instanceof MediaUploadCancelledError)) {
        setError(t.failed);
      }
    } finally {
      abortRef.current = null;
    }
  };

  const align = { textAlign: isRtl ? ('right' as const) : ('left' as const) };
  const coverSrc = localPreviews.cover || (coverUrl ? resolveDeviceMediaUrl(coverUrl) || coverUrl : '');
  const logoSrc = localPreviews.logo || (logoUrl ? resolveDeviceMediaUrl(logoUrl) || logoUrl : '');

  return (
    <View style={styles.wrap}>
      <AppText style={[styles.title, align]}>{t.title}</AppText>
      <AppText style={[styles.hint, align]}>{t.hint}</AppText>

      <View style={styles.stage}>
        <Pressable onPress={() => void pick('cover')} disabled={isBusy} style={styles.cover}>
          <LinearGradient colors={['#f0fdf4', '#ffffff', '#f1f5f9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          {coverSrc ? <Image source={{ uri: coverSrc }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
          <View style={[styles.coverPill, coverSrc ? styles.coverPillOnImage : null]}>
            <Ionicons name="image-outline" size={16} color="#11703e" />
            <AppText style={styles.coverPillText}>{coverUrl || localPreviews.cover ? t.changeCover : t.addCover}</AppText>
          </View>
          {coverUrl ? (
            <Pressable
              onPress={() => {
                onCoverChange('');
                setLocalPreviews((current) => {
                  const next = { ...current };
                  delete next.cover;
                  return next;
                });
              }}
              hitSlop={8}
              disabled={isBusy}
              style={[styles.remove, isRtl ? { left: 10 } : { right: 10 }]}
            >
              <Ionicons name="close" size={16} color="#334155" />
            </Pressable>
          ) : null}
        </Pressable>

        <View style={[styles.logoWrap, isRtl ? { right: 18 } : { left: 18 }]}>
          <Pressable onPress={() => void pick('logo')} disabled={isBusy} style={styles.logo}>
            {logoSrc ? (
              <Image source={{ uri: logoSrc }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Ionicons name="camera-outline" size={28} color="#ffffff" style={{ marginTop: -14 }} />
            )}
            <View style={styles.logoLabel}>
              <AppText style={styles.logoLabelText}>{t.logo}</AppText>
            </View>
          </Pressable>
          {logoUrl ? (
            <Pressable
              onPress={() => {
                onLogoChange('');
                setLocalPreviews((current) => {
                  const next = { ...current };
                  delete next.logo;
                  return next;
                });
              }}
              hitSlop={8}
              disabled={isBusy}
              style={[styles.logoRemove, isRtl ? { left: -8 } : { right: -8 }]}
            >
              <Ionicons name="close" size={14} color="#334155" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {busy && stage !== 'idle' ? (
        <View style={styles.progressWrap}>
          <UploadProgressBar
            stage={stage}
            ratio={progress}
            uploadingLabel={t.uploading}
            processingLabel={t.processing}
            cancelLabel={t.cancelUpload}
            uploadedLabel={t.uploaded}
            onCancel={isBusy ? cancelUpload : undefined}
          />
        </View>
      ) : null}
      {error ? <AppText style={[styles.error, align]}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 14
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a'
  },
  hint: {
    marginTop: 2,
    marginBottom: 10,
    fontSize: 12,
    color: '#64748b'
  },
  stage: {
    paddingBottom: 44
  },
  cover: {
    height: 140,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  coverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#bbe8cc'
  },
  coverPillOnImage: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderColor: 'transparent'
  },
  coverPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#11703e'
  },
  remove: {
    position: 'absolute',
    top: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  logoWrap: {
    position: 'absolute',
    bottom: 0
  },
  logo: {
    width: 88,
    height: 88,
    borderRadius: 18,
    borderWidth: 4,
    borderColor: '#fff',
    backgroundColor: '#11703e',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5
  },
  logoLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 3,
    backgroundColor: 'rgba(0,0,0,0.55)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  logoLabelText: {
    color: '#fff',
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  logoRemove: {
    position: 'absolute',
    top: -8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  progressWrap: {
    marginTop: 10
  },
  error: {
    marginTop: 8,
    color: colors.danger,
    fontWeight: '700'
  }
});
