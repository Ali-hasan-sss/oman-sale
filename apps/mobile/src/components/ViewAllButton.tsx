import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from './AppText';
import { useI18n } from '../i18n';
import { rowDirection } from '../lib/layout-direction';
import { colors, radius } from '../theme';

type ViewAllButtonProps = {
  label: string;
  onPress: () => void;
};

export function ViewAllButton({ label, onPress }: ViewAllButtonProps) {
  const { isRtl } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, rowDirection(isRtl), pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <AppText style={styles.label}>{label}</AppText>
      <Ionicons name={isRtl ? 'arrow-back' : 'arrow-forward'} size={18} color={colors.brandDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  pressed: {
    opacity: 0.88
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.brandDark
  }
});
