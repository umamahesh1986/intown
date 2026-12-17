
// import React, { useCallback, useState } from 'react';
// import {
//   ActivityIndicator,
//   RefreshControl,
//   SafeAreaView,
//   ScrollView,
//   StatusBar,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
// } from 'react-native';
// import { Ionicons } from '@expo/vector-icons';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import { useFocusEffect, useRouter } from 'expo-router';
// import { INTOWN_API_BASE } from '../utils/api';
// import { useAuthStore } from '../store/authStore';

// type WalletResponse = {
//   customerId?: number;
//   availableBalance?: number;
// };

// type LedgerEntry = {
//   id: number;
//   entryType: string;
//   amount: number;
//   description?: string;
//   created: string;
// };

// const money = (value?: number) =>
//   `₹${Number(value ?? 0).toFixed(2)}`;

// const formatDate = (value?: string) => {
//   if (!value) return '-';

//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) return value;

//   return date.toLocaleString('en-IN', {
//     day: '2-digit',
//     month: 'short',
//     year: 'numeric',
//     hour: '2-digit',
//     minute: '2-digit',
//   });
// };

// export default function CustomerWalletScreen() {
//   const router = useRouter();

//   const token = useAuthStore((state: any) => state.token);
//   const user = useAuthStore((state: any) => state.user);

//   const [wallet, setWallet] = useState<WalletResponse | null>(null);
//   const [ledger, setLedger] = useState<LedgerEntry[]>([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [error, setError] = useState('');

//   const loadWallet = useCallback(async (isRefresh = false) => {
//     try {
//       if (isRefresh) {
//         setRefreshing(true);
//       } else {
//         setLoading(true);
//       }

//       setError('');

//       const storedCustomerId =
//         (await AsyncStorage.getItem('customer_id')) ||
//         (await AsyncStorage.getItem('customerId'));

//       const customerId = storedCustomerId || user?.id;

//       if (!customerId) {
//         throw new Error('Customer ID not found. Please login again.');
//       }

//       if (!token) {
//         throw new Error('Authentication token not found. Please login again.');
//       }

//       const baseUrl = INTOWN_API_BASE.replace(/\/$/, '');

//       const headers = {
//         Accept: 'application/json',
//         Authorization: `Bearer ${token}`,
//       };

//       const [walletResponse, ledgerResponse] = await Promise.all([
//         fetch(
//           `${baseUrl}/commission/cash-wallet/customers/${customerId}`,
//           {
//             method: 'GET',
//             headers,
//           }
//         ),
//         fetch(
//           `${baseUrl}/commission/cash-wallet/customers/${customerId}/ledger`,
//           {
//             method: 'GET',
//             headers,
//           }
//         ),
//       ]);

//       if (!walletResponse.ok) {
//         throw new Error(
//           `Wallet API error: ${walletResponse.status} ${await walletResponse.text()}`
//         );
//       }

//       if (!ledgerResponse.ok) {
//         throw new Error(
//           `Ledger API error: ${ledgerResponse.status} ${await ledgerResponse.text()}`
//         );
//       }

//       const walletData = await walletResponse.json();
//       const ledgerData = await ledgerResponse.json();

//       setWallet(walletData);

//       const entries = Array.isArray(ledgerData)
//         ? ledgerData
//         : Array.isArray(ledgerData?.content)
//           ? ledgerData.content
//           : [];

//       setLedger(entries);
//     } catch (e: any) {
//       setError(e?.message || 'Unable to load cashback.');
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   }, [token, user?.id]);

//   useFocusEffect(
//     useCallback(() => {
//       loadWallet();
//     }, [loadWallet])
//   );

//   if (loading && !wallet) {
//     return (
//       <SafeAreaView style={styles.center}>
//         <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />
//         <ActivityIndicator size="large" color="#F58220" />
//         <Text style={styles.loadingText}>Loading cashback...</Text>
//       </SafeAreaView>
//     );
//   }

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFF8F1" />

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.headerButton}
//           onPress={() => router.back()}
//         >
//           <Ionicons name="arrow-back" size={22} color="#242424" />
//         </TouchableOpacity>

