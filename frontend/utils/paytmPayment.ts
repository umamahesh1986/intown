
import { INTOWN_API_BASE, IS_PRODUCTION_API } from './api';

const PAYTM_BACKEND_BASE_URL = INTOWN_API_BASE.replace(/\/IN\/?$/, '');

const STAGING_MID = 'htVxwo06435735153732';
const MERCHANT_NAME = 'INTOWN';

const PAYTM_MID = IS_PRODUCTION_API
  ? (process.env.EXPO_PUBLIC_PAYTM_MID || '').trim()
  : STAGING_MID;

export interface PaytmInitiateResponse {
  head?: Record<string, unknown>;
  body?: {
    resultInfo?: {
      resultStatus?: string;
      resultCode?: string;
      resultMsg?: string;
    };
    txnToken?: string;
    authenticated?: boolean;
    [key: string]: unknown;
  };
}

export interface PaytmCheckoutResult {
  STATUS?: string;
  ORDERID?: string;
  RESPMSG?: string;
  [key: string]: unknown;
}

declare global {
  interface Window {
    Paytm?: {
      CheckoutJS?: {
        init: (config: any) => Promise<void>;
        invoke: () => void;
        onLoad?: (callback: () => void) => void;
      };
    };
  }
}

export const getPaytmMid = (responseMid?: string | null): string =>
  IS_PRODUCTION_API ? responseMid?.trim() || PAYTM_MID : STAGING_MID;

export const getPaytmCheckoutHost = (isStaging = !IS_PRODUCTION_API): string =>
  isStaging ? 'https://securestage.paytmpayments.com' : 'https://secure.paytmpayments.com';

export const isPaytmStaging = (): boolean => !IS_PRODUCTION_API;

export const getPaytmCallbackUrl = (orderId: string): string =>
  `${getPaytmCheckoutHost()}/theia/paytmCallback?ORDER_ID=${encodeURIComponent(orderId)}`;

export const createPaytmOrderId = (merchantId: number): string =>
  `INTOWN_${merchantId}_${Date.now()}`;

export const initiatePaytmPayment = async (
  orderId: string,
  customerId: string | number,
  amount: number,
): Promise<{ txnToken: string; mid: string }> => {
  if (!orderId || !customerId || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Invalid Paytm payment details.');
  }

  const url = new URL(
    `${PAYTM_BACKEND_BASE_URL}/api/paytm/payment/initiate`,
  );

  url.searchParams.set('orderId', orderId);
  url.searchParams.set('customerId', String(customerId));
  url.searchParams.set('amount', amount.toFixed(2));

  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const data = (await response.json()) as PaytmInitiateResponse;

  if (!response.ok) {
    throw new Error(
      data?.body?.resultInfo?.resultMsg ||
        `Paytm initiation failed (${response.status}).`,
    );
  }

  const resultInfo = data?.body?.resultInfo;
  const txnToken = data?.body?.txnToken;

  if (resultInfo?.resultStatus !== 'S' || !txnToken) {
    throw new Error(
      resultInfo?.resultMsg || 'Unable to get Paytm transaction token.',
    );
  }

  const mid = getPaytmMid();

  if (!mid) {
    throw new Error(
      'Paytm MID is not configured. Set EXPO_PUBLIC_PAYTM_MID.',
    );
  }

  console.log('PAYTM TOKEN STATUS:', 'RECEIVED');
  console.log('PAYTM ORDER ID:', orderId);

  return { txnToken, mid };
};

export async function resolvePaytmToken(
  paytm: { orderId: string; amount: number; txnToken: string },
  customerId: string | number,
  expiredToken?: string,
) {
  if (!expiredToken && !paytm.txnToken.startsWith('sandbox-')) {
    return paytm.txnToken;
  }

  if (IS_PRODUCTION_API) {
    if (
      paytm.txnToken.startsWith('sandbox-') ||
      paytm.txnToken === expiredToken
    ) {
      throw new Error(
        'The wallet server must issue a new Paytm transaction token.',
      );
    }

    return paytm.txnToken;
  }

  const { txnToken } = await initiatePaytmPayment(
    paytm.orderId,
    customerId,
    paytm.amount,
  );

  if (
    txnToken.startsWith('sandbox-') ||
    txnToken === expiredToken
  ) {
    throw new Error(
      'The staging server must return a fresh Paytm transaction token.',
    );
  }

  return txnToken;
}

export class PaytmSessionExpired extends Error {
  constructor() {
    super('Paytm session expired. Tap Continue to Payment to retry.');
    this.name = 'PaytmSessionExpired';
  }
}

const getCheckoutScriptUrl = (mid: string, isStaging: boolean) =>
  `${getPaytmCheckoutHost(isStaging)}/merchantpgpui/checkoutjs/merchants/${mid}.js`;

const loadPaytmCheckoutScript = (mid: string, isStaging: boolean): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(
        new Error('Paytm Checkout is not available in this environment.'),
      );
      return;
    }

    if (window.Paytm?.CheckoutJS) {
      resolve();
      return;
    }

    const existing = document.querySelector(
      `script[data-paytm-checkout="${mid}"]`,
    ) as HTMLScriptElement | null;

    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Unable to load Paytm CheckoutJS.')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = getCheckoutScriptUrl(mid, isStaging);
    script.async = true;
    script.dataset.paytmCheckout = mid;

    script.onload = () => resolve();

    script.onerror = () => {
      script.remove();
      reject(new Error('Unable to load Paytm CheckoutJS.'));
    };

    document.body.appendChild(script);
  });
};

