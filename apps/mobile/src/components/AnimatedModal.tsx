import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from 'react-native-reanimated';

type AnimatedModalProps = {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
  /** Card container style (sheet / dialog). */
  cardStyle?: StyleProp<ViewStyle>;
  /** Prefer slide-up sheet instead of centered scale dialog. */
  variant?: 'dialog' | 'sheet';
};

/**
 * Fade backdrop + springy card/sheet. Keeps the modal mounted through the exit animation.
 */
export function AnimatedModal({
  visible,
  onRequestClose,
  children,
  cardStyle,
  variant = 'dialog'
}: AnimatedModalProps) {
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
      return;
    }
    if (!mounted) return;
    progress.value = withTiming(0, { duration: 200, easing: Easing.in(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(setMounted)(false);
    });
  }, [visible, mounted, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value
  }));

  const cardAnimStyle = useAnimatedStyle(() => {
    if (variant === 'sheet') {
      return {
        opacity: progress.value,
        transform: [{ translateY: (1 - progress.value) * 36 }]
      };
    }
    return {
      opacity: progress.value,
      transform: [
        { scale: 0.94 + progress.value * 0.06 },
        { translateY: (1 - progress.value) * 12 }
      ]
    };
  });

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onRequestClose}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onRequestClose} accessibilityRole="button" />
        <Animated.View
          style={[variant === 'sheet' ? styles.sheet : styles.card, cardStyle, cardAnimStyle]}
          pointerEvents="box-none"
        >
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24
  },
  card: {
    width: '100%',
    maxWidth: 420
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    marginTop: 'auto'
  }
});
