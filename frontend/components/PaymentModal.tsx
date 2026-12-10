import { useINCoinsStore } from '../store/incoinsStore';
import CommissionPaymentModal from './CommissionPaymentModal';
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

import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { INTOWN_API_BASE } from '../utils/api';
import {
  createPaytmOrderId,
  getPaytmCallbackUrl,
  getPaytmMid,
  initiatePaytmPayment,
  isPaytmStaging,
  verifyPaytmPayment,
} from '../utils/paytmPayment';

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
  merchantName,
  redirectTo,
  upiOnly = false,
}: PaymentModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [amount, setAmount] = useState('');
  const [instantSavingsInput, setInstantSavingsInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showPaymentChooser, setShowPaymentChooser] = useState(false);

  if (upiOnly) {
    return (
      <CommissionPaymentModal
        visible={visible}
        onClose={onClose}
        onSuccess={onSuccess}
        merchantId={merchantId}
        customerId={customerId}
        merchantName={merchantName}
      />
    );
  }

  const parseAmount = (value: string): number => {
    const normalized = value.replace(/,/g, '').trim();
    return parseFloat(normalized || '0');
  };

  const amountValue = parseAmount(amount);
  const intownPrice = upiOnly ? amountValue : parseAmount(instantSavingsInput);
  const intownSavings = Math.max(0, amountValue - intownPrice);
  const finalPaidAmount = upiOnly ? amountValue : intownPrice;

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

  const handlePaytmPayment = async () => {
    if (!Number.isFinite(finalPaidAmount) || finalPaidAmount <= 0) {
      Alert.alert('Enter Amount', 'Please enter an amount to pay.');
      return;
    }

    const normalizedAmount = String(finalPaidAmount);
    if (!/^\d+(\.\d{0,2})?$/.test(normalizedAmount)) {
      Alert.alert('Invalid Amount', 'Enter an amount with no more than two decimal places.');
      return;
    }
    if (!validatePaymentInputs()) return;

    const merchantIdValue = Number(merchantId);
    const customerIdValue = Number(customerId);
    if (!Number.isSafeInteger(merchantIdValue) || merchantIdValue <= 0) {
      Alert.alert('Missing Merchant', 'Merchant details are not available for this payment.');
      return;
    }
    if (!Number.isSafeInteger(customerIdValue) || customerIdValue <= 0) {
      Alert.alert('Missing Customer', 'Please sign in again before making a payment.');
      return;
    }
    if (Platform.OS === 'web') {
      Alert.alert('Paytm Unavailable', 'Paytm checkout is available in the Android and iOS apps.');
      return;
    }

    setIsSubmitting(true);

    try {
      const orderId = createPaytmOrderId(merchantIdValue);
      const initiation = await initiatePaytmPayment(orderId, customerIdValue, finalPaidAmount);
      const paymentMid = initiation.mid || getPaytmMid();
      if (!paymentMid) {
        throw new Error('Paytm MID is missing. Configure EXPO_PUBLIC_PAYTM_MID or return body.mid from the initiate API.');
      }
      const PaytmAllInOneSDK = require('paytmpayments-allinone-react-native').default;
      const result = await PaytmAllInOneSDK.startTransaction(
        orderId,
        paymentMid,
        initiation.txnToken,
        finalPaidAmount.toFixed(2),
        getPaytmCallbackUrl(),
        isPaytmStaging(),
        false,
        `paytm${paymentMid}`,
      );

      if (
        result?.STATUS !== 'TXN_SUCCESS' ||
        (result?.ORDERID && result.ORDERID !== orderId) ||
        (result?.TXNAMOUNT && Number(result.TXNAMOUNT) !== Number(finalPaidAmount.toFixed(2)))
      ) {
        throw new Error(result?.RESPMSG || 'Paytm did not confirm this payment.');
      }

      await verifyPaytmPayment(orderId, customerIdValue, finalPaidAmount);

      onSuccess(finalPaidAmount, Math.max(0, intownSavings), 'Paytm');
      setAmount('');
      Alert.alert(
        'Payment Submitted',
        'Paytm payment verified successfully. Your transaction is being processed.',
        [{
          text: 'OK',
          onPress: () => {
            onClose();
            router.replace((redirectTo || '/member-dashboard') as any);
          },
        }],
      );
    } catch (error: any) {
      console.error('Paytm shop payment error:', error);
      const message = String(error?.message || error || '');
      if (/cancel/i.test(message)) {
        Alert.alert('Payment Cancelled', 'You cancelled the Paytm payment. You can try again anytime.');
      } else {
        Alert.alert('Payment Failed', message || 'Unable to start Paytm checkout.');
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
                <Text style={styles.modalTitle}>Pay with Paytm</Text>
                <TouchableOpacity onPress={handleDismiss}>
                  <Ionicons name="close" size={28} color="#666" />
                </TouchableOpacity>
              </View>

              <View style={styles.amountSection}>
                <Text style={styles.label}>Bill amount</Text>
                <View style={styles.amountInputWrapper}>
                  <Text style={styles.amountPrefix}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={amount}
                    onChangeText={setAmount}
                    editable={!isSubmitting}
                    placeholder="Enter amount"
                    keyboardType="decimal-pad"
                    placeholderTextColor="#999"
                    accessibilityLabel="Total amount"
                    testID="payment-amount-input"
                  />
                </View>
              </View>

              <Text style={styles.chooserSubtitle}>
                Amount to pay: ₹{Number.isFinite(amountValue) && amountValue > 0 ? amountValue.toFixed(2) : '0.00'}
              </Text>

              <TouchableOpacity
                style={[styles.payButton, isSubmitting && styles.payButtonDisabled]}
                onPress={handlePaytmPayment}
                disabled={isSubmitting}
                testID="pay-bill-button"
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.payButtonText}>Pay with Paytm</Text>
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

              <TouchableOpacity
                style={styles.chooserOption}
                onPress={handlePaytmPayment}
                disabled={isSubmitting}
                testID="pay-paytm-option"
              >
                <View style={styles.chooserIconWrap}>
                  <Ionicons
                    name="phone-portrait-outline"
                    size={28}
                    color="#00AEEF"
                  />
                </View>

                <View style={styles.chooserTextWrap}>
                  <Text style={styles.chooserOptionTitle}>Paytm</Text>
                  <Text style={styles.chooserOptionDesc}>
                    Pay securely with Paytm
                  </Text>
                </View>

                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#00AEEF" />
                ) : (
                  <Ionicons name="chevron-forward" size={22} color="#999" />
                )}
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
