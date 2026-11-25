import { type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import {
  KeyboardAvoidingView as KCKeyboardAvoidingView,
  KeyboardProvider,
  KeyboardStickyView,
  useKeyboardState,
  useReanimatedKeyboardAnimation
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Native keyboard manager — consistent on Android & iOS (dev + release). */
export function KeyboardInsetsProvider({ children }: { children: ReactNode }) {
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      {children}
    </KeyboardProvider>
  );
}

export function useKeyboardOpen(): boolean {
  const { isVisible } = useKeyboardState();
  return isVisible;
}

/** @deprecated Use ComposerDock — kept for callers that only need safe-area padding */
export function useKeyboardBottomInset(): number {
  return 0;
}

export function composerBottomPadding(keyboardOpen: boolean, safeBottom: number, min = 10) {
  return keyboardOpen ? min : Math.max(safeBottom, min);
}

/** @deprecated Use ComposerDock */
export function useComposerBottomPadding() {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom, 10);
}

type ComposerDockProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Pins a send bar / composer above the keyboard.
 * Uses react-native-keyboard-controller (same approach as Telegram/WhatsApp-style apps).
 * Safe-area padding is applied inside the dock so the input is never clipped under the home indicator.
 */
export function ComposerDock({ children, style }: ComposerDockProps) {
  const { bottom } = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const padBottom = composerBottomPadding(keyboardOpen, bottom);

  return (
    <KeyboardStickyView offset={{ closed: 0, opened: 0 }} style={[style, { paddingBottom: padBottom }]}>
      {children}
    </KeyboardStickyView>
  );
}

type ScreenKeyboardAvoidingProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Full-screen forms (login, profile) */
export function ScreenKeyboardAvoiding({ children, style }: ScreenKeyboardAvoidingProps) {
  const insets = useSafeAreaInsets();

  return (
    <KCKeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      {children}
    </KCKeyboardAvoidingView>
  );
}

/** Chat thread: shrink the list so the last message stays above the composer/keyboard. */
export function ChatKeyboardAvoiding({ children, style }: ScreenKeyboardAvoidingProps) {
  return (
    <KCKeyboardAvoidingView style={[{ flex: 1 }, style]} behavior="padding" keyboardVerticalOffset={0}>
      {children}
    </KCKeyboardAvoidingView>
  );
}

/** Tab bar / floating UI lift when keyboard is open (JS value — prefer AnimatedKeyboardLift). */
export function useKeyboardLiftHeight(): number {
  const { height, isVisible } = useKeyboardState();
  return isVisible ? height : 0;
}

type AnimatedKeyboardLiftProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** When false, the lift is disabled (e.g. tab bar hidden). */
  enabled?: boolean;
};

/**
 * Moves floating chrome with the keyboard progress (smooth, native-driven).
 * Matches prior behavior: positive translateY pushes the dock down off-screen.
 */
export function AnimatedKeyboardLift({ children, style, enabled = true }: AnimatedKeyboardLiftProps) {
  const { height, progress } = useReanimatedKeyboardAnimation();

  const animatedStyle = useAnimatedStyle(() => {
    if (!enabled) {
      return { transform: [{ translateY: 0 }], opacity: 1 };
    }
    return {
      transform: [{ translateY: height.value }],
      opacity: 1 - progress.value * 0.35
    };
  }, [enabled]);

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
