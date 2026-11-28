import { getGoogleWebClientId, isExpoGo, isFirebaseConfigured } from './firebase';

let configuredClientId: string | null = null;

type GoogleSigninResponse = {
  type?: string;
  data?: {
    idToken?: string | null;
  } | null;
};

type GoogleSigninModule = {
  GoogleSignin: {
    configure: (config: {
      webClientId: string;
      offlineAccess?: boolean;
      forceCodeForRefreshToken?: boolean;
    }) => void;
    hasPlayServices: (config: { showPlayServicesUpdateDialog: boolean }) => Promise<boolean>;
    signIn: () => Promise<GoogleSigninResponse>;
    getTokens: () => Promise<{ idToken?: string | null; accessToken?: string | null }>;
    signOut: () => Promise<void>;
    revokeAccess: () => Promise<void>;
    hasPreviousSignIn?: () => boolean;
  };
  isSuccessResponse: (response: GoogleSigninResponse) => boolean;
  isErrorWithCode: (error: unknown) => error is { code: string };
  statusCodes: { SIGN_IN_CANCELLED: string };
};

function loadGoogleSignin(): GoogleSigninModule | null {
  if (isExpoGo()) return null;

  try {
    const mod = require('@react-native-google-signin/google-signin') as GoogleSigninModule & {
      default?: GoogleSigninModule;
    };
    // Metro/CJS interop may nest named exports under default.
    if (mod?.GoogleSignin) return mod;
    if (mod?.default?.GoogleSignin) return mod.default;
    return null;
  } catch {
    return null;
  }
}

function ensureGoogleSignInConfigured(googleSignin: GoogleSigninModule) {
  const webClientId = getGoogleWebClientId();
  if (!webClientId) return false;
  if (configuredClientId === webClientId) return true;

  googleSignin.GoogleSignin.configure({
    webClientId,
    offlineAccess: false
  });
  configuredClientId = webClientId;
  return true;
}

function isCancelError(error: unknown, googleSignin?: GoogleSigninModule | null) {
  if (error instanceof Error && error.message === 'GOOGLE_SIGN_IN_CANCELLED') return true;
  if (!googleSignin?.isErrorWithCode(error)) return false;
  return error.code === googleSignin.statusCodes.SIGN_IN_CANCELLED;
}

function isSuccess(response: GoogleSigninResponse, googleSignin: GoogleSigninModule) {
  if (typeof googleSignin.isSuccessResponse === 'function') {
    try {
      return googleSignin.isSuccessResponse(response);
    } catch {
      // fall through
    }
  }
  return response?.type === 'success' && Boolean(response.data);
}

function isCancelledResponse(response: GoogleSigninResponse) {
  return response?.type === 'cancelled' || response?.type === 'noSavedCredentialFound';
}

async function resolveIdToken(googleSignin: GoogleSigninModule, response: GoogleSigninResponse) {
  const fromResponse = response.data?.idToken?.trim();
  if (fromResponse) return fromResponse;

  try {
    const tokens = await googleSignin.GoogleSignin.getTokens();
    return tokens.idToken?.trim() || null;
  } catch {
    return null;
  }
}

export async function signOutGoogleNative() {
  const googleSignin = loadGoogleSignin();
  if (!googleSignin) return;

  ensureGoogleSignInConfigured(googleSignin);
  try {
    await googleSignin.GoogleSignin.revokeAccess();
  } catch {
    // User may not have signed in with Google.
  }
  try {
    await googleSignin.GoogleSignin.signOut();
  } catch {
    // Ignore if no cached Google session exists.
  }
}

export async function signInWithGoogleNative(): Promise<string> {
  if (!isFirebaseConfigured() || !getGoogleWebClientId()) throw new Error('FIREBASE_NOT_CONFIGURED');

  const googleSignin = loadGoogleSignin();
  if (!googleSignin) throw new Error('GOOGLE_NATIVE_UNAVAILABLE');

  if (!ensureGoogleSignInConfigured(googleSignin)) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }

  await googleSignin.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  try {
    const response = await googleSignin.GoogleSignin.signIn();

    if (isCancelledResponse(response)) {
      throw new Error('GOOGLE_SIGN_IN_CANCELLED');
    }

    if (!isSuccess(response, googleSignin)) {
      throw new Error('GOOGLE_SIGN_IN_FAILED');
    }

    let idToken = await resolveIdToken(googleSignin, response);

    // Stale Play sessions sometimes authenticate without returning an idToken.
    // Clear cache and prompt once more before failing.
    if (!idToken) {
      try {
        await googleSignin.GoogleSignin.signOut();
      } catch {
        // ignore
      }
      const retry = await googleSignin.GoogleSignin.signIn();
      if (isCancelledResponse(retry)) throw new Error('GOOGLE_SIGN_IN_CANCELLED');
      if (!isSuccess(retry, googleSignin)) throw new Error('GOOGLE_SIGN_IN_FAILED');
      idToken = await resolveIdToken(googleSignin, retry);
    }

    if (!idToken) throw new Error('GOOGLE_ID_TOKEN_MISSING');
    return idToken;
  } catch (error) {
    if (isCancelError(error, googleSignin)) throw new Error('GOOGLE_SIGN_IN_CANCELLED');
    throw error;
  }
}
