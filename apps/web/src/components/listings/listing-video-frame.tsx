'use client';

import { useEffect, useRef } from 'react';

import { withVideoFrameHint } from '@/lib/listing-media';

type ListingVideoFrameProps = {
  src: string;
  className?: string;
  ariaLabel?: string;
  /** When true, keep native controls (detail/hero). Thumbnails stay muted and non-interactive. */
  controls?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  poster?: string;
};

/**
 * Renders a listing video framed on an early timestamp so cards/thumbs are not a black box.
 */
export function ListingVideoFrame({
  src,
  className = '',
  ariaLabel,
  controls = false,
  preload = 'metadata',
  poster
}: ListingVideoFrameProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const framedSrc = withVideoFrameHint(src);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || controls) return;

    const showFrame = () => {
      try {
        if (video.readyState >= 1 && video.currentTime < 0.05) {
          video.currentTime = 0.1;
        }
      } catch {
        // Some CDNs reject programmatic seeks; #t= fragment still helps most browsers.
      }
    };

    video.addEventListener('loadedmetadata', showFrame);
    video.addEventListener('loadeddata', showFrame);
    return () => {
      video.removeEventListener('loadedmetadata', showFrame);
      video.removeEventListener('loadeddata', showFrame);
    };
  }, [framedSrc, controls]);

  return (
    <video
      ref={videoRef}
      src={framedSrc}
      poster={poster}
      muted={!controls}
      playsInline
      controls={controls}
      preload={preload}
      className={className}
      aria-label={ariaLabel}
    />
  );
}
