import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedModal } from './AnimatedModal';
import { AppText } from './AppText';
import { useI18n } from '../i18n';
import { colors, radius, shadow } from '../theme';

type ExitAppModalProps = {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ExitAppModal({ visible, onConfirm, onCancel }: ExitAppModalProps) {
  const { t } = useI18n();
  const text = t.common;

  return (
    <AnimatedModal visible={visible} onRequestClose={onCancel}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="exit-outline" size={28} color={colors.danger} />
        </View>
        <AppText style={styles.title}>{text.exitConfirmTitle}</AppText>
        <AppText style={styles.message}>{text.exitConfirmMessage}</AppText>

        <Pressable style={styles.confirmBtn} onPress={onConfirm}>
          <AppText style={styles.confirmText}>{text.exitConfirmAction}</AppText>
        </Pressable>
        <Pressable style={styles.cancelBtn} onPress={onCancel}>
          <AppText style={styles.cancelText}>{text.cancel}</AppText>
        </Pressable>
      </View>
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    padding: 22,
    ...shadow
  },
  iconWrap: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
    marginBottom: 16
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 8,
    textAlign: 'center'
  },
  message: {
    fontSize: 15,
    lineHeight: 24,
    color: colors.muted,
    marginBottom: 20,
    textAlign: 'center'
  },
  confirmBtn: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },
  confirmText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16
  },
  cancelBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cancelText: {
    color: colors.muted,
    fontWeight: '800',
    fontSize: 14
  }
});
