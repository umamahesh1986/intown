import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNotificationStore } from '../store/notificationStore';
import {
  isNativePush,
  isPushRegistered,
  registerForPushNotifications,
  notificationFromPushData,
  PushData,
} from '../utils/pushNotifications';
import { playNotificationFeedback } from '../utils/notificationFeedback';
import { FCM_TOKEN_KEY, registerFcmToken, sendFcmTokenToBackend } from '../utils/fcmRegistration';

const AUTH_FREE_PATHS = ['/', '/index', '/login', '/otp', '/promo-carousel', '/location'];

// Registers the device for Expo push, mirrors incoming pushes into the bell, and deep-links on tap.
export default function PushNotificationBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const registeredForRef = useRef<string>('');

  // (Re)register whenever the logged-in ids change — e.g. right after OTP login.
  useEffect(() => {
    if (!isNativePush || AUTH_FREE_PATHS.includes(pathname)) return;
    (async () => {
      const [merchantId, customerId] = await Promise.all([
        AsyncStorage.getItem('merchant_id'),
        AsyncStorage.getItem('customer_id'),
      ]);
      const key = `${merchantId ?? ''}|${customerId ?? ''}`;
      if (key === '|' || key === registeredForRef.current) return;
      const ids = { merchantId, customerId };
      const token = await registerForPushNotifications(ids);
      await registerFcmToken(ids);
      if (token && await isPushRegistered()) registeredForRef.current = key;
    })();
  }, [pathname]);

  // Keep the backend registration in sync if FCM rotates the token.
  useEffect(() => {
    if (!isNativePush || Constants.executionEnvironment === 'storeClient') return;
    const { getMessaging, onTokenRefresh } = require('@react-native-firebase/messaging');
    return onTokenRefresh(getMessaging(), async (token: string) => {
      await AsyncStorage.setItem(FCM_TOKEN_KEY, token);
      const [merchantId, customerId] = await Promise.all([
        AsyncStorage.getItem('merchant_id'),
        AsyncStorage.getItem('customer_id'),
      ]);
      await sendFcmTokenToBackend(token, { merchantId, customerId });
    });
  }, []);

  useEffect(() => {
    if (!isNativePush) return;
    let alive = true;

    const openFromData = (data: PushData) => {
      const item = notificationFromPushData(data);
      if (!item) return;
      useNotificationStore.getState().add(item);
      useNotificationStore.getState().markReadByPickup(item.pickup_id);
      router.push({ pathname: item.targetRoute, params: { tab: item.targetTab, date: item.bookingDate, highlightId: item.pickup_id } });
    };

    // Push arrived while the app is in the foreground → add to bell (system banner shown by handler)
    const received = Notifications.addNotificationReceivedListener((n) => {
      const content = n.request.content;
      const item = notificationFromPushData(content.data as PushData, content.title ?? undefined, content.body ?? undefined);
      if (item && useNotificationStore.getState().add(item)) playNotificationFeedback();
    });

    // User tapped a notification (foreground / background)
    const response = Notifications.addNotificationResponseReceivedListener((r) => {
      if (alive) openFromData(r.notification.request.content.data as PushData);
    });

    // Cold start from a notification tap
    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        if (!alive || !last) return;
        openFromData(last.notification.request.content.data as PushData);
        return Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => {});

    return () => {
      alive = false;
      received.remove();
      response.remove();
    };
  }, [router]);

  return null;
}
