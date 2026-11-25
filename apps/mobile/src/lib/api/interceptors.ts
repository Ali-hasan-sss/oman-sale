import type { InternalAxiosRequestConfig } from 'axios';

import { ApiErrorCodes, getApiErrorCode } from '../../lib/api-errors';
import type { AuthSession } from '../../types';
import { AUTH_PUBLIC_PATHS } from './endpoints';
import { http } from './client';

type AuthTokens = AuthSession['tokens'];

export type ApiInterceptorDeps = {
  getAccessToken: () => string | undefined;
  refreshTokens: () => Promise<AuthTokens>;
  clearSession: (options?: { expired?: boolean }) => Promise<void>;
  markAccountRestricted?: (reason: 'blocked' | 'inactive') => Promise<void>;
};

type RetryConfig = InternalAxiosRequestConfig & {
  _authRetry?: boolean;
};

let refreshPromise: Promise<AuthTokens> | undefined;
let deps: ApiInterceptorDeps | undefined;

const isPublicAuthRequest = (url?: string) => {
  if (!url) return false;
  return AUTH_PUBLIC_PATHS.some((path) => url.includes(path));
};

export function setupApiInterceptors(next: ApiInterceptorDeps) {
  if (deps) return;
  deps = next;

  http.interceptors.request.use((config) => {
    if (config.headers['X-Skip-Auth-Refresh']) {
      delete config.headers['X-Skip-Auth-Refresh'];
      return config;
    }

    const token = deps?.getAccessToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // RN FormData must not ship a Content-Type without boundary (`instanceof` can fail across realms).
    const data = config.data as { append?: unknown } | FormData | undefined;
    const looksLikeFormData =
      (typeof FormData !== 'undefined' && data instanceof FormData) ||
      (data != null && typeof data === 'object' && typeof data.append === 'function');
    if (looksLikeFormData) {
      const headers = config.headers as { delete?: (key: string) => void; set?: (key: string, value: string) => void } &
        Record<string, unknown>;
      if (typeof headers.delete === 'function') {
        headers.delete('Content-Type');
        headers.delete('content-type');
      } else {
        delete headers['Content-Type'];
        delete headers['content-type'];
      }
    }

    return config;
  });

  http.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error.config as RetryConfig | undefined;
      const errorCode = getApiErrorCode(error);

      if (error.response?.status === 403 && deps?.markAccountRestricted) {
        if (errorCode === ApiErrorCodes.ACCOUNT_BLOCKED) {
          await deps.markAccountRestricted('blocked');
        } else if (errorCode === ApiErrorCodes.ACCOUNT_INACTIVE) {
          await deps.markAccountRestricted('inactive');
        }
      }

      if (
        error.response?.status !== 401 ||
        !originalRequest ||
        originalRequest._authRetry ||
        isPublicAuthRequest(originalRequest.url) ||
        !deps
      ) {
        throw error;
      }

      originalRequest._authRetry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = deps.refreshTokens().finally(() => {
            refreshPromise = undefined;
          });
        }
        const tokens = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return http(originalRequest);
      } catch {
        await deps.clearSession({ expired: true });
        throw error;
      }
    }
  );
}
