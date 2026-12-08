import { useINCoinsStore } from '../store/incoinsStore';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';
import {
  INTOWN_API_BASE,
} from '../utils/api';
import { CHECKOUT_LOGO } from '../utils/branding';
import { loadRazorpayWebScript, openRazorpayWeb } from '../utils/razorpayWeb';
import { getCustomerCashWallet } from '../utils/commissionApi';

const RAZORPAY_KEY_ID = 'rzp_live_RrNfvARmKIkZ7C';
const SHOP_SUBSCRIPTION_PLAN = 'MONTHLY';

interface PaymentModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (
    amount: number,
    savings: number,
    paymentMethod: string
  ) => void;
  merchantId?: string | number;
  customerId?: string | number;
  customerPhone?: string;
  merchantName?: string;
  redirectTo?: string;
  upiOnly?: boolean;
}

export default function PaymentModal({
  visible,
  onClose,
  onSuccess,
  merchantId,
  customerId,
  customerPhone,
  merchantName,
  redirectTo,
  upiOnly = false,
}: PaymentModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const token = useAuthStore(state => state.token);

  const [amount, setAmount] = useState('');
  const [instantSavingsInput, setInstantSavingsInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showPaymentChooser, setShowPaymentChooser] = useState(false);
  const [isWalletSelected, setIsWalletSelected] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [isWalletLoading, setIsWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [displayedBillTotal, setDisplayedBillTotal] = useState(0);

  const parseAmount = (value: string): number => {
    const normalized = value.replace(/,/g, '').trim();
    return parseFloat(normalized || '0');
  };

  const amountValue = parseAmount(amount);
  const intownPrice = upiOnly ? amountValue : parseAmount(instantSavingsInput);
  const intownSavings = Math.max(0, amountValue - intownPrice);
  const finalPaidAmount = upiOnly ? amountValue : intownPrice;

  useEffect(() => {
    if (!visible || !upiOnly) return;

    setIsWalletSelected(false);
    setWalletBalance(null);
    setWalletError('');
    if (!token || !customerId) {
      setWalletError('Sign in to load your Cash Wallet balance.');
      return;
    }

    let cancelled = false;
    setIsWalletLoading(true);
    void getCustomerCashWallet(customerId, token)
      .then(wallet => {
        const availableBalance = Number(wallet.availableBalance);
        if (!Number.isFinite(availableBalance) || availableBalance < 0) {
          throw new Error('The Cash Wallet balance returned by the server is invalid.');
        }
        if (!cancelled) setWalletBalance(availableBalance);
      })
      .catch(error => {
        if (!cancelled) {
          setWalletBalance(null);
          const message = String(error?.message || '');
          setWalletError(
            /\bnot found\b|\b404\b/i.test(message)
              ? 'Cash Wallet balance is unavailable.'
              : message || 'Could not load your Cash Wallet balance.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsWalletLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [customerId, token, upiOnly, visible]);

  useEffect(() => {
    const enteredAmount = Number.parseFloat(amount.replace(/,/g, '').trim() || '0');
    const safeEnteredAmount = Number.isFinite(enteredAmount) ? enteredAmount : 0;
    const selectedWalletAmount = isWalletSelected ? walletBalance || 0 : 0;
    setDisplayedBillTotal(Number((safeEnteredAmount + selectedWalletAmount).toFixed(2)));
  }, [amount, isWalletSelected, walletBalance]);

  const validatePaymentInputs = (requirePositivePayable = false) => {
    if (
      (!upiOnly && !amount) ||
      !Number.isFinite(amountValue) ||
      amountValue <= 0
    ) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount');
      return false;
    }

    if (
      !Number.isFinite(intownPrice) ||
      intownPrice < 0 ||
      intownPrice > amountValue
    ) {
      Alert.alert(
        'Invalid INtown Price',
        'INtown Price must be between 0 and Total Price'
      );
      return false;
    }

    if (
      !Number.isFinite(finalPaidAmount) ||
      finalPaidAmount < 0 ||
      (requirePositivePayable && finalPaidAmount < 1)
    ) {
      Alert.alert(
        'Invalid Total',
        requirePositivePayable
          ? 'Total payable must be at least ₹1'
          : 'Total payable must be 0 or more'
      );
      return false;
    }

    const merchantIdValue = Number(merchantId);
    if (
      !merchantId ||
      !Number.isFinite(merchantIdValue) ||
      merchantIdValue <= 0
    ) {
      Alert.alert(
        'Missing Merchant',
        'Merchant details not available. Please go back and try again.'
      );
      return false;
    }

    const customerIdValue = Number(customerId);
    if (
      !customerId ||
      !Number.isFinite(customerIdValue) ||
      customerIdValue <= 0
    ) {
      Alert.alert(
        'Missing Customer',
        'Please register as a customer first to make payments.'
      );
      return false;
    }

    return true;
  };

  const handlePayNow = async () => {
    if (!validatePaymentInputs()) return;

    const merchantIdValue = Number(merchantId);
    const customerIdValue = Number(customerId);

    setIsSubmitting(true);

    try {
      const payload = {
        customerId: customerIdValue,
        merchantId: merchantIdValue,
        totalPrice: amountValue,
        inTownPrice: intownPrice,
        inTownSavings: intownSavings > 0 ? intownSavings : 0,
        payablePrice: finalPaidAmount,
      };

      console.log('=== PAYMENT API CALL ===');
      console.log('Payload:', JSON.stringify(payload));

      const MAX_RETRIES = 3;

      let lastError: any = null;
      let lastData: any = null;
      let lastStatus = 0;
      let transactionCreated = false;

      for (
        let attempt = 1;
        attempt <= MAX_RETRIES;
        attempt++
      ) {
        let timeout: ReturnType<typeof setTimeout> | undefined;

        try {
          console.log(
            `=== PAYMENT ATTEMPT ${attempt}/${MAX_RETRIES} ===`
          );

          const controller = new AbortController();

          timeout = setTimeout(
            () => controller.abort(),
            15000
          );

          const res = await fetch(
            `${INTOWN_API_BASE}/transactions/`,
            {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
              signal: controller.signal,
            }
          );

          lastStatus = res.status;

          lastData = await res.json().catch(() => ({}));

          console.log(
            `Attempt ${attempt} - Status:`,
            res.status,
            'Data:',
            JSON.stringify(lastData)
          );

          const isSuccess = res.ok;

          if (isSuccess) {
            transactionCreated = true;
            break;
          }

          lastError = {
            status: res.status,
            data: lastData,
          };

          // Do not retry validation or not-found errors.
          if (
            res.status === 400 ||
            res.status === 404
          ) {
            break;
          }

          if (attempt < MAX_RETRIES) {
            await new Promise((resolve) =>
              setTimeout(resolve, 1000 * attempt)
            );
          }
        } catch (fetchErr: any) {
          console.log(
            `Attempt ${attempt} error:`,
            fetchErr?.name,
            fetchErr?.message
          );

          lastError = fetchErr;

          if (attempt < MAX_RETRIES) {
            await new Promise((resolve) =>
              setTimeout(resolve, 1000 * attempt)
            );
          }
        } finally {
          if (timeout) {
            clearTimeout(timeout);
          }
        }
      }

      if (!transactionCreated) {
        if (lastError?.name === 'AbortError') {
          Alert.alert(
            'Payment Failed',
            'Request timed out. Please check your internet and try again.'
          );
        } else if (
          lastError?.message === 'Network request failed' ||
          lastError?.message === 'Network Error'
        ) {
          Alert.alert(
            'Payment Failed',
            'No internet connection. Please check your network and try again.'
          );
        } else {
          const errorMsg =
            lastData?.message ||
            lastData?.error ||
            (lastStatus === 404
              ? 'Unable to complete the payment. Please try again.'
              : lastStatus === 400
                ? 'Invalid payment details. Please check and try again.'
                : 'Server error. Please try again later.');

          Alert.alert('Payment Failed', errorMsg);
        }

        return;
      }

      // INCoins are credited by the backend only after merchant approval.
      setShowSuccess(true);
    } catch (error: any) {
      console.error(
        'Payment unexpected error:',
        error?.name,
        error?.message
      );

      Alert.alert(
        'Payment Failed',
        'Something went wrong. Please check your transaction status before trying again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSuccessOk = () => {
    setShowSuccess(false);
    setShowPaymentChooser(true);
  };

  const handleCashPayment = () => {
    const savedAmount = amountValue;
    const savedSavings =
      intownSavings > 0 ? intownSavings : 0;

    void useINCoinsStore.getState().refresh();
    onSuccess(savedAmount, savedSavings, 'Cash');

    setAmount('');
    setInstantSavingsInput('');
    setShowPaymentChooser(false);
    onClose();

    router.replace(
      (redirectTo || '/member-dashboard') as any
    );
  };

  const handleRazorpayPayment = async () => {
    if (!amount.trim() || !Number.isFinite(amountValue) || amountValue <= 0) {
      Alert.alert('Enter Amount', 'Please enter an amount to pay.');
      return;
    }

    const normalizedAmount = amount.replace(/,/g, '').trim();
    if (!/^\d+(\.\d{0,2})?$/.test(normalizedAmount)) {
      Alert.alert('Invalid Amount', 'Enter an amount with no more than two decimal places.');
      return;
    }
    if (!validatePaymentInputs(true)) return;

    const customerIdValue = Number(customerId);
    const merchantIdValue = Number(merchantId);
    const description = `INtown payment at ${merchantName || 'Shop'}`;
    let checkoutOpened = false;
    let paymentVerified = false;
    setIsSubmitting(true);

    try {
      const createOrderRes = await fetch(`${INTOWN_API_BASE}/payment/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          customerId: customerIdValue,
          amount: finalPaidAmount,
          subscriptionPlan: SHOP_SUBSCRIPTION_PLAN,
          description,
          notes: {
            type: 'CUSTOMER_SHOP_PAYMENT',
            paymentMethod: 'upi',
            customerId: String(customerIdValue),
            merchantId: String(merchantIdValue),
            totalPrice: String(amountValue),
            inTownPrice: String(intownPrice),
            inTownSavings: String(Math.max(0, intownSavings)),
            payablePrice: String(finalPaidAmount),
          },
        }),
      });

      const orderData = await createOrderRes.json().catch(() => ({}));
      if (!createOrderRes.ok) {
        throw new Error(
          orderData.message ||
          orderData.error ||
          `Order creation failed (${createOrderRes.status})`
        );
      }

      const orderAmount = Number(orderData.amount ?? finalPaidAmount);
      if (!orderData.razorpayOrderId || !Number.isFinite(orderAmount) || orderAmount <= 0) {
        throw new Error('Razorpay order response is missing valid payment details.');
      }

      const razorpayOptions = {
        description,
        image: CHECKOUT_LOGO,
        currency: orderData.currency || 'INR',
        key: orderData.keyId || RAZORPAY_KEY_ID,
        amount: String(Math.round(orderAmount * 100)),
        name: 'INtown',
        order_id: orderData.razorpayOrderId,
        prefill: { contact: customerPhone || '', name: '' },
        method: { upi: true },
        ...(Platform.OS === 'web'
          ? {
              config: {
                display: {
                  blocks: {
                    upi_only: {
                      name: 'Pay via UPI',
                      instruments: [{ method: 'upi' }],
                    },
                  },
                  sequence: ['block.upi_only'],
                  preferences: { show_default_blocks: false },
                },
              },
            }
          : {}),
        theme: { color: '#FF8A00' },
      };

      let paymentResponse: any;
      if (upiOnly) onClose();
      if (Platform.OS === 'web') {
        const loaded = await loadRazorpayWebScript();
        if (!loaded) throw new Error('Unable to load Razorpay. Please check your internet connection.');
        checkoutOpened = true;
        paymentResponse = await openRazorpayWeb(razorpayOptions);
      } else {
        let RazorpayCheckout: any;
        try {
          RazorpayCheckout = require('react-native-razorpay').default;
        } catch {
          throw new Error('Payment module not available. Please update the app.');
        }
        checkoutOpened = true;
        paymentResponse = await RazorpayCheckout.open(razorpayOptions);
      }

      const verifyRes = await fetch(`${INTOWN_API_BASE}/payment/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          razorpayPaymentId: paymentResponse.razorpay_payment_id,
          razorpayOrderId: paymentResponse.razorpay_order_id,
          razorpaySignature: paymentResponse.razorpay_signature,
          amount: orderAmount,
          subscriptionPlan: SHOP_SUBSCRIPTION_PLAN,
          customerId: customerIdValue,
        }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || verifyData?.status === 'FAILED') {
        throw new Error(verifyData?.message || 'Payment verification failed.');
      }
      paymentVerified = true;

      const transactionRes = await fetch(`${INTOWN_API_BASE}/transactions/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          customerId: customerIdValue,
          merchantId: merchantIdValue,
          totalPrice: amountValue,
          inTownPrice: intownPrice,
          inTownSavings: Math.max(0, intownSavings),
          payablePrice: finalPaidAmount,
        }),
      });
      const transactionData = await transactionRes.json().catch(() => ({}));
      if (!transactionRes.ok) {
        Alert.alert(
          'Payment Verified',
          transactionData.message ||
            'Your payment was verified, but the shop transaction could not be recorded. Please contact support before trying again.'
        );
        return;
      }

      void useINCoinsStore.getState().refresh();
      onSuccess(amountValue, Math.max(0, intownSavings), paymentResponse.method || 'UPI');
      setAmount('');
      setInstantSavingsInput('');
      Alert.alert(
        'Payment Successful',
        'Your payment was verified and submitted to the merchant for approval.',
        [{ text: 'OK', onPress: () => {
          onClose();
          router.replace((redirectTo || '/member-dashboard') as any);
        } }]
      );
    } catch (error: any) {
      console.error('Razorpay shop payment error:', error);
      if (error?.code === 'PAYMENT_CANCELLED' || String(error?.description || '').toLowerCase().includes('cancel')) {
        Alert.alert('Payment Cancelled', 'You cancelled the payment. You can try again anytime.');
      } else if (paymentVerified) {
        Alert.alert(
          'Payment Verified',
          'Your payment was verified, but the shop transaction could not be confirmed. Please contact support before trying again.'
        );
      } else if (checkoutOpened) {
        Alert.alert(
          'Payment Status Uncertain',
          'Razorpay opened, but payment verification did not complete. Check your payment status before trying again.'
        );
      } else {
        Alert.alert('Payment Failed', error?.message || 'Unable to start Razorpay checkout.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDismiss = () => {
    Keyboard.dismiss();
    setShowSuccess(false);
    setShowPaymentChooser(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleDismiss}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          {upiOnly ? (
            <View style={styles.chooserContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Pay with Razorpay</Text>
                <TouchableOpacity onPress={handleDismiss}>
                  <Ionicons name="close" size={28} color="#666" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.walletCheckboxRow}
                onPress={() => setIsWalletSelected(selected => !selected)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isWalletSelected }}
                testID="wallet-checkbox"
              >
                <Ionicons
                  name={isWalletSelected ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={isWalletSelected ? '#2E7D32' : '#666'}
                />
                <Text style={styles.walletCheckboxLabel}>Use Cash Wallet</Text>
                {isWalletLoading ? <ActivityIndicator size="small" color="#FF8A00" /> : null}
              </TouchableOpacity>

              <View style={styles.amountSection}>
                <Text style={styles.label}>Total amount</Text>
                <View style={styles.amountInputWrapper}>
                  <Text style={styles.amountPrefix}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="Enter amount"
                    keyboardType="decimal-pad"
                    placeholderTextColor="#999"
                    accessibilityLabel="Total amount"
                    testID="payment-amount-input"
                  />
                </View>
              </View>

              {!!walletError && <Text style={styles.walletCheckboxNote}>{walletError}</Text>}
              <View style={styles.walletTotalSummary}>
                <View style={styles.walletTotalRow}>
                  <Text style={styles.walletTotalLabel}>Wallet balance</Text>
                  <Text style={styles.walletTotalValue}>
                    ₹{(walletBalance ?? 0).toFixed(2)}
                  </Text>
                </View>
                <View style={styles.walletTotalRow}>
                  <Text style={styles.walletTotalLabel}>Total bill</Text>
                  <Text style={styles.walletTotalValue}>₹{displayedBillTotal.toFixed(2)}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.payButton, isSubmitting && styles.payButtonDisabled]}
                onPress={handleRazorpayPayment}
                disabled={isSubmitting}
                testID="pay-bill-button"
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.payButtonText}>Pay Bill</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : showSuccess ? (
            <View style={styles.successContainer}>
              <View style={styles.successIconWrap}>
                <Ionicons
                  name="time-outline"
                  size={64}
                  color="#FF8A00"
                />
              </View>

              <Text style={styles.successTitle}>
                INCoins under review
              </Text>

              <Text style={styles.successMessage}>
                Your transaction has been submitted. Your INCoins are in progress and will be added after the merchant approves.
              </Text>

              <TouchableOpacity
                style={styles.successButton}
                onPress={handleSuccessOk}
              >
                <Text style={styles.successButtonText}>
                  OK
                </Text>
              </TouchableOpacity>
            </View>
          ) : showPaymentChooser ? (
            <View style={styles.chooserContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Pay with
                </Text>

                <TouchableOpacity onPress={handleDismiss}>
                  <Ionicons
                    name="close"
                    size={28}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.chooserSubtitle}>
                Amount: ₹
                {Number.isFinite(finalPaidAmount) &&
                finalPaidAmount >= 0
                  ? finalPaidAmount.toFixed(2)
                  : '0.00'}
              </Text>

              <TouchableOpacity
                style={styles.chooserOption}
                onPress={handleCashPayment}
                testID="pay-cash-option"
              >
                <View style={styles.chooserIconWrap}>
                  <Ionicons
                    name="cash-outline"
                    size={28}
                    color="#2E7D32"
                  />
                </View>

                <View style={styles.chooserTextWrap}>
                  <Text style={styles.chooserOptionTitle}>
                    Cash
                  </Text>

                  <Text style={styles.chooserOptionDesc}>
                    Pay with cash at the store
                  </Text>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={22}
                  color="#999"
                />
              </TouchableOpacity>

            </View>
          ) : (
            <ScrollView
              style={styles.paymentScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Payment
                </Text>

                <TouchableOpacity onPress={handleDismiss}>
                  <Ionicons
                    name="close"
                    size={28}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.amountSection}>
                <Text style={styles.label}>
                  Total Price
                </Text>

                <View style={styles.amountInputWrapper}>
                  <Text style={styles.amountPrefix}>₹</Text>

                  <TextInput
                    style={styles.amountInput}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="Enter total price"
                    keyboardType="decimal-pad"
                    placeholderTextColor="#999"
                    accessibilityLabel="Total price"
                    testID="payment-total-price-input"
                  />
                </View>
              </View>

              <View style={styles.amountSection}>
                <Text style={styles.label}>
                  INtown Price
                </Text>

                <View style={styles.amountInputWrapper}>
                  <Text style={styles.amountPrefix}>₹</Text>

                  <TextInput
                    style={styles.amountInput}
                    value={instantSavingsInput}
                    onChangeText={setInstantSavingsInput}
                    placeholder="Enter INtown price"
                    keyboardType="decimal-pad"
                    placeholderTextColor="#999"
                    accessibilityLabel="INtown price"
                    testID="payment-intown-price-input"
                  />
                </View>
              </View>

              {amountValue > 0 &&
              intownPrice > 0 &&
              intownSavings > 0 ? (
                <View style={styles.savingsSection}>
                  <View style={styles.savingsRow}>
                    <Text style={styles.savingsLabel}>
                      INtown Savings
                    </Text>

                    <Text style={styles.savingsValue}>
                      ₹{intownSavings.toFixed(2)}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.savingsSection}>
                <View style={styles.savingsRow}>
                  <Text style={styles.totalLabel}>
                    Total Payable
                  </Text>

                  <Text style={styles.totalInput}>
                    ₹
                    {Number.isFinite(finalPaidAmount) &&
                    finalPaidAmount >= 0
                      ? finalPaidAmount.toFixed(2)
                      : '0.00'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.payButton,
                  isSubmitting && styles.payButtonDisabled,
                ]}
                onPress={handlePayNow}
                disabled={isSubmitting}
              >
                <Text style={styles.payButtonText}>
                  {isSubmitting ? 'Processing...' : 'Submit'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16,
  },
  scrollContent: {
    paddingBottom: 0,
  },
  paymentScroll: {
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  amountSection: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  amountInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  amountPrefix: {
    fontSize: 20,
    flexShrink: 0,
    fontWeight: 'bold',
    color: '#1A1A1A',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    paddingHorizontal: 0,
    paddingVertical: 14,
    fontSize: 18,
    fontWeight: '600',
    includeFontPadding: false,
    color: '#1A1A1A',
    textAlign: 'left',
    ...(Platform.OS === 'web'
      ? { outlineStyle: 'none' as any }
      : {}),
  },
  savingsSection: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  savingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  savingsLabel: {
    fontSize: 14,
    color: '#2E7D32',
    fontWeight: '600',
  },
  savingsValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1B5E20',
  },
  totalInput: {
    minWidth: 100,
    textAlign: 'right',
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1B5E20',
    paddingVertical: 0,
  },
  payButton: {
    backgroundColor: '#FF8A00',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  payButtonDisabled: {
    opacity: 0.7,
  },
  payButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  successIconWrap: {
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 8,
  },
  successMessage: {
    fontSize: 14,
    color: '#555',
    textAlign: 'center',
    marginBottom: 20,
  },
  successButton: {
    backgroundColor: '#FF8A00',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 32,
  },
  successButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  chooserContainer: {
    paddingVertical: 8,
  },
  chooserSubtitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 20,
  },
  chooserOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F8F8',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  chooserIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  chooserTextWrap: {
    flex: 1,
  },
  chooserOptionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  chooserOptionDesc: {
    fontSize: 13,
    color: '#777',
    marginTop: 2,
  },
  walletCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 4,
  },
  walletCheckboxLabel: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  walletCheckboxNote: {
    color: '#666',
    fontSize: 12,
    marginBottom: 12,
  },
  walletTotalSummary: {
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    paddingTop: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  walletTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  walletTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  walletTotalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1B5E20',
  },
});
