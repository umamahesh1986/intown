const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const filename = path.join(__dirname, '../utils/api.ts');
const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true);
let expression;
(function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'registerMerchant') expression = node.initializer.getText(source);
  ts.forEachChild(node, visit);
})(source);
assert.ok(expression);
let sent;
const context = {
  axios: { post: async (url, payload) => { sent = payload; return { data: { ok: true } }; } },
  INTOWN_API_BASE: 'https://example.invalid/IN',
  referralNumber: value => value || null,
};
const code = ts.transpileModule(`const register = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const register = vm.runInNewContext(`${code}\nregister`, context);
(async () => {
  const input = {
    businessName: 'Shop', contactName: 'Owner', phoneNumber: '+919876543210',
    bankAccountName: 'Owner', bankAccountNumber: '00123456789', bankIfsc: 'SBIN0001234',
    bankDetails: { accountHolderName: 'Owner', accountNumber: '00123456789', ifscCode: 'SBIN0001234' },
    kycDocuments: { 'Aadhaar Card Front': 'data:image/jpeg;base64,dGVzdA==', 'PAN Card': 'data:image/jpeg;base64,dGVzdDI=' },
    privacyConsent: true, agreedToTerms: true, subscriptionPlan: 'START', joiningFee: 588.82,
    joiningFeePaid: true, razorpayPaymentId: 'pay_test', razorpayOrderId: 'order_test', razorpaySignature: 'sig_test',
    isPickupEnabled: false, isSlotBookingEnabled: true, isDeliveryEnabled: false, offer: 'Offer',
  };
  await register(input);
  for (const key of ['businessName', 'contactName', 'bankAccountName', 'bankAccountNumber', 'bankIfsc', 'bankDetails', 'kycDocuments', 'privacyConsent', 'agreedToTerms', 'subscriptionPlan', 'joiningFee', 'joiningFeePaid', 'razorpayPaymentId', 'razorpayOrderId', 'razorpaySignature', 'isPickupEnabled', 'isSlotBookingEnabled', 'offer']) {
    assert.deepEqual(sent[key], input[key], `${key} should reach the registration request`);
  }
  assert.equal(sent.phoneNumber, '9876543210');
  assert.equal(Object.hasOwn(sent, 'confirmBankAccountNumber'), false);
  console.log('Merchant registration request preserves bank, consent, plan and payment fields.');
})().catch(error => { console.error(error); process.exitCode = 1; });
