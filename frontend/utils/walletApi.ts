import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTOWN_API_BASE } from './api';

const SESSION_KEY = 'wallet_session';
type WalletSession = { mobileNumber: string; walletToken: string; customerId: string; expiresAt: string };
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

export async function clearWalletSession() { await AsyncStorage.removeItem(SESSION_KEY); }
export async function authenticateWallet(mobileNumber: string, otpCode: string) {
  await clearWalletSession();
  const nationalNumber = phoneKey(mobileNumber);
  if (nationalNumber.length !== 10) throw new Error('A valid mobile number is required for wallet verification.');
  // The shared OTP sender submits Indian numbers as 91 + the 10 digit number.
  // Keep the same value here so the wallet verifier looks up the OTP under
  // the exact mobileNumber key used when it was sent.
  const walletMobileNumber = `91${nationalNumber}`;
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

async function readWalletSession(phone: string): Promise<WalletSession> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  const session = raw ? JSON.parse(raw) as WalletSession : null;
  if (!session || !phone || phoneKey(session.mobileNumber || '') !== phoneKey(phone) || !session.walletToken || !session.customerId || !Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()) {
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  return session;
}

export interface WalletPaymentPreview {
  merchantId: number;
  billAmount: number;
  walletAmount: number;
  upiAmount: number;
  cashback: number;
  customerTier: string;
}

export async function previewWalletPayment(
  phone: string,
  request: Pick<WalletPaymentPreview, 'merchantId' | 'billAmount' | 'walletAmount'>,
): Promise<WalletPaymentPreview> {
  const session = await readWalletSession(phone);
  const response = await fetch(`${INTOWN_API_BASE}/wallet/payments/preview`, {
    method: 'POST',
    headers: {
      Accept: '*/*',
      Authorization: `Bearer ${session.walletToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (response.status === 401 || response.status === 403) {
    throw Object.assign(new Error('Verify your phone number to access your wallet.'), { code: 'WALLET_AUTH_REQUIRED' });
  }
  if (!response.ok) throw new Error('Unable to preview payment.');
  const data = await response.json();
  if (data?.merchantId !== request.merchantId || data.billAmount !== request.billAmount ||
      data.walletAmount !== request.walletAmount || !Number.isFinite(data.cashback) ||
      data.cashback < 0 || !Number.isFinite(data.upiAmount) || data.upiAmount < 0 ||
      typeof data.customerTier !== 'string') {
    throw new Error('Invalid wallet payment preview.');
  }
  return data;
}

// Serialize allocations so simultaneous checkouts in this app cannot read the same counter.
let keyQueue = Promise.resolve();
export function nextWalletPaymentKey(): Promise<string> {
  const allocation = keyQueue.then(async () => {
    const storageKey = 'wallet_payment_sequence';
    const saved = await AsyncStorage.getItem(storageKey);
    const sequence = saved ? JSON.parse(saved) : { start: Math.floor(Math.random() * 1000000), count: 0 };
    if (sequence.count >= 1000000) throw new Error('Payment key limit reached.');
    const suffix = (sequence.start + sequence.count) % 1000000;
    await AsyncStorage.setItem(storageKey, JSON.stringify({ ...sequence, count: sequence.count + 1 }));
    return 'in_idm_' + String(suffix).padStart(6, '0');
  });
  keyQueue = allocation.then(() => undefined, () => undefined);
  return allocation;
}

export function walletPaymentRequest(preview: WalletPaymentPreview) {
  return {
    merchantId: preview.merchantId,
    billAmount: preview.billAmount,
    walletAmount: preview.walletAmount,
    expectedUpiAmount: preview.upiAmount,
    expectedCashback: preview.cashback,
  };
}

export interface WalletPaymentStatus {
  paymentRef: string;
  status: 'PAID' | 'PENDING_PAYTM' | 'FAILED' | 'EXPIRED';
  billAmount: number;
  walletAmount: number;
  upiAmount: number;
  cashback: number;
  upiReference?: string | null;
  failureReason?: string | null;
}

interface PendingWalletPayment extends WalletPaymentStatus {
  paymentRef: string;
  status: 'PENDING_PAYTM';
  billAmount: number;
  walletAmount: number;
  upiAmount: number;
  cashback: number;
  paytm: { mid: string | null; orderId: string; txnToken: string; amount: number };
}

export async function createWalletPayment(
  phone: string,
  request: ReturnType<typeof walletPaymentRequest>,
  key: string,
): Promise<PendingWalletPayment | WalletPaymentStatus> {
  const session = await readWalletSession(phone);
  const response = await fetch(`${INTOWN_API_BASE}/wallet/payments`, {
    method: 'POST',
    headers: {
      Accept: '*/*',
      Authorization: `Bearer ${session.walletToken}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify(request),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to create wallet payment.');
  if (data?.status === 'PAID' && data.paymentRef && data.upiAmount === 0 && data.billAmount === request.billAmount && data.walletAmount === request.walletAmount && data.cashback === request.expectedCashback && request.expectedUpiAmount === 0) return data;
  const paytm = data?.paytm;
  if (data?.status !== 'PENDING_PAYTM' || !data.paymentRef ||
      !paytm?.orderId || !paytm.txnToken || !(paytm.amount > 0) ||
      paytm.amount !== data.upiAmount || data.upiAmount !== request.expectedUpiAmount ||
      data.billAmount !== request.billAmount || data.walletAmount !== request.walletAmount ||
      data.cashback !== request.expectedCashback) {
    throw new Error('Paytm checkout unavailable. Check payment status before retrying.');
  }
  return data;
}

const pendingKey = (phone: string) => 'wallet_pending_payment_' + phoneKey(phone);
export async function savePendingWalletPayment(phone: string, paymentRef: string) { await AsyncStorage.setItem(pendingKey(phone), paymentRef); }
export async function readPendingWalletPayment(phone: string) { return AsyncStorage.getItem(pendingKey(phone)); }
export async function clearPendingWalletPayment(phone: string) { await AsyncStorage.removeItem(pendingKey(phone)); }

async function walletPaymentStatusRequest(phone: string, paymentRef: string, action?: 'confirm' | 'cancel'): Promise<WalletPaymentStatus> {
  const session = await readWalletSession(phone);
  const response = await fetch(`${INTOWN_API_BASE}/wallet/payments/${encodeURIComponent(paymentRef)}${action ? '/' + action : ''}`, {
    method: action ? 'POST' : 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${session.walletToken}` },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to check payment status.');
  if (data?.paymentRef !== paymentRef || !['PAID', 'PENDING_PAYTM', 'FAILED', 'EXPIRED'].includes(data?.status)) throw new Error('Invalid payment status response.');
  if (data.status === 'PAID' && (!Number.isFinite(data.billAmount) || !Number.isFinite(data.cashback))) throw new Error('Incomplete payment confirmation.');
  return data;
}
export const confirmWalletPayment = (phone: string, paymentRef: string) => walletPaymentStatusRequest(phone, paymentRef, 'confirm');
export const cancelWalletPayment = (phone: string, paymentRef: string) => walletPaymentStatusRequest(phone, paymentRef, 'cancel');
export const getWalletPayment = (phone: string, paymentRef: string) => walletPaymentStatusRequest(phone, paymentRef);

export async function getWalletSession(phone: string): Promise<WalletSession> {
  const session = await readWalletSession(phone);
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
  return { balance, session, wallet };
}
