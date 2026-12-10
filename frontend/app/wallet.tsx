import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../store/authStore';
import {
  CashWalletLedgerEntry,
  CustomerCashWallet,
  CustomerWithdrawal,
  getCustomerCashWallet,
  getCustomerCashWalletLedger,
  getCustomerCashWalletWithdrawals,
  updateCustomerWalletUpi,
  withdrawCustomerCashback,
} from '../utils/commissionApi';

async function resolveCustomerId() {
  const storedId = await AsyncStorage.getItem('customer_id');
  if (storedId && Number.isSafeInteger(Number(storedId)) && Number(storedId) > 0) return storedId;
  const cachedSearch = await AsyncStorage.getItem('user_search_response');
  if (cachedSearch) {
    try {
      const customerId = JSON.parse(cachedSearch)?.customer?.id;
      if (customerId != null && Number.isSafeInteger(Number(customerId)) && Number(customerId) > 0) return String(customerId);
    } catch {
      throw new Error('Could not read the saved customer account. Please sign in again.');
    }
  }
  throw new Error('Customer account not found. Please sign in again.');
}

export default function WalletScreen() {
  const router = useRouter();
  const { user, token, isAuthenticated, isGuest, isHydrated } = useAuthStore();
  const signedIn = isAuthenticated && !isGuest && !!token;
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [wallet, setWallet] = useState<CustomerCashWallet | null>(null);
  const [ledger, setLedger] = useState<CashWalletLedgerEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<CustomerWithdrawal[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingUpi, setSavingUpi] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [balanceError, setBalanceError] = useState('');
  const [ledgerError, setLedgerError] = useState('');
  const [upiDraft, setUpiDraft] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const inFlight = useRef(false);

  const loadWallet = useCallback(async () => {
    if (!signedIn || !token || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setBalanceError('');
    setLedgerError('');
    try {
      const id = customerId || await resolveCustomerId();
      setCustomerId(id);
      const results = await Promise.allSettled([
        getCustomerCashWallet(id, token),
        getCustomerCashWalletLedger(id, token),
        getCustomerCashWalletWithdrawals(id, token),
      ]);
      if (results[0].status === 'fulfilled') {
        setWallet(results[0].value);
        setUpiDraft(results[0].value.upiId || '');
      } else {
        setBalanceError(results[0].reason?.message || 'Could not load the cash wallet balance.');
      }
      if (results[1].status === 'fulfilled') {
        setLedger(results[1].value);
      } else {
        setLedgerError(results[1].reason?.message || 'Could not load wallet activity.');
      }
      if (results[2].status === 'fulfilled') setWithdrawals(results[2].value);
    } catch (error: any) {
      setBalanceError(error?.message || 'Could not load the cash wallet.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [customerId, signedIn, token]);

  useFocusEffect(useCallback(() => {
    if (!signedIn) return;
    void loadWallet();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void loadWallet();
    }, 30000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void loadWallet();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [loadWallet, signedIn]));

  const back = () => router.canGoBack()
    ? router.back()
    : router.replace(user?.userType === 'dual' ? '/dual-dashboard' : user?.userType === 'merchant' ? '/merchant-dashboard' : '/member-dashboard');

  const saveUpi = async () => {
    if (!customerId || !token) return;
    const value = upiDraft.trim();
    if (!/^[\w.-]+@[\w.-]+$/.test(value)) {
      setBalanceError('Enter a valid UPI ID.');
      return;
    }
    setSavingUpi(true);
    setBalanceError('');
    try {
      const updatedWallet = await updateCustomerWalletUpi(customerId, value, token);
      setWallet(updatedWallet);
      setUpiDraft(updatedWallet.upiId || value);
    } catch (error: any) {
      setBalanceError(error?.message || 'Could not save your UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  };

  const withdraw = async () => {
    if (!customerId || !token || !wallet) return;
    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount < 0.01 || amount > wallet.availableBalance) {
      setBalanceError('Enter a withdrawal amount from ₹0.01 up to your available balance.');
      return;
    }
    const upiId = upiDraft.trim() || undefined;
    if (upiId && !/^[\w.-]+@[\w.-]+$/.test(upiId)) {
      setBalanceError('Enter a valid UPI ID.');
      return;
    }
    setWithdrawing(true);
    setBalanceError('');
    try {
      await withdrawCustomerCashback(customerId, amount, upiId, token);
      setWithdrawAmount('');
      await loadWallet();
    } catch (error: any) {
      setBalanceError(error?.message || 'Could not submit the wallet withdrawal.');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.nav}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={back} style={styles.iconButton}>
          <Ionicons name="chevron-back" size={21} color="#334155" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Cash Wallet</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh wallet" onPress={() => void loadWallet()} disabled={loading || !signedIn} style={styles.iconButton}>
          <Ionicons name="refresh-outline" size={20} color="#64748B" />
        </TouchableOpacity>
      </View>

      {!isHydrated ? (
        <ActivityIndicator color="#FF7900" style={{ marginTop: 24 }} />
      ) : !signedIn ? (
        <Text style={styles.notice}>Please sign in to view your Wallet.</Text>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadWallet()} tintColor="#FF7900" />}
        >
          <View style={styles.balanceCard} testID="customer-wallet-balance-card">
            <View style={styles.walletHeading}>
              <View style={styles.walletIcon}><Ionicons name="wallet-outline" size={22} color="#FFF" /></View>
              <View>
                <Text style={styles.balanceLabel}>Available balance</Text>
                <Text style={styles.unit}>INtown Cash Wallet · INR</Text>
              </View>
            </View>
            {loading && !wallet ? (
              <ActivityIndicator color="#FFB500" style={styles.loader} />
            ) : (
              <Text style={styles.balance} testID="customer-wallet-balance">
                {wallet ? `₹${wallet.availableBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
              </Text>
            )}
            {!!wallet && wallet.lockedBalance > 0 && (
              <Text style={styles.locked}>
                ₹{wallet.lockedBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} held for an in-progress payment or withdrawal
              </Text>
            )}
            {!!wallet && <Text style={styles.total}>Total balance · ₹{wallet.totalBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>}
            {!!wallet?.lastUpdated && <Text style={styles.updated}>Updated {new Date(wallet.lastUpdated).toLocaleString()}</Text>}
            {!!balanceError && <Text style={styles.formError}>{balanceError}</Text>}
            <Text style={styles.cashbackNote}>Cashback is credited automatically after the bill payment is confirmed.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>UPI details</Text>
            <Text style={styles.label}>Saved UPI ID</Text>
            <View style={styles.formRow}>
              <TextInput
                style={styles.input}
                value={upiDraft}
                onChangeText={setUpiDraft}
                placeholder="name@bank"
                autoCapitalize="none"
                keyboardType="email-address"
                accessibilityLabel="Saved UPI ID"
                testID="customer-wallet-upi-input"
              />
              <TouchableOpacity style={styles.button} onPress={() => void saveUpi()} disabled={savingUpi || !customerId}>
                <Text style={styles.buttonText}>{savingUpi ? 'Saving…' : 'Save UPI'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>Withdraw cashback</Text>
            <Text style={styles.label}>No minimum withdrawal; amount must be within your available balance.</Text>
            <View style={styles.formRow}>
              <TextInput
                style={styles.input}
                value={withdrawAmount}
                onChangeText={setWithdrawAmount}
                placeholder="Amount in ₹"
                keyboardType="decimal-pad"
                accessibilityLabel="Cashback withdrawal amount"
                testID="customer-wallet-withdraw-amount"
              />
              <TouchableOpacity style={styles.button} onPress={() => void withdraw()} disabled={withdrawing || !customerId || !wallet}>
                <Text style={styles.buttonText}>{withdrawing ? 'Submitting…' : 'Withdraw'}</Text>
              </TouchableOpacity>
            </View>
            {!!balanceError && <Text style={styles.formError}>{balanceError}</Text>}
          </View>

          <View style={styles.card} testID="customer-wallet-activity">
            <Text style={styles.heading}>Wallet activity</Text>
            <Text style={styles.subtitle}>Cashback credits, payments, and withdrawals</Text>
            {!!ledgerError && <Text style={styles.formError}>{ledgerError}</Text>}
            {!ledgerError && !ledger.length && !loading && <Text style={styles.empty}>No wallet activity yet.</Text>}
            {ledger.map((entry, index) => {
              const isCredit = entry.entryType === 'CASHBACK_CREDIT' || entry.entryType === 'REFUND_CREDIT' || entry.entryType === 'WITHDRAWAL_REVERSAL' || entry.entryType === 'BILL_PAYMENT_RELEASE';
              const amount = `${isCredit ? '+' : '-'}₹${entry.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
              return (
                <View key={entry.id} style={[styles.ledgerRow, index < ledger.length - 1 && styles.ledgerDivider]} testID={`customer-wallet-ledger-${entry.id}`}>
                  <View style={styles.ledgerCopy}>
                    <Text style={styles.ledgerTitle}>{entry.entryType.replace(/_/g, ' ')}</Text>
                    {!!entry.description && <Text style={styles.ledgerDescription}>{entry.description}</Text>}
                    <Text style={styles.ledgerDate}>{entry.created ? new Date(entry.created).toLocaleString() : 'Date unavailable'}</Text>
                  </View>
                  <Text style={[styles.ledgerAmount, isCredit ? styles.credit : styles.debit]}>{amount}</Text>
                </View>
              );
            })}
          </View>

          <View style={styles.card} testID="customer-wallet-withdrawals">
            <Text style={styles.heading}>Withdrawal history</Text>
            {!withdrawals.length && !loading && <Text style={styles.empty}>No withdrawals yet.</Text>}
            {withdrawals.map((item, index) => (
              <View key={item.withdrawalReference} style={[styles.ledgerRow, index < withdrawals.length - 1 && styles.ledgerDivider]}>
                <View style={styles.ledgerCopy}>
                  <Text style={styles.ledgerTitle}>UPI withdrawal · {item.status}</Text>
                  <Text style={styles.ledgerDescription}>{item.withdrawalReference} · {item.upiId}</Text>
                  <Text style={styles.ledgerDate}>{item.processedAt ? new Date(item.processedAt).toLocaleString() : new Date(item.created).toLocaleString()}</Text>
                  {!!item.failureReason && <Text style={styles.formError}>{item.failureReason}</Text>}
                </View>
                <Text style={styles.ledgerAmount}>{`−₹${item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F7FB' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#F0F3F8' },
  iconButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  navTitle: { fontSize: 16, fontWeight: '800', color: '#14223B', flex: 1 },
  content: { padding: 14, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: 32 },
  balanceCard: { backgroundColor: '#122033', borderRadius: 20, padding: 18 },
  walletHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  walletIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F07800', alignItems: 'center', justifyContent: 'center' },
  balanceLabel: { color: '#D5DFEF', fontSize: 12, fontWeight: '700' },
  unit: { color: '#FFBD00', fontSize: 10, marginTop: 2 },
  balance: { color: '#FFF', fontSize: 34, fontWeight: '800', marginTop: 18 },
  loader: { alignSelf: 'flex-start', marginTop: 20 },
  locked: { color: '#FED7AA', fontSize: 11, lineHeight: 16, marginTop: 8 },
  total: { color: '#D5DFEF', fontSize: 11, marginTop: 8 },
  updated: { color: '#94A3B8', fontSize: 10, marginTop: 8 },
  cashbackNote: { color: '#D5DFEF', fontSize: 11, lineHeight: 16, marginTop: 14 },
  card: { backgroundColor: '#FFF', borderRadius: 18, padding: 16 },
  heading: { color: '#14223B', fontSize: 16, fontWeight: '800', marginBottom: 8 },
  label: { color: '#71829B', fontSize: 11, lineHeight: 16, marginBottom: 8 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, paddingHorizontal: 11, color: '#14223B' },
  button: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF2DF', borderRadius: 10 },
  buttonText: { color: '#A94800', fontSize: 12, fontWeight: '700' },
  subtitle: { color: '#71829B', fontSize: 11, marginBottom: 8 },
  formError: { color: '#B42318', fontSize: 11, lineHeight: 16, marginTop: 10 },
  empty: { color: '#71829B', fontSize: 12, paddingVertical: 12 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  ledgerDivider: { borderBottomWidth: 1, borderBottomColor: '#F0F3F8' },
  ledgerCopy: { flex: 1, minWidth: 0 },
  ledgerTitle: { color: '#14223B', fontSize: 12, fontWeight: '700' },
  ledgerDescription: { color: '#71829B', fontSize: 10, lineHeight: 15, marginTop: 3 },
  ledgerDate: { color: '#94A3B8', fontSize: 10, marginTop: 4 },
  ledgerAmount: { fontSize: 12, fontWeight: '800' },
  credit: { color: '#00896C' },
  debit: { color: '#475569' },
  notice: { color: '#64748B', padding: 20, fontSize: 13 },
});
