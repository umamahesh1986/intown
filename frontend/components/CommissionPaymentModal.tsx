import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';
import {
  CustomerCashWallet,
  DirectBillPaymentPreview,
  getCustomerCashWallet,
  previewDirectBillPayment,
} from '../utils/commissionApi';
import {
  createPaytmOrderId,
  createPaytmJsCheckoutScript,
  getPaytmCheckoutHost,
  getPaytmMid,
  initiatePaytmPayment,
  invokePaytmJsCheckout,
} from '../utils/paytmPayment';

type PaytmJsCheckoutResult = {
  STATUS?: string;
  ORDERID?: string;
  RESPMSG?: string;
  [key: string]: unknown;
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess: (amount: number, cashback: number, method: string) => void;
  merchantId?: string | number;
  customerId?: string | number;
  merchantName?: string;
}

const money = (value: number) =>
  `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function CommissionPaymentModal({
  visible,
  onClose,
  onSuccess,
  merchantId,
  customerId,
  merchantName,
}: Props) {
  const { token } = useAuthStore();

  const [amount, setAmount] = useState('');
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [wallet, setWallet] = useState<CustomerCashWallet | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [preview, setPreview] = useState<DirectBillPaymentPreview | null>(null);
  const [, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkoutScript, setCheckoutScript] = useState<string | null>(null);
  const checkoutResolve = useRef<((result: PaytmJsCheckoutResult) => void) | null>(null);
  const checkoutReject = useRef<((error: Error) => void) | null>(null);
  const checkoutWebViewRef = useRef<WebView>(null);

  const requestId = useRef(0);
  const amountValue = Number(amount.replace(/,/g, ''));
  const waiting = false;
  const expiresAt = '';
  const upiFallback = { url: '', reference: '' };
  const qrRows: boolean[][] = [];
  const qrCellSize = 0;

  const walletAmount = walletEnabled
    ? Math.min(
        wallet?.availableBalance || 0,
        Number.isFinite(amountValue) ? amountValue : 0,
      )
    : 0;

  useEffect(() => {
    if (!visible || !token || !customerId) return;

    let active = true;
    setWalletLoading(true);
    setError('');

    getCustomerCashWallet(customerId, token)
      .then(data => {
        if (active) setWallet(data);
      })
      .catch(e => {
        if (active) {
          setError(e.message || 'Could not load Cash Wallet.');
        }
      })
      .finally(() => {
        if (active) setWalletLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible, token, customerId]);

  useEffect(() => {
    const id = ++requestId.current;

    setPreview(null);

    if (
      !visible ||
      !token ||
      !customerId ||
      !merchantId ||
      !Number.isFinite(amountValue) ||
      amountValue < 1 ||
      !/^\d+(\.\d{1,2})?$/.test(amount.trim())
    ) {
      return;
    }

    const timer = setTimeout(() => {
      previewDirectBillPayment(
        {
          customerId: Number(customerId),
          merchantId: Number(merchantId),
          totalBillAmount: amountValue,
          walletAmountToUse: walletAmount,
        },
        token,
      )
        .then(data => {
          if (requestId.current === id) setPreview(data);
        })
        .catch(e => {
          if (requestId.current === id) {
            setError(e.message || 'Could not calculate payment.');
          }
        });
    }, 350);

    return () => clearTimeout(timer);
  }, [
    visible,
    walletEnabled,
    token,
    customerId,
    merchantId,
    amountValue,
    amount,
    walletAmount,
  ]);

  const pay = async () => {
    if (!token || !customerId || !merchantId) {
      setError('Customer or merchant details are missing. Please sign in again.');
      return;
    }

    if (
      !Number.isFinite(amountValue) ||
      amountValue < 1 ||
      !/^\d+(\.\d{1,2})?$/.test(amount.trim())
    ) {
      setError('Enter a bill amount of at least ₹1 (up to two decimal places).');
      return;
    }

    if (walletAmount < 0 || walletAmount > amountValue) {
      setError('Wallet amount is invalid.');
      return;
    }

    if (walletEnabled && !wallet) {
      setError('Cash Wallet details are not loaded yet.');
      return;
    }

    setBusy(true);
    setError('');
    

    try {
      const payableAmount = preview?.upiAmountToPay ?? amountValue;
      const orderId = createPaytmOrderId(Number(merchantId));
      const initiation = await initiatePaytmPayment(orderId, customerId, payableAmount);
      const mid = initiation.mid || getPaytmMid();

      if (__DEV__) {
        console.log('[Paytm] PAYMENT ORDER DETAILS', {
          orderId,
          customerId: String(customerId),
          amount: payableAmount.toFixed(2),
          merchantId: mid ? `${mid.slice(0, 4)}...` : undefined,
          txnToken: initiation.txnToken
            ? `${initiation.txnToken.slice(0, 6)}...received`
            : 'TOKEN NOT RECEIVED',
        });
      }

      if (!mid) throw new Error('Paytm MID is not configured.');

      const result = Platform.OS === 'web'
        ? await invokePaytmJsCheckout(mid, orderId, initiation.txnToken, payableAmount)
        : await new Promise<PaytmJsCheckoutResult>((resolve, reject) => {
            checkoutResolve.current = resolve;
            checkoutReject.current = reject;
            setCheckoutScript(createPaytmJsCheckoutScript(mid, orderId, initiation.txnToken, payableAmount));
          });

      if (result?.STATUS !== 'TXN_SUCCESS' || result?.ORDERID !== orderId) {
        throw new Error(result?.RESPMSG || 'Paytm payment was not successful.');
      }

      onSuccess(amountValue, preview?.customerCashbackAmount || 0, 'Paytm');
      Alert.alert('Payment successful', 'Your Paytm payment was verified successfully.');
      onClose();
      return;

    } catch (e: any) {
      const message = e?.message || 'Unable to start payment.';
      setError(message);
      Alert.alert('Payment failed', message);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckoutMessage = (message: string) => {
    try {
      const payload = JSON.parse(message) as { type?: string; data?: unknown };
      if (payload.type === 'transactionStatus') {
        checkoutResolve.current?.((payload.data || {}) as PaytmJsCheckoutResult);
        checkoutResolve.current = null;
        checkoutReject.current = null;
        setCheckoutScript(null);
      } else if (payload.type === 'error') {
        checkoutReject.current?.(new Error(String(payload.data || 'Paytm Checkout failed.')));
        checkoutResolve.current = null;
        checkoutReject.current = null;
        setCheckoutScript(null);
      }
    } catch {
      checkoutReject.current?.(new Error('Invalid response from Paytm Checkout.'));
      checkoutResolve.current = null;
      checkoutReject.current = null;
      setCheckoutScript(null);
    }
  };

  const handleCheckoutError = (message: string) => {
    checkoutReject.current?.(new Error(message));
    checkoutResolve.current = null;
    checkoutReject.current = null;
    setCheckoutScript(null);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>INtown</Text>

            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel="Close"
              disabled={busy}
            >
              <Ionicons name="close" size={25} color="#64748B" />
            </TouchableOpacity>
          </View>

          <View style={styles.orderCard}>
            <Text style={styles.orderLabel}>ORDER DETAILS</Text>
            <Text style={styles.merchant}>
              {merchantName || 'INtown Bill Payment'}
            </Text>
            <Text style={styles.orderAmount}>
              {money(Number.isFinite(amountValue) ? amountValue : 0)}
            </Text>
          </View>

          <Text style={styles.checkoutTitle}>Place Order &amp; Pay</Text>

          {checkoutScript && Platform.OS !== 'web' && (
            <View style={styles.checkoutWebView}>
              <WebView
                source={{ uri: getPaytmCheckoutHost() }}
                ref={checkoutWebViewRef}
                originWhitelist={['*']}
                javaScriptEnabled
                domStorageEnabled
                thirdPartyCookiesEnabled
                sharedCookiesEnabled
                allowsInlineMediaPlayback
                mixedContentMode="always"
                onMessage={event => handleCheckoutMessage(event.nativeEvent.data)}
                onLoadEnd={() => checkoutWebViewRef.current?.injectJavaScript(checkoutScript || '')}
                onError={event => handleCheckoutError(event.nativeEvent.description || 'Unable to load Paytm Checkout.')}
                onHttpError={event => handleCheckoutError(`Paytm Checkout failed to load (${event.nativeEvent.statusCode}).`)}
              />
            </View>
          )}

          <Text style={styles.label}>Bill amount</Text>

          <View style={styles.amountInput}>
            <Text style={styles.rupee}>{'\u20B9'}</Text>
            <TextInput
              value={amount}
              onChangeText={value => {
                setAmount(value);
                setError('');
              }}
              keyboardType="decimal-pad"
              placeholder="0.00"
              style={styles.input}
              accessibilityLabel="Bill amount"
              editable={!busy}
            />
          </View>

          <TouchableOpacity
            style={styles.walletRow}
            onPress={() => {
              setWalletEnabled(value => !value);
              setError('');
            }}
            disabled={walletLoading || !wallet || busy}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: walletEnabled }}
            testID="wallet-checkbox"
          >
            <Ionicons
              name={
                walletEnabled ? 'checkbox' : 'square-outline'
              }
              size={23}
              color="#F07800"
            />

            <View style={{ flex: 1 }}>
              <Text style={styles.walletTitle}>Use Cash Wallet</Text>

              <Text style={styles.hint}>
                {walletLoading
                  ? 'Loading wallet balance...'
                  : wallet
                    ? `Available ${money(wallet.availableBalance)}${
                        wallet.lockedBalance > 0
                          ? ` \u00B7 ${money(wallet.lockedBalance)} held`
                          : ''
                      }`
                    : 'Wallet details unavailable'}
              </Text>
            </View>
          </TouchableOpacity>

          {preview && (
            <View style={styles.breakdown}>
              <Row
                label="Bill total"
                value={money(preview.totalBillAmount)}
              />

              <Row
                label="Cash Wallet"
                value={`\u2212${money(preview.walletAmountUsed)}`}
              />

              <Row
                label="Pay through UPI"
                value={money(preview.upiAmountToPay)}
                strong
              />

              <Row
                label="Merchant discount"
                value={`\u2212${money(preview.merchantDiscountAmount)}`}
              />

              <Row
                label="Merchant payable"
                value={money(preview.merchantPayableAmount)}
              />

              <Row
                label="Instant cashback after confirmation"
                value={`+${money(preview.customerCashbackAmount)}`}
                positive
              />
            </View>
          )}

          {false && (
            <View style={styles.waiting}>
              <ActivityIndicator color="#F07800" />

              <Text style={styles.hint}>
                Waiting for bank confirmation
                {expiresAt
                  ? ` \u00B7 expires ${new Date(expiresAt).toLocaleTimeString()}`
                  : ''}
                . Return here after paying.
              </Text>
            </View>
          )}

          {false && upiFallback && qrRows.length > 0 && (
            <View style={styles.qrPanel}>
              <Text style={styles.qrTitle}>
                Scan to pay {money(amountValue - walletAmount)}
              </Text>

              <View style={styles.qrFrame}>
                <View style={styles.qrGrid}>
                  {qrRows.map((row, rowIndex) =>
                    row.map((dark, colIndex) => (
                      <View
                        key={`${rowIndex}-${colIndex}`}
                        style={[
                          styles.qrCell,
                          {
                            width: qrCellSize,
                            height: qrCellSize,
                          },
                          dark && styles.qrDarkCell,
                        ]}
                      />
                    )),
                  )}
                </View>
              </View>

              <Text style={styles.hint}>
                Reference: {upiFallback.reference}
              </Text>

              <TouchableOpacity
                onPress={() =>
                  void Promise.resolve(upiFallback.url)
                }
                style={styles.copyButton}
              >
                <Ionicons
                  name="copy-outline"
                  size={16}
                  color="#A94800"
                />
                <Text style={styles.copyText}>
                  Copy UPI payment link
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.paymentMethodsTitle}>
            Payment method
          </Text>

          <View style={styles.methodRow}>
            <Ionicons
              name="qr-code-outline"
              size={22}
              color="#12A8E0"
            />

            <View style={styles.methodCopy}>
              <Text style={styles.methodName}>UPI</Text>
              <Text style={styles.methodHint}>
                Pay using Paytm, Google Pay or PhonePe
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => void pay()}
            disabled={
              busy ||
              walletLoading ||
              !Number.isFinite(amountValue) ||
              amountValue < 1 ||
              (walletEnabled && !preview)
            }
            style={[
              styles.button,
              styles.upiPayButton,
              (busy ||
                walletLoading ||
                !Number.isFinite(amountValue) ||
                amountValue < 1 ||
                (walletEnabled && !preview)) &&
                styles.disabled,
            ]}
            testID="pay-bill-button"
          >
            {busy ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.buttonText}>
                {false && waiting
                  ? 'Checking payment\u2026'
                  : walletEnabled && preview
                    ? `Pay ${money(preview.upiAmountToPay)} by UPI + Wallet`
                    : `Pay ${money(amountValue)} with UPI`}
              </Text>
            )}
          </TouchableOpacity>

          <Text style={styles.disclaimer}>
            Payment is confirmed after successful bank verification.
            Please do not retry while payment is processing.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

function Row({
  label,
  value,
  strong,
  positive,
}: {
  label: string;
  value: string;
  strong?: boolean;
  positive?: boolean;
}) {
  if (
    label === 'Merchant discount' ||
    label === 'Merchant payable' ||
    label === 'Instant cashback after confirmation'
  ) {
    return null;
  }

  return (
    <View style={styles.row}>
      <Text
        style={[
          styles.rowLabel,
          strong && styles.strong,
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.rowValue,
          strong && styles.strong,
          positive && styles.positive,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#0008',
  },
  card: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 22,
    paddingBottom: Platform.OS === 'ios' ? 36 : 22,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: '#F07800',
  },
  orderCard: {
    backgroundColor: '#F8FFFE',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#DDF4F0',
  },
  orderLabel: {
    color: '#49C8B5',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  orderAmount: {
    color: '#111827',
    fontSize: 29,
    fontWeight: '800',
    marginTop: 8,
  },
  checkoutTitle: {
    color: '#334155',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  paymentMethodsTitle: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  merchant: {
    color: '#64748B',
    fontSize: 13,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginTop: 6,
  },
  amountInput: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 11,
    paddingHorizontal: 13,
  },
  rupee: {
    fontSize: 18,
    fontWeight: '700',
    color: '#14223B',
  },
  input: {
    flex: 1,
    paddingHorizontal: 8,
    fontSize: 18,
    color: '#14223B',
  },
  walletRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    paddingVertical: 5,
  },
  walletTitle: {
    fontWeight: '700',
    color: '#14223B',
  },
  hint: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
  },
  breakdown: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 13,
    gap: 9,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    color: '#64748B',
    fontSize: 12,
    flex: 1,
  },
  rowValue: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  strong: {
    color: '#14223B',
    fontWeight: '800',
  },
  positive: {
    color: '#00896C',
  },
  waiting: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  error: {
    color: '#B42318',
    fontSize: 12,
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F4FBFE',
  },
  methodCopy: {
    flex: 1,
  },
  methodName: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '800',
  },
  methodHint: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F07800',
    borderRadius: 12,
    marginTop: 2,
  },
  upiPayButton: {
    backgroundColor: '#25BDEB',
  },
  disabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disclaimer: {
    fontSize: 10,
    color: '#64748B',
    lineHeight: 15,
    textAlign: 'center',
  },
  qrPanel: {
    alignItems: 'center',
    gap: 8,
    padding: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
  },
  checkoutWebView: {
    height: 520,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
  },
  qrTitle: {
    color: '#14223B',
    fontSize: 13,
    fontWeight: '800',
  },
  qrFrame: {
    padding: 8,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 180,
    height: 180,
  },
  qrCell: {
    backgroundColor: '#FFF',
  },
  qrDarkCell: {
    backgroundColor: '#111827',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
  },
  copyText: {
    color: '#A94800',
    fontSize: 12,
    fontWeight: '700',
  },
});
