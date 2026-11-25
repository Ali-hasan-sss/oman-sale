import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedModal } from './AnimatedModal';
import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';

type AuthGateModalProps = {
  visible: boolean;
  onClose: () => void;
  onLogin: () => void;
  onRegister: () => void;
};

export function AuthGateModal({ visible, onClose, onLogin, onRegister }: AuthGateModalProps) {
  const { t } = useI18n();

  return (
    <AnimatedModal visible={visible} onRequestClose={onClose}>
      <View style={styles.card}>
        <AppText style={styles.title}>{t.common.loginRequired}</AppText>
        <AppText style={styles.subtitle}>{t.common.loginRequiredHint}</AppText>
        <View style={styles.actions}>
          <PrimaryButton label={t.common.login} onPress={onLogin} />
          <PrimaryButton label={t.common.register} onPress={onRegister} variant="soft" />
          <Pressable onPress={onClose}>
            <AppText style={styles.cancel}>{t.common.cancel}</AppText>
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
    padding: 24
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 8
  },
  subtitle: {
    color: colors.muted,
    lineHeight: 22,
    marginBottom: 20
  },
  actions: {
    gap: 10
  },
  cancel: {
    textAlign: 'center',
    color: colors.muted,
    fontWeight: '700',
    marginTop: 6
  }
});
