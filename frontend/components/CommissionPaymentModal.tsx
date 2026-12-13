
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
  createPaytmJsCheckoutScript,
  createPaytmOrderId,
  getPaytmCheckoutHost,
  initiatePaytmPayment,
  invokePaytmJsCheckout,
} from '../utils/paytmPayment';

type PaytmCheckoutResult = {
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
}: Props) {
  const { token } = useAuthStore();

  const [amount, setAmount] = useState('');
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [wallet, setWallet] = useState<CustomerCashWallet | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [preview, setPreview] =
    useState<DirectBillPaymentPreview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkoutScript, setCheckoutScript] = useState<string | null>(null);

  const checkoutResolve = useRef<
    ((result: PaytmCheckoutResult) => void) | null
  >(null);

  const checkoutReject = useRef<
    ((error: Error) => void) | null
  >(null);

  const checkoutWebViewRef = useRef<WebView>(null);
  const requestId = useRef(0);
  const injected = useRef(false);

  const amountValue = Number(amount.replace(/,/g, ''));

  const validAmount =
    amount.trim() !== '' &&
    Number.isFinite(amountValue) &&
    amountValue >= 1 &&
    /^\d+(\.\d{1,2})?$/.test(amount.trim());

  const walletBalance = Number(wallet?.availableBalance || 0);

  const walletAmount = walletEnabled
    ? Math.min(walletBalance, validAmount ? amountValue : 0)
    : 0;

  // Load customer wallet balance.
  useEffect(() => {
    if (!visible) return;

    let active = true;

    setAmount('');
    setWalletEnabled(false);
    setPreview(null);
    setError('');
    setCheckoutScript(null);

    if (!token || !customerId) return;

    setWalletLoading(true);

    getCustomerCashWallet(customerId, token)
      .then(data => {
        if (active) setWallet(data);
      })
      .catch((e: any) => {
        if (active) {
          setError(e?.message || 'Could not load Cash Wallet.');
        }
      })
      .finally(() => {
        if (active) setWalletLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible, token, customerId]);

  // Get payment preview from API.
  useEffect(() => {
    const id = ++requestId.current;
    setPreview(null);

    if (
      !visible ||
      !token ||
      !customerId ||
      !merchantId ||
      !validAmount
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
          if (requestId.current === id) {
            setPreview(data);
            setError('');
          }
        })
        .catch((e: any) => {
          if (requestId.current === id) {
            setError(e?.message || 'Could not calculate payment.');
          }
        });
    }, 350);

    return () => clearTimeout(timer);
  }, [
    visible,
    token,
    customerId,
    merchantId,
    amount,
    amountValue,
    walletAmount,
    walletEnabled,
  ]);

  // Paytm payment.
  const pay = async () => {
    if (!token || !customerId || !merchantId) {
      setError(
        'Customer or merchant details are missing. Please sign in again.',
      );
      return;
    }

    if (!validAmount) {
      setError('Enter a valid bill amount of at least ₹1.');
      return;
    }

    if (!preview) {
      setError('Please wait until the payment preview is ready.');
      return;
    }

    if (walletEnabled && !wallet) {
      setError('Cash Wallet details are not loaded.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const payableAmount = Number(preview.upiAmountToPay);

      if (!Number.isFinite(payableAmount) || payableAmount <= 0) {
        throw new Error('Invalid payable amount.');
      }

      const orderId = createPaytmOrderId(Number(merchantId));

      // Initiate API: get Paytm transaction token.
      const initiation = await initiatePaytmPayment(
        orderId,
        customerId,
        payableAmount,
      );

      if (!initiation.txnToken || !initiation.mid) {
        throw new Error('Paytm transaction token or MID is missing.');
      }

      let result: PaytmCheckoutResult;

      // Open Paytm CheckoutJS.
      if (Platform.OS === 'web') {
        result = await invokePaytmJsCheckout(
          initiation.mid,
          orderId,
          initiation.txnToken,
          payableAmount,
        );
      } else {
        result = await new Promise<PaytmCheckoutResult>(
          (resolve, reject) => {
            checkoutResolve.current = resolve;
            checkoutReject.current = reject;
            injected.current = false;

            setCheckoutScript(
              createPaytmJsCheckoutScript(
                initiation.mid,
                orderId,
                initiation.txnToken,
                payableAmount,
              ),
            );
          },
        );
      }

      if (
        result?.STATUS !== 'TXN_SUCCESS' ||
        (result?.ORDERID && result.ORDERID !== orderId)
      ) {
        throw new Error(
          result?.RESPMSG || 'Paytm payment was not successful.',
        );
      }

      // Backend verification is still required for final confirmation.
      onSuccess(
        amountValue,
        preview.customerCashbackAmount || 0,
        'Paytm',
      );

      Alert.alert(
        'Payment submitted',
        'Paytm returned a successful transaction response. Final confirmation depends on backend verification.',
      );

      setCheckoutScript(null);
      onClose();
    } catch (e: any) {
      const message = e?.message || 'Unable to start Paytm payment.';
      setError(message);
      Alert.alert('Paytm Payment', message);
    } finally {
      setBusy(false);
    }
  };

  // Handle Paytm WebView response.
  const handleCheckoutMessage = (message: string) => {
    try {
      const payload = JSON.parse(message);

      if (payload.type === 'transactionStatus') {
        checkoutResolve.current?.(
          (payload.data || {}) as PaytmCheckoutResult,
        );

        checkoutResolve.current = null;
        checkoutReject.current = null;
        setCheckoutScript(null);
      } else if (payload.type === 'error') {
        checkoutReject.current?.(
          new Error(String(payload.data || 'Paytm Checkout failed.')),
        );

        checkoutResolve.current = null;
        checkoutReject.current = null;
        setCheckoutScript(null);
      }
    } catch {
      checkoutReject.current?.(
        new Error('Invalid response from Paytm Checkout.'),
      );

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

  const totalBill = preview
    ? Number(preview.totalBillAmount)
    : validAmount
      ? amountValue
      : 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* TITLE */}
          <View style={styles.titleRow}>
            <Text style={styles.title}>Pay with Paytm</Text>

            <TouchableOpacity
              onPress={onClose}
              disabled={busy}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={24} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* FIRST: CASH WALLET */}
          <TouchableOpacity
            style={styles.walletRow}
            onPress={() => {
              setWalletEnabled(value => !value);
              setError('');
            }}
            disabled={walletLoading || !wallet || busy}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: walletEnabled }}
          >
            <View style={styles.walletLeft}>
              <Ionicons
                name={walletEnabled ? 'checkbox' : 'square-outline'}
                size={23}
                color="#F58220"
              />

              <Text style={styles.walletTitle}>Use Cash Wallet</Text>
            </View>

            <Text style={styles.walletBalance}>
              {walletLoading ? 'Loading...' : money(walletBalance)}
            </Text>
          </TouchableOpacity>

          {/* SECOND: ENTER AMOUNT */}
          <View style={styles.inputSection}>
            <Text style={styles.label}>Enter amount</Text>

            <View style={styles.amountInput}>
              <Text style={styles.rupee}>₹</Text>

              <TextInput
                value={amount}
                onChangeText={value => {
                  setAmount(value);
                  setError('');
                }}
                keyboardType="decimal-pad"
                placeholder="Enter bill amount"
                placeholderTextColor="#A0A0A0"
                style={styles.input}
                accessibilityLabel="Bill amount"
                editable={!busy}
              />
            </View>
          </View>

          {/* THIRD: WALLET BALANCE AND TOTAL BILL */}
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Wallet balance</Text>

              <Text style={styles.summaryValue}>
                {money(walletBalance)}
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Total bill</Text>

              <Text style={styles.totalValue}>
                {money(totalBill)}
              </Text>
            </View>
          </View>

          {!!error && <Text style={styles.error}>{error}</Text>}

          {/* FOURTH: PAY BILL */}
          <TouchableOpacity
            onPress={() => void pay()}
            disabled={
              busy ||
              walletLoading ||
              !validAmount ||
              !preview
            }
            style={[
              styles.button,
              (busy ||
                walletLoading ||
                !validAmount ||
                !preview) &&
                styles.disabled,
            ]}
            testID="pay-bill-button"
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>Pay Bill</Text>
            )}
          </TouchableOpacity>

          {/* PAYTM CHECKOUT WEBVIEW */}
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
                onMessage={event =>
                  handleCheckoutMessage(event.nativeEvent.data)
                }
                onLoadEnd={() => {
                  if (!injected.current && checkoutScript) {
                    injected.current = true;
                    checkoutWebViewRef.current?.injectJavaScript(
                      checkoutScript,
                    );
                  }
                }}
                onError={event =>
                  handleCheckoutError(
                    event.nativeEvent.description ||
                      'Unable to load Paytm Checkout.',
                  )
                }
                onHttpError={event =>
                  handleCheckoutError(
                    `Paytm Checkout failed to load (${event.nativeEvent.statusCode}).`,
                  )
                }
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    gap: 20,
  },

  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#222222',
  },

  walletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF8F1',
    borderWidth: 1,
    borderColor: '#FFE2C7',
    borderRadius: 13,
    padding: 15,
  },

  walletLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  walletTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#292929',
  },

  walletBalance: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F58220',
  },

  inputSection: {
    gap: 9,
  },

  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#444444',
  },

  amountInput: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    paddingHorizontal: 15,
    backgroundColor: '#FFFFFF',
  },

  rupee: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F58220',
  },

  input: {
    flex: 1,
    paddingHorizontal: 10,
    fontSize: 17,
    color: '#222222',
  },

  summary: {
    backgroundColor: '#FFF8F1',
    borderRadius: 14,
    padding: 16,
    gap: 13,
    borderWidth: 1,
    borderColor: '#FFE7D3',
  },

  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  summaryLabel: {
    fontSize: 14,
    color: '#666666',
    fontWeight: '500',
  },

  summaryValue: {
    fontSize: 15,
    color: '#333333',
    fontWeight: '700',
  },

  summaryDivider: {
    height: 1,
    backgroundColor: '#F0DCCB',
  },

  totalLabel: {
    fontSize: 16,
    color: '#222222',
    fontWeight: '800',
  },

  totalValue: {
    fontSize: 20,
    color: '#F58220',
    fontWeight: '900',
  },

  error: {
    color: '#B42318',
    fontSize: 12,
  },

  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F58220',
    borderRadius: 13,
    marginTop: 2,
  },

  disabled: {
    opacity: 0.5,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },

  checkoutWebView: {
    height: 520,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
  },
});