//         <Text style={styles.headerTitle}>My Wallet</Text>

//         <TouchableOpacity
//           style={styles.headerButton}
//           onPress={() => loadWallet(true)}
//         >
//           <Ionicons name="refresh" size={21} color="#F58220" />
//         </TouchableOpacity>
//       </View>

//       <ScrollView
//         contentContainerStyle={styles.content}
//         showsVerticalScrollIndicator={false}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={() => loadWallet(true)}
//             tintColor="#F58220"
//           />
//         }
//       >
//         {error ? (
//           <View style={styles.errorBox}>
//             <Ionicons name="alert-circle-outline" size={20} color="#C62828" />
//             <Text style={styles.errorText}>{error}</Text>
//             <TouchableOpacity onPress={() => loadWallet()}>
//               <Text style={styles.retryText}>Retry</Text>
//             </TouchableOpacity>
//           </View>
//         ) : null}

//         <View style={styles.balanceCard}>
//           <View style={styles.balanceIcon}>
//             <Ionicons name="gift" size={27} color="#FFFFFF" />
//           </View>

//           <Text style={styles.balanceLabel}>Cashback</Text>

//           <Text style={styles.balanceAmount}>
//             {money(wallet?.availableBalance)}
//           </Text>
//         </View>

//         <View style={styles.historyHeader}>
//           <Text style={styles.sectionTitle}>Transaction History</Text>
//           <Text style={styles.countText}>{ledger.length}</Text>
//         </View>

//         {ledger.length === 0 ? (
//           <View style={styles.emptyCard}>
//             <Ionicons
//               name="receipt-outline"
//               size={34}
//               color="#F58220"
//             />
//             <Text style={styles.emptyTitle}>No transactions yet</Text>
//           </View>
//         ) : (
//           ledger.map((item, index) => {
//             const isCredit = item.entryType === 'CASHBACK_CREDIT';

//             return (
//               <View
//                 key={`${item.id}-${index}`}
//                 style={styles.transactionCard}
//               >
//                 <View
//                   style={[
//                     styles.transactionIcon,
//                     {
//                       backgroundColor: isCredit ? '#E9F8EF' : '#FFF0E5',
//                     },
//                   ]}
//                 >
//                   <Ionicons
//                     name={isCredit ? 'arrow-down' : 'wallet-outline'}
//                     size={21}
//                     color={isCredit ? '#159447' : '#F58220'}
//                   />
//                 </View>

//                 <View style={styles.transactionDetails}>
//                   <Text style={styles.transactionTitle}>
//                     {item.description ||
//                       (isCredit ? 'Cashback received' : item.entryType)}
//                   </Text>

//                   <Text style={styles.transactionDate}>
//                     {formatDate(item.created)}
//                   </Text>
//                 </View>

