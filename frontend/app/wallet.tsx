
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuthStore } from '../store/authStore';
import {
  CustomerCashWallet,
  CashWalletLedgerEntry,
  getCustomerCashWallet,
  getCustomerCashWalletLedger,
} from '../utils/commissionApi';

const ORANGE = '#F58220';

const formatAmount = (value: number) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value: string | null) => {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function CustomerWalletScreen() {
  const { token, isAuthenticated, isGuest, isHydrated } = useAuthStore();

  const [wallet, setWallet] = useState<CustomerCashWallet | null>(null);
  const [ledger, setLedger] = useState<CashWalletLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const getCustomerId = useCallback(async () => {
    const storedId = await AsyncStorage.getItem('customer_id');

    if (storedId) return storedId;

    const storedResponse = await AsyncStorage.getItem(
      'user_search_response',
    );

    if (storedResponse) {
      try {
        const parsed = JSON.parse(storedResponse);
        const customerId = parsed?.customer?.id;

        if (customerId !== undefined && customerId !== null) {
          const id = String(customerId);
          await AsyncStorage.setItem('customer_id', id);
          return id;
        }
      } catch {
        // Invalid stored customer response.
      }
    }

    throw new Error('Customer ID not found. Please log in again.');
  }, []);

  const loadWallet = useCallback(
    async (showLoader = true) => {
      if (!isHydrated) return;

      if (!isAuthenticated || isGuest || !token) {
        setError('Please log in to view your wallet.');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showLoader) setLoading(true);
      setError('');

      try {
        const customerId = await getCustomerId();

        const [walletResponse, ledgerResponse] = await Promise.all([
          getCustomerCashWallet(customerId, token),
          getCustomerCashWalletLedger(customerId, token),
        ]);

        setWallet(walletResponse);
        setLedger(Array.isArray(ledgerResponse) ? ledgerResponse : []);
      } catch (err: any) {
        setError(err?.message || 'Unable to load cashback wallet.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      isHydrated,
      isAuthenticated,
      isGuest,
      token,
      getCustomerId,
    ],
  );

  useFocusEffect(
    useCallback(() => {
      loadWallet();
    }, [loadWallet]),
  );

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        loadWallet(false);
      }
    });

    return () => subscription.remove();
  }, [loadWallet]);

  const onRefresh = () => {
    setRefreshing(true);
    loadWallet(false);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ORANGE} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>My Wallet</Text>
         
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
        >
          <Ionicons name="refresh" size={21} color={ORANGE} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={ORANGE}
          />
        }
      >
        {error !== '' && (
          <View style={styles.errorCard}>
            <Ionicons
              name="alert-circle-outline"
              size={20}
              color="#C62828"
            />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={onRefresh}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.balanceCard}>
          <View style={styles.balanceTop}>
            <View>
              <Text style={styles.balanceLabel}>
                Cashback Balance
              </Text>
              <Text style={styles.balanceAmount}>
                {formatAmount(wallet?.availableBalance || 0)}
              </Text>
            </View>

            <View style={styles.walletIcon}>
              <Ionicons
                name="wallet-outline"
                size={34}
                color="#FFFFFF"
              />
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>
              Transaction History
            </Text>
          </View>

          <View style={styles.countBadge}>
            <Text style={styles.countText}>{ledger.length}</Text>
          </View>
        </View>

        {ledger.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="receipt-outline"
                size={30}
                color={ORANGE}
              />
            </View>

            <Text style={styles.emptyTitle}>
              No transactions yet
            </Text>
          </View>
        ) : (
          ledger.map(item => (
            <View
              key={String(item.id)}
              style={styles.transactionCard}
            >
              <View style={styles.transactionIcon}>
                <Ionicons
                  name="wallet-outline"
                  size={21}
                  color={ORANGE}
                />
              </View>

              <View style={styles.transactionDetails}>
                <Text style={styles.transactionTitle}>
                  {item.description || item.entryType}
                </Text>

                <Text style={styles.transactionDate}>
                  {formatDate(item.created)}
                </Text>
              </View>

              <Text style={styles.transactionAmount}>
                {formatAmount(item.amount)}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFF8F1',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#242424',
    fontSize: 27,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: ORANGE,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 5,
  },
  refreshButton: {
    height: 44,
    width: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1E5D9',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },
  balanceCard: {
    backgroundColor: ORANGE,
    borderRadius: 22,
    padding: 23,
    minHeight: 155,
    justifyContent: 'center',
    shadowColor: ORANGE,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    color: '#FFF3E8',
    fontSize: 14,
    fontWeight: '600',
  },
  balanceAmount: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    marginTop: 12,
  },
  walletIcon: {
    height: 58,
    width: 58,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 27,
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#262626',
    fontSize: 18,
    fontWeight: '800',
  },
  countBadge: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 11,
    backgroundColor: '#FFF0E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  countText: {
    color: ORANGE,
    fontSize: 13,
    fontWeight: '800',
  },
  transactionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: '#F1EAE3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  transactionIcon: {
    height: 44,
    width: 44,
    borderRadius: 14,
    backgroundColor: '#FFF2E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionDetails: {
    flex: 1,
  },
  transactionTitle: {
    color: '#333',
    fontSize: 12,
    fontWeight: '800',
  },
  transactionDate: {
    color: '#999',
    fontSize: 10,
    marginTop: 6,
  },
  transactionAmount: {
    color: '#16834A',
    fontSize: 14,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1EAE3',
  },
  emptyIcon: {
    height: 58,
    width: 58,
    borderRadius: 18,
    backgroundColor: '#FFF2E6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#333',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 12,
  },
  errorCard: {
    backgroundColor: '#FFF0F0',
    borderRadius: 12,
    padding: 13,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    color: '#B42318',
    fontSize: 11,
    flex: 1,
  },
  retryText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: '800',
  },
});
