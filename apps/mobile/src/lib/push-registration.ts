import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { registerPushToken } from '../services/notifications.service';

const PROMPT_KEY = 'oman_sale_push_permission_prompted';

export async function hasPromptedPushPermission() {
  try {
    return (await AsyncStorage.getItem(PROMPT_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markPushPermissionPrompted() {
  try {
    await AsyncStorage.setItem(PROMPT_KEY, '1');
  } catch {
    // ignore storage failures
  }
}

export async function getMobilePushPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined' | 'unavailable'> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return 'unavailable';

  try {
    const Device = await import('expo-device');
    const Notifications = await import('expo-notifications');
    if (!Device.isDevice) return 'unavailable';
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'unavailable';
  }
}

export async function registerMobilePushToken(options?: { requestPermission?: boolean }) {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return false;

  try {
    const Device = await import('expo-device');
    const Notifications = await import('expo-notifications');

    if (!Device.isDevice) return false;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted' && options?.requestPermission !== false) {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return false;

    const tokenResult = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenResult.data === 'string' ? tokenResult.data : tokenResult.data?.token;
    if (!token) return false;

    await registerPushToken(token, Platform.OS === 'ios' ? 'IOS' : 'ANDROID');
    return true;
  } catch (error) {
    console.warn('[push] registration skipped', error);
    return false;
  }
}
