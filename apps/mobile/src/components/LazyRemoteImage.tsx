import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  StyleSheet,
  View,
  type ImageErrorEventData,
  type ImageProps,
  type ImageStyle,
  type NativeSyntheticEvent,
  type StyleProp
} from 'react-native';

type LazyRemoteImageProps = Omit<ImageProps, 'source'> & {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
  /** Extra viewport margin (px) before loading begins. */
  rootMargin?: number;
  /** Skip visibility gate and load immediately (heroes / active slides). */
  priority?: boolean;
};

/**
 * Defers remote image fetch until the view is near the viewport.
 * Once visible, the source stays mounted for the component lifetime.
 */
export function LazyRemoteImage({
  uri,
  style,
  rootMargin = 240,
  priority = false,
  onError,
  pointerEvents,
  ...imageProps
}: LazyRemoteImageProps) {
  const hostRef = useRef<View>(null);
  const [shouldLoad, setShouldLoad] = useState(Boolean(priority));

  const checkVisibility = useCallback(() => {
    if (shouldLoad || !uri) return;
    hostRef.current?.measureInWindow((_x, y, _w, h) => {
      const screenH = Dimensions.get('window').height;
      if (y + h >= -rootMargin && y <= screenH + rootMargin) {
        setShouldLoad(true);
      }
    });
  }, [rootMargin, shouldLoad, uri]);

  useEffect(() => {
    if (priority) {
      setShouldLoad(true);
      return undefined;
    }
    if (!uri || shouldLoad) return undefined;
    checkVisibility();
    const timer = setInterval(checkVisibility, 350);
    return () => clearInterval(timer);
  }, [checkVisibility, priority, shouldLoad, uri]);

  const handleError = (event: NativeSyntheticEvent<ImageErrorEventData>) => {
    onError?.(event);
  };

  return (
    <View ref={hostRef} collapsable={false} onLayout={checkVisibility} style={style} pointerEvents={pointerEvents}>
      {uri && shouldLoad ? (
        <Image {...imageProps} source={{ uri }} style={styles.fill} onError={handleError} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFillObject
  }
});
