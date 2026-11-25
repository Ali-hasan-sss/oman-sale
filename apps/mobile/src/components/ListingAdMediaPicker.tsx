import { Ionicons } from '@expo/vector-icons';
import { ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { UploadProgressBar, type UploadProgressStage } from './UploadProgressBar';
import { VideoFramePreview } from './VideoFramePreview';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import { insetEnd, rowDirection } from '../lib/layout-direction';
import {
  MediaUploadCancelledError,
  isAdVideoTooLarge,
  uploadAdMedia
} from '../services/media.service';
import { colors, radius } from '../theme';

const MAX_IMAGES = 8;

type ListingAdMediaPickerProps = {
  imageUrls: string[];
  videoUrl: string | null;
  onImageUrlsChange: (urls: string[]) => void;
  onVideoUrlChange: (url: string | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  labels: {
    images: string;
    uploadTitle: string;
    uploadHint: string;
    video: string;
    videoTitle: string;
    videoHint: string;
    uploading: string;
    processing?: string;
    cancelUpload?: string;
    uploaded: string;
    removeImage: string;
    uploadError: string;
    videoTooLarge: string;
  };
  isRtl: boolean;
  disabled?: boolean;
};

function MediaThumb({ reference, localUri }: { reference: string; localUri?: string }) {
  const remoteUri = resolveDeviceMediaUrl(reference);
  const initialUri = localUri || remoteUri;
  const [uri, setUri] = useState(initialUri);

  useEffect(() => {
    if (localUri) setUri(localUri);
  }, [localUri]);

  return (
    <Image
      source={{ uri }}
      style={styles.thumbImage}
      onError={() => {
        if (remoteUri && uri !== remoteUri) setUri(remoteUri);
      }}
    />
  );
}

function VideoPreview({ reference, localUri }: { reference: string; localUri?: string }) {
  const remoteUri = resolveDeviceMediaUrl(reference);
  const uri = localUri || remoteUri;
  if (!uri) return null;
  return (
    <VideoFramePreview
      uri={uri}
      style={styles.videoPlayer}
      useNativeControls
      resizeMode={ResizeMode.COVER}
      shouldPlay={false}
    />
  );
}

function guessMimeType(uri: string, kind: 'image' | 'video') {
  const lower = uri.toLowerCase();
  if (kind === 'video') {
    if (lower.includes('.webm')) return 'video/webm';
    if (lower.includes('.mov')) return 'video/quicktime';
    return 'video/mp4';
  }
  if (lower.includes('.png')) return 'image/png';
  if (lower.includes('.webp')) return 'image/webp';
  if (lower.includes('.gif')) return 'image/gif';
  return 'image/jpeg';
}

export function ListingAdMediaPicker({
  imageUrls,
  videoUrl,
  onImageUrlsChange,
  onVideoUrlChange,
  onUploadingChange,
  labels,
  isRtl,
  disabled
}: ListingAdMediaPickerProps) {
  const [imageStage, setImageStage] = useState<UploadProgressStage>('idle');
  const [imageProgress, setImageProgress] = useState(0);
  const [videoStage, setVideoStage] = useState<UploadProgressStage>('idle');
  const [videoProgress, setVideoProgress] = useState(0);
  const [error, setError] = useState('');
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [pendingVideoUri, setPendingVideoUri] = useState<string | null>(null);
  const imageSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageAbortRef = useRef<AbortController | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);
  const textAlign = isRtl ? styles.rtl : styles.ltr;

  const uploadingImages = imageStage === 'uploading' || imageStage === 'processing';
  const uploadingVideo = videoStage === 'uploading' || videoStage === 'processing';
  const isUploading = uploadingImages || uploadingVideo;

  useEffect(() => {
    onUploadingChange?.(isUploading);
  }, [isUploading, onUploadingChange]);

  const flashImageSuccess = () => {
    setImageStage('success');
    setImageProgress(1);
    if (imageSuccessTimer.current) clearTimeout(imageSuccessTimer.current);
    imageSuccessTimer.current = setTimeout(() => {
      setImageStage('idle');
      setImageProgress(0);
    }, 1600);
  };

  const flashVideoSuccess = () => {
    setVideoStage('success');
    setVideoProgress(1);
    if (videoSuccessTimer.current) clearTimeout(videoSuccessTimer.current);
    videoSuccessTimer.current = setTimeout(() => {
      setVideoStage('idle');
      setVideoProgress(0);
    }, 1600);
  };

  const cancelImageUpload = () => {
    imageAbortRef.current?.abort();
    imageAbortRef.current = null;
    setImageStage('idle');
    setImageProgress(0);
  };

  const cancelVideoUpload = () => {
    videoAbortRef.current?.abort();
    videoAbortRef.current = null;
    setPendingVideoUri(null);
    setVideoStage('idle');
    setVideoProgress(0);
  };

  const pickImages = async () => {
    if (disabled || uploadingImages || imageUrls.length >= MAX_IMAGES) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: MAX_IMAGES - imageUrls.length
    });
    if (result.canceled) return;

    setError('');
    if (imageSuccessTimer.current) clearTimeout(imageSuccessTimer.current);
    setImageProgress(0);
    const controller = new AbortController();
    imageAbortRef.current = controller;

    try {
      const assets = result.assets.slice(0, MAX_IMAGES - imageUrls.length);
      const uploaded: string[] = [];
      for (let index = 0; index < assets.length; index += 1) {
        const asset = assets[index];
        if (!asset) continue;
        const mimeType = asset.mimeType || guessMimeType(asset.uri, 'image');
        const name = asset.fileName || `listing-${Date.now()}.jpg`;
        const media = await uploadAdMedia({
          uri: asset.uri,
          name,
          mimeType,
          size: asset.fileSize,
          kind: 'image',
          signal: controller.signal,
          onStageChange: setImageStage,
          onProgress: (ratio) => {
            const overall = (index + ratio) / assets.length;
            setImageProgress(overall);
          }
        });
        uploaded.push(media.key);
        setPreviews((current) => ({ ...current, [media.key]: asset.uri }));
      }
      onImageUrlsChange([...imageUrls, ...uploaded]);
      flashImageSuccess();
    } catch (caught) {
      setImageStage('idle');
      setImageProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setError(labels.uploadError);
      }
    } finally {
      imageAbortRef.current = null;
    }
  };

  const pickVideo = async () => {
    if (disabled || uploadingVideo) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 0.7
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setError('');
    if (isAdVideoTooLarge(asset.fileSize)) {
      setError(labels.videoTooLarge);
      return;
    }

    if (videoSuccessTimer.current) clearTimeout(videoSuccessTimer.current);
    setPendingVideoUri(asset.uri);
    setVideoProgress(0);
    const controller = new AbortController();
    videoAbortRef.current = controller;

    try {
      const media = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || `listing-video-${Date.now()}.mp4`,
        mimeType: asset.mimeType || guessMimeType(asset.uri, 'video'),
        size: asset.fileSize,
        kind: 'video',
        signal: controller.signal,
        onStageChange: setVideoStage,
        onProgress: setVideoProgress
      });
      setPreviews((current) => ({ ...current, [media.key]: asset.uri }));
      onVideoUrlChange(media.key);
      flashVideoSuccess();
    } catch (caught) {
      setPendingVideoUri(null);
      setVideoStage('idle');
      setVideoProgress(0);
      if (caught instanceof MediaUploadCancelledError) return;
      const tooLarge = caught instanceof Error && caught.message === 'AD_FILE_TOO_LARGE';
      setError(tooLarge ? labels.videoTooLarge : labels.uploadError);
    } finally {
      videoAbortRef.current = null;
    }
  };

  const clearVideo = () => {
    setPendingVideoUri(null);
    onVideoUrlChange(null);
  };

  return (
    <View style={styles.wrap}>
      <AppText style={[styles.sectionTitle, textAlign]}>{labels.images}</AppText>
      <View style={[styles.imageGrid, rowDirection(isRtl)]}>
        {imageUrls.map((url) => (
          <View key={url} style={styles.thumb}>
            <MediaThumb reference={url} localUri={previews[url]} />
            <Pressable
              style={[styles.removeThumb, insetEnd(isRtl, 6)]}
              onPress={() => onImageUrlsChange(imageUrls.filter((item) => item !== url))}
              disabled={disabled || uploadingImages}
              accessibilityLabel={labels.removeImage}
            >
              <Ionicons name="close" size={16} color="#fff" />
            </Pressable>
          </View>
        ))}
        {imageUrls.length < MAX_IMAGES ? (
          <Pressable
            style={[styles.addTile, imageUrls.length === 0 && styles.addTileEmpty]}
            onPress={() => void pickImages()}
            disabled={disabled || uploadingImages}
          >
            <View style={styles.addIconBadge}>
              <Ionicons name="image-outline" size={imageUrls.length === 0 ? 28 : 22} color={colors.brandDark} />
            </View>
            <AppText style={styles.addText}>{labels.uploadTitle}</AppText>
            {imageUrls.length === 0 ? (
              <AppText style={[styles.addHint, textAlign]} numberOfLines={2}>
                {labels.uploadHint}
              </AppText>
            ) : null}
          </Pressable>
        ) : null}
      </View>
      {imageUrls.length > 0 ? <AppText style={[styles.hint, textAlign]}>{labels.uploadHint}</AppText> : null}
      {imageStage !== 'idle' ? (
        <View style={styles.progressWrap}>
          <UploadProgressBar
            stage={imageStage}
            ratio={imageProgress}
            uploadingLabel={labels.uploading}
            processingLabel={labels.processing}
            cancelLabel={labels.cancelUpload}
            uploadedLabel={labels.uploaded}
            onCancel={uploadingImages ? cancelImageUpload : undefined}
          />
        </View>
      ) : null}

      <AppText style={[styles.sectionTitle, styles.videoTitle, textAlign]}>{labels.video}</AppText>
      {videoUrl || pendingVideoUri ? (
        <View style={styles.videoBlock}>
          <View style={styles.videoPreview}>
            {videoUrl ? (
              <VideoPreview reference={videoUrl} localUri={previews[videoUrl] || pendingVideoUri || undefined} />
            ) : pendingVideoUri ? (
              <VideoFramePreview
                uri={pendingVideoUri}
                style={styles.videoPlayer}
                useNativeControls
                resizeMode={ResizeMode.COVER}
                shouldPlay={false}
              />
            ) : null}
          </View>
          <Pressable
            style={[styles.removeVideo, rowDirection(isRtl)]}
            onPress={clearVideo}
            disabled={disabled || uploadingVideo}
            accessibilityLabel={labels.removeImage}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <AppText style={styles.removeText}>{labels.removeImage}</AppText>
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.addTileWide} onPress={() => void pickVideo()} disabled={disabled || uploadingVideo}>
          <View style={styles.addIconBadge}>
            <Ionicons name="videocam-outline" size={28} color={colors.brandDark} />
          </View>
          <AppText style={styles.addTextWide}>{labels.videoTitle}</AppText>
          <AppText style={[styles.addHint, textAlign]}>{labels.videoHint}</AppText>
        </Pressable>
      )}
      {videoStage !== 'idle' ? (
        <View style={styles.progressWrap}>
          <UploadProgressBar
            stage={videoStage}
            ratio={videoProgress}
            uploadingLabel={labels.uploading}
            processingLabel={labels.processing}
            cancelLabel={labels.cancelUpload}
            uploadedLabel={labels.uploaded}
            onCancel={uploadingVideo ? cancelVideoUpload : undefined}
          />
        </View>
      ) : null}
      {error ? <AppText style={[styles.error, textAlign]}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  sectionTitle: { fontWeight: '900', color: colors.ink, fontSize: 16, marginBottom: 10 },
  videoTitle: { marginTop: 16 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 6 },
  progressWrap: { marginTop: 10 },
  imageGrid: { flexWrap: 'wrap', gap: 8 },
  thumb: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#e2e8f0'
  },
  thumbImage: { width: '100%', height: '100%' },
  removeThumb: {
    position: 'absolute',
    top: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)'
  },
  addTile: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8
  },
  addTileEmpty: {
    width: '100%',
    height: undefined,
    minHeight: 132,
    paddingVertical: 20,
    paddingHorizontal: 16
  },
  addTileWide: {
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 22,
    paddingHorizontal: 16
  },
  addIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.brand
  },
  addText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.brandDark,
    textAlign: 'center'
  },
  addTextWide: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.brandDark,
    textAlign: 'center'
  },
  addHint: {
    color: colors.ink,
    opacity: 0.65,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 280
  },
  videoBlock: { gap: 8 },
  videoPreview: {
    height: 180,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#0f172a'
  },
  videoPlayer: { width: '100%', height: '100%' },
  removeVideo: { alignItems: 'center', gap: 6 },
  removeText: { color: colors.danger, fontWeight: '700' },
  error: { marginTop: 8, color: colors.danger, fontWeight: '700' },
  rtl: { textAlign: 'right', writingDirection: 'rtl' },
  ltr: { textAlign: 'left', writingDirection: 'ltr' }
});
