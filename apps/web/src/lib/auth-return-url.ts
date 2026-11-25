/**
 * Safe post-login redirect helpers.
 * Only same-origin relative paths are accepted (open-redirect hardening).
 */

const AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/complete-profile',
  '/admin/login'
]);

function stripLocale(pathname: string) {
  return pathname.replace(/^\/(ar|en)(?=\/|$)/, '') || '/';
}

export function isSafeAuthReturnPath(path: string | null | undefined): path is string {
  if (!path || typeof path !== 'string') return false;
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('://') || path.includes('\\')) return false;

  const bare = stripLocale(path.split('?')[0] ?? path);
  if (AUTH_PATHS.has(bare) || bare.startsWith('/admin/login')) return false;
  return true;
}

export function buildLoginPathWithReturn(loginPath: string, returnUrl?: string | null) {
  if (!isSafeAuthReturnPath(returnUrl)) return loginPath;
  const separator = loginPath.includes('?') ? '&' : '?';
  return `${loginPath}${separator}returnUrl=${encodeURIComponent(returnUrl)}`;
}

export function getCurrentReturnUrl() {
  if (typeof window === 'undefined') return null;
  return `${window.location.pathname}${window.location.search}`;
}

export function resolvePostLoginPath(
  localizedPath: (path: string) => string,
  returnUrl: string | null | undefined,
  fallback: string = '/'
) {
  if (isSafeAuthReturnPath(returnUrl)) {
    // returnUrl may already include locale prefix from window.location.pathname
    return returnUrl;
  }
  return localizedPath(fallback);
}