async function waitForPaytmCheckout() {
  const ready = () => {
    const sdk = window.Paytm?.CheckoutJS;

    return typeof sdk?.init === 'function' &&
      typeof sdk.invoke === 'function'
      ? sdk
      : undefined;
  };

  const loaded = ready();

  if (loaded) return loaded;

  return new Promise<NonNullable<ReturnType<typeof ready>>>(
    (resolve, reject) => {
      const check = () => {
        const sdk = ready();

        if (!sdk) return;

        clearInterval(poll);
        clearTimeout(timeout);
        resolve(sdk);
      };

      const poll = setInterval(check, 100);

      const timeout = setTimeout(() => {
        clearInterval(poll);
        reject(
          new Error(
            'Paytm checkout did not finish loading. Please retry.',
          ),
        );
      }, 15000);

      window.Paytm?.CheckoutJS?.onLoad?.(check);
    },
  );
}

export const invokePaytmJsCheckout = async (
  mid: string,
  orderId: string,
  txnToken: string,
  amount: number,
  isStaging = isPaytmStaging(),
): Promise<PaytmCheckoutResult> => {
  await loadPaytmCheckoutScript(mid, isStaging);

  const checkout = await waitForPaytmCheckout();

  return new Promise<PaytmCheckoutResult>((resolve, reject) => {
    let completed = false;

    const finishSuccess = (data: PaytmCheckoutResult) => {
      if (completed) return;

      completed = true;

      console.log('PAYTM TRANSACTION STATUS:', data);

      resolve(data || {});
    };

    const finishError = (message: string | Error) => {
      if (completed) return;

      completed = true;

      reject(
        typeof message === 'string' ? new Error(message) : message,
      );
    };

    const config = {
      root: '',
      flow: 'DEFAULT',
      data: {
        orderId,
        token: txnToken,
        tokenType: 'TXN_TOKEN',
        amount: amount.toFixed(2),
      },
      merchant: {
        mid,
        name: MERCHANT_NAME,
        redirect: false,
      },
      handler: {
        transactionStatus: (data: PaytmCheckoutResult) => {
          finishSuccess(data || {});
        },

        notifyMerchant: (eventName: string, data: any) => {
          console.log('PAYTM EVENT:', eventName, data);

          if (eventName === 'APP_CLOSED') {
            finishError('Paytm payment window was closed.');
          }

          if (eventName === 'SESSION_EXPIRED') {
            finishError(new PaytmSessionExpired());
          }
        },
      },
    };

    checkout
      .init(config)
      .then(() => checkout.invoke())
      .catch((error: any) => {
        finishError(
          error?.message || 'Unable to initialize Paytm Checkout.',
        );
      });
  });
};

export const createPaytmJsCheckoutScript = (
  mid: string,
  orderId: string,
  txnToken: string,
  amount: number,
  isStaging = isPaytmStaging(),
): string => {
  const config = JSON.stringify({
    root: '',
    flow: 'DEFAULT',
    data: {
      orderId,
      token: txnToken,
      tokenType: 'TXN_TOKEN',
      amount: amount.toFixed(2),
    },
    merchant: {
      mid,
      name: MERCHANT_NAME,
      redirect: false,
    },
  });

  return `
    (function () {
      function sendMessage(type, data) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(
            JSON.stringify({ type: type, data: data })
          );
        }
      }

      function startPaytm() {
        try {
          if (!window.Paytm || !window.Paytm.CheckoutJS) {
            sendMessage('error', 'Paytm CheckoutJS not available.');
            return;
          }

          var config = ${config};

          config.handler = {
            transactionStatus: function(data) {
              console.log('PAYTM TRANSACTION STATUS:', data);
              sendMessage('transactionStatus', data || {});
            },

            notifyMerchant: function(eventName, data) {
              console.log('PAYTM EVENT:', eventName, data);

              if (eventName === 'APP_CLOSED') {
                sendMessage('error', 'Paytm payment window was closed.');
              }

              if (eventName === 'SESSION_EXPIRED') {
                sendMessage('sessionExpired', null);
              }
            }
          };

          window.Paytm.CheckoutJS.init(config)
            .then(function () {
              window.Paytm.CheckoutJS.invoke();
            })
            .catch(function (error) {
              sendMessage(
                'error',
                error && error.message
                  ? error.message
                  : 'Paytm Checkout initialization failed.'
              );
            });
        } catch (error) {
          sendMessage(
            'error',
            error && error.message
              ? error.message
              : 'Paytm Checkout failed.'
          );
        }
      }

      function waitForCheckout() {
        var finished = false;
        var poll, timeout;

        function check() {
          var sdk = window.Paytm && window.Paytm.CheckoutJS;

          if (
            finished ||
            !sdk ||
            typeof sdk.init !== 'function' ||
            typeof sdk.invoke !== 'function'
          ) return;

          finished = true;
          clearInterval(poll);
          clearTimeout(timeout);
          startPaytm();
        }

        poll = setInterval(check, 100);

        timeout = setTimeout(function () {
          finished = true;
          clearInterval(poll);
          sendMessage(
            'error',
            'Paytm checkout did not finish loading. Please retry.'
          );
        }, 15000);

        check();

        var sdk = window.Paytm && window.Paytm.CheckoutJS;

        if (!finished && sdk && typeof sdk.onLoad === 'function') {
          sdk.onLoad(check);
        }
      }

      if (window.Paytm && window.Paytm.CheckoutJS) {
        waitForCheckout();
      } else {
        var script = document.createElement('script');

        script.src = ${JSON.stringify(getCheckoutScriptUrl(mid, isStaging))};
        script.onload = waitForCheckout;

        script.onerror = function () {
          sendMessage(
            'error',
            'Unable to load Paytm CheckoutJS.'
          );
        };

        document.head.appendChild(script);
      }
    })();

    true;
  `;
};
