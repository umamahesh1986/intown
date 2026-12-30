import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { INTOWN_API_BASE } from './api';

export const FCM_TOKEN_KEY = 'fcm_token';

type FcmUserIds = {
  customerId?: string | null;
  merchantId?: string | null;
};

type FcmRegistration = {
  userId: number;
  userType: 'IN_CUSTOMER' | 'IN_MERCHANT';
};

// Set EXPO_PUBLIC_FCM_TOKEN_API_PATH when the backend route is available.
// The route is appended to INTOWN_API_BASE (for example, "/notifications/token").
const registrationPath = process.env.EXPO_PUBLIC_FCM_TOKEN_API_PATH?.trim();

const usersForIds = (ids: FcmUserIds): FcmRegistration[] => {
  const users: FcmRegistration[] = [];
  const customerId = Number(ids.customerId);
  const merchantId = Number(ids.merchantId);

  if (Number.isSafeInteger(customerId) && customerId > 0) {
    users.push({ userId: customerId, userType: 'IN_CUSTOMER' });
  }
  if (Number.isSafeInteger(merchantId) && merchantId > 0) {
    users.push({ userId: merchantId, userType: 'IN_MERCHANT' });
  }
  return users;
};

export const sendFcmTokenToBackend = async (token: string, ids: FcmUserIds) => {
  if (!registrationPath) {
    // Keep the token locally until the backend route is configured.
    console.info('[fcm] token generated; backend route is not configured yet');
    return false;
  }

  const users = usersForIds(ids);
  if (!users.length) return false;

  const path = registrationPath.startsWith('/') ? registrationPath : `/${registrationPath}`;
  const url = `${INTOWN_API_BASE}${path}`;
  const platform = Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB';

  const results = await Promise.all(users.map(async (user) => {
    const payload = { ...user, token, platform };
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) console.warn('[fcm] backend token registration failed', response.status);
      return response.ok;
    } catch (error) {
      console.warn('[fcm] backend token registration error', error);
      return false;
    }
  }));

  return results.every(Boolean);
};

export const registerFcmToken = async (ids: FcmUserIds) => {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  if (Constants.executionEnvironment === 'storeClient') {
    console.info('[fcm] native FCM tokens require an installed development or production build; Expo Go only supports the Expo push token');
    return null;
  }

  try {
    // Require lazily so the web bundle never loads the native messaging module.
    const {
      AuthorizationStatus,
      getMessaging,
      getToken,
      registerDeviceForRemoteMessages,
      requestPermission,
    } = require('@react-native-firebase/messaging');
    const client = getMessaging();
    if (Platform.OS === 'ios') {
      const permission = await requestPermission(client);
      const allowed =
        permission === AuthorizationStatus.AUTHORIZED ||
        permission === AuthorizationStatus.PROVISIONAL;
      if (!allowed) return null;
      await registerDeviceForRemoteMessages(client);
    }

  const token = await getToken(client);

console.log('[FCM] TOKEN:', token);

if (!token) return null;
    await AsyncStorage.setItem(FCM_TOKEN_KEY, token);
    console.info('[fcm] device token generated and saved');
    await sendFcmTokenToBackend(token, ids);
    return token;
  } catch (error) {
    console.warn('[fcm] token registration failed', error instanceof Error ? `${error.name}: ${error.message}` : error);
    return null;
  }
};
