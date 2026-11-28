import { create } from 'zustand';

import { setupApiInterceptors } from '../lib/api/interceptors';
import { setupApiLogging } from '../lib/api/logger';
import { signInWithAppleNative } from '../lib/apple-auth';
import { signInWithGoogleNative, signOutGoogleNative } from '../lib/google-auth';
import {
  clearStoredSession,
  loadStoredSession,
  persistSession,
  persistTokens
} from '../lib/session-storage';
import { getApiErrorCode } from '../lib/api-errors';
import {
  completeProfileRequest,
  completeProfileSendPhoneRequest,
  completeProfileVerifyPhoneRequest,
  skipCompleteProfileRequest,
  forgotPasswordRequest,
  getApiErrorMessage,
  googleAuthRequest,
  appleAuthRequest,
  isEmailVerificationRequiredError,
  loginRequest,
  refreshTokensRequest,
  resendVerificationRequest,
  resetPasswordRequest,
  verifyEmailRequest,
  type PhoneVerificationChannel
} from '../services/auth.service';
import { fetchCurrentUser } from '../services/user.service';
import type { AuthSession, Locale, User } from '../types';

type AuthTokens = AuthSession['tokens'];

type AuthSuccess = { ok: true; profileCompleted: boolean };

type AuthState = {
  accessToken?: string;
  refreshToken?: string;
  user?: User;
  isHydrated: boolean;
  isAuthenticating: boolean;
  authError?: string;
  /** Set when refresh fails so UI can open login and restore the previous screen. */
  sessionExpired: boolean;
  hydrate: () => Promise<void>;
  setSession: (session: AuthSession) => Promise<void>;
  setUser: (user: User) => Promise<void>;
  setTokens: (tokens: AuthTokens) => Promise<void>;
  clearSession: (options?: { expired?: boolean }) => Promise<void>;
  acknowledgeSessionExpired: () => void;
  logout: () => Promise<void>;
  login: (email: string, password: string) => Promise<
    | AuthSuccess
    | { ok: false; needsVerification: true; email: string }
    | { ok: false; error: string; errorCode?: string }
  >;
  googleSignIn: () => Promise<AuthSuccess | { ok: false; error: string; errorCode?: string; cancelled?: boolean }>;
  appleSignIn: () => Promise<AuthSuccess | { ok: false; error: string; errorCode?: string; cancelled?: boolean }>;
  verifyEmail: (email: string, code: string) => Promise<AuthSuccess | { ok: false; error: string; errorCode?: string }>;
  resendVerification: (email: string, locale: Locale) => Promise<{ ok: true } | { ok: false; error: string; errorCode?: string }>;
  forgotPassword: (email: string, locale: Locale) => Promise<{ ok: true } | { ok: false; error: string; errorCode?: string }>;
  resetPassword: (
    email: string,
    code: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string; errorCode?: string }>;
  completeProfileSendPhone: (phone: string, locale: Locale, channel?: PhoneVerificationChannel) => Promise<{ ok: true } | { ok: false; error: string; errorCode?: string }>;
  completeProfileVerifyPhone: (phone: string, code: string) => Promise<{ ok: true } | { ok: false; error: string; errorCode?: string }>;
  completeProfile: (payload: { fullName: string; phone: string; password: string }) => Promise<AuthSuccess | { ok: false; error: string; errorCode?: string }>;
  skipCompleteProfile: () => Promise<AuthSuccess | { ok: false; error: string; errorCode?: string }>;
  refreshAccessToken: () => Promise<AuthTokens>;
  markAccountRestricted: (reason: 'blocked' | 'inactive') => Promise<void>;
};

function isProfileComplete(user?: User) {
  return user?.profileCompleted !== false;
}

