'use client';

import { Check } from 'lucide-react';

type UploadProgressProps = {
  stage: 'compressing' | 'uploading' | 'processing' | 'success' | 'idle';
  /** Continuous 0–1 overall progress (does not reset between stages). */
  ratio?: number;
  compressingLabel?: string;
  uploadingLabel?: string;
  processingLabel?: string;
  uploadedLabel?: string;
  cancelLabel?: string;
  onCancel?: () => void;
  className?: string;
  compact?: boolean;
};

export function UploadProgress({
  stage,
  ratio = 0,
  compressingLabel = 'Compressing...',
  uploadingLabel = 'Uploading...',
  processingLabel = 'Processing...',
  uploadedLabel = 'Uploaded',
  cancelLabel = 'Cancel',
  onCancel,
  className = '',
  compact = false
}: UploadProgressProps) {
  if (stage === 'idle') return null;

  const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const statusLabel =
    stage === 'success'
      ? uploadedLabel
      : stage === 'compressing'
        ? compressingLabel
        : stage === 'processing'
          ? processingLabel
          : uploadingLabel;
  const barWidth = stage === 'success' ? 100 : percent;
  const canCancel = Boolean(onCancel) && stage !== 'success';

  return (
    <div className={`${compact ? 'gap-1' : 'gap-1.5'} flex w-full flex-col ${className}`}>
      <div className={`flex items-center justify-between gap-2 ${compact ? 'text-[11px]' : 'text-xs'} font-bold`}>
        <span className="tabular-nums text-slate-600">{stage === 'success' ? '100%' : `${percent}%`}</span>
        {canCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-red-600 transition hover:bg-red-50"
          >
            {cancelLabel}
          </button>
        ) : null}
      </div>

      <div className={`overflow-hidden rounded-full bg-slate-200/80 ${compact ? 'h-1.5' : 'h-2.5'}`}>
        <div
          className="route-progress-bar h-full rounded-full transition-[width] duration-200 ease-out"
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div
        className={`flex items-center gap-1 ${compact ? 'text-[11px]' : 'text-xs'} font-bold ${
          stage === 'success' ? 'text-green-700' : 'text-slate-500'
        }`}
      >
        {stage === 'success' ? <Check size={compact ? 12 : 14} /> : null}
        <span className="truncate">{statusLabel}</span>
      </div>
    </div>
  );
}
