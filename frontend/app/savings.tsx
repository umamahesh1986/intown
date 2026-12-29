import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, TextInput, ImageBackground, Animated, Easing } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';
import { INTOWN_API_BASE } from '../utils/api';
import { getSavingsPeriodTotals, getTransactionSavings, isSavedTransaction } from '../utils/savingsTotals';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface ApiTransaction {
  transactionId: number;
  status?: string | null;
  transactionStatus?: string | null;
  paymentStatus?: string | null;
  transaction_status?: string | null;
  payment_status?: string | null;
  businessName?: string;
  merchantName?: string;
  totalPrice?: number;
  inTownPrice?: number;
  intownPrice?: number;
  intownSavings?: number;
  inTownSavings?: number;
  payablePrice?: number;
  transactionDate: string;
}

interface ApiPeriodData {
  totalPrice?: number;
  intownPrice?: number;
  intownSavings?: number;
  inTownSavings?: number;
  totalPayablePrice?: number;
  transactionCount?: number;
}

interface SavingsApiResponse {
  today: ApiPeriodData;
  thisMonth: ApiPeriodData;
  thisYear: ApiPeriodData;
  lifetime: ApiPeriodData;
  transactions: ApiTransaction[];
}

interface SavingsTransaction {
  id: string;
  date: string;
  businessName: string;
  amount: number;
  savings: number;
  paidAmount: number;
}

interface SavingsSummary {
  today: number;
  thisMonth: number;
  thisYear: number;
  lifetime: number;
  totalTransactions: number;
}

