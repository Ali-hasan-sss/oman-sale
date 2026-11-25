import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedModal } from './AnimatedModal';
import { AppText } from './AppText';
import { useI18n } from '../i18n';
import { rowDirection } from '../lib/layout-direction';
import { colors, radius } from '../theme';

type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
};

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false
}: ConfirmDialogProps) {
  const { isRtl } = useI18n();

  return (
    <AnimatedModal visible={visible} onRequestClose={onCancel}>
      <View style={styles.card}>
        <AppText style={styles.title}>{title}</AppText>
        <AppText style={styles.message}>{message}</AppText>
        <View style={[styles.actions, rowDirection(isRtl)]}>
          <Pressable style={[styles.button, styles.cancelButton]} onPress={onCancel}>
            <AppText style={styles.cancelText}>{cancelLabel}</AppText>
          </Pressable>
          <Pressable
            style={[styles.button, destructive ? styles.destructiveButton : styles.confirmButton]}
            onPress={onConfirm}
          >
            <AppText style={styles.confirmText}>{confirmLabel}</AppText>
          </Pressable>
        </View>
      </View>
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 22
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 8
  },
  message: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 20
  },
  actions: {
    gap: 10
  },
  button: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: 'center'
  },
  cancelButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.line
  },
  confirmButton: {
    backgroundColor: colors.brand
  },
  destructiveButton: {
    backgroundColor: colors.danger
  },
  cancelText: {
    color: colors.ink,
    fontWeight: '800',
    fontSize: 14
  },
  confirmText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14
  }
});
