'use client';

import { Video, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { ImageUploader } from '@/components/media/image-uploader';
import { UploadProgress } from '@/components/media/upload-progress';
import { ListingVideoFrame } from '@/components/listings/listing-video-frame';
import { adminApi } from '@/lib/admin-auth';
import { registerMediaPreviewUrl, resolveMediaUrl } from '@/lib/media-url';
import {
  MediaCompressionError,
  MediaUploadCancelledError,
  abortActiveMediaCompression,
  uploadMediaFile
} from '@/lib/media-upload';

type ListingAdMediaUploaderLabels = {
  imagesTitle: string;
  imagesHint: string;
  videoTitle: string;
  videoHint: string;
  remove: string;
  uploading?: string;
  compressing?: string;
  processing?: string;
  uploaded?: string;
  cancel?: string;
  uploadError?: string;
};

type ListingAdMediaUploaderProps = {
  imageUrls: string[];
  videoUrl: string | null;
  onImageUrlsChange: (value: string[]) => void;
  onVideoUrlChange: (value: string | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  labels: ListingAdMediaUploaderLabels;
  disabled?: boolean;
  useAdminAuth?: boolean;
};

type UploadUiStage = 'idle' | 'compressing' | 'uploading' | 'processing' | 'success';

export function ListingAdMediaUploader({
  imageUrls,
  videoUrl,
  onImageUrlsChange,
  onVideoUrlChange,
  onUploadingChange,
  labels,
  disabled = false,
  useAdminAuth = false
}: ListingAdMediaUploaderProps) {
  const [videoStage, setVideoStage] = useState<UploadUiStage>('idle');
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [error, setError] = useState('');
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isUploadingVideo =
    videoStage === 'compressing' || videoStage === 'uploading' || videoStage === 'processing';
  const isUploading = isUploadingVideo || imagesBusy;

  useEffect(() => {
    onUploadingChange?.(isUploading);
  }, [isUploading, onUploadingChange]);

  const flashSuccess = () => {
    setVideoStage('success');
    setVideoProgress(1);
    if (successTimer.current) clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => {
      setVideoStage('idle');
      setVideoProgress(0);
    }, 1600);
  };

  const cancelVideoUpload = () => {
    abortActiveMediaCompression();
    abortRef.current?.abort();
    abortRef.current = null;
    setVideoStage('idle');
    setVideoProgress(0);
  };

  const uploadVideo = async (file: File) => {
    setError('');
    if (successTimer.current) clearTimeout(successTimer.current);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await uploadMediaFile(file, 'ads', {
        signal: controller.signal,
        onStageChange: setVideoStage,
        onProgress: setVideoProgress,
        client: useAdminAuth ? adminApi() : undefined
      });
      registerMediaPreviewUrl(result.key, result.url);
      setVideoPreviewUrl(result.url);
      onVideoUrlChange(result.key);
      flashSuccess();
    } catch (caught) {
      setVideoStage('idle');
      setVideoProgress(0);
      if (caught instanceof MediaUploadCancelledError) {
        setError('');
      } else if (caught instanceof MediaCompressionError) {
        setError(caught.message);
      } else {
        setError(labels.uploadError ?? 'Upload failed');
      }
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <label className="mb-2 block text-sm font-bold text-gray-700">{labels.videoTitle}</label>
        {videoUrl ? (
          <div className="relative h-44 overflow-hidden rounded-xl border border-gray-200 bg-slate-900">
            <ListingVideoFrame
              src={videoPreviewUrl ?? resolveMediaUrl(videoUrl)}
              controls
              className="h-full w-full object-contain"
            />
            <button
              type="button"
              onClick={() => {
                onVideoUrlChange(null);
                setVideoPreviewUrl(null);
              }}
              disabled={disabled || isUploadingVideo}
              className="absolute right-2 top-2 rounded-full bg-white/90 p-1 text-red-600 shadow"
              aria-label={labels.remove}
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <label
            className={`block cursor-pointer rounded-lg border-2 border-dashed border-gray-300 p-6 text-center transition hover:border-green-500 ${
              disabled || isUploadingVideo ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <Video className="mx-auto mb-3 text-gray-400" size={36} />
            <p className="mb-1 text-gray-600">{labels.videoTitle}</p>
            <p className="text-sm text-gray-500">{labels.videoHint}</p>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              disabled={disabled || isUploadingVideo}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void uploadVideo(file);
              }}
            />
          </label>
        )}
        {videoStage !== 'idle' ? (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <UploadProgress
              stage={videoStage}
              ratio={videoProgress}
              compressingLabel={labels.compressing}
              uploadingLabel={labels.uploading}
              processingLabel={labels.processing}
              uploadedLabel={labels.uploaded}
              cancelLabel={labels.cancel}
              onCancel={isUploadingVideo ? cancelVideoUpload : undefined}
            />
          </div>
        ) : null}
      </div>

      <div>
        <label className="mb-2 block text-sm font-bold text-gray-700">{labels.imagesTitle}</label>
        <ImageUploader
          folder="ads"
          multiple
          maxFiles={8}
          value={imageUrls}
          onChange={onImageUrlsChange}
          onBusyChange={setImagesBusy}
          labels={{
            title: labels.imagesTitle,
            hint: labels.imagesHint,
            remove: labels.remove,
            uploading: labels.uploading,
            compressing: labels.compressing,
            processing: labels.processing,
            uploaded: labels.uploaded,
            cancel: labels.cancel,
            uploadError: labels.uploadError
          }}
          disabled={disabled}
          useAdminAuth={useAdminAuth}
        />
      </div>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
    </div>
  );
}