//                 <Text
//                   style={[
//                     styles.transactionAmount,
//                     { color: isCredit ? '#159447' : '#242424' },
//                   ]}
//                 >
//                   {isCredit ? '+' : '-'}{money(item.amount)}
//                 </Text>
//               </View>
//             );
//           })
//         )}
//       </ScrollView>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: '#FFF8F1',
//   },
//   center: {
//     flex: 1,
//     backgroundColor: '#FFF8F1',
//     justifyContent: 'center',
//     alignItems: 'center',
//   },
//   loadingText: {
//     color: '#777',
//     marginTop: 12,
//     fontSize: 13,
//   },
//   header: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'space-between',
//     paddingHorizontal: 18,
//     paddingVertical: 14,
//   },
//   headerButton: {
//     width: 43,
//     height: 43,
//     borderRadius: 14,
//     backgroundColor: '#FFFFFF',
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   headerTitle: {
//     fontSize: 19,
//     fontWeight: '800',
//     color: '#242424',
//   },
//   content: {
//     padding: 18,
//     paddingBottom: 35,
//   },
//   balanceCard: {
//     backgroundColor: '#F58220',
//     borderRadius: 24,
//     padding: 25,
//     alignItems: 'center',
//     elevation: 5,
//     shadowColor: '#F58220',
//     shadowOpacity: 0.2,
//     shadowRadius: 12,
//     shadowOffset: { width: 0, height: 5 },
//   },
//   balanceIcon: {
//     width: 57,
//     height: 57,
//     borderRadius: 19,
//     backgroundColor: 'rgba(255,255,255,0.2)',
//     alignItems: 'center',
//     justifyContent: 'center',
//     marginBottom: 15,
//   },
//   balanceLabel: {
//     fontSize: 15,
//     color: '#FFF2E7',
//     fontWeight: '700',
//   },
//   balanceAmount: {
//     fontSize: 36,
//     fontWeight: '900',
//     color: '#FFFFFF',
//     marginTop: 8,
//   },
//   historyHeader: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'space-between',
//     marginTop: 27,
//     marginBottom: 14,
//   },
//   sectionTitle: {
//     fontSize: 17,
//     fontWeight: '800',
//     color: '#242424',
//   },
//   countText: {
//     color: '#F58220',
//     fontWeight: '800',
//     fontSize: 13,
//   },
//   transactionCard: {
//     backgroundColor: '#FFFFFF',
//     borderRadius: 17,
//     padding: 14,
//     marginBottom: 10,
//     flexDirection: 'row',
//     alignItems: 'center',
//     borderWidth: 1,
//     borderColor: '#F3EAE1',
//   },
//   transactionIcon: {
//     width: 43,
//     height: 43,
//     borderRadius: 14,
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   transactionDetails: {
//     flex: 1,
//     marginLeft: 12,
//   },
//   transactionTitle: {
//     fontSize: 13,
//     fontWeight: '700',
//     color: '#292929',
//   },
//   transactionDate: {
//     fontSize: 10,
//     color: '#888',
//     marginTop: 5,
//   },
//   transactionAmount: {
//     fontSize: 14,
//     fontWeight: '800',
//   },
//   emptyCard: {
//     backgroundColor: '#FFFFFF',
//     borderRadius: 18,
//     padding: 28,
//     alignItems: 'center',
//   },
//   emptyTitle: {
//     color: '#777',
//     fontSize: 13,
//     marginTop: 12,
//   },
//   errorBox: {
//     backgroundColor: '#FDECEC',
//     borderRadius: 14,
//     padding: 13,
//     marginBottom: 14,
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 8,
//   },
//   errorText: {
//     flex: 1,
//     color: '#B3261E',
//     fontSize: 11,
//   },
//   retryText: {
//     color: '#B3261E',
//     fontWeight: '800',
//     fontSize: 12,
//   },
// });

import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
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

  const [selectedAmount, setSelectedAmount] = useState('0');

  const balance = Math.max(
    0,
    Number(wallet?.availableBalance ?? 0)
  );

  const selectedValue = useMemo(() => {
    const value = Number(selectedAmount);

    if (!Number.isFinite(value)) return 0;

    return Math.min(balance, Math.max(0, value));
  }, [selectedAmount, balance]);

  const remainingBalance = Math.max(0, balance - selectedValue);

  const quickAmounts = [100, 200, 300, 400, 500].filter(
    (amount) => amount <= balance
  );

  const handleAmountChange = (value: string) => {
    const cleanValue = value.replace(/[^0-9.]/g, '');
    const parts = cleanValue.split('.');
    const formatted =
      parts.length > 2
        ? `${parts[0]}.${parts.slice(1).join('')}`
        : cleanValue;

    if (formatted === '') {
      setSelectedAmount('');
      return;
    }

    const numberValue = Number(formatted);

    if (Number.isFinite(numberValue) && numberValue <= balance) {
      setSelectedAmount(formatted);
    } else if (numberValue > balance) {
      setSelectedAmount(String(balance));
    } else {
      setSelectedAmount(formatted);
    }
  };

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
        keyboardShouldPersistTaps="handled"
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

        {/* Wallet Balance */}

        <View style={styles.balanceCard}>
          <View style={styles.balanceTop}>
            <View style={styles.balanceIcon}>
              <Ionicons name="wallet" size={27} color="#FFFFFF" />
            </View>

            <View style={styles.balanceBadge}>
              <View style={styles.activeDot} />
              <Text style={styles.balanceBadgeText}>Available</Text>
            </View>
          </View>

          <Text style={styles.balanceLabel}>Total Cashback Balance</Text>

          <Text style={styles.balanceAmount}>
            {money(balance)}
          </Text>

          <Text style={styles.balanceSubtext}>
            Your cashback is ready to use on eligible payments.
          </Text>

          <View style={styles.balanceFooter}>
            <Ionicons name="shield-checkmark-outline" size={16} color="#FFFFFF" />
            <Text style={styles.balanceFooterText}>
              Secure wallet balance
            </Text>
          </View>
        </View>

        {/* Cashback Selection */}

        <View style={styles.selectionCard}>
          <View style={styles.selectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Use Cashback</Text>
              <Text style={styles.sectionSubtitle}>
                Choose how much you want to use
              </Text>
            </View>

            <View style={styles.giftIcon}>
              <Ionicons name="gift-outline" size={23} color="#F58220" />
            </View>
          </View>

          <Text style={styles.inputLabel}>Enter amount</Text>

          <View style={styles.amountInputContainer}>
            <Text style={styles.rupeeSymbol}>₹</Text>

            <TextInput
              style={styles.amountInput}
              value={selectedAmount}
              onChangeText={handleAmountChange}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor="#B6B6B6"
              maxLength={12}
            />

            <Text style={styles.maxText}>
              / {money(balance)}
            </Text>
          </View>

          <Text style={styles.helperText}>
            You can use any amount up to your available balance.
          </Text>

          <Text style={styles.inputLabel}>Quick selection</Text>

          <View style={styles.quickAmountContainer}>
            {quickAmounts.map((amount) => {
              const isSelected = selectedValue === amount;

              return (
                <TouchableOpacity
                  key={amount}
                  activeOpacity={0.8}
                  style={[
                    styles.quickAmountButton,
                    isSelected && styles.quickAmountActive,
                  ]}
                  onPress={() => setSelectedAmount(String(amount))}
                >
                  <Text
                    style={[
                      styles.quickAmountText,
                      isSelected && styles.quickAmountActiveText,
                    ]}
                  >
                    ₹{amount}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.quickAmountButton,
                selectedValue === 0 && styles.quickAmountActive,
              ]}
              onPress={() => setSelectedAmount('0')}
            >
              <Text
                style={[
                  styles.quickAmountText,
                  selectedValue === 0 && styles.quickAmountActiveText,
                ]}
              >
                None
              </Text>
            </TouchableOpacity>
          </View>

          {/* Balance Calculation */}

          <View style={styles.calculationCard}>
            <View style={styles.calculationRow}>
              <View style={styles.calculationLeft}>
                <Ionicons
                  name="wallet-outline"
                  size={19}
                  color="#777777"
                />
                <Text style={styles.calculationLabel}>
                  Available balance
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {money(balance)}
              </Text>
            </View>

            <View style={styles.calculationRow}>
              <View style={styles.calculationLeft}>
                <Ionicons
                  name="arrow-up-circle-outline"
                  size={19}
                  color="#F58220"
                />
                <Text style={styles.calculationLabel}>
                  Cashback to use
                </Text>
              </View>
              <Text style={styles.useAmount}>
                - {money(selectedValue)}
              </Text>
            </View>

            <View style={styles.calculationDivider} />

            <View style={styles.remainingRow}>
              <View>
                <Text style={styles.remainingLabel}>
                  Remaining balance
                </Text>
                <Text style={styles.remainingHint}>
                  Amount kept in your wallet
                </Text>
              </View>

              <Text style={styles.remainingAmount}>
                {money(remainingBalance)}
              </Text>
            </View>
          </View>

          <View style={styles.infoBox}>
            <Ionicons
              name="information-circle-outline"
              size={19}
              color="#C56B18"
            />
            <Text style={styles.infoText}>
              Only the selected cashback amount will be deducted after
              successful payment. Your remaining balance stays in your wallet.
            </Text>
          </View>
        </View>

        {/* Transaction History */}

        <View style={styles.historyHeader}>
          <View>
            <Text style={styles.sectionTitle}>Transaction History</Text>
            <Text style={styles.sectionSubtitle}>
              Your recent wallet activity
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
                size={32}
                color="#F58220"
              />
            </View>
            <Text style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptySubtitle}>
              Your cashback transactions will appear here.
            </Text>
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
    paddingBottom: 40,
  },
  balanceCard: {
    backgroundColor: '#F58220',
    borderRadius: 25,
    padding: 23,
    elevation: 5,
    shadowColor: '#F58220',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 23,
  },
  balanceIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    marginRight: 7,
  },
  balanceBadgeText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  balanceLabel: {
    fontSize: 14,
    color: '#FFF2E7',
    fontWeight: '600',
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 7,
  },
  balanceSubtext: {
    fontSize: 11,
    color: '#FFF2E7',
    marginTop: 9,
    lineHeight: 17,
  },
  balanceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
    marginTop: 20,
    paddingTop: 14,
    gap: 7,
  },
  balanceFooterText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  selectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    padding: 19,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#F1E8DF',
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  selectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 23,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#242424',
  },
  sectionSubtitle: {
    fontSize: 11,
    color: '#888888',
    marginTop: 5,
  },
  giftIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#FFF3E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#444444',
    marginBottom: 10,
  },
  amountInputContainer: {
    height: 65,
    borderWidth: 1.5,
    borderColor: '#F58220',
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    backgroundColor: '#FFFCF9',
  },
  rupeeSymbol: {
    fontSize: 25,
    fontWeight: '800',
    color: '#F58220',
    marginRight: 9,
  },
  amountInput: {
    flex: 1,
    fontSize: 27,
    fontWeight: '800',
    color: '#242424',
    paddingVertical: 5,
  },
  maxText: {
    fontSize: 12,
    color: '#999999',
    fontWeight: '600',
  },
  helperText: {
    fontSize: 10,
    color: '#999999',
    marginTop: 9,
    marginBottom: 22,
  },
  quickAmountContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: 22,
  },
  quickAmountButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: '#FFF8F1',
    borderWidth: 1,
    borderColor: '#F2E6DB',
  },
  quickAmountActive: {
    backgroundColor: '#F58220',
    borderColor: '#F58220',
  },
  quickAmountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#555555',
  },
  quickAmountActiveText: {
    color: '#FFFFFF',
  },
  calculationCard: {
    backgroundColor: '#FAFAFA',
    borderRadius: 16,
    padding: 15,
  },
  calculationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  calculationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  calculationLabel: {
    fontSize: 11,
    color: '#666666',
    fontWeight: '600',
  },
  calculationValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#333333',
  },
  useAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: '#F58220',
  },
  calculationDivider: {
    height: 1,
    backgroundColor: '#EAEAEA',
    marginBottom: 15,
  },
  remainingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  remainingLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#222222',
  },
  remainingHint: {
    fontSize: 10,
    color: '#999999',
    marginTop: 4,
  },
  remainingAmount: {
    fontSize: 21,
    fontWeight: '900',
    color: '#159447',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#FFF5E9',
    padding: 12,
    borderRadius: 12,
    marginTop: 15,
    gap: 9,
    alignItems: 'flex-start',
  },
  infoText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
    color: '#85501D',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 14,
  },
  countBadge: {
    minWidth: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: '#FFF0E3',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  countText: {
    color: '#F58220',
    fontWeight: '800',
    fontSize: 12,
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
    color: '#888888',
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
    borderWidth: 1,
    borderColor: '#F3EAE1',
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: '#FFF3E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#333333',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySubtitle: {
    color: '#888888',
    fontSize: 11,
    marginTop: 6,
    textAlign: 'center',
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
