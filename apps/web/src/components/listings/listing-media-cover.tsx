'use client';

import { Play } from 'lucide-react';

import { ListingVideoFrame } from '@/components/listings/listing-video-frame';
import { resolveMediaUrl } from '@/lib/media-url';
import {
  getListingCoverMedia,
  getListingThumbnailMedia,
  getListingVideoMedia,
  isListingVideo,
  type ListingMediaItem
} from '@/lib/listing-media';

/** Transparent brand mark used when an ad has no media. */
export const LISTING_MEDIA_FALLBACK_SRC = '/logo.png';

type ListingMediaCoverProps = {
  items?: ListingMediaItem[];
  alt: string;
  fallbackSrc?: string;
  className?: string;
  imageClassName?: string;
  showVideoBadge?: boolean;
  compact?: boolean;
  /** Prefer eager for above-the-fold LCP covers; default lazy. */
  priority?: boolean;
};

export function ListingMediaCover({
  items,
  alt,
  fallbackSrc = LISTING_MEDIA_FALLBACK_SRC,
  className = '',
  imageClassName = '',
  showVideoBadge = true,
  compact = false,
  priority = false
}: ListingMediaCoverProps) {
  const cover = getListingCoverMedia(items);
  const video = getListingVideoMedia(items);
  const photo = getListingThumbnailMedia(items);
  const hasMedia = Boolean(cover);
  const videoSrc = video ? resolveMediaUrl(video.imageUrl) : '';
  const photoSrc = photo ? resolveMediaUrl(photo.imageUrl) : '';
  const fallbackImageSrc = cover && !isListingVideo(cover) ? resolveMediaUrl(cover.imageUrl) : fallbackSrc;

  if (videoSrc) {
    return (
      <div className={`relative ${className}`}>
        <ListingVideoFrame
          src={videoSrc}
          poster={photoSrc || undefined}
          preload="metadata"
          className={imageClassName}
          ariaLabel={alt}
        />
        {showVideoBadge ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
            <span
              className={`flex items-center justify-center rounded-full bg-black/55 text-white ${
                compact ? 'h-5 w-5' : 'h-12 w-12'
              }`}
            >
              <Play size={compact ? 10 : 22} className="ms-0.5" fill="currentColor" />
            </span>
          </span>
        ) : null}
      </div>
    );
  }

  const src = photoSrc || fallbackImageSrc;

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={`${imageClassName} ${hasMedia ? 'object-cover' : 'object-contain bg-transparent p-8'}`}
    />
  );
}