async function refreshCurrentUser() {
  const { accessToken, refreshToken } = useAuthStore.getState();
  if (!accessToken || !refreshToken) return;

  try {
    const freshUser = await fetchCurrentUser();
    await useAuthStore.getState().setSession({
      user: freshUser,
      tokens: { accessToken, refreshToken }
    });
  } catch {
    // Keep cached session when profile refresh fails.
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: undefined,
  refreshToken: undefined,
  user: undefined,
  isHydrated: false,
  isAuthenticating: false,
  authError: undefined,
  sessionExpired: false,

  hydrate: async () => {
    try {
      const session = await loadStoredSession();
      set({
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        user: session.user,
        isHydrated: true,
        sessionExpired: false
      });

      if (session.accessToken && session.refreshToken) {
        await refreshCurrentUser();
      }
    } catch {
      set({ isHydrated: true });
    }
  },

  setSession: async (session) => {
    await persistSession(session);
    set({
      accessToken: session.tokens.accessToken,
      refreshToken: session.tokens.refreshToken,
      user: session.user,
      authError: undefined,
      sessionExpired: false
    });
  },

  setUser: async (user) => {
    const { accessToken, refreshToken } = get();
    if (!accessToken || !refreshToken) return;
    await persistSession({ user, tokens: { accessToken, refreshToken } });
    set({ user });
  },

  setTokens: async (tokens) => {
    await persistTokens(tokens);
    set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, sessionExpired: false });
  },

  clearSession: async (options) => {
    await clearStoredSession();
    set({
      accessToken: undefined,
      refreshToken: undefined,
      user: undefined,
      authError: undefined,
      sessionExpired: Boolean(options?.expired)
    });
  },

  acknowledgeSessionExpired: () => {
    set({ sessionExpired: false });
  },

  logout: async () => {
    await signOutGoogleNative().catch(() => undefined);
    await get().clearSession({ expired: false });
  },

  login: async (email, password) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const session = await loginRequest(email, password);
      await get().setSession(session);
      try {
        await refreshCurrentUser();
      } catch {
        // Keep the login session even if a follow-up profile fetch fails.
      }
      return { ok: true, profileCompleted: isProfileComplete(get().user) };
    } catch (error) {
      if (isEmailVerificationRequiredError(error)) {
        return { ok: false, needsVerification: true, email };
      }
      const message = getApiErrorMessage(error, 'login');
      const errorCode = getApiErrorCode(error);
      set({ authError: message });
      return { ok: false, error: message, errorCode };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  googleSignIn: async () => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const idToken = await signInWithGoogleNative();
      const session = await googleAuthRequest(idToken);
      await get().setSession(session);
      await refreshCurrentUser();
      return { ok: true, profileCompleted: isProfileComplete(get().user) };
    } catch (error) {
      if (error instanceof Error && error.message === 'GOOGLE_SIGN_IN_CANCELLED') {
        return { ok: false, error: 'cancelled', cancelled: true };
      }
      if (error instanceof Error && error.message === 'FIREBASE_NOT_CONFIGURED') {
        return { ok: false, error: 'FIREBASE_NOT_CONFIGURED', errorCode: 'FIREBASE_NOT_CONFIGURED' };
      }
      if (error instanceof Error && error.message === 'GOOGLE_NATIVE_UNAVAILABLE') {
        return { ok: false, error: 'GOOGLE_NATIVE_UNAVAILABLE', errorCode: 'GOOGLE_NATIVE_UNAVAILABLE' };
      }
      if (error instanceof Error && error.message === 'GOOGLE_ID_TOKEN_MISSING') {
        return { ok: false, error: 'GOOGLE_ID_TOKEN_MISSING', errorCode: 'GOOGLE_ID_TOKEN_MISSING' };
      }
      if (error instanceof Error && error.message === 'GOOGLE_SIGN_IN_FAILED') {
        return { ok: false, error: 'GOOGLE_SIGN_IN_FAILED', errorCode: 'GOOGLE_SIGN_IN_FAILED' };
      }
      const message = getApiErrorMessage(error, 'google');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  appleSignIn: async () => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const { identityToken, fullName, email } = await signInWithAppleNative();
      const session = await appleAuthRequest(identityToken, fullName, email);
      await get().setSession(session);
      try {
        await refreshCurrentUser();
      } catch {
        // Keep the Apple session even if a follow-up profile fetch fails.
      }
      return { ok: true, profileCompleted: isProfileComplete(get().user) };
    } catch (error) {
      if (error instanceof Error && error.message === 'APPLE_SIGN_IN_CANCELLED') {
        return { ok: false, error: 'cancelled', cancelled: true };
      }
      if (error instanceof Error && error.message === 'APPLE_NATIVE_UNAVAILABLE') {
        return { ok: false, error: 'APPLE_NATIVE_UNAVAILABLE', errorCode: 'APPLE_NATIVE_UNAVAILABLE' };
      }
      const message = getApiErrorMessage(error, 'apple');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  verifyEmail: async (email, code) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const session = await verifyEmailRequest(email, code);
      await get().setSession(session);
      await refreshCurrentUser();
      return { ok: true, profileCompleted: isProfileComplete(get().user) };
    } catch (error) {
      const message = getApiErrorMessage(error, 'verify');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  resendVerification: async (email, locale) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      await resendVerificationRequest(email, locale);
      return { ok: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'resend');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  forgotPassword: async (email, locale) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      await forgotPasswordRequest(email, locale);
      return { ok: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'reset');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  resetPassword: async (email, code, password) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      await resetPasswordRequest(email, code, password);
      return { ok: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'reset');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  completeProfileSendPhone: async (phone, locale, channel = 'whatsapp') => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      await completeProfileSendPhoneRequest({ phone, locale, channel });
      return { ok: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'completeProfile');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  completeProfileVerifyPhone: async (phone, code) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      await completeProfileVerifyPhoneRequest(phone, code);
      return { ok: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'verify');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  completeProfile: async (payload) => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const user = await completeProfileRequest(payload);
      await get().setUser(user);
      return { ok: true, profileCompleted: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'completeProfile');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  skipCompleteProfile: async () => {
    set({ isAuthenticating: true, authError: undefined });
    try {
      const user = await skipCompleteProfileRequest();
      await get().setUser(user);
      return { ok: true, profileCompleted: true };
    } catch (error) {
      const message = getApiErrorMessage(error, 'completeProfile');
      set({ authError: message });
      return { ok: false, error: message, errorCode: getApiErrorCode(error) };
    } finally {
      set({ isAuthenticating: false });
    }
  },

  refreshAccessToken: async () => {
    const refreshToken = get().refreshToken ?? (await loadStoredSession()).refreshToken;
    if (!refreshToken) throw new Error('Missing refresh token');
    const tokens = await refreshTokensRequest(refreshToken);
    await get().setTokens(tokens);
    return tokens;
  },

  markAccountRestricted: async (reason) => {
    const { user, accessToken, refreshToken } = get();
    if (!user || !accessToken || !refreshToken) return;

    const updated: User = {
      ...user,
      ...(reason === 'blocked'
        ? { isBlocked: true, isActive: false }
        : { isActive: false })
    };

    await persistSession({
      user: updated,
      tokens: { accessToken, refreshToken }
    });
    set({ user: updated });
  }
}));

/** Wire HTTP interceptors to auth store (call once at app bootstrap). */
export function bindAuthStoreToApi() {
  setupApiInterceptors({
    getAccessToken: () => useAuthStore.getState().accessToken,
    refreshTokens: () => useAuthStore.getState().refreshAccessToken(),
    clearSession: (options) => useAuthStore.getState().clearSession(options),
    markAccountRestricted: (reason) => useAuthStore.getState().markAccountRestricted(reason)
  });
  setupApiLogging();
}
