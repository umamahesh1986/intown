
import { INTOWN_API_BASE, IS_PRODUCTION_API } from './api';

const PAYTM_BACKEND_BASE_URL = INTOWN_API_BASE.replace(/\/IN\/?$/, '');

const STAGING_MID = 'htVxwo06435735153732';

const PAYTM_MID = (
  process.env.EXPO_PUBLIC_PAYTM_MID ||
  (!IS_PRODUCTION_API ? STAGING_MID : '')
).trim();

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

export const getPaytmMid = (): string => PAYTM_MID;

export const getPaytmCheckoutHost = (): string =>
  IS_PRODUCTION_API
    ? 'https://secure.paytmpayments.com'
    : 'https://securestage.paytmpayments.com';

export const isPaytmStaging = (): boolean => !IS_PRODUCTION_API;

export const getPaytmCallbackUrl = (orderId: string): string =>
  `${getPaytmCheckoutHost()}/theia/paytmCallback?ORDER_ID=${encodeURIComponent(orderId)}`;

export const createPaytmOrderId = (merchantId: number): string => {
  return `INTOWN_${merchantId}_${Date.now()}`;
};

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

  if (!PAYTM_MID) {
    throw new Error(
      'Paytm MID is not configured. Set EXPO_PUBLIC_PAYTM_MID.',
    );
  }

  console.log('PAYTM TOKEN STATUS:', 'RECEIVED');
  console.log('PAYTM ORDER ID:', orderId);

  return {
    txnToken,
    mid: PAYTM_MID,
  };
};

const getCheckoutScriptUrl = (mid: string) =>
  `${getPaytmCheckoutHost()}/merchantpgpui/checkoutjs/merchants/${mid}.js`;

const loadPaytmCheckoutScript = (mid: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Paytm Checkout is not available in this environment.'));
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
    script.src = getCheckoutScriptUrl(mid);
    script.async = true;
    script.dataset.paytmCheckout = mid;

    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Unable to load Paytm CheckoutJS.'));

    document.body.appendChild(script);
  });
};

export const invokePaytmJsCheckout = async (
  mid: string,
  orderId: string,
  txnToken: string,
  amount: number,
): Promise<PaytmCheckoutResult> => {
  await loadPaytmCheckoutScript(mid);

  const checkout = window.Paytm?.CheckoutJS;

  if (!checkout) {
    throw new Error('Paytm CheckoutJS could not be initialized.');
  }

  return new Promise<PaytmCheckoutResult>((resolve, reject) => {
    let completed = false;

    const finishSuccess = (data: PaytmCheckoutResult) => {
      if (completed) return;
      completed = true;
      console.log('PAYTM TRANSACTION STATUS:', data);
      resolve(data || {});
    };

    const finishError = (message: string) => {
      if (completed) return;
      completed = true;
      reject(new Error(message));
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
        redirect: false,
      },
      handler: {
        transactionStatus: function (data: PaytmCheckoutResult) {
          finishSuccess(data || {});
        },

        notifyMerchant: function (eventName: string, data: any) {
          console.log('PAYTM EVENT:', eventName, data);

          if (eventName === 'APP_CLOSED') {
            finishError('Paytm payment window was closed.');
          }

          if (eventName === 'SESSION_EXPIRED') {
            finishError('Paytm payment session expired. Please try again.');
          }
        },
      },
    };

    checkout
      .init(config)
      .then(() => {
        checkout.invoke();
      })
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
      redirect: false,
    },
  });

  return [
    '(function () {',
    '  function sendMessage(type, data) {',
    '    if (window.ReactNativeWebView) {',
    '      window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data }));',
    '    }',
    '  }',
    '  function startPaytm() {',
    '    try {',
    "      if (!window.Paytm || !window.Paytm.CheckoutJS) { sendMessage('error', 'Paytm CheckoutJS not available.'); return; }",
    '      var config = ' + config + ';',
    '      config.merchant = { mid: ' + JSON.stringify(mid) + ', redirect: false };',
    '      config.handler = {',
    '        transactionStatus: function(data) {',
    "          console.log('PAYTM TRANSACTION STATUS:', data);",
    "          sendMessage('transactionStatus', data || {});",
    '        },',
    '        notifyMerchant: function(eventName, data) {',
    "          console.log('PAYTM EVENT:', eventName, data);",
    "          if (eventName === 'APP_CLOSED') sendMessage('error', 'Paytm payment window was closed.');",
    "          if (eventName === 'SESSION_EXPIRED') sendMessage('error', 'Paytm payment session expired.');",
    '        }',
    '      };',
    '      window.Paytm.CheckoutJS.init(config).then(function () {',
    '        window.Paytm.CheckoutJS.invoke();',
    '      }).catch(function (error) {',
    "        sendMessage('error', error && error.message ? error.message : 'Paytm Checkout initialization failed.');",
    '      });',
    '    } catch (error) {',
    "      sendMessage('error', error && error.message ? error.message : 'Paytm Checkout failed.');",
    '    }',
    '  }',
    '  if (window.Paytm && window.Paytm.CheckoutJS) {',
    '    startPaytm();',
    '  } else {',
    "    var script = document.createElement('script');",
    '    script.src = ' + JSON.stringify(getCheckoutScriptUrl(mid)) + ';',
    '    script.onload = startPaytm;',
    "    script.onerror = function () { sendMessage('error', 'Unable to load Paytm CheckoutJS.'); };",
    '    document.head.appendChild(script);',
    '  }',
    '})();',
    'true;',
  ].join('\n');
};
