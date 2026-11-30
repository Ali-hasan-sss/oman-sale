const MEDIA_REFERENCE_PREFIX = 'media:';

let runtimeMediaBaseUrl: string | null = null;
let runtimeMediaAccess: 'private' | 'public' | 'local' | null = null;
const previewUrlByReference = new Map<string, string>();

export function isMediaReference(value: string): boolean {
  return value.startsWith(MEDIA_REFERENCE_PREFIX);
}

export function setMediaBaseUrl(url: string | null | undefined) {
  runtimeMediaBaseUrl = url?.replace(/\/$/, '') || null;
}

export function setMediaAccess(access: 'private' | 'public' | 'local' | null | undefined) {
  runtimeMediaAccess = access ?? null;
}

export function registerMediaPreviewUrl(reference: string, url: string) {
  if (!reference || !url) return;
  previewUrlByReference.set(reference, url);
}

export function resolveMediaUrl(value: string | null | undefined): string {
  if (!value) return '';

  if (!isMediaReference(value)) {
    return rewriteLegacyMediaUrl(value);
  }

  const cachedPreview = previewUrlByReference.get(value);
  if (cachedPreview) return cachedPreview;

  const key = value.slice(MEDIA_REFERENCE_PREFIX.length);
  const base = runtimeMediaBaseUrl ?? process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.replace(/\/$/, '');

  if (!base) {
    return value;
  }

  return `${base}/${key}`;
}

function rewriteLegacyMediaUrl(value: string): string {
  try {
    const url = new URL(value, typeof window !== 'undefined' ? window.location.origin : undefined);
    const uploadsMatch = url.pathname.match(/^\/uploads\/(.+)$/);
    if (uploadsMatch) {
      const apiBase = typeof window !== 'undefined' ? '/api/v1' : process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '/api/v1';
      return `${apiBase}/media/files/${uploadsMatch[1]}`;
    }

    // If the API now publishes a public/CDN base, rewrite old proxy URLs client-side too.
    const proxyMatch = url.pathname.match(/^\/api\/v1\/media\/files\/(.+)$/);
    if (proxyMatch && runtimeMediaAccess === 'public' && runtimeMediaBaseUrl) {
      return `${runtimeMediaBaseUrl}/${decodeURIComponent(proxyMatch[1])}`;
    }

    return value;
  } catch {
    return value;
  }
}
