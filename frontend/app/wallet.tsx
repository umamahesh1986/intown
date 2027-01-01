
import React, { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { INTOWN_API_BASE, sendOtpApi } from "../utils/api";
import { authenticateWallet, getWalletDetails } from "../utils/walletApi";
import { useAuthStore } from "../store/authStore";

const WalletScreen = () => {
  const router = useRouter();
  const phone = useAuthStore(state => state.user?.phone);
  const [customerId, setCustomerId] = useState('');
  const [balance, setBalance] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);
  const [heldBalance, setHeldBalance] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [filter, setFilter] = useState<'all' | 'cashback' | 'paid'>('all');
  const requestId = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');

  const getWalletData = useCallback(async (nextPage = 0) => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    setHistoryError(false);
    try {
      const { balance: amount, session, wallet } = await getWalletDetails(phone || '');
      if (id !== requestId.current) return;
      setNeedsVerification(false);
      setBalance(amount.toFixed(2));
      setCustomerId(session.customerId);
      setWalletStatus(typeof wallet.status === 'string' ? wallet.status : null);
      setHeldBalance(Number.isFinite(Number(wallet.heldBalance)) ? Number(wallet.heldBalance) : 0);
      try {
        const response = await fetch(`${INTOWN_API_BASE}/wallet/customers/${encodeURIComponent(session.customerId)}/passbook?page=${nextPage}&size=5`, { headers: { Accept: 'application/json', Authorization: `Bearer ${session.walletToken}` } });
        if (!response.ok) throw new Error('Unable to load transactions.');
        const data = await response.json();
        if (id !== requestId.current) return;
        if (!Array.isArray(data?.items) || typeof data.hasMore !== 'boolean') throw new Error('Invalid passbook response.');
        setTransactions(data.items);
        setPage(nextPage);
        setHasMore(data.hasMore);
      } catch {
        if (id !== requestId.current) return;
        setHistoryError(true);
        setTransactions([]);
        setHasMore(false);
        setPage(nextPage);
      }
    } catch (err: any) {
      if (id !== requestId.current) return;
      setBalance(null); setCustomerId(''); setWalletStatus(null); setHeldBalance(0);
      setTransactions([]); setHasMore(false); setPage(0);
      setNeedsVerification(err?.code === 'WALLET_AUTH_REQUIRED');
      setError(err?.message || 'Unable to load wallet.');
    } finally { if (id === requestId.current) setLoading(false); }
  }, [phone]);

  useFocusEffect(useCallback(() => {
    void getWalletData(0);
    return () => { requestId.current++; };
  }, [getWalletData]));

  const sendWalletOtp = async () => {
    if (!phone) { setError('Please sign in to access your wallet.'); return; }
    setLoading(true);
    try { await sendOtpApi(phone); setOtpSent(true); setError(''); }
    catch (err: any) { setError(err?.message || 'Unable to send OTP.'); }
    finally { setLoading(false); }
  };

  const verifyWalletOtp = async () => {
    if (!phone || !/^\d{4}$/.test(otp)) { setError('Enter the 4-digit OTP.'); return; }
    setLoading(true);
    try {
      await authenticateWallet(`91${phone.replace(/\D/g, '').slice(-10)}`, otp);
      setOtp(''); setOtpSent(false);
      await getWalletData();
    } catch (err: any) { setError(err?.message || 'Unable to verify OTP.'); }
    finally { setLoading(false); }
  };

  const formatDate = (value: string) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" style={styles.backButton} onPress={() => router.canGoBack() ? router.back() : router.replace('/member-dashboard')}>
          <Ionicons name="arrow-back" size={19} color="#64748B" />
        </TouchableOpacity>
        <View style={styles.headerTitle}><Text style={styles.title}>My Cash Wallet</Text><Text style={styles.subtitle}>Your cashback wallet</Text></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh wallet" style={styles.refreshButton} onPress={() => void getWalletData(0)} disabled={loading}>
          <Ionicons name="refresh-outline" size={16} color="#425773" /><Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.container}>
        <LinearGradient colors={['#283044', '#341100', '#9D4300']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
          {/* <View style={styles.cardTop}>
            <View style={styles.badgeRow}><View style={styles.walletBadge}><Ionicons name="wallet-outline" size={14} color="#ffb690" /><Text style={styles.walletBadgeText}>CASHBACK WALLET</Text></View>{!!walletStatus && <View style={styles.walletBadge}><Text style={styles.walletBadgeText}>{walletStatus === 'ACTIVE' ? 'Active' : walletStatus}</Text></View>}</View>
            <View style={styles.lockBadge}><Ionicons name="lock-closed-outline" size={16} color="#fff" /></View>
          </View> */}
          <Text style={styles.balanceLabel}>AVAILABLE BALANCE</Text>
          {loading ? <ActivityIndicator color="#fff" style={styles.balanceLoading} /> : <Text style={styles.balance}>{balance === null ? '\u20b9——' : `\u20b9${balance}`}</Text>}
          {/* <View style={styles.cardBottom}>
            <View style={styles.customerBadge}><Text style={styles.customerId}>•  Customer ID: {customerId || '—'}</Text></View><Text style={styles.brand}>INtown Pay</Text>
          </View> */}
        </LinearGradient>

        {heldBalance > 0 && <Text style={styles.heldText}>{'\u20b9'}{heldBalance.toFixed(2)} on hold for a payment in progress</Text>}

        {needsVerification && <View style={styles.verificationCard}>
          <View style={styles.verificationTop}><View style={styles.shield}><Ionicons name="shield-checkmark-outline" size={20} color="#FF710D" /></View><View style={styles.verificationCopy}>
            <Text style={styles.verificationTitle}>Phone Verification Required</Text>
            <Text style={styles.verificationText}>{otpSent ? 'Enter the OTP sent to your phone.' : 'Verify your phone number to access your wallet.'}</Text>
          </View></View>
          {otpSent && <TextInput accessibilityLabel="Wallet verification OTP" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={4} placeholder="Enter 4-digit OTP" style={styles.otpInput} />}
          {!!error && otpSent && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={otpSent ? verifyWalletOtp : sendWalletOtp} style={styles.verifyButton}>
            <Text style={styles.verifyButtonText}>{loading ? 'Please wait...' : otpSent ? 'Verify OTP' : 'Verify wallet with OTP'}</Text><Ionicons name="arrow-forward" size={17} color="#fff" />
          </TouchableOpacity>
          {otpSent && <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={sendWalletOtp} style={styles.resend}><Text style={styles.resendText}>Resend OTP</Text></TouchableOpacity>}
        </View>}
        {!!error && (!needsVerification || (!otpSent && error !== 'Verify your phone number to access your wallet.')) && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        <View style={styles.insights}>
          {(['cashback', 'paid'] as const).map(kind => {
            const total = transactions.reduce((sum, item) => {
              const type = String(item?.entryType || '').toUpperCase();
              const value = Number(item?.amount);
              return sum + ((kind === 'cashback' ? type === 'CASHBACK' : type === 'SPEND') && Number.isFinite(value) ? Math.abs(value) : 0);
            }, 0);
            return <View key={kind} style={styles.insightCard}><View style={[styles.insightIcon, kind === 'cashback' ? styles.greenIcon : styles.orangeIcon]}><Ionicons name={kind === 'cashback' ? 'trending-up' : 'wallet-outline'} size={20} color={kind === 'cashback' ? '#059669' : '#9D4300'} /></View><View style={{ flex: 1 }}><Text style={styles.insightLabel}>{kind === 'cashback' ? 'Cashback' : 'Paid'}</Text><Text style={[styles.insightAmount, kind === 'cashback' && { color: '#059669' }]}>{'\u20b9'}{total.toFixed(2)}</Text></View></View>;
          })}
        </View>
        <View style={styles.historyHeader}><Text style={styles.historyTitle}>Transaction History</Text><Text style={styles.historyCount}>{transactions.length} Transactions</Text></View>
        <View style={styles.filters}>{(['all', 'cashback', 'paid'] as const).map(option => <TouchableOpacity key={option} accessibilityRole="button" accessibilityState={{ selected: filter === option }} onPress={() => setFilter(option)} style={[styles.filterChip, filter === option && styles.filterActive]}><Text style={[styles.filterText, filter === option && styles.filterTextActive]}>{option === 'all' ? 'All' : option === 'cashback' ? 'Cashback' : 'Paid'}</Text></TouchableOpacity>)}</View>
        {filter !== 'all' && <Text style={styles.filterHint}>Filtering this page</Text>}
        {loading ? <ActivityIndicator color="#FF710D" style={{ marginTop: 35 }} /> : (() => {
          const visibleItems = transactions.filter(item => filter === 'all' || (filter === 'cashback' ? String(item?.entryType || '').toUpperCase() === 'CASHBACK' : String(item?.entryType || '').toUpperCase() === 'SPEND'));
          if (!visibleItems.length) return <View style={styles.emptyCard}><View style={styles.emptyIcon}><Ionicons name="receipt-outline" size={25} color="#94A3B8" /></View><Text style={styles.emptyTitle}>{historyError ? 'Unable to Load Transactions' : 'No Transactions Yet'}</Text><Text style={styles.emptyText}>{historyError ? 'Please refresh to try again.' : filter === 'all' ? 'Your wallet transactions will appear here.' : 'No matching transactions on this page.'}</Text></View>;
          return visibleItems.map((item, index) => {
            const type = String(item?.entryType || '').toUpperCase();
            const amount = Number(item?.amount);
            const cashback = type === 'CASHBACK';
            const debit = type === 'SPEND' || type === 'FORFEIT';
            return <View key={String(item?.id ?? `${item?.paymentRef || 'entry'}-${type}-${item?.createdAt || index}`)} style={styles.transactionCard}>
              <View style={[styles.transactionIcon, cashback ? styles.greenIcon : styles.paidIcon]}><Ionicons name={cashback ? 'gift-outline' : 'storefront-outline'} size={20} color={cashback ? '#059669' : '#584237'} /></View>
              <View style={styles.transactionInfo}><Text style={styles.transactionTitle}>{String(item?.description || item?.entryType || 'Wallet Transaction')}</Text><Text style={styles.transactionDate}>{formatDate(item?.createdAt || '')}</Text>{item?.availableAfter != null && <Text style={styles.transactionDate}>Balance: {'\u20b9'}{Number(item.availableAfter).toFixed(2)}</Text>}</View>
              <Text style={[styles.transactionAmount, cashback && { color: '#059669' }]}>{cashback ? '+ ' : debit ? '- ' : ''}{'\u20b9'}{Number.isFinite(amount) ? Math.abs(amount).toFixed(2) : '--'}</Text>
            </View>;
          });
        })()}
        {(page > 0 || hasMore) && <View style={styles.pagination}><Text style={styles.paginationText}>Page {page + 1}</Text><View style={{ flexDirection: 'row', gap: 8 }}><TouchableOpacity accessibilityLabel="Previous page" accessibilityRole="button" disabled={loading || page === 0} onPress={() => void getWalletData(page - 1)} style={[styles.pageButton, (loading || page === 0) && styles.pageDisabled]}><Ionicons name="chevron-back" size={18} color="#584237" /></TouchableOpacity><View style={styles.pageCurrent}><Text style={{ color: '#fff', fontWeight: '700' }}>{page + 1}</Text></View><TouchableOpacity accessibilityLabel="Next page" accessibilityRole="button" disabled={loading || !hasMore} onPress={() => void getWalletData(page + 1)} style={[styles.pageButton, (loading || !hasMore) && styles.pageDisabled]}><Ionicons name="chevron-forward" size={18} color="#584237" /></TouchableOpacity></View></View>}
      </ScrollView>
    </View>
  );
};

export default WalletScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF8FF' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  heldText: { color: '#855316', marginTop: 10, fontSize: 12 },
  insights: { flexDirection: 'row', gap: 12, marginTop: 24 },
  insightCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF', borderColor: '#EBD9D0', borderWidth: 1, borderRadius: 12, padding: 12 },
  insightIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  greenIcon: { backgroundColor: '#ECFDF5' }, orangeIcon: { backgroundColor: '#FFDBCA' }, paidIcon: { backgroundColor: '#EAEDFF' },
  insightLabel: { color: '#584237', fontSize: 10 }, insightAmount: { color: '#131B2E', fontSize: 15, fontWeight: '700', marginTop: 3 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 12 }, filterChip: { borderRadius: 20, borderWidth: 1, borderColor: '#E0C0B1', backgroundColor: '#FFF', paddingHorizontal: 14, paddingVertical: 7 }, filterActive: { borderColor: '#F97316', backgroundColor: '#FFF0E6' }, filterText: { color: '#584237', fontSize: 13 }, filterTextActive: { color: '#9D4300', fontWeight: '600' }, filterHint: { color: '#79675D', fontSize: 11, marginBottom: 8 },
  transactionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  pagination: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, padding: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EBD9D0' }, paginationText: { color: '#584237', fontSize: 12 }, pageButton: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: '#E0C0B1', alignItems: 'center', justifyContent: 'center' }, pageDisabled: { opacity: 0.35 }, pageCurrent: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F97316', alignItems: 'center', justifyContent: 'center' },
  header: { backgroundColor: '#FFF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 16, gap: 12 },
  backButton: { width: 37, height: 37, borderWidth: 1, borderColor: '#E6EBF1', backgroundColor: '#F8FAFC', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1 }, title: { color: '#0F1D35', fontWeight: '800', fontSize: 22 }, subtitle: { color: '#7B8DA7', fontSize: 12, marginTop: 2 },
  refreshButton: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#E5EBF1', borderRadius: 12, backgroundColor: '#F8FAFC', paddingHorizontal: 11, paddingVertical: 9 }, refreshText: { color: '#425773', fontSize: 12, fontWeight: '600' },
  container: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 48 },
  balanceCard: { borderRadius: 16, padding: 20, minHeight: 200, shadowColor: '#E65B00', shadowOpacity: 0.24, shadowRadius: 13, shadowOffset: { width: 0, height: 7 }, elevation: 5 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, walletBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderColor: '#FFFFFF70', borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#FFFFFF20' }, walletBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' }, lockBadge: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF22', borderColor: '#FFFFFF55', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  balanceLabel: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 24 }, balance: { color: '#FFF', fontSize: 32, fontWeight: '800', marginTop: 5 }, balanceLoading: { height: 43, alignSelf: 'flex-start', marginTop: 5 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#FFFFFF45', marginTop: 21, paddingTop: 12 }, customerBadge: { backgroundColor: '#FFFFFF20', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }, customerId: { color: '#FFF3DB', fontWeight: '700', fontSize: 11 }, brand: { color: '#FFF', fontSize: 11 },
  verificationCard: { marginTop: 20, backgroundColor: '#FFF', borderColor: '#FFE5CF', borderWidth: 1, borderRadius: 17, padding: 16, shadowColor: '#1A2A43', shadowOpacity: 0.05, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, verificationTop: { flexDirection: 'row', gap: 14 }, shield: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFF6ED', borderWidth: 1, borderColor: '#FFE7D2', alignItems: 'center', justifyContent: 'center' }, verificationCopy: { flex: 1 }, verificationTitle: { color: '#0A1831', fontSize: 14, fontWeight: '700', marginTop: 2 }, verificationText: { color: '#647A97', fontSize: 12, lineHeight: 19, marginTop: 5 },
  otpInput: { borderWidth: 1, borderColor: '#DDE5EE', borderRadius: 10, padding: 12, marginTop: 14, color: '#0A1831' }, verifyButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 16, backgroundColor: '#FF710D', borderRadius: 12, padding: 14 }, verifyButtonText: { color: '#FFF', fontWeight: '700', fontSize: 13 }, resend: { alignItems: 'center', paddingTop: 12 }, resendText: { color: '#E96008', fontWeight: '600' }, error: { color: '#B42318', fontSize: 12, marginTop: 10 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 25, marginBottom: 14 }, historyTitle: { color: '#0A1831', fontWeight: '700', fontSize: 16 }, historyCount: { color: '#425773', backgroundColor: '#E8EDF3', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, fontSize: 11 },
  emptyCard: { minHeight: 220, backgroundColor: '#FFF', borderRadius: 17, alignItems: 'center', justifyContent: 'center', padding: 25, shadowColor: '#263B54', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, emptyIcon: { width: 56, height: 56, backgroundColor: '#F5F7FA', borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }, emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0A1831', textAlign: 'center' }, emptyText: { fontSize: 12, color: '#7186A2', marginTop: 8, lineHeight: 20, textAlign: 'center', maxWidth: 210 },
  transactionCard: { backgroundColor: '#FFF', borderRadius: 15, padding: 17, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, transactionInfo: { flex: 1, marginRight: 10 }, transactionTitle: { fontSize: 15, fontWeight: '700', color: '#0A1831' }, transactionDate: { fontSize: 12, color: '#7186A2', marginTop: 6 }, status: { fontSize: 11, color: '#F58220', fontWeight: '700', marginTop: 5 }, transactionAmount: { fontSize: 16, fontWeight: '800', color: '#0A1831' },
});
