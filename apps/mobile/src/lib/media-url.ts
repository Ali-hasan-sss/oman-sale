import { getApiBaseUrl } from './api';

const MEDIA_REFERENCE_PREFIX = 'media:';

let runtimeMediaBaseUrl: string | null = null;

export function setMobileMediaBaseUrl(url: string | null | undefined) {
  runtimeMediaBaseUrl = url?.replace(/\/$/, '') || null;
}

function defaultMediaBaseUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_MEDIA_BASE_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  return `${getApiBaseUrl().replace(/\/$/, '')}/media/files`;
}

export function resolveDeviceMediaUrl(reference: string | null | undefined) {
  if (!reference) return '';

  const mediaBase = runtimeMediaBaseUrl ?? defaultMediaBaseUrl();

  if (reference.startsWith(MEDIA_REFERENCE_PREFIX)) {
    return `${mediaBase}/${reference.slice(MEDIA_REFERENCE_PREFIX.length)}`;
  }

  if (!/^https?:\/\//i.test(reference)) return reference;

  try {
    const remote = new URL(reference);
    const isLoopback =
      remote.hostname === 'localhost' || remote.hostname === '127.0.0.1' || remote.hostname === '0.0.0.0';
    if (isLoopback) {
      const api = new URL(getApiBaseUrl());
      remote.protocol = api.protocol;
      remote.host = api.host;
      return remote.toString();
    }

    // Rewrite legacy API proxy URLs when a public/CDN media base is configured.
    const proxyMatch = remote.pathname.match(/^\/api\/v1\/media\/files\/(.+)$/);
    if (proxyMatch && runtimeMediaBaseUrl && !runtimeMediaBaseUrl.includes('/media/files')) {
      return `${runtimeMediaBaseUrl}/${decodeURIComponent(proxyMatch[1])}`;
    }

    return reference;
  } catch {
    return reference;
  }
}

export function isVideoMedia(item: { imageUrl: string; mediaType?: string | null }) {
  if (item.mediaType === 'VIDEO') return true;
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(item.imageUrl);
}

export function getListingVideoMedia<T extends { imageUrl: string; mediaType?: string | null }>(
  items?: T[] | null
): T | null {
  if (!items?.length) return null;
  return items.find((item) => isVideoMedia(item)) ?? null;
}

export function getListingThumbnailMedia<T extends { imageUrl: string; mediaType?: string | null }>(
  items?: T[] | null
): T | null {
  if (!items?.length) return null;
  return items.find((item) => !isVideoMedia(item)) ?? null;
}
