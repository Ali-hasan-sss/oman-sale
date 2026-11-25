import { type ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight
} from 'react-native-reanimated';

import { colors } from '../theme';

export type ScreenTransitionKind = 'push' | 'pop' | 'tab';

type ScreenTransitionProps = {
  screenKey: string;
  transition: ScreenTransitionKind;
  isRtl: boolean;
  children: ReactNode;
};

const EASE = Easing.out(Easing.cubic);

function buildEntering(transition: ScreenTransitionKind, isRtl: boolean) {
  if (transition === 'tab') {
    // Visible fade for tab switches (home included) without sliding text layers together.
    return FadeIn.duration(260).easing(EASE);
  }
  if (transition === 'pop') {
    return (isRtl ? SlideInRight : SlideInLeft).duration(300).easing(EASE);
  }
  return (isRtl ? SlideInLeft : SlideInRight).duration(300).easing(EASE);
}

function buildExiting(transition: ScreenTransitionKind, isRtl: boolean) {
  // Tab: leave quickly so the entering screen's opaque fill owns the frame.
  if (transition === 'tab') {
    return FadeOut.duration(120).easing(Easing.in(Easing.quad));
  }
  if (transition === 'pop') {
    return (isRtl ? SlideOutLeft : SlideOutRight).duration(260).easing(Easing.in(Easing.cubic));
  }
  return (isRtl ? SlideOutRight : SlideOutLeft).duration(260).easing(Easing.in(Easing.cubic));
}

/** Lightweight push / pop / tab transitions for the custom shell navigator. */
export function ScreenTransition({ screenKey, transition, isRtl, children }: ScreenTransitionProps) {
  const entering = useMemo(() => buildEntering(transition, isRtl), [transition, isRtl]);
  const exiting = useMemo(() => buildExiting(transition, isRtl), [transition, isRtl]);

  return (
    <View style={styles.container}>
      <Animated.View key={screenKey} entering={entering} exiting={exiting} style={styles.page}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: colors.background
  },
  page: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.background
  }
});
