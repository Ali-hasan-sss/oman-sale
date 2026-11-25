import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Frosted strip behind the device system navigation buttons
 * (Android back / home / recent, or iOS home indicator).
 */
export function SystemNavBackdrop() {
  const insets = useSafeAreaInsets();
  const height = Math.max(insets.bottom, 0);
  if (height <= 0) return null;

  return (
    <View style={[styles.shell, { height }]} pointerEvents="none">
      {Platform.OS === 'ios' || Platform.OS === 'android' ? (
        <BlurView intensity={Platform.OS === 'ios' ? 55 : 70} tint="light" style={StyleSheet.absoluteFill} />
      ) : null}
      <View style={styles.frost} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 35,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.35)'
  },
  frost: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Platform.OS === 'android' ? 'rgba(248,250,252,0.72)' : 'rgba(255,255,255,0.45)'
  }
});
