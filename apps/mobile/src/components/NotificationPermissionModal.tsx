import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedModal } from './AnimatedModal';
import { AppText } from './AppText';
import { useI18n } from '../i18n';
import { rowDirection } from '../lib/layout-direction';
import { colors, radius, shadow } from '../theme';

type NotificationPermissionModalProps = {
  visible: boolean;
  onAllow: () => void;
  onLater: () => void;
};

export function NotificationPermissionModal({ visible, onAllow, onLater }: NotificationPermissionModalProps) {
  const { t, isRtl } = useI18n();
  const text = t.notificationsPermission;

  return (
    <AnimatedModal visible={visible} onRequestClose={onLater}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="notifications" size={28} color={colors.brandDark} />
        </View>
        <AppText style={styles.title}>{text.title}</AppText>
        <AppText style={styles.body}>{text.body}</AppText>

        <View style={styles.benefits}>
          {[text.benefitOffers, text.benefitChat, text.benefitUpdates].map((item) => (
            <View key={item} style={[styles.benefitRow, rowDirection(isRtl)]}>
              <View style={styles.benefitDot}>
                <Ionicons name="checkmark" size={14} color={colors.brandDark} />
              </View>
              <AppText style={styles.benefitText}>{item}</AppText>
            </View>
          ))}
        </View>

        <Pressable style={styles.primaryBtn} onPress={onAllow}>
          <AppText style={styles.primaryText}>{text.allow}</AppText>
        </Pressable>
        <Pressable style={styles.secondaryBtn} onPress={onLater}>
          <AppText style={styles.secondaryText}>{text.later}</AppText>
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
    backgroundColor: colors.brandSoft,
    marginBottom: 16
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 8,
    textAlign: 'center'
  },
  body: {
    fontSize: 15,
    lineHeight: 24,
    color: colors.muted,
    marginBottom: 16,
    textAlign: 'center'
  },
  benefits: {
    gap: 10,
    marginBottom: 20
  },
  benefitRow: {
    alignItems: 'center',
    gap: 10
  },
  benefitDot: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft
  },
  benefitText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },
  primaryText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16
  },
  secondaryBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secondaryText: {
    color: colors.muted,
    fontWeight: '800',
    fontSize: 14
  }
});
