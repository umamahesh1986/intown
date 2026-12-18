import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTOWN_API_BASE } from './api';

const SESSION_KEY = 'wallet_session';
type WalletSession = { mobileNumber: string; walletToken: string; customerId: string; expiresAt: string };
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

export async function clearWalletSession() { await AsyncStorage.removeItem(SESSION_KEY); }

export async function authenticateWallet(mobileNumber: string, otpCode: string) {
  await clearWalletSession();
  const walletMobileNumber = phoneKey(mobileNumber);
  if (walletMobileNumber.length !== 10) throw new Error('A valid mobile number is required for wallet verification.');
  const response = await fetch(`${INTOWN_API_BASE}/wallet/auth/verify-otp`, {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber: walletMobileNumber, otpCode, deviceLabel: 'INtown app' }),
  });
  const data = await response.json();
  if (!response.ok || data.success !== true || !data.walletToken || phoneKey(String(data.mobileNumber || '')) !== walletMobileNumber) throw new Error(data.message || 'OTP verification failed.');
  if (data.customer?.customerId && data.expiresAt) {
    const session: WalletSession = { mobileNumber: walletMobileNumber, walletToken: data.walletToken, customerId: String(data.customer.customerId), expiresAt: data.expiresAt };
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  return data;
}

export async function getWalletSession(phone: string): Promise<WalletSession> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  const session = raw ? JSON.parse(raw) as WalletSession : null;
  if (!session || !phone || phoneKey(session.mobileNumber || '') !== phoneKey(phone) || !session.walletToken || !session.customerId || !Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()) {
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  const response = await fetch(`${INTOWN_API_BASE}/wallet/auth/me`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${session.walletToken}` },
  });
  if (response.status === 401 || response.status === 403) {
    await clearWalletSession();
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  if (!response.ok) throw new Error('Unable to check wallet authentication. Please try again.');
  const data = await response.json();
  if (!data.customer?.customerId) throw new Error('No customer wallet is associated with this account.');
  if (!data.expiresAt || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= Date.now()) {
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  return { ...session, customerId: String(data.customer.customerId), expiresAt: data.expiresAt };
}

export async function getWalletDetails(phone: string) {
  const session = await getWalletSession(phone);
  const response = await fetch(`${INTOWN_API_BASE}/wallet/customers/${encodeURIComponent(session.customerId)}/wallet`, { headers: { Accept: 'application/json', Authorization: `Bearer ${session.walletToken}` } });
  if (response.status === 401 || response.status === 403) {
    await clearWalletSession();
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  if (!response.ok) throw new Error('Unable to load wallet.');
  const wallet = await response.json();
  const balance = wallet.availableBalance == null ? NaN : Number(wallet.availableBalance);
  if (!Number.isFinite(balance)) throw new Error('Wallet balance is unavailable.');
  return { balance, session };
}
