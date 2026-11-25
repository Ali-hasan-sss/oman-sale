import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Frosted strip behind the device status bar only.
 * Keeps the area around the floating app header transparent.
 */
export function SystemStatusBackdrop() {
  const insets = useSafeAreaInsets();
  const height = Math.max(insets.top, 0);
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
    top: 0,
    zIndex: 45,
    overflow: 'hidden'
  },
  frost: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Platform.OS === 'android' ? 'rgba(248,250,252,0.55)' : 'rgba(255,255,255,0.38)'
  }
});
