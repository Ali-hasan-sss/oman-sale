'use client';

import { Upload, X } from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';

import { UploadProgress } from '@/components/media/upload-progress';
import { adminApi } from '@/lib/admin-auth';
import { registerMediaPreviewUrl, resolveMediaUrl } from '@/lib/media-url';
import {
  MediaCompressionError,
  MediaUploadCancelledError,
  abortActiveMediaCompression,
  uploadMediaFile,
  type MediaFolder
} from '@/lib/media-upload';

type ImageUploaderLabels = {
  title: string;
  hint: string;
  remove: string;
  uploading?: string;
  compressing?: string;
  processing?: string;
  uploaded?: string;
  cancel?: string;
  uploadError?: string;
};

type ImageUploaderBaseProps = {
  folder: MediaFolder;
  labels: ImageUploaderLabels;
  disabled?: boolean;
  accept?: string;
  className?: string;
  useAdminAuth?: boolean;
  onBusyChange?: (busy: boolean) => void;
};

type MultipleImageUploaderProps = ImageUploaderBaseProps & {
  multiple: true;
  maxFiles?: number;
  value: string[];
  onChange: (value: string[]) => void;
};

type SingleImageUploaderProps = ImageUploaderBaseProps & {
  multiple?: false;
  value: string;
  onChange: (value: string) => void;
};

export type ImageUploaderProps = MultipleImageUploaderProps | SingleImageUploaderProps;

type UploadUiStage = 'idle' | 'compressing' | 'uploading' | 'processing' | 'success';

export function ImageUploader(props: ImageUploaderProps) {
  const {
    folder,
    labels,
    disabled = false,
    accept = 'image/jpeg,image/png,image/webp,image/gif',
    className = '',
    useAdminAuth = false,
    onBusyChange
  } = props;

  const [uploadStage, setUploadStage] = useState<UploadUiStage>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const values = useMemo(() => {
    if (props.multiple) return props.value;
    return props.value ? [props.value] : [];
  }, [props]);

  const maxFiles = props.multiple ? (props.maxFiles ?? 8) : 1;
  const remainingSlots = Math.max(0, maxFiles - values.length);
  const isBusy = uploadStage === 'compressing' || uploadStage === 'uploading' || uploadStage === 'processing';

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  const flashSuccess = () => {
    setUploadStage('success');
    setProgress(1);
    if (successTimer.current) clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => {
      setUploadStage('idle');
      setProgress(0);
    }, 1600);
  };

  const cancelUpload = () => {
    abortActiveMediaCompression();
    abortRef.current?.abort();
    abortRef.current = null;
    setUploadStage('idle');
    setProgress(0);
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, remainingSlots);
    event.target.value = '';

    if (files.length === 0 || disabled || isBusy) return;

    setError('');
    if (successTimer.current) clearTimeout(successTimer.current);

    const uploadedKeys: string[] = [];
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      for (const file of files) {
        const result = await uploadMediaFile(file, folder, {
          signal: controller.signal,
          onStageChange: setUploadStage,
          onProgress: setProgress,
          client: useAdminAuth ? adminApi() : undefined
        });
        registerMediaPreviewUrl(result.key, result.url);
        setPreviewUrls((current) => ({ ...current, [result.key]: result.url }));
        uploadedKeys.push(result.key);
      }

      if (props.multiple) {
        props.onChange([...props.value, ...uploadedKeys].slice(0, maxFiles));
      } else if (uploadedKeys[0]) {
        props.onChange(uploadedKeys[0]);
      }

      flashSuccess();
    } catch (caught) {
      setUploadStage('idle');
      setProgress(0);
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

  const removeAt = (index: number) => {
    if (props.multiple) {
      props.onChange(props.value.filter((_, currentIndex) => currentIndex !== index));
      return;
    }

    props.onChange('');
  };

  return (
    <div className={className}>
      {values.length > 0 ? (
        <div className={`grid gap-3 ${props.multiple ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-1'}`}>
          {values.map((reference, index) => (
            <div key={`${reference}-${index}`} className="relative h-28 overflow-hidden rounded-xl border border-gray-200">
              <img src={previewUrls[reference] ?? resolveMediaUrl(reference)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removeAt(index)}
                disabled={disabled || isBusy}
                className="absolute right-2 top-2 rounded-full bg-white/90 p-1 text-red-600 shadow disabled:opacity-60"
                aria-label={labels.remove}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {remainingSlots > 0 || uploadStage === 'success' ? (
        <div className="mt-4">
          <label
            className={`block cursor-pointer rounded-lg border-2 border-dashed border-gray-300 p-8 text-center transition hover:border-green-500 ${
              disabled || isBusy ? 'pointer-events-none opacity-60' : ''
            } ${remainingSlots <= 0 ? 'hidden' : ''}`}
          >
            <Upload className="mx-auto mb-4 text-gray-400" size={48} />
            <p className="mb-2 text-gray-600">{labels.title}</p>
            <p className="text-sm text-gray-500">{labels.hint}</p>
            <input
              type="file"
              accept={accept}
              multiple={props.multiple}
              onChange={(event) => void handleFiles(event)}
              className="hidden"
              disabled={disabled || isBusy}
            />
          </label>

          {uploadStage !== 'idle' ? (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <UploadProgress
                stage={uploadStage}
                ratio={progress}
                compressingLabel={labels.compressing}
                uploadingLabel={labels.uploading}
                processingLabel={labels.processing}
                uploadedLabel={labels.uploaded}
                cancelLabel={labels.cancel}
                onCancel={isBusy ? cancelUpload : undefined}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="mt-2 text-sm font-medium text-red-600">{error}</p> : null}
    </div>
  );
}
