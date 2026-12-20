const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const base = 'https://devapi.intownlocal.com/IN';
const storage = new Map([['wallet_session', JSON.stringify({
  mobileNumber: '1234567890', customerId: '1', walletToken: 'test-only', expiresAt: '2099-01-01',
})]]);
const preview = {merchantId: 100106, billAmount: 1000, walletAmount: 100, upiAmount: 900, cashback: 12};
const paytm = {mid: 'differentResponseMid', orderId: 'WLP-123', txnToken: 'mock-token', amount: 900};
let config;
const checkout = {
  init: async value => { config = value; },
  invoke: () => config.handler.transactionStatus({STATUS: 'TXN_SUCCESS', ORDERID: paytm.orderId}),
};
const timers = {setInterval, clearInterval, setTimeout, clearTimeout};
function delayedPaytm() {
  const Paytm = {CheckoutJS: {onLoad(callback) {
    setTimeout(() => {
      Paytm.CheckoutJS = checkout;
      callback();
    }, 5);
  }}};
  return Paytm;
}
const window = {Paytm: delayedPaytm()};
const requests = [];
let mismatch = false;
const context = {
  URL,
  ...timers,
  window, process: {env: {EXPO_PUBLIC_PAYTM_MID: 'differentEnvMid'}},
  require: name => name === './api' ? {INTOWN_API_BASE: base, IS_PRODUCTION_API: false} :
    {default: {getItem: async k => storage.get(k), setItem: async (k,v) => storage.set(k,v), removeItem: async k => storage.delete(k)}},
  fetch: async (url, opts) => {
    if (url.includes('/api/paytm/payment/initiate?')) {
      const params = new URL(url).searchParams;
      assert.equal(params.get('orderId'), paytm.orderId);
      assert.equal(params.get('amount'), '900.00');
      assert.equal(params.get('customerId'), '1');
      return {ok:true, json:async () => ({body:{resultInfo:{resultStatus:'S'},txnToken:'fresh-token'}})};
    }
    if (/\/wallet\/payments\/WLP-123\/confirm$/.test(url)) return {ok:true, json:async()=>({paymentRef:'WLP-123',status:'PAID',billAmount:1000,cashback:12})};
    if (/\/wallet\/payments\/WLP-123\/cancel$/.test(url)) return {ok:true, json:async()=>({paymentRef:'WLP-123',status:'FAILED',failureReason:'Cancelled'})};
    requests.push({url, ...opts});
    if (requests.length === 1) throw Error('Network interrupted');
    return {ok: true, status: 201, json: async () => ({
      ...preview, status: 'PENDING_PAYTM', paymentRef: 'WLP-123',
      paytm: {...paytm, amount: mismatch ? 901 : 900},
    })};
  },
};
function compile(source) {
  return ts.transpile(source, {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS});
}
function load(name) {
  const exports = {};
  vm.runInNewContext(compile(fs.readFileSync(__dirname + '/../utils/' + name + '.ts', 'utf8')), {...context, exports});
  return exports;
}
(async () => {
  const wallet = load('walletApi');
  const gateway = load('paytmPayment');
  assert.equal(gateway.getPaytmCheckoutHost(true), 'https://securestage.paytmpayments.com');
  assert.equal(gateway.getPaytmCheckoutHost(false), 'https://secure.paytmpayments.com');
  assert.equal(gateway.isPaytmStaging(), true);
  const keys = await Promise.all(Array.from({length: 100}, () => wallet.nextWalletPaymentKey()));
  assert.equal(new Set(keys).size, 100);
  keys.forEach(key => assert.match(key, /^in_idm_\d{6}$/));
  const modal = fs.readFileSync(__dirname + '/../components/CommissionPaymentModal.tsx','utf8');
  const handler = modal.slice(modal.indexOf('  const pay = async'), modal.indexOf('  const handleCheckoutMessage'));
  const successes = [], errors = [];
  const attempt = { current: null };
  const pay = vm.runInNewContext(compile(handler + '\npay;'), {
    ...wallet, ...gateway, preview, submitting: {current:false}, attempt,
    billEntered:true, editingWallet:false, user:{phone:'1234567890'}, token:'app',
    customerId:1, merchantId:preview.merchantId, amountValue:1000, walletAmount:100,
    validAmount:true, validWalletAmount:true, walletEnabled:true, wallet:{}, Platform:{OS:'web'},
    setBusy(){}, setPaymentStatusMessage(){}, setError(e){if(e) errors.push(e)}, Alert:{alert(){}}, onClose(){},
    finishWalletPayment: async (phone, result) => { if (result.status === 'PAID') successes.push([result.billAmount,result.cashback,'Paytm']); else if (result.status === 'FAILED') errors.push(result.failureReason); await wallet.clearPendingWalletPayment(phone); attempt.current = null; },
    onSuccess(...args){successes.push(args)},
  });
  await Promise.all([pay(),pay()]);
  assert.equal(requests.length,1);
  assert.deepEqual(errors,['Network interrupted']);
  await pay();
  assert.equal(requests.length,2);
  const req = requests[1];
  assert.equal(req.url,base + '/wallet/payments');
  assert.equal(req.method,'POST');
  assert.equal(req.headers.Authorization,'Bearer test-only');
  assert.equal(req.headers['Idempotency-Key'],requests[0].headers['Idempotency-Key']);
  assert.deepEqual(JSON.parse(req.body),{merchantId:100106,billAmount:1000,walletAmount:100,expectedUpiAmount:900,expectedCashback:12});
  assert.deepEqual(successes,[[1000,12,'Paytm']]);
  assert.equal(config.data.token,paytm.txnToken);
  assert.equal(config.data.orderId,paytm.orderId);
  assert.equal(config.data.amount,'900.00');
  assert.equal(config.merchant.mid,'htVxwo06435735153732');
  assert.equal(config.merchant.name,'INTOWN');
  assert.equal(gateway.getPaytmMid(null),'htVxwo06435735153732');
  mismatch=true;
  await pay();
  assert.notEqual(requests[2].headers['Idempotency-Key'],req.headers['Idempotency-Key']);
  assert.equal(successes.length,1);
  assert.match(errors.at(-1),/checkout unavailable/);
  mismatch = false;
  const success = checkout.invoke;
  checkout.invoke = () => config.handler.notifyMerchant('SESSION_EXPIRED', {});
  await pay();
  assert.match(errors.at(-1), /Cancelled/);
  checkout.invoke = success;
  await pay();
  assert.notEqual(requests[3].headers['Idempotency-Key'], requests[4].headers['Idempotency-Key']);
  assert.equal(config.data.token, paytm.txnToken);
  assert.equal(successes.length, 2);
  assert.equal(await gateway.resolvePaytmToken({...paytm, txnToken:'sandbox-test'}, 1), 'fresh-token');
  await assert.rejects(gateway.resolvePaytmToken(paytm, 1, 'fresh-token'), /fresh Paytm/);
  const native = gateway.createPaytmJsCheckoutScript('testmid',paytm.orderId,paytm.txnToken,900);
  const message = await new Promise(resolve => vm.runInNewContext(native,{
    ...timers, window:{Paytm:delayedPaytm(),ReactNativeWebView:{postMessage:resolve}},
  }));
  assert.equal(JSON.parse(message).data.ORDERID,paytm.orderId);
  assert.equal(config.merchant.name,'INTOWN');
  console.log('Wallet payment and mocked Paytm web/native checks passed');
})().catch(e => { console.error(e); process.exitCode=1; });
