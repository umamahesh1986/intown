
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import { INTOWN_API_BASE } from '../utils/api';
import { useAuthStore } from '../store/authStore';

type WalletResponse = {
  customerId?: number;
  availableBalance?: number;
};

type LedgerEntry = {
  id: number;
  entryType: string;
  amount: number;
  description?: string;
  created: string;
};

const money = (value?: number) =>
  `₹${Number(value ?? 0).toFixed(2)}`;

const formatDate = (value?: string) => {
  if (!value) return '-';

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
  const router = useRouter();

  const token = useAuthStore((state: any) => state.token);
  const user = useAuthStore((state: any) => state.user);

  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadWallet = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError('');

      const storedCustomerId =
        (await AsyncStorage.getItem('customer_id')) ||
        (await AsyncStorage.getItem('customerId'));

      const customerId = storedCustomerId || user?.id;

      if (!customerId) {
        throw new Error('Customer ID not found. Please login again.');
      }

      if (!token) {
        throw new Error('Authentication token not found. Please login again.');
      }

      const baseUrl = INTOWN_API_BASE.replace(/\/$/, '');

      const headers = {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const [walletResponse, ledgerResponse] = await Promise.all([
        fetch(
          `${baseUrl}/commission/cash-wallet/customers/${customerId}`,
          {
            method: 'GET',
            headers,
          }
        ),
        fetch(
          `${baseUrl}/commission/cash-wallet/customers/${customerId}/ledger`,
          {
            method: 'GET',
            headers,
          }
        ),
      ]);

      if (!walletResponse.ok) {
        throw new Error(
          `Wallet API error: ${walletResponse.status} ${await walletResponse.text()}`
        );
      }

      if (!ledgerResponse.ok) {
        throw new Error(
          `Ledger API error: ${ledgerResponse.status} ${await ledgerResponse.text()}`
        );
      }

      const walletData = await walletResponse.json();
      const ledgerData = await ledgerResponse.json();

      setWallet(walletData);

      const entries = Array.isArray(ledgerData)
        ? ledgerData
        : Array.isArray(ledgerData?.content)
          ? ledgerData.content
          : [];

      setLedger(entries);
    } catch (e: any) {
      setError(e?.message || 'Unable to load cashback.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadWallet();
    }, [loadWallet])
  );

  if (loading && !wallet) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />
        <ActivityIndicator size="large" color="#F58220" />
        <Text style={styles.loadingText}>Loading cashback...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={22} color="#242424" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>My Wallet</Text>

        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => loadWallet(true)}
        >
          <Ionicons name="refresh" size={21} color="#F58220" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadWallet(true)}
            tintColor="#F58220"
          />
        }
      >
        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={20} color="#C62828" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => loadWallet()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.balanceCard}>
          <View style={styles.balanceIcon}>
            <Ionicons name="gift" size={27} color="#FFFFFF" />
          </View>

          <Text style={styles.balanceLabel}>Cashback</Text>

          <Text style={styles.balanceAmount}>
            {money(wallet?.availableBalance)}
          </Text>
        </View>

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Transaction History</Text>
          <Text style={styles.countText}>{ledger.length}</Text>
        </View>

        {ledger.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="receipt-outline"
              size={34}
              color="#F58220"
            />
            <Text style={styles.emptyTitle}>No transactions yet</Text>
          </View>
        ) : (
          ledger.map((item, index) => {
            const isCredit = item.entryType === 'CASHBACK_CREDIT';

            return (
              <View
                key={`${item.id}-${index}`}
                style={styles.transactionCard}
              >
                <View
                  style={[
                    styles.transactionIcon,
                    {
                      backgroundColor: isCredit ? '#E9F8EF' : '#FFF0E5',
                    },
                  ]}
                >
                  <Ionicons
                    name={isCredit ? 'arrow-down' : 'wallet-outline'}
                    size={21}
                    color={isCredit ? '#159447' : '#F58220'}
                  />
                </View>

                <View style={styles.transactionDetails}>
                  <Text style={styles.transactionTitle}>
                    {item.description ||
                      (isCredit ? 'Cashback received' : item.entryType)}
                  </Text>

                  <Text style={styles.transactionDate}>
                    {formatDate(item.created)}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.transactionAmount,
                    { color: isCredit ? '#159447' : '#242424' },
                  ]}
                >
                  {isCredit ? '+' : '-'}{money(item.amount)}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8F1',
  },
  center: {
    flex: 1,
    backgroundColor: '#FFF8F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#777',
    marginTop: 12,
    fontSize: 13,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  headerButton: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#242424',
  },
  content: {
    padding: 18,
    paddingBottom: 35,
  },
  balanceCard: {
    backgroundColor: '#F58220',
    borderRadius: 24,
    padding: 25,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#F58220',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  balanceIcon: {
    width: 57,
    height: 57,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },
  balanceLabel: {
    fontSize: 15,
    color: '#FFF2E7',
    fontWeight: '700',
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 8,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 27,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#242424',
  },
  countText: {
    color: '#F58220',
    fontWeight: '800',
    fontSize: 13,
  },
  transactionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F3EAE1',
  },
  transactionIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionDetails: {
    flex: 1,
    marginLeft: 12,
  },
  transactionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#292929',
  },
  transactionDate: {
    fontSize: 10,
    color: '#888',
    marginTop: 5,
  },
  transactionAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#777',
    fontSize: 13,
    marginTop: 12,
  },
  errorBox: {
    backgroundColor: '#FDECEC',
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    flex: 1,
    color: '#B3261E',
    fontSize: 11,
  },
  retryText: {
    color: '#B3261E',
    fontWeight: '800',
    fontSize: 12,
  },
});
