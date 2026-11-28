'use client';

import { getMessaging, getToken, isSupported, onMessage, type MessagePayload, type Messaging } from 'firebase/messaging';

import { getFirebaseApp } from './firebase';
import { getNotificationApiClient, hasNotificationSession } from './notification-session';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

const buildServiceWorkerUrl = () => {
  const params = new URLSearchParams();
  Object.entries(firebaseConfig).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return `/firebase-messaging-sw.js?${params.toString()}`;
};

let tokenRegistered = false;
let foregroundBound = false;
let messagingInstance: Messaging | undefined;
let foregroundRefresh: (() => void) | undefined;

function notificationPayload(payload: MessagePayload) {
  const title = payload.notification?.title || payload.data?.title || 'Oman Sale';
  const body = payload.notification?.body || payload.data?.body || '';
  return { title, body, data: payload.data ?? {} };
}

/** Show an OS/browser notification (used after logout and when the tab is hidden). */
function showBrowserNotification(payload: MessagePayload) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const { title, body, data } = notificationPayload(payload);

  void navigator.serviceWorker?.ready
    .then((ready) => {
      void ready.showNotification(title, {
        body,
        icon: '/icon.png',
        badge: '/icon.png',
        data
      });
    })
    .catch(() => {
      try {
        new Notification(title, { body, icon: '/icon.png', data });
      } catch {
        // Ignore environments that block the Notification constructor.
      }
    });
}

export function getWebNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

async function ensureMessaging(options?: { requestPermission?: boolean }): Promise<Messaging | undefined> {
  if (typeof window === 'undefined') return undefined;
  if (!VAPID_KEY) return undefined;
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return undefined;

  const supported = await isSupported().catch(() => false);
  if (!supported) return undefined;

  const app = getFirebaseApp();
  if (!app) return undefined;

  let permission = Notification.permission;
  if (permission === 'default') {
    if (options?.requestPermission === false) return undefined;
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') return undefined;

  await navigator.serviceWorker.register(buildServiceWorkerUrl());
  messagingInstance = getMessaging(app);

  if (!foregroundBound) {
    foregroundBound = true;
    onMessage(messagingInstance, (payload) => {
      foregroundRefresh?.();

      // After logout the page is still focused, so FCM delivers here instead of
      // the service worker — surface a real browser notification.
      const loggedOut = !hasNotificationSession();
      const tabHidden = typeof document !== 'undefined' && document.visibilityState !== 'visible';
      if (loggedOut || tabHidden) {
        showBrowserNotification(payload);
      }
    });
  }

  return messagingInstance;
}

/**
 * Registers the browser for FCM web push so notifications arrive even when the
 * user is away from the site (and after logout). Safe to call repeatedly.
 */
export async function registerWebPush(
  onForeground?: () => void,
  options?: { requestPermission?: boolean }
): Promise<void> {
  if (typeof window === 'undefined') return;

  if (onForeground) {
    foregroundRefresh = onForeground;
  }

  try {
    const messaging = await ensureMessaging(options);
    if (!messaging || !VAPID_KEY) return;

    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration
    });

    if (!token) return;

    // Keep the FCM token linked to the user while logged in. Do not delete it on
    // logout — that is what allows browser push to keep working after sign-out.
    const client = getNotificationApiClient();
    if (!client) return;

    if (tokenRegistered) return;

    await client.post('/notifications/push-token', { token, platform: 'WEB' });
    tokenRegistered = true;
  } catch (error) {
    console.error('[web-push] registration failed', error);
  }
}

/**
 * Marks the API token sync as stale so the next login re-upserts the FCM token.
 * Does NOT unregister the service worker or delete the device token — logout
 * must still receive browser notifications.
 */
export function resetWebPushRegistration() {
  tokenRegistered = false;
}

/** Keep messaging/SW alive after logout so foreground pushes still show. */
export async function ensureWebPushAfterLogout(): Promise<void> {
  try {
    // Don't prompt for permission on the login page — only continue if already granted.
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    await ensureMessaging();
  } catch (error) {
    console.error('[web-push] ensure after logout failed', error);
  }
}