export default function Savings() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [transactions, setTransactions] = useState<SavingsTransaction[]>([]);
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  const [summary, setSummary] = useState<SavingsSummary>({
    today: 0,
    thisMonth: 0,
    thisYear: 0,
    lifetime: 0,
    totalTransactions: 0,
  });
  const walletMoney = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(walletMoney, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.delay(350),
        Animated.timing(walletMoney, { toValue: 2, duration: 700, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.delay(450),
        Animated.timing(walletMoney, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [walletMoney]);

  // Savings Calculator state
  const [monthlySpend, setMonthlySpend] = useState('10000');

  // Check if user is a regular 'user' (not member or merchant)
  const isRegularUser = user?.userType === 'user' || user?.userType === null || !user?.userType;

  const fetchSavingsData = async () => {
    try {
      // Get customer ID from AsyncStorage
      const customerId = await AsyncStorage.getItem('customer_id');
      const effectiveCustomerId = customerId || user?.id;
      
      if (!effectiveCustomerId) {
        console.log('No customer ID available');
        setIsLoading(false);
        setRefreshing(false);
        return;
      }

      // Fetch savings data from API
      const response = await fetch(
        `${INTOWN_API_BASE}/transactions/customers/${effectiveCustomerId}`,
        {
          headers: {
            Accept: 'application/json',
          },
        }
      );

      if (!response.ok) {
        throw new Error(`API request failed: ${response.status}`);
      }

      const data: SavingsApiResponse = await response.json();
      const transactionData = Array.isArray(data.transactions) ? data.transactions : [];
      const periodTotals = getSavingsPeriodTotals(transactionData);

      setSummary({
        ...periodTotals,
        lifetime: transactionData.reduce((total, transaction) => total + getTransactionSavings(transaction), 0),
        totalTransactions: transactionData.filter(isSavedTransaction).length,
      });

      const transformedTransactions: SavingsTransaction[] = transactionData.map((tx) => ({
        id: String(tx.transactionId),
        date: tx.transactionDate,
        businessName: tx.businessName || tx.merchantName || 'Unknown Shop',
        amount: tx.totalPrice ?? 0,
        savings: getTransactionSavings(tx),
        paidAmount: tx.payablePrice ?? tx.inTownPrice ?? tx.intownPrice
          ?? Math.max((tx.totalPrice ?? 0) - getTransactionSavings(tx), 0),
      }));

      setTransactions(transformedTransactions);
    } catch (error) {
      console.error('Error fetching savings:', error);
      // Reset to empty state on error
      setTransactions([]);
      setSummary({
        today: 0,
        thisMonth: 0,
        thisYear: 0,
        lifetime: 0,
        totalTransactions: 0,
      });
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSavingsData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSavingsData();
  }, []);

  const formatCurrency = (amount: number) => {
    return `₹${amount.toFixed(2)}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  // Savings Calculator Component (for regular users)
  const SavingsCalculator = () => (
    <ScrollView style={styles.content}>
      {/* Hero Section */}
      <View style={styles.heroSection}>
        <Ionicons name="calculator" size={48} color="#FF8A00" />
        <Text style={styles.heroTitle}>Calculate Your Savings</Text>
        <Text style={styles.heroSubtitle}>
          See how much you can save by shopping at INtown partner stores
        </Text>
      </View>

      {/* Savings Calculator Card */}
      <View style={styles.calculatorCard}>
        <View style={styles.calculatorHeader}>
          <Ionicons name="calculator-outline" size={22} color="#FF7A00" />
          <Text style={styles.calculatorTitle}>Savings Calculator</Text>
        </View>

        <Text style={styles.calculatorLabel}>ESTIMATED MONTHLY SPEND</Text>

        <View style={styles.inputBox}>
          <Text style={styles.currency}>₹</Text>
          <TextInput
            style={styles.calculatorInput}
            keyboardType="numeric"
            value={monthlySpend}
            onChangeText={setMonthlySpend}
            placeholder="Enter amount"
            placeholderTextColor="#999"
          />
        </View>

        <View style={styles.resultRow}>
          <View style={styles.monthlyBox}>
            <Text style={styles.resultLabel}>MONTHLY SAVINGS</Text>
            <Text style={styles.monthlyValue}>
              ₹ {Math.floor(Number(monthlySpend) * 0.15)}
            </Text>
          </View>

          <View style={styles.annualBox}>
            <Text style={styles.annualLabel}>ANNUAL SAVINGS</Text>
            <Text style={styles.annualValue}>
              ₹ {Math.floor(Number(monthlySpend) * 0.15 * 12)}
            </Text>
          </View>
        </View>
      </View>

      {/* Info Cards */}
      <View style={styles.infoSection}>
        <View style={styles.infoCard}>
          <View style={styles.infoIconContainer}>
            <Ionicons name="trending-up" size={24} color="#FF8A00" />
          </View>
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>Are you still paying total bill ?</Text>
            <Text style={styles.infoText}>
              No need. INtown offers you special price.
            </Text>
          </View>
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoIconContainer}>
            <Ionicons name="storefront" size={24} color="#FF8A00" />
          </View>
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>More Partner Stores at your area</Text>
            <Text style={styles.infoText}>
              Shop from groceries, restaurants, salons, medicals and more services.
            </Text>
          </View>
        </View>

        <View style={styles.infoCard}>
          <View style={styles.infoIconContainer}>
            <Ionicons name="flash" size={24} color="#FF8A00" />
          </View>
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>Worried about coupons ?</Text>
            <Text style={styles.infoText}>
              Get immediate savings at checkout without any coupons and scratch cards.
            </Text>
          </View>
        </View>
      </View>

      {/* CTA Section */}
      <View style={styles.ctaSection}>
        <Text style={styles.ctaTitle}>Ready to Start Saving?</Text>
        <Text style={styles.ctaSubtitle}>
          Register as a member to unlock your savings journey
        </Text>
        <TouchableOpacity
          style={styles.ctaButton}
          onPress={() => router.push('/register-member')}
        >
          <Ionicons name="person-add" size={20} color="#FFF" />
          <Text style={styles.ctaButtonText}>Become a Member</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  // Full Savings View (for members and merchants)
  const FullSavingsView = () => (
    <ScrollView
      style={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF8A00']} />
      }
    >
      {/* Summary Cards */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryCard}>
          <View style={styles.summaryIconContainer}>
            <Ionicons name="today" size={17} color="#FFF" />
          </View>
          <View style={styles.summaryCopy}><Text style={styles.summaryLabel}>Today</Text><View style={styles.summaryValueRow}><Text style={styles.summaryValue}>{formatCurrency(summary.today)}</Text><Ionicons name="caret-up" size={8} color="#28B876" /></View></View>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryIconContainer}>
            <Ionicons name="calendar" size={17} color="#FFF" />
          </View>
          <View style={styles.summaryCopy}><Text style={styles.summaryLabel}>Month</Text><View style={styles.summaryValueRow}><Text style={styles.summaryValue}>{formatCurrency(summary.thisMonth)}</Text><Ionicons name="trending-up" size={8} color="#FF6B35" /></View></View>
        </View>

        <View style={styles.summaryCard}>
          <View style={[styles.summaryIconContainer, styles.summaryIconYear]}>
            <Ionicons name="trending-up" size={17} color="#FFF" />
          </View>
          <View style={styles.summaryCopy}><Text style={styles.summaryLabel}>Year</Text><Text style={styles.summaryValue}>{formatCurrency(summary.thisYear)}</Text></View>
        </View>
      </View>

      {/* Total Savings Banner */}
      <ImageBackground source={require('../assets/saving.png')} resizeMode="cover" imageStyle={styles.totalBannerImage} style={styles.totalBanner}>
        <View style={styles.totalIcon}>
          <Ionicons name="wallet" size={19} color="#FFF" />
          <Animated.View pointerEvents="none" style={[styles.walletCoin, {
            opacity: walletMoney.interpolate({ inputRange: [0, 0.35, 1, 1.65, 2], outputRange: [0, 1, 1, 1, 0] }),
            transform: [
              { translateX: 0 },
              { translateY: walletMoney.interpolate({ inputRange: [0, 1, 2], outputRange: [8, 0, -9] }) },
              { scale: walletMoney.interpolate({ inputRange: [0, 1, 2], outputRange: [0.75, 1, 0.75] }) },
            ],
          }]}><Text style={styles.walletCoinText}>₹</Text></Animated.View>
          <Animated.View pointerEvents="none" style={[styles.walletCoin, styles.walletCoinSecond, {
            opacity: walletMoney.interpolate({ inputRange: [0, 0.35, 1, 1.65, 2], outputRange: [0, 1, 1, 1, 0] }),
            transform: [
              { translateX: 0 },
              { translateY: walletMoney.interpolate({ inputRange: [0, 1, 2], outputRange: [8, 0, -9] }) },
              { scale: walletMoney.interpolate({ inputRange: [0, 1, 2], outputRange: [0.75, 1, 0.75] }) },
            ],
          }]}><Text style={styles.walletCoinText}>₹</Text></Animated.View>
        </View>
        <View style={styles.totalBannerText}>
          <Text style={styles.totalLabel}>Total Lifetime Savings</Text>
          <Text style={styles.totalValue}>{formatCurrency(summary.lifetime)}</Text>
        </View>
        <View style={styles.totalTransactions}><Ionicons name="list" size={10} color="#FFF" /><Text style={styles.totalTransactionsText}>{summary.totalTransactions} Transactions</Text></View>
      </ImageBackground>

      {/* Transactions Section */}
      <View style={styles.transactionsSection}>
        <View style={styles.sectionHeadingRow}><Text style={styles.sectionTitle}>Recent Transactions</Text><View style={styles.sectionDot} /></View>

        {transactions.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIllustration}><Ionicons name="receipt" size={34} color="#FFB04A" /><Ionicons name="gift" size={28} color="#F05A00" style={styles.emptyGift} /></View>
            <Text style={styles.emptyTitle}>No Savings Yet</Text>
            <Text style={styles.emptyText}>
              Start shopping at INtown partner stores to earn savings on every purchase!
            </Text>
            <TouchableOpacity
              style={styles.exploreButton}
              onPress={() => router.push('/member-dashboard')}
            >
              <Text style={styles.exploreButtonText}>Explore Partner Stores</Text>
              <Ionicons name="chevron-forward" size={14} color="#FFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.transactionsGrid}>
            {(showAllTransactions ? transactions : transactions.slice(0, 4)).map((transaction) => (
              <View key={transaction.id} style={styles.transactionGridCard}>
                <View style={styles.transactionGridHeader}>
                  <View style={styles.transactionGridIcon}>
                    <Ionicons name="storefront" size={20} color="#FF8A00" />
                  </View>
                  <Text style={styles.transactionGridShop} numberOfLines={1}>
                    {transaction.businessName}
                  </Text>
                </View>
                <Text style={styles.transactionGridDate}>{formatDate(transaction.date)}</Text>
                <View style={styles.transactionGridDivider} />
                <View style={styles.transactionGridRow}>
                  <Text style={styles.transactionGridLabel}>Bill</Text>
                  <Text style={styles.transactionGridValue}>{formatCurrency(transaction.amount)}</Text>
                </View>
                <View style={styles.transactionGridRow}>
                  <Text style={styles.transactionGridLabel}>Saved</Text>
                  <Text style={styles.transactionGridSaved}>{formatCurrency(transaction.savings)}</Text>
                </View>
                <View style={styles.transactionGridRow}>
                  <Text style={styles.transactionGridLabel}>Paid</Text>
                  <Text style={styles.transactionGridPaid}>{formatCurrency(transaction.paidAmount)}</Text>
                </View>
              </View>
            ))}
            {transactions.length > 4 && (
              <TouchableOpacity
                style={styles.moreButton}
                onPress={() => setShowAllTransactions(!showAllTransactions)}
              >
                <Text style={styles.moreButtonText}>
                  {showAllTransactions ? 'Less' : 'More'}
                </Text>
                <Ionicons
                  name={showAllTransactions ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color="#FF8A00"
                />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* How It Works */}
      <View style={styles.howItWorks}>
        <View style={styles.howItWorksHeader}>
          <Text style={styles.howItWorksTitle}>How Savings Work</Text>
          <View style={styles.easyStepsBadge}><Text style={styles.easyStepsText}>3 Easy Steps</Text></View>
        </View>
        <View style={styles.howItWorksDivider} />
        <View style={styles.stepContainer}>
          <View pointerEvents="none" style={styles.stepConnector} />
          <View style={styles.step}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>1</Text>
            </View>
            <View style={styles.stepIcon}><Ionicons name="storefront" size={19} color="#F36C0A" /></View>
            <View style={styles.stepCopy}><Text style={styles.stepText}>Shop at INtown partner stores</Text><Text style={styles.stepSubtext}>View your earned rewards, vouchers & cashback</Text></View>
            <Ionicons name="chevron-forward" size={17} color="#F29A68" />
          </View>
          <View style={styles.step}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>2</Text>
            </View>
            <View style={styles.stepIcon}><Ionicons name="phone-portrait" size={19} color="#4B5563" /></View>
            <View style={styles.stepCopy}><Text style={styles.stepText}>Pay using INtown app</Text><Text style={styles.stepSubtext}>Pay from your cashback online.</Text></View>
            <Ionicons name="chevron-forward" size={17} color="#F29A68" />
          </View>
          <View style={styles.step}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>3</Text>
            </View>
            <View style={styles.stepIcon}><Ionicons name="gift" size={21} color="#F36C0A" /></View>
            <View style={styles.stepCopy}><Text style={styles.stepText}>Get instant savings on every purchase</Text><Text style={styles.stepSubtext}>Earn on every purchase.</Text></View>
            <Ionicons name="chevron-forward" size={17} color="#F29A68" />
          </View>
        </View>
      </View>
    </ScrollView>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1A1A1A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{isRegularUser ? 'Savings Calculator' : 'My Savings'}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FF8A00" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isRegularUser ? 'Savings Calculator' : 'My Savings'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <TouchableOpacity
        style={styles.rewardsButton}
        onPress={() => router.push('/rewards')}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Open My Rewards"
      >
        <View style={styles.rewardsIcon}><Ionicons name="gift" size={15} color="#FFF" /></View>
        <View style={styles.rewardsCopy}><Text style={styles.rewardsButtonText}>My Rewards</Text><Text style={styles.rewardsSubtitle}>View your earned rewards, vouchers &amp; cashback</Text></View>
        <Text style={styles.rewardsLink}>Explore Rewards</Text>
        <Ionicons name="chevron-forward" size={13} color="#FF7900" />
      </TouchableOpacity>

      {isRegularUser ? <SavingsCalculator /> : <FullSavingsView />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFEFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 5,
    minHeight: 36,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },
  backButton: { width: 26, height: 26, justifyContent: 'center' },
  headerTitle: { fontSize: 11, lineHeight: 15, fontWeight: '700', color: '#263449' },
  rewardsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8EE',
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    minHeight: 40,
    borderBottomWidth: 1,
    borderColor: '#F4DDC5',
  },
  rewardsIcon: { width: 25, height: 25, borderRadius: 8, backgroundColor: '#FF7900', alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  rewardsCopy: { flex: 1, minWidth: 0 },
  rewardsButtonText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    color: '#273449',
  },
  rewardsSubtitle: { color: '#687487', fontSize: 7, lineHeight: 9, marginTop: 1 },
  rewardsLink: { color: '#E65C00', fontSize: 7, fontWeight: '600', marginRight: 2 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#666' },
  content: { flex: 1 },

  // Savings Calculator Styles (for regular users)
  heroSection: {
    backgroundColor: '#FFF',
    padding: 24,
    alignItems: 'center',
  },
  heroTitle: { fontSize: 24, fontWeight: 'bold', color: '#1A1A1A', marginTop: 12 },
  heroSubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  calculatorCard: {
    backgroundColor: '#FFF',
    margin: 16,
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: '#FF8A00',
  },
  calculatorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  calculatorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
    marginLeft: 8,
  },
  calculatorLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 20,
  },
  currency: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FF8A00',
    marginRight: 8,
  },
  calculatorInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  resultRow: {
    flexDirection: 'row',
    gap: 12,
  },
  monthlyBox: {
    flex: 1,
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  annualBox: {
    flex: 1,
    backgroundColor: '#FFF3E0',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  resultLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#4CAF50',
    marginBottom: 4,
  },
  monthlyValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#4CAF50',
  },
  annualLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FF8A00',
    marginBottom: 4,
  },
  annualValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FF8A00',
  },
  infoSection: {
    padding: 16,
    gap: 12,
  },
  infoCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoContent: {
    marginLeft: 12,
    flex: 1,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  infoText: {
    fontSize: 13,
    color: '#666',
    marginTop: 4,
  },
  ctaSection: {
    backgroundColor: '#FF8A00',
    margin: 16,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  ctaTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },
  ctaSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
    marginTop: 8,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
  },
  ctaButtonText: {
    color: '#FF8A00',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Full Savings View Styles (for members/merchants)
  summaryContainer: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 0,
    paddingBottom: 6,
    gap: 5,
  },
  summaryCard: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#FFFEFC',
    borderColor: '#F1E0D2',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 5,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    position: 'relative',
  },
  summaryIconContainer: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: '#FF7900',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 0,
    marginRight: 8,
    shadowColor: '#F36C0A',
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 2,
  },
  summaryIconYear: { backgroundColor: '#F5A800', shadowColor: '#F5A800' },
  summaryCopy: { alignItems: 'flex-start', minWidth: 0 },
  summaryValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  summaryLabel: { fontSize: 7, lineHeight: 9, color: '#667085', marginBottom: 1 },
  summaryValue: { fontSize: 9, lineHeight: 12, fontWeight: '700', color: '#263449' },
  totalBanner: {
    position: 'relative',
    overflow: 'hidden',
    marginHorizontal: 8,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    height: 76,
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
  },
  totalBannerImage: { borderRadius: 10 },
  totalIcon: { width: 29, height: 29, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  walletCoin: { position: 'absolute', right: 1, top: -2, width: 13, height: 13, borderRadius: 7, backgroundColor: '#FFE08A', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  walletCoinSecond: { right: undefined, left: 1, top: undefined, bottom: -2, backgroundColor: '#FFD15B' },
  walletCoinText: { fontSize: 8, lineHeight: 10, color: '#D85C00', fontWeight: '800' },
  totalBannerText: { flex: 1, marginLeft: 8 },
  totalLabel: { fontSize: 8, lineHeight: 11, color: 'rgba(255,255,255,0.9)' },
  totalValue: { fontSize: 16, lineHeight: 19, fontWeight: '800', color: '#FFF' },
  totalTransactions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.1)',
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 20,
  },
  totalTransactionsText: { fontSize: 7, color: '#FFF' },
  transactionsSection: { paddingHorizontal: 0, paddingTop: 7, paddingBottom: 4 },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5, paddingBottom: 5, borderBottomWidth: 1, borderColor: '#F2E1D1' },
  sectionDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#FF7900' },
  sectionTitle: { fontSize: 8, lineHeight: 11, fontWeight: '700', color: '#344054', marginBottom: 0 },
  emptyState: {
    backgroundColor: '#FFFEFC',
    borderRadius: 0,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
    minHeight: 116,
    justifyContent: 'center',
  },
  emptyIllustration: { width: 54, height: 46, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  emptyGift: { position: 'absolute', right: -2, bottom: 0 },
  emptyTitle: { fontSize: 10, lineHeight: 13, fontWeight: '700', color: '#263449', marginTop: 1 },
  emptyText: {
    fontSize: 7,
    color: '#536174',
    textAlign: 'center',
    marginTop: 2,
    lineHeight: 10,
  },
  exploreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6400',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
    marginTop: 5,
    gap: 5,
  },
  exploreButtonText: { color: '#FFF', fontSize: 7, fontWeight: '600' },
  
  // Grid Layout for Transactions
  transactionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingVertical: 12,
    marginTop: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FF8A00',
    gap: 6,
  },
  moreButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF8A00',
  },
  transactionGridCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 14,
    width: '48%',
    minWidth: 150,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  transactionGridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  transactionGridIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFF3E0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  transactionGridShop: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1A1A',
    flex: 1,
  },
  transactionGridDate: {
    fontSize: 11,
    color: '#999',
    marginBottom: 10,
  },
  transactionGridDivider: {
    height: 1,
    backgroundColor: '#F0F0F0',
    marginBottom: 10,
  },
  transactionGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  transactionGridLabel: {
    fontSize: 12,
    color: '#888',
  },
  transactionGridValue: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1A1A1A',
  },
  transactionGridSaved: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4CAF50',
  },
  transactionGridPaid: {
    fontSize: 13,
    fontWeight: '500',
    color: '#FF8A00',
  },
  
  // Legacy list styles (kept for reference)
  transactionCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  transactionLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  transactionIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFF3E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionInfo: { marginLeft: 12, flex: 1 },
  transactionShop: { fontSize: 16, fontWeight: '600', color: '#1A1A1A' },
  transactionDate: { fontSize: 12, color: '#999', marginTop: 2 },
  transactionCategory: { fontSize: 12, color: '#FF8A00', marginTop: 2 },
  transactionRight: { alignItems: 'flex-end' },
  transactionAmount: { fontSize: 14, fontWeight: '500', color: '#1A1A1A' },
  transactionSavings: { fontSize: 13, color: '#4CAF50', marginTop: 2, fontWeight: '600' },
  transactionPaid: { fontSize: 12, color: '#666', marginTop: 2 },
  howItWorks: {
    backgroundColor: '#FFF8F1',
    marginHorizontal: 14,
    marginTop: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    borderRadius: 22,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 22,
    shadowColor: '#BB6A36',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  howItWorksHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  howItWorksTitle: { fontSize: 16, lineHeight: 21, fontWeight: '800', color: '#22242A' },
  easyStepsBadge: { borderRadius: 20, borderWidth: 1, borderColor: '#FFD0AE', backgroundColor: '#FFE7D5', paddingHorizontal: 12, paddingVertical: 5 },
  easyStepsText: { color: '#E65D19', fontSize: 11, fontWeight: '700' },
  howItWorksDivider: { height: 1, backgroundColor: '#F6DCCB', marginBottom: 20 },
  stepContainer: { gap: 14, position: 'relative' },
  stepConnector: { position: 'absolute', left: 39, top: 35, bottom: 35, width: 1, backgroundColor: '#FFC397' },
  step: { minWidth: 0, minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 14, position: 'relative', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FFE3D2', borderRadius: 16, paddingHorizontal: 15, paddingVertical: 12, shadowColor: '#C6754B', shadowOpacity: 0.04, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  stepNumber: {
    position: 'absolute',
    left: 16,
    top: 12,
    zIndex: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FF8A00',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { color: '#FFF', fontWeight: 'bold', fontSize: 10, lineHeight: 12 },
  stepIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFF0E3', alignItems: 'center', justifyContent: 'center' },
  stepCopy: { flex: 1, minWidth: 0 },
  stepText: { fontSize: 14, lineHeight: 18, color: '#24252A', fontWeight: '700', flex: 1 },
  stepSubtext: { fontSize: 12, lineHeight: 16, color: '#737373', marginTop: 2 },
});
