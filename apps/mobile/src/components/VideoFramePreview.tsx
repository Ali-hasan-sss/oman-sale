import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ResizeMode, Video, type AVPlaybackStatus, type Video as VideoType } from 'expo-av';

type VideoFramePreviewProps = {
  uri: string;
  style?: StyleProp<ViewStyle>;
  /** Seek target in milliseconds so a visible frame paints instead of a black slab. */
  frameMs?: number;
  resizeMode?: ResizeMode;
  shouldPlay?: boolean;
  useNativeControls?: boolean;
  isLooping?: boolean;
  pointerEvents?: 'none' | 'auto' | 'box-none' | 'box-only';
};

/**
 * Shows an early frame from a remote/local listing video for cards, thumbs, and paused heroes.
 */
export function VideoFramePreview({
  uri,
  style,
  frameMs = 250,
  resizeMode = ResizeMode.COVER,
  shouldPlay = false,
  useNativeControls = false,
  isLooping = false,
  pointerEvents
}: VideoFramePreviewProps) {
  const videoRef = useRef<VideoType>(null);
  const framedRef = useRef(false);

  useEffect(() => {
    framedRef.current = false;
  }, [uri]);

  const ensureFrame = useCallback(
    async (status: AVPlaybackStatus) => {
      if (shouldPlay || !status.isLoaded || framedRef.current) return;
      framedRef.current = true;
      try {
        await videoRef.current?.setPositionAsync(frameMs);
        await videoRef.current?.pauseAsync();
      } catch {
        framedRef.current = false;
      }
    },
    [frameMs, shouldPlay]
  );

  return (
    <View style={[styles.wrap, style]} pointerEvents={pointerEvents}>
      <Video
        key={uri}
        ref={videoRef}
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        resizeMode={resizeMode}
        shouldPlay={shouldPlay}
        isLooping={isLooping}
        useNativeControls={useNativeControls}
        isMuted={!useNativeControls && !shouldPlay}
        onLoad={ensureFrame}
        onPlaybackStatusUpdate={(status) => {
          if (!shouldPlay) void ensureFrame(status);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#0f172a'
  }
});
