
import { INTOWN_API_BASE, IS_PRODUCTION_API } from './api';

const PAYTM_BACKEND_BASE_URL = INTOWN_API_BASE.replace(/\/IN\/?$/, '');

// Configure the real merchant ID through EXPO_PUBLIC_PAYTM_MID.
const PAYTM_MID = (process.env.EXPO_PUBLIC_PAYTM_MID || '').trim();

export interface PaytmInitiateResponse {
  txnToken: string;
  mid?: string;
}

export interface PaytmJsCheckoutResult {
  STATUS?: string;
  ORDERID?: string;
  TXNAMOUNT?: string | number;
  RESPMSG?: string;
  [key: string]: unknown;
}

declare global {
  interface Window {
    Paytm?: {
      CheckoutJS?: {
        onLoad: (callback: () => void) => void;
        init: (config: Record<string, unknown>) => Promise<void>;
        invoke: () => void;
      };
    };
  }
}

export function getPaytmMid(): string {
  return PAYTM_MID;
}

export function isPaytmStaging(): boolean {
  return !IS_PRODUCTION_API;
}

export function getPaytmCheckoutHost(): string {
  return isPaytmStaging()
    ? 'https://securestage.paytmpayments.com'
    : 'https://secure.paytmpayments.com';
}

export function createPaytmOrderId(
  merchantId: string | number,
): string {
  return `IN${String(merchantId)}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function getPaytmCallbackUrl(): string {
  return `${PAYTM_BACKEND_BASE_URL}/api/paytm/payment/callback`;
}

export function createPaytmJsCheckoutScript(
  mid: string,
  orderId: string,
  txnToken: string,
  amount: number,
): string {
  const scriptUrl = `${getPaytmCheckoutHost()}/merchantpgpui/checkoutjs/merchants/${encodeURIComponent(mid)}.js`;
  const json = (value: string) => JSON.stringify(value);

  return `(function() {
    function post(type, data) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data }));
    }
    function onScriptLoad() {
      if (!window.Paytm || !window.Paytm.CheckoutJS) {
        post('error', 'Paytm CheckoutJS failed to initialize.');
        return;
      }
      window.Paytm.CheckoutJS.onLoad(function() {
        window.Paytm.CheckoutJS.init({
          root: '',
          flow: 'DEFAULT',
          data: {
            orderId: ${json(orderId)},
            token: ${json(txnToken)},
            tokenType: 'TXN_TOKEN',
            amount: ${json(amount.toFixed(2))}
          },
          handler: {
            notifyMerchant: function(eventName, data) {
              post('notifyMerchant', { eventName: eventName, data: data });
            },
            transactionStatus: function(data) {
              post('transactionStatus', data);
            }
          },
          merchant: { redirect: false }
        }).then(function() {
          window.Paytm.CheckoutJS.invoke();
        }).catch(function(error) {
          post('error', error && error.message ? error.message : 'Unable to open Paytm Checkout.');
        });
      });
    }
    var script = document.createElement('script');
    script.src = ${json(scriptUrl)};
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = onScriptLoad;
    script.onerror = function() { post('error', 'Unable to load Paytm CheckoutJS.'); };
    document.head.appendChild(script);
  })(); true;`;
}

async function loadPaytmCheckoutScript(mid: string): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Paytm Checkout is available only in a browser.');
  }

  if (window.Paytm?.CheckoutJS) {
    return;
  }

  const host = getPaytmCheckoutHost();
  const scriptId = `paytm-checkout-${mid}`;

  let script = document.getElementById(
    scriptId,
  ) as HTMLScriptElement | null;

  if (script?.dataset.loaded === 'true' && window.Paytm?.CheckoutJS) {
    return;
  }

  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `${host}/merchantpgpui/checkoutjs/merchants/${encodeURIComponent(mid)}.js`;
  }

  await new Promise<void>((resolve, reject) => {
    if (window.Paytm?.CheckoutJS) {
      resolve();
      return;
    }

    script!.addEventListener(
      'load',
      () => {
        script!.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );

    script!.addEventListener(
      'error',
      () => reject(new Error('Unable to load Paytm CheckoutJS.')),
      { once: true },
    );

    if (!script!.isConnected) {
      document.head.appendChild(script!);
    }
  });

  if (!window.Paytm?.CheckoutJS) {
    throw new Error('Paytm CheckoutJS failed to initialize.');
  }
}

export async function invokePaytmJsCheckout(
  mid: string,
  orderId: string,
  txnToken: string,
  amount: number,
): Promise<PaytmJsCheckoutResult> {
  if (!mid || mid === 'YOUR_ACTUAL_PAYTM_MID') {
    throw new Error('Valid Paytm Merchant ID (MID) is required.');
  }

  if (!txnToken) {
    throw new Error('Paytm transaction token is missing.');
  }

  if (!orderId || amount <= 0) {
    throw new Error('Invalid Paytm order details.');
  }

  await loadPaytmCheckoutScript(mid);

  const checkoutJS = window.Paytm?.CheckoutJS;

  if (!checkoutJS) {
    throw new Error('Paytm CheckoutJS is unavailable.');
  }

  return new Promise((resolve, reject) => {
    let completed = false;

    const finishSuccess = (result: PaytmJsCheckoutResult) => {
      if (completed) return;
      completed = true;
      resolve(result);
    };

    const finishError = (error: unknown) => {
      if (completed) return;
      completed = true;

      reject(
        error instanceof Error
          ? error
          : new Error('Unable to open Paytm Checkout.'),
      );
    };

    checkoutJS.onLoad(() => {
      checkoutJS
        .init({
          root: '',
          flow: 'DEFAULT',
          data: {
            orderId,
            token: txnToken,
            tokenType: 'TXN_TOKEN',
            amount: amount.toFixed(2),
          },
          handler: {
            notifyMerchant: (eventName: string, data: unknown) => {
              console.log('[Paytm] notifyMerchant:', eventName, data);
            },
            transactionStatus: (data: PaytmJsCheckoutResult) => {
              console.log('[Paytm] transactionStatus:', data);
              finishSuccess(data);
            },
          },
          merchant: {
            redirect: false,
          },
        })
        .then(() => {
          console.log('[Paytm] Checkout initialized. Opening payment...');
          checkoutJS.invoke();
        })
        .catch(finishError);
    });
  });
}

export async function initiatePaytmPayment(
  orderId: string,
  customerId: string | number,
  amount: number,
): Promise<PaytmInitiateResponse> {
  if (!orderId || !customerId || amount <= 0) {
    throw new Error('Invalid Paytm payment details.');
  }

  const params = new URLSearchParams({
    orderId,
    customerId: String(customerId),
    amount: amount.toFixed(2),
  });

  const response = await fetch(
    `${PAYTM_BACKEND_BASE_URL}/api/paytm/payment/initiate?${params.toString()}`,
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
        `Paytm initiation failed (${response.status}).`,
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

  console.log('[Paytm] TOKEN RECEIVED', {
    orderId,
    customerId,
    amount: amount.toFixed(2),
    tokenReceived: true,
  });

  return {
    txnToken,
    ...(typeof mid === 'string' && mid ? { mid } : {}),
  };
}
