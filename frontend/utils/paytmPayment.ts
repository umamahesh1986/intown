
import { INTOWN_API_BASE, IS_PRODUCTION_API } from './api';

const API_ORIGIN = INTOWN_API_BASE.replace(/\/IN\/?$/, '');
const PAYTM_MID = (process.env.EXPO_PUBLIC_PAYTM_MID || '').trim();

export interface PaytmInitiateResponse {
  txnToken: string;
  mid?: string;
}

export interface PaytmVerificationResponse {
  status: string;
  orderId?: string;
  amount?: string | number;
  transactionId?: string;
}

export function getPaytmMid() {
  return PAYTM_MID;
}

export function isPaytmStaging() {
  return !IS_PRODUCTION_API;
}

export function createPaytmOrderId(merchantId: string | number) {
  return `IN${String(merchantId)}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function getPaytmCallbackUrl() {
  return `${API_ORIGIN}/api/paytm/payment/callback`;
}

export async function initiatePaytmPayment(
  orderId: string,
  customerId: string | number,
  amount: number,
): Promise<PaytmInitiateResponse> {
  const params = new URLSearchParams({
    orderId,
    customerId: String(customerId),
    amount: amount.toFixed(2),
  });

  const response = await fetch(
    `${API_ORIGIN}/api/paytm/payment/initiate?${params.toString()}`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.error ||
        `Paytm payment initiation failed (${response.status}).`,
    );
  }

  const resultInfo = data?.body?.resultInfo;
  const txnToken = data?.body?.txnToken;
  const mid = data?.body?.mid || data?.mid;

  if (
    resultInfo?.resultStatus !== 'S' ||
    typeof txnToken !== 'string' ||
    !txnToken
  ) {
    throw new Error(
      resultInfo?.resultMsg ||
        'Paytm did not return a valid transaction token.',
    );
  }

  return { txnToken, ...(typeof mid === 'string' && mid ? { mid } : {}) };
}

/**
 * Ask our backend to query Paytm's Transaction Status API.
 * The merchant key/checksum must stay on the backend; the app must not
 * decide fulfillment from the SDK callback alone.
 */
export async function verifyPaytmPayment(
  orderId: string,
  customerId: string | number,
  amount: number,
): Promise<PaytmVerificationResponse> {
  const response = await fetch(`${API_ORIGIN}/api/paytm/payment/status`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      orderId,
      customerId: String(customerId),
      amount: amount.toFixed(2),
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.error ||
        `Paytm payment verification failed (${response.status}).`,
    );
  }

  const result = data?.body?.resultInfo || data?.resultInfo;
  const status = data?.status || result?.resultStatus;
  const verifiedOrderId = data?.orderId || data?.body?.orderId;
  const verifiedAmount = data?.amount || data?.body?.txnAmount;

  if (status !== 'TXN_SUCCESS' && status !== 'SUCCESS') {
    throw new Error(
      data?.message || result?.resultMsg || 'Paytm payment was not successful.',
    );
  }
  if (verifiedOrderId && verifiedOrderId !== orderId) {
    throw new Error('Paytm returned a different order ID.');
  }
  if (verifiedAmount && Number(verifiedAmount) !== Number(amount.toFixed(2))) {
    throw new Error('Paytm returned a different payment amount.');
  }

  return {
    status,
    orderId: verifiedOrderId,
    amount: verifiedAmount,
    transactionId: data?.transactionId || data?.body?.txnId,
  };
}
