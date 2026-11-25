import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { colors, radius } from '../theme';

export type UploadProgressStage = 'idle' | 'uploading' | 'processing' | 'success';

/** Oman flag colors — same gradient idea as the web route progress bar. */
const OMAN_PROGRESS_COLORS = ['#F32B2B', '#FFFFFF', '#4BBB78'] as const;

type UploadProgressBarProps = {
  stage: UploadProgressStage;
  /** Continuous 0–1 overall progress (does not reset between stages). */
  ratio?: number;
  uploadingLabel: string;
  processingLabel?: string;
  uploadedLabel: string;
  cancelLabel?: string;
  onCancel?: () => void;
  compact?: boolean;
};

export function UploadProgressBar({
  stage,
  ratio = 0,
  uploadingLabel,
  processingLabel,
  uploadedLabel,
  cancelLabel = 'Cancel',
  onCancel,
  compact = false
}: UploadProgressBarProps) {
  if (stage === 'idle') return null;

  const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const width = stage === 'success' ? 100 : percent;
  const statusLabel =
    stage === 'success' ? uploadedLabel : stage === 'processing' ? processingLabel || uploadingLabel : uploadingLabel;
  const canCancel = Boolean(onCancel) && stage !== 'success';

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.topRow}>
        <AppText style={styles.percent}>{stage === 'success' ? '100%' : `${percent}%`}</AppText>
        {canCancel ? (
          <Pressable onPress={onCancel} hitSlop={8}>
            <AppText style={styles.cancel}>{cancelLabel}</AppText>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.track, compact && styles.trackCompact]}>
        <View style={[styles.fillClip, { width: `${width}%` }]}>
          <LinearGradient
            colors={[...OMAN_PROGRESS_COLORS]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.fillGradient}
          />
        </View>
      </View>

      <View style={styles.statusRow}>
        {stage === 'success' ? <Ionicons name="checkmark-circle" size={compact ? 14 : 16} color={colors.brand} /> : null}
        <AppText style={[styles.status, stage === 'success' && styles.statusSuccess]}>{statusLabel}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#f8fafc'
  },
  wrapCompact: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  percent: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
    fontVariant: ['tabular-nums']
  },
  cancel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.danger
  },
  track: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden'
  },
  trackCompact: {
    height: 8
  },
  fillClip: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden'
  },
  fillGradient: {
    width: '100%',
    height: '100%',
    minWidth: 280
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  status: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted
  },
  statusSuccess: {
    color: colors.brand
  }
});
