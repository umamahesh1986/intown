import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { getPlans } from '../utils/api';
import { useAuthStore } from '../store/authStore';
import {
  createWalletPayment,
  confirmWalletPayment, cancelWalletPayment, getWalletPayment,
  savePendingWalletPayment, readPendingWalletPayment, clearPendingWalletPayment,
  type WalletPaymentStatus,
  getWalletDetails,
  nextWalletPaymentKey,
  previewWalletPayment,
  walletPaymentRequest,
  type WalletPaymentPreview,
} from '../utils/walletApi';
import {
  createPaytmJsCheckoutScript,
  getPaytmCheckoutHost,
  getPaytmMid,
  invokePaytmJsCheckout,
  isPaytmStaging,
  PaytmSessionExpired,
  resolvePaytmToken,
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

const MIN_BILL = 100;

const money = (value: number) =>
  `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function SlidingCashbackAmount({ value }: { value: number }) {
  const [values, setValues] = useState({ previous: value, current: value });
  const latestValue = useRef(value);
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (latestValue.current === value) return;
    const previous = latestValue.current;
    latestValue.current = value;
    progress.stopAnimation();
    progress.setValue(0);
    setValues({ previous, current: value });
    const animation = Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value, progress]);

  return <View accessibilityLabel={`Cashback to wallet ${money(value)}`} style={styles.cashbackAmountWindow}>
    <Text style={[styles.estimateValue, { opacity: 0 }]}>{money(values.current)}</Text>
    <Animated.Text accessible={false} style={[styles.estimateValue, styles.cashbackAmountLayer, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -24] }) }] }]}>{money(values.previous)}</Animated.Text>
    <Animated.Text accessible={false} style={[styles.estimateValue, styles.cashbackAmountLayer, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>{money(values.current)}</Animated.Text>
  </View>;
}

export default function CommissionPaymentModal({
  visible,
  onClose,
  onSuccess,
  merchantId,
  customerId,
}: Props) {
  const { token, user } = useAuthStore();
  const fallbackPlans = [
    { id: 2, name: 'INtown Go', duration: 'Week', price: 9 },
    { id: 3, name: 'INtown Plus', duration: 'Month', price: 18 },
    { id: 4, name: 'INtown Max', duration: 'Year', price: 99 },
  ];
  const [customerPlans, setCustomerPlans] = useState<Array<{ id: number; name: string; duration: string; price: number }>>(fallbackPlans);
  const { width } = useWindowDimensions();
  const compact = width < 380;

  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  useEffect(() => {
    if (!visible) setSelectedPlanId(null);
  }, [visible]);
  const [amount, setAmount] = useState('');
  const [billEntered, setBillEntered] = useState(false);
  const [editingWallet, setEditingWallet] = useState(false);
  useEffect(() => {
    if (!visible) {
      setAmount('');
      setBillEntered(false);
      setEditingWallet(false);
    }
  }, [visible]);
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [walletAmountInput, setWalletAmountInput] = useState('');
  const [wallet, setWallet] = useState<{ availableBalance: number } | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletLoadFailed, setWalletLoadFailed] = useState(false);
  const [walletRetry, setWalletRetry] = useState(0);
  const [preview, setPreview] =
    useState<WalletPaymentPreview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!visible || !error) return;
    const timer = setTimeout(() => setError(''), 2000);
    return () => clearTimeout(timer);
  }, [error, visible]);
  useEffect(() => { if (!visible) setError(''); }, [visible]);
  const tier = preview?.customerTier.trim().toUpperCase();
  const showCustomerPlans = visible && !!tier && tier !== 'SUBSCRIBED';
  const [plansLoaded, setPlansLoaded] = useState(false);

  useEffect(() => {
    if (!visible) {
      setPlansLoaded(false);
      return;
    }
    if (!showCustomerPlans || plansLoaded) return;
    let active = true;
    getPlans().then(data => {
      if (!active) return;
      const plans = Array.isArray(data)
        ? data.filter(plan => plan && Number.isFinite(Number(plan.price))).slice(0, 3)
        : [];
      setCustomerPlans(plans.length ? plans : fallbackPlans);
      setPlansLoaded(true);
    });
    return () => { active = false; };
  }, [visible, showCustomerPlans, plansLoaded]);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [paymentStatusMessage, setPaymentStatusMessage] = useState('');
  const [checkoutScript, setCheckoutScript] =
    useState<string | null>(null);

  const walletAnimation = useRef(new Animated.Value(0)).current;

  const checkoutResolve =
    useRef<((result: PaytmJsCheckoutResult) => void) | null>(null);
  const checkoutReject =
    useRef<((error: Error) => void) | null>(null);
  const submitting = useRef(false);
  const attempt = useRef<{ fingerprint: string; key: string; expiredToken?: string } | null>(null);
  const requestId = useRef(0);

  const amountValue = Number(amount.replace(/,/g, ''));
  const enteredWalletAmount = Number(walletAmountInput || 0);


  const validAmount =
    Number.isFinite(amountValue) &&
    amountValue >= MIN_BILL &&
    /^\d+(\.\d{1,2})?$/.test(amount.trim());

  const validWalletAmount =
    Number.isFinite(enteredWalletAmount) &&
    enteredWalletAmount >= 0 &&
    enteredWalletAmount <= (wallet?.availableBalance || 0) &&
    enteredWalletAmount <=
      (Number.isFinite(amountValue) ? amountValue : 0);

  const walletAmount = walletEnabled ? enteredWalletAmount : 0;
  // Done and blur commit immediately. Otherwise wait for a short typing pause.
  useEffect(() => {
    if (!visible || !validAmount || billEntered) return;
    const timer = setTimeout(() => setBillEntered(true), 220);
    return () => clearTimeout(timer);
  }, [visible, amount, validAmount, billEntered]);

  const previewReady = billEntered && validAmount &&
    (!walletEnabled || (!editingWallet && validWalletAmount));

  const maxWalletAmount = Math.min(
    wallet?.availableBalance || 0,
    Number.isFinite(amountValue) ? amountValue : 0,
  );

  // Increased height to prevent the maximum amount hint from being clipped.
  const walletHeight = walletAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, compact ? 195 : 185],
  });

  const walletOpacity = walletAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  useEffect(() => {
    if (!visible || !user?.phone) return;

    let active = true;
    setWalletLoading(true);
    setWalletLoadFailed(false);

    setWallet(null);
    getWalletDetails(user.phone)
      .then(data => {
        if (active) setWallet({ availableBalance: data.balance });
      })
      .catch(e => {
        if (active) {
          setWalletLoadFailed(true);
        }
      })
      .finally(() => {
        if (active) setWalletLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible, user?.phone, walletRetry]);

  useEffect(() => {
    const id = ++requestId.current;
    setPreview(null);
    setPreviewLoading(false);

    const phone = user?.phone;
    if (
      !phone ||
      !visible ||
      !token ||
      !customerId ||
      !merchantId ||
      !previewReady
    ) {
      return;
    }

    setPreviewLoading(true);
    previewWalletPayment(phone, {
      merchantId: Number(merchantId),
      billAmount: amountValue,
      walletAmount,
    })
      .then(data => {
        if (requestId.current === id) {
          setPreview(data);
          setPreviewLoading(false);
          setError('');
        }
      })
      .catch(e => {
        if (requestId.current === id) {
          setPreviewLoading(false);
          setError(e?.code === 'WALLET_AUTH_REQUIRED' ? 'Verify your phone number to access your wallet.' : 'Payment service is unavailable. Tap Continue to Payment to retry.');
        }
      });

    return () => { requestId.current++; };
  }, [
    visible,
    token,
    customerId,
    merchantId,
    amountValue,
    previewReady,
    walletAmount,
    previewAttempt,
    user?.phone,
  ]);

  const handleWalletToggle = () => {
    const nextValue = !walletEnabled;

    setWalletEnabled(nextValue);
    setError('');

    Animated.timing(walletAnimation, {
      toValue: nextValue ? 1 : 0,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    if (!nextValue) {
      setEditingWallet(false);
      setWalletAmountInput('');
    }
  };

  const finishWalletPayment = async (phone: string, initial: WalletPaymentStatus) => {
    let result = initial;
    const deadline = Date.now() + 120000;
    while (result.status === 'PENDING_PAYTM' && Date.now() < deadline) {
      setPaymentStatusMessage('Confirming your payment...');
      await new Promise(resolve => setTimeout(resolve, 4000));
      try { result = await getWalletPayment(phone, result.paymentRef); }
      catch { /* Retain the reference and retry while confirmation is pending. */ }
    }
    setPaymentStatusMessage('');
    if (result.status === 'PENDING_PAYTM') {
      Alert.alert('Payment pending', `We'll update you shortly. Reference: ${result.paymentRef}`);
      return;
    }
    await clearPendingWalletPayment(phone);
    attempt.current = null;
    setWalletRetry(value => value + 1);
    if (result.status === 'PAID') {
      onSuccess(result.billAmount, result.cashback, 'Paytm');
      Alert.alert('Payment successful', `Paid: ${money(result.billAmount)}\nCashback added: ${money(result.cashback)}${result.upiReference ? '\nUPI reference: ' + result.upiReference : ''}`);
      onClose();
    } else {
      setError(result.failureReason || (result.status === 'EXPIRED' ? 'Payment expired. Your held wallet amount will be returned.' : 'Payment failed. Your held wallet amount will be returned.'));
    }
  };

  useEffect(() => {
    if (!visible || !user?.phone) return;
    let active = true;
    const phone = user.phone;
    void readPendingWalletPayment(phone).then(async ref => {
      if (!ref || !active || submitting.current) return;
      submitting.current = true;
      setBusy(true);
      setPaymentStatusMessage('Checking your previous payment...');
      try { await finishWalletPayment(phone, await getWalletPayment(phone, ref)); }
      catch { if (active) setError('Unable to check your previous payment. Reopen this screen to retry.'); }
      finally { submitting.current = false; if (active) { setBusy(false); setPaymentStatusMessage(''); } }
    });
    return () => { active = false; };
  }, [visible, user?.phone]);

  const pay = async () => {
    if (submitting.current) return;
    const phone = user?.phone;
    if (!billEntered || editingWallet) {
      setBillEntered(true);
      setEditingWallet(false);
      return;
    }
    if (!phone || !token || !customerId || !merchantId) {
      setError(
        'Customer or merchant details are missing. Please sign in again.',
      );
      return;
    }

    if (!validAmount) {
      setError('Enter a valid bill amount.');
      return;
    }

    if (walletEnabled && !validWalletAmount) {
      setError('Enter a valid Cashback Wallet amount.');
      return;
    }

    if (walletEnabled && !wallet) {
      setError('Cashback Wallet details are not loaded yet.');
      return;
    }

    if (!preview || preview.billAmount !== amountValue ||
        preview.walletAmount !== walletAmount || preview.merchantId !== Number(merchantId)) {
      if (previewLoading) {
        setError('Calculating payment details. Please wait.');
      } else {
        setError('Retrying payment calculation...');
        setPreviewAttempt(previous => previous + 1);
      }
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError('');
    let checkoutToken: string | undefined;
    let paymentRef: string | undefined;
    let checkoutStarted = false;
    let checkoutSucceeded = false;

    try {
      const existingRef = await readPendingWalletPayment(phone);
      if (existingRef) {
        setPaymentStatusMessage('Checking your previous payment...');
        await finishWalletPayment(phone, await getWalletPayment(phone, existingRef));
        return;
      }
      const request = walletPaymentRequest(preview);
      const fingerprint = JSON.stringify([phone, customerId, request]);
      if (attempt.current?.fingerprint !== fingerprint) {
        attempt.current = { fingerprint, key: await nextWalletPaymentKey() };
      }
      const payment = await createWalletPayment(phone, request, attempt.current.key);
      paymentRef = payment.paymentRef;
      await savePendingWalletPayment(phone, paymentRef);
      if (payment.status === 'PAID') { await finishWalletPayment(phone, payment); return; }
      if (!('paytm' in payment)) throw new Error('Payment details are unavailable.');
      const { orderId, amount: payableAmount } = payment.paytm;
      const txnToken = await resolvePaytmToken(payment.paytm, customerId, attempt.current.expiredToken);
      checkoutToken = txnToken;
      const mid = getPaytmMid(payment.paytm.mid);

      if (!/^[a-zA-Z0-9_-]+$/.test(mid)) {
        throw new Error(
          'Paytm MID is not configured. Set EXPO_PUBLIC_PAYTM_MID.',
        );
      }

      checkoutStarted = true;
      const result =
        Platform.OS === 'web'
          ? await invokePaytmJsCheckout(
              mid,
              orderId,
              txnToken,
              payableAmount,
              isPaytmStaging(),
            )
          : await new Promise<PaytmJsCheckoutResult>(
              (resolve, reject) => {
                checkoutResolve.current = resolve;
                checkoutReject.current = reject;

                setCheckoutScript(
                  createPaytmJsCheckoutScript(
                    mid,
                    orderId,
                    txnToken,
                    payableAmount,
                    isPaytmStaging(),
                  ),
                );
              },
            );

      if (
        result?.STATUS !== 'TXN_SUCCESS' ||
        result.ORDERID !== orderId
      ) {
        throw new Error(
          result?.RESPMSG || 'Paytm payment was not successful.',
        );
      }

      checkoutSucceeded = true;
      setPaymentStatusMessage('Confirming your payment...');
      await finishWalletPayment(phone, await confirmWalletPayment(phone, paymentRef));
    } catch (e: any) {
      if (e instanceof PaytmSessionExpired && attempt.current) {
        attempt.current.expiredToken = checkoutToken;
      }
      if (paymentRef && checkoutStarted && !checkoutSucceeded) {
        try {
          setPaymentStatusMessage('Checking your payment...');
          await finishWalletPayment(phone, await cancelWalletPayment(phone, paymentRef));
        } catch { setError('Payment status is not yet confirmed. Reopen this screen to check it.'); }
      } else {
        setError(paymentRef ? 'Payment is pending. Reopen this screen to check its status.' : (e?.message || 'Unable to start payment.'));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
      setPaymentStatusMessage('');
    }
  };

  const handleCheckoutMessage = (message: string) => {
    try {
      const payload = JSON.parse(message) as {
        type?: string;
        data?: unknown;
      };

      if (payload.type === 'transactionStatus') {
        checkoutResolve.current?.(
          (payload.data || {}) as PaytmJsCheckoutResult,
        );
        checkoutResolve.current = null;
        checkoutReject.current = null;
        setCheckoutScript(null);
      } else if (payload.type === 'error' || payload.type === 'sessionExpired') {
        checkoutReject.current?.(
          payload.type === 'sessionExpired' ? new PaytmSessionExpired() :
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

  const displayedCashback = walletEnabled && validWalletAmount ? walletAmount : 0;
  const displayedBill = Math.max(0, (Number.isFinite(amountValue) ? amountValue : 0) - displayedCashback);

  const canPay = !busy && validAmount && (!walletEnabled || validWalletAmount);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => { if (!submitting.current) onClose(); }}
    >
      <View style={styles.backdrop}>
        <View style={[styles.modalCard, { maxWidth: 390 }]}>
          <View style={styles.handleArea}><View style={styles.topHandle} /></View>

            {/* HEADER */}
            <View style={styles.header}>
              <View style={styles.brandSection}>
                <View style={styles.brandIcon}>
                  <Ionicons name="storefront" size={23} color="#FFFFFF" />
                </View>

                <View>
                  <Text style={styles.headerTitle}>INtown</Text>
                  <Text style={styles.headerSubtitle}>
                    A smarter way to pay
                  </Text>
                </View>
              </View>

              <View style={styles.secureBadge}>
                <Ionicons
                  name="shield-checkmark"
                  size={13}
                  color="#16845E"
                />
                <Text style={styles.secureBadgeText}>SECURE</Text>
              </View>

              <TouchableOpacity
                onPress={onClose}
                disabled={busy}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={21} color="#202020" />
              </TouchableOpacity>
            </View>


          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.planWalletGroup}>
            {showCustomerPlans && <View style={styles.planSection}>
              <View style={styles.planHeader}><Text style={styles.planTitle}><Text style={styles.planDot}>{'\u2022'}</Text>  Customer Plan</Text><Text style={styles.planHint}>Select plan</Text></View>
              <View style={styles.planRow}>{customerPlans.map(plan => {
                const selected = selectedPlanId === plan.id;
                return <TouchableOpacity key={plan.id} style={[styles.planOption, selected && styles.planOptionSelected]} accessibilityRole="button" accessibilityLabel={plan.name + ' ' + plan.duration} accessibilityState={{ selected, disabled: busy }} disabled={busy} onPress={() => setSelectedPlanId(selected ? null : plan.id)} testID={`customer-plan-${plan.id}`}><Text style={[styles.planDuration, selected && styles.planDurationSelected]}>{plan.duration || plan.name}</Text><Text style={styles.planPrice}>{money(Number(plan.price))}</Text></TouchableOpacity>;
              })}</View>
            </View>}

            {/* CASHBACK WALLET */}
            <View style={styles.walletCard}>
              <View style={styles.walletHeader}>
                <View style={styles.walletIcon}>
                  <Ionicons name="wallet" size={20} color="#FF720D" />
                </View>

                <View style={styles.walletTitleContainer}>
                  <Text style={styles.walletTitle}>Cashback Wallet <Text style={styles.walletAvailable}>{wallet ? money(wallet.availableBalance) : walletLoading ? 'Loading...' : 'Unavailable'}</Text></Text>
                  <Text style={styles.walletSubtitle}>
                    Collect cashback and save on every bill
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleWalletToggle}
                  disabled={busy}
                  accessibilityRole="switch"
                  accessibilityLabel="Use Cashback Wallet"
                  accessibilityState={{ checked: walletEnabled, disabled: busy }}
                  testID="wallet-checkbox"
                  activeOpacity={0.8}
                  style={[
                    styles.checkboxButton,
                    walletEnabled && styles.checkboxButtonActive,
                  ]}
                >
                  <View style={styles.toggleThumb} />
                </TouchableOpacity>
              </View>

              {walletLoading && (
                <View style={styles.walletLoading}>
                  <ActivityIndicator color="#FF8A24" size="small" />
                  <Text style={styles.walletLoadingText}>
                    Loading wallet balance...
                  </Text>
                </View>
              )}

              <Animated.View
                pointerEvents={walletEnabled ? 'auto' : 'none'}
                style={[
                  styles.walletAnimated,
                  {
                    height: walletHeight,
                    opacity: walletOpacity,
                  },
                ]}
              >
                <View style={styles.walletDetails}>
                  {/* CASHBACK INPUT */}
                  <View style={styles.walletInputHeading}>
                    <Text style={styles.walletInputLabel}>
                      Cashback amount to use
                    </Text>

                    <TouchableOpacity
                      onPress={() => {
                        setEditingWallet(false);
                        setWalletAmountInput(
                          maxWalletAmount > 0
                            ? String(maxWalletAmount)
                            : '',
                        );
                        setError('');
                      }}
                      disabled={!maxWalletAmount || busy}
                    >
                      <Text style={styles.useMaxText}>USE MAX</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.walletInput}>
                    <Text style={styles.currency}>₹</Text>

                    <TextInput
                      value={walletAmountInput}
                      onBlur={() => setEditingWallet(false)}
                      onSubmitEditing={() => setEditingWallet(false)}
                      onChangeText={value => {
                        if (/^\d*\.?\d{0,2}$/.test(value)) {
                          setEditingWallet(true);
                          setWalletAmountInput(value);
                          setError('');
                        }
                      }}
                      accessibilityLabel="Cashback amount to use"
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor="#9A9A9A"
                      style={styles.inputText}
                      editable={!busy && !!wallet}
                      underlineColorAndroid="transparent"
                      selectionColor="#EF781A"
                    />
                  </View>

                  <Text style={styles.inputHint}>
                    {wallet ? `Maximum usable amount: ${money(maxWalletAmount)}` : walletLoading ? 'Loading your wallet balance...' : 'Wallet balance is unavailable. Verify your wallet and try again.'}
                  </Text>
                  {walletLoadFailed && <TouchableOpacity accessibilityRole="button" onPress={() => setWalletRetry(value => value + 1)} disabled={walletLoading}><Text style={styles.useMaxText}>Retry balance</Text></TouchableOpacity>}
                </View>
              </Animated.View>
            </View>

            </View>

            {/* TOTAL BILL */}
            <View style={styles.billCard}>
              <View style={styles.billContent}>
                <View style={styles.billHeading}>
                  <Text style={styles.sectionTitle}>Total Bill</Text>
                  <View style={styles.requiredBadge}>
                    <Text style={styles.requiredText}>REQUIRED</Text>
                  </View>
                </View>

                <View style={styles.billInput}>
                  <Text style={styles.billCurrency}>₹</Text>

                  <TextInput
                    value={amount}
                    returnKeyType="done"
                    onBlur={() => setBillEntered(true)}
                    onSubmitEditing={() => setBillEntered(true)}
                    onChangeText={value => {
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setBillEntered(false);
                        setAmount(value);
                        setError('');
                      }
                    }}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor="#A0A0A0"
                    style={styles.billInputText}
                    editable={!busy}
                    underlineColorAndroid="transparent"
                    selectionColor="#EF781A"
                  />
                </View>
                {billEntered && amount !== '' && !validAmount && (
                  <Text style={styles.inputHint}>Enter a bill of at least {money(MIN_BILL)}.</Text>
                )}
              </View>
            </View>

              <View accessibilityLiveRegion="polite" style={styles.estimatedCashback}>
                <View style={{ flex: 1 }}><Text style={styles.estimateLabel}>Cashback to wallet</Text></View>
                {preview ? <SlidingCashbackAmount value={preview.cashback} /> : (
                  <Text style={styles.estimateLabel}>{previewLoading ? 'Calculating...' : '\u2014'}</Text>
                )}
              </View>

            {/* PAYMENT SUMMARY */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryHeading}>
                <View style={styles.summaryIcon}>
                  <Ionicons name="receipt" size={20} color="#EF781A" />
                </View>

                <View style={styles.summaryTitleContainer}>
                  <Text style={styles.summaryTitle}>
                    Payment Summary
                  </Text>
                  <Text style={styles.summarySubtitle}>
                    Review your payment details
                  </Text>
                </View>

              </View>

             
              <View style={styles.summaryRows}>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryLeft}>
                    <Text style={styles.summaryLabel}>
                      Cashback Used
                    </Text>
                  </View>

                  <Text style={styles.cashbackValue}>
                    − {money(displayedCashback)}
                  </Text>
                </View>

                <View style={styles.summaryDivider} />

                <View style={styles.summaryRow}>
                  <View style={styles.summaryLeft}>
                    <Text style={styles.summaryLabel}>Total Bill</Text>
                  </View>

                  <Text style={styles.summaryValue}>
                    {money(displayedBill)}
                  </Text>
                </View>
              </View>
            </View>

            {/* PAYTM CHECKOUT */}
            {checkoutScript && Platform.OS !== 'web' && (
              <View style={styles.checkoutWebView}>
                <WebView
                  source={{
                    baseUrl: getPaytmCheckoutHost(isPaytmStaging()) + '/',
                    html: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><script>${checkoutScript.replace(/<\//g, '<\\/')}</script></body>`,
                  }}
                  originWhitelist={['*']}
                  javaScriptEnabled
                  domStorageEnabled
                  thirdPartyCookiesEnabled
                  sharedCookiesEnabled
                  allowsInlineMediaPlayback
                  mixedContentMode="never"
                  onMessage={event =>
                    handleCheckoutMessage(event.nativeEvent.data)
                  }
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
          </ScrollView>
          <View style={styles.footer}>
            {!!paymentStatusMessage && <Text accessibilityLiveRegion="polite" style={{ color: '#425773', textAlign: 'center' }}>{paymentStatusMessage}</Text>}
            {/* PAY BUTTON */}
            <TouchableOpacity
              onPress={() => void pay()}
              disabled={!canPay || previewLoading}
              activeOpacity={0.85}
              style={[styles.payButton, !canPay && styles.disabled]}
              testID="pay-bill-button"
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <View style={styles.payIcon}>
                    <Ionicons
                      name="lock-closed"
                      size={17}
                      color="#FFFFFF"
                    />
                  </View>

                  <Text style={styles.payButtonText}>
                    {validAmount && !preview && !error ? (previewLoading ? 'Calculating...' : 'Preview Payment') : 'Continue to Payment'}
                  </Text>

                  <Ionicons
                    name="arrow-forward"
                    size={23}
                    color="#FFFFFF"
                  />
                </>
              )}
            </TouchableOpacity>

            {/* SECURE FOOTER */}
            <View style={styles.secureNote}>
              <Ionicons
                name="shield-checkmark"
                size={15}
                color="#16845E"
              />
              <Text style={styles.disclaimer}>
                Secure payment powered by Paytm
              </Text>
            </View>

          </View>
          {!!error && <View pointerEvents="none" style={styles.errorOverlay}><View style={styles.errorPopup} accessibilityRole="alert" accessibilityLiveRegion="assertive"><Ionicons name="alert-circle-outline" size={20} color="#B42318" /><Text style={styles.errorPopupText}>{error}</Text></View></View>}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  handleArea: { backgroundColor: '#FFFFFF', paddingTop: 12, paddingBottom: 12 },
  planDot: { color: '#FF720D' },
  planWalletGroup: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#FFF9F1', elevation: 2 },
  planSection: { backgroundColor: '#FFF9F1', padding: 16 },
  errorOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, zIndex: 100 },
  errorPopup: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 330, backgroundColor: '#FFF', borderColor: '#FECACA', borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, elevation: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  errorPopupText: { flexShrink: 1, color: '#B42318', fontSize: 13, fontWeight: '600' },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 20 : 12, gap: 12, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#EEF1F5' },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  planTitle: { color: '#14213B', fontSize: 14, fontWeight: '700' },
  planHint: { color: '#F36F08', fontSize: 10, backgroundColor: '#FFF0DF', borderWidth: 1, borderColor: '#FFD3A5', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  planRow: { flexDirection: 'row', gap: 8 },
  planOption: { flex: 1, minHeight: 62, borderWidth: 1, borderColor: '#DCE4EE', backgroundColor: '#FFF', borderRadius: 12, padding: 10, alignItems: 'center', justifyContent: 'center' },
  planOptionSelected: { borderColor: '#FF720D', borderWidth: 2 },
  planDurationSelected: { color: '#FF720D' },
  planDuration: { color: '#64748B', fontSize: 11, textAlign: 'center' },
  planPrice: { color: '#14213B', fontWeight: '700', fontSize: 14, marginTop: 4 },
  planLink: { paddingVertical: 8 },
  planLinkText: { color: '#F36F08', fontWeight: '700' },
  walletAvailable: { color: '#72E4B5', fontSize: 12, fontWeight: '700' },
  estimatedCashback: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#EAFBF3', borderRadius: 12, padding: 14, marginBottom: 16 },
  estimateLabel: { color: '#166047', fontSize: 12, fontWeight: '600' },
  estimateValue: { color: '#008A58', fontSize: 14, fontWeight: '700' },
  cashbackAmountWindow: { minWidth: 90, height: 24, overflow: 'hidden', justifyContent: 'center', alignItems: 'flex-end' },
  cashbackAmountLayer: { position: 'absolute', right: 0, top: 2, textAlign: 'right' },
  estimateNote: { color: '#64748B', fontSize: 10, marginTop: -7 },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.68)',
  },

  modalCard: {
    width: '100%',
    backgroundColor: '#F6F8FB',
    borderTopLeftRadius: 29,
    borderTopRightRadius: 29,
    maxHeight: '95%',
    overflow: 'hidden',
    paddingTop: 0,
    paddingHorizontal: 0,
    paddingBottom: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 25,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 15,
  },

  topHandle: {
    width: 42,
    height: 4,
    borderRadius: 5,
    backgroundColor: '#DFE5ED',
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F5',
  },

  brandSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },

  brandIcon: {
    width: 45,
    height: 45,
    borderRadius: 15,
    backgroundColor: '#EF781A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#171717',
    letterSpacing: -0.5,
  },

  headerSubtitle: {
    fontSize: 10,
    color: '#777777',
    marginTop: 3,
    fontWeight: '500',
  },

  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDFBF5',
    borderWidth: 1,
    borderColor: '#A9F0CF',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
    marginRight: 9,
  },

  secureBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#16845E',
    letterSpacing: 0.5,
  },

  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 20,
    backgroundColor: '#F0F4F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  banner: {
    minHeight: 115,
    borderRadius: 19,
    backgroundColor: '#FFF0E2',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 17,
    paddingRight: 5,
    overflow: 'hidden',
  },

  bannerTextContainer: {
    flex: 1,
    zIndex: 1,
  },

  bannerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#E96F13',
    letterSpacing: -0.6,
  },

  bannerSubtitle: {
    fontSize: 10,
    color: '#454545',
    marginTop: 6,
    lineHeight: 15,
    maxWidth: 155,
  },

  bannerBasket: {
    width: '48%',
    height: 112,
    marginLeft: -3,
  },

  walletCard: {
    backgroundColor: '#101A30',
    borderRadius: 0,
    padding: 15,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#101A30',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },

  walletHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  walletIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#3B2929',
    borderWidth: 1,
    borderColor: '#8D410B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  walletTitleContainer: {
    flex: 1,
  },

  walletTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  walletSubtitle: {
    fontSize: 9,
    color: '#D0D0D0',
    marginTop: 4,
  },

  checkboxButton: {
    width: 44,
    height: 25,
    borderRadius: 15,
    padding: 3,
    backgroundColor: '#40506A',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  checkboxButtonActive: { backgroundColor: '#EF781A', alignItems: 'flex-end' },
  toggleThumb: { width: 19, height: 19, borderRadius: 10, backgroundColor: '#FFFFFF' },

  walletLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 14,
  },

  walletLoadingText: {
    fontSize: 10,
    color: '#FFFFFF',
  },

  walletAnimated: {
    overflow: 'hidden',
  },

  // Added bottom padding and spacing for the maximum usable amount.
  walletDetails: {
    marginTop: 13,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#414141',
    gap: 12,
  },

  balanceCard: {
    minHeight: 91,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },

  balanceInfo: {
    flex: 1,
    zIndex: 1,
  },

  balanceLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#555555',
  },

  balanceValue: {
    fontSize: 25,
    fontWeight: '700',
    color: '#171717',
    marginTop: 3,
  },

  compactBalanceValue: {
    fontSize: 21,
  },

  // Available badge removed; AVAILABLE BALANCE is sufficient.

  coinsImage: {
    width: 112,
    height: 82,
    marginLeft: 4,
  },

  walletInputHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  walletInputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  useMaxText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FF9A3D',
  },

  walletInput: {
    minHeight: 47,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0B17C',
    borderRadius: 12,
    paddingHorizontal: 13,
    backgroundColor: '#FFFFFF',
  },

  currency: {
    fontSize: 19,
    fontWeight: '700',
    color: '#EF781A',
  },

  inputText: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 0,
    fontSize: 16,
    fontWeight: '800',
    color: '#171717',
    borderWidth: 0,
    outlineStyle: 'none',
  } as any,

  inputHint: {
    fontSize: 10,
    color: '#E2E2E2',
    marginTop: 2,
    marginBottom: 5,
    lineHeight: 16,
  },

  billCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF0F4',
    borderRadius: 19,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 105,
  },

  billImageWrap: {
    width: 83,
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },

  billCoinsImage: {
    width: 82,
    height: 78,
  },

  billContent: {
    flex: 1,
    gap: 9,
  },

  billHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#171717',
  },

  requiredBadge: {
    backgroundColor: '#FFE4CE',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },

  requiredText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#E87516',
    letterSpacing: 0.3,
  },

  billInput: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.3,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F7F9FC',
  },

  billCurrency: {
    fontSize: 22,
    fontWeight: '700',
    color: '#EF781A',
  },

  billInputText: {
    flex: 1,
    paddingHorizontal: 9,
    paddingVertical: 0,
    fontSize: 21,
    fontWeight: '700',
    color: '#171717',
    borderWidth: 0,
    outlineStyle: 'none',
  } as any,

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF1F5',
    borderRadius: 19,
    padding: 14,
    gap: 13,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },

  summaryHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 49,
  },

  summaryIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFF0E3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  summaryTitleContainer: {
    flex: 1,
  },

  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#171717',
  },

  summarySubtitle: {
    fontSize: 9,
    color: '#777777',
    marginTop: 3,
  },

  summaryBasket: {
    width: 83,
    height: 58,
  },

  summaryRows: {
    backgroundColor: '#F7F9FC',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },

  summaryRow: {
    minHeight: 47,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 5,
  },

  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },

  summarySmallIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#E9F6ED',
    alignItems: 'center',
    justifyContent: 'center',
  },

  summarySmallIconOrange: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFF0E3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  summaryLabel: {
    fontSize: 11,
    color: '#333333',
    fontWeight: '700',
  },

  cashbackValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#16845E',
  },

  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#171717',
  },

  summaryDivider: {
    height: 1,
    backgroundColor: '#EAEAEA',
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF1F0',
    borderWidth: 1,
    borderColor: '#F9D4D1',
    borderRadius: 11,
    padding: 11,
  },

  error: {
    flex: 1,
    fontSize: 10,
    color: '#B42318',
    fontWeight: '600',
  },

  payButton: {
    minHeight: 57,
    borderRadius: 17,
    backgroundColor: '#F36F08',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 17,
    shadowColor: '#E87516',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },

  payIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FF963D',
    alignItems: 'center',
    justifyContent: 'center',
  },

  payButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
  },

  disabled: {
    opacity: 0.48,
    shadowOpacity: 0,
    elevation: 0,
  },

  secureNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  disclaimer: {
    fontSize: 10,
    color: '#777777',
    fontWeight: '600',
  },

  checkoutWebView: {
    height: 520,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
  },
});
