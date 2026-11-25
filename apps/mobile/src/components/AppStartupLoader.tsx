import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming
} from 'react-native-reanimated';

import { AppText } from './AppText';
import { useI18n } from '../i18n';
import { colors } from '../theme';

/** Oman Sale identity accents (green + brick). */
const brandGreen = colors.brand;
const brandGreenSoft = '#4bbb78';
const brandBrick = '#f32b2b';
const brandBrickDeep = '#d62020';

type AppStartupLoaderProps = {
  /** When true, plays the exit animation then calls onFinished. */
  ready: boolean;
  onFinished: () => void;
};

/** Branded boot overlay — pulse logo + soft progress while fonts/auth hydrate. */
export function AppStartupLoader({ ready, onFinished }: AppStartupLoaderProps) {
  const { t } = useI18n();
  const logoScale = useSharedValue(0.88);
  const logoOpacity = useSharedValue(0);
  const ringProgress = useSharedValue(0);
  const ringCounter = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);
  const textOpacity = useSharedValue(0);

  useEffect(() => {
    logoOpacity.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
    textOpacity.value = withDelay(180, withTiming(1, { duration: 360 }));
    logoScale.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.94, { duration: 900, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
    ringProgress.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.linear }),
      -1,
      false
    );
    ringCounter.value = withRepeat(
      withTiming(1, { duration: 2200, easing: Easing.linear }),
      -1,
      false
    );
  }, [logoOpacity, logoScale, ringCounter, ringProgress, textOpacity]);

  useEffect(() => {
    if (!ready) return;
    cancelAnimation(logoScale);
    cancelAnimation(ringProgress);
    cancelAnimation(ringCounter);
    logoScale.value = withTiming(1.08, { duration: 280, easing: Easing.out(Easing.cubic) });
    overlayOpacity.value = withDelay(
      120,
      withTiming(0, { duration: 420, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(onFinished)();
      })
    );
  }, [ready, logoScale, overlayOpacity, onFinished, ringCounter, ringProgress]);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }]
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${ringProgress.value * 360}deg` }]
  }));

  const ringCounterStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-ringCounter.value * 360}deg` }]
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value
  }));

  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[styles.overlay, overlayStyle]}>
      <View style={[styles.glow, styles.glowGreen]} />
      <View style={[styles.glow, styles.glowBrick]} />
      <View style={[styles.glow, styles.glowSoft]} />

      <Animated.View style={[styles.logoWrap, logoStyle]}>
        <Animated.View style={[styles.ringOuter, ringCounterStyle]} />
        <Animated.View style={[styles.ring, ringStyle]} />
        <View style={styles.logoInner}>
          <Image source={require('../../assets/logo-symbol.png')} style={styles.logo} resizeMode="contain" />
        </View>
      </Animated.View>

      <Animated.View style={[styles.copy, textStyle]}>
        <AppText style={styles.brand}>Oman Sale</AppText>
        <LinearGradient
          colors={[brandBrick, '#ffffff', brandGreenSoft]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.accentBar}
        />
        <AppText style={styles.caption}>{t.common.loading}</AppText>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#050505',
    paddingHorizontal: 28,
    overflow: 'hidden'
  },
  glow: {
    position: 'absolute',
    borderRadius: 999
  },
  glowGreen: {
    width: 260,
    height: 260,
    backgroundColor: brandGreen,
    opacity: 0.2,
    top: '32%'
  },
  glowBrick: {
    width: 180,
    height: 180,
    backgroundColor: brandBrick,
    opacity: 0.12,
    top: '28%',
    left: '6%'
  },
  glowSoft: {
    width: 160,
    height: 160,
    backgroundColor: brandGreenSoft,
    opacity: 0.1,
    top: '38%',
    right: '4%'
  },
  logoWrap: {
    width: 124,
    height: 124,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28
  },
  ringOuter: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1.5,
    borderColor: 'rgba(243,43,43,0.18)',
    borderBottomColor: brandBrick,
    borderLeftColor: 'rgba(214,32,32,0.55)'
  },
  ring: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2.5,
    borderColor: 'rgba(22,140,78,0.22)',
    borderTopColor: brandGreen,
    borderRightColor: brandGreenSoft
  },
  logoInner: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(22,140,78,0.35)'
  },
  logo: {
    width: '88%',
    height: '88%'
  },
  copy: {
    alignItems: 'center'
  },
  brand: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10
  },
  accentBar: {
    width: 72,
    height: 3,
    borderRadius: 999,
    marginBottom: 12
  },
  caption: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center'
  }
});
