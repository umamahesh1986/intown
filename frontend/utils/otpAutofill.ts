import { Platform } from 'react-native';

type OtpListener = (code: string) => void;

let otpVerify: any = null;
let listenerStarted = false;
let pendingOtp: string | null = null;
const listeners = new Set<OtpListener>();

if (Platform.OS === 'android') {
  try {
    otpVerify = require('react-native-otp-verify');
  } catch (error) {
    console.warn('[OTP] SMS Retriever is unavailable in this build:', error);
  }
}

const extractOtp = (message: string): string | null => {
  const keywordMatch = message.match(/(?:OTP|code|verification|verify)\D{0,16}(\d{4})(?!\d)/i);
  if (keywordMatch) return keywordMatch[1];
  return message.match(/(?<!\d)(\d{4})(?!\d)/)?.[1] ?? null;
};

/** Start Android SMS Retriever before requesting the OTP so an early SMS is not missed. */
export const startOtpAutofill = async (): Promise<void> => {
  if (Platform.OS !== 'android' || !otpVerify || listenerStarted) return;
  listenerStarted = true;
  try {
    otpVerify.startOtpListener((message: string) => {
      if (!message || message.toLowerCase().includes('timeout')) {
        listenerStarted = false;
        return;
      }
      const code = extractOtp(message);
      if (!code) return;
      pendingOtp = code;
      listeners.forEach((listener) => listener(code));
    });
    const hashes = await otpVerify.getHash();
    const hash = Array.isArray(hashes) ? hashes[0] : hashes;
    if (hash) console.log('[OTP] SMS Retriever app hash:', hash);
  } catch (error) {
    listenerStarted = false;
    console.warn('[OTP] Could not start SMS Retriever:', error);
  }
};

export const subscribeToOtpAutofill = (listener: OtpListener): (() => void) => {
  listeners.add(listener);
  if (pendingOtp) listener(pendingOtp);
  return () => listeners.delete(listener);
};

export const clearPendingOtp = (): void => {
  pendingOtp = null;
};

export const stopOtpAutofill = (): void => {
  if (otpVerify?.removeListener) otpVerify.removeListener();
  listenerStarted = false;
};
