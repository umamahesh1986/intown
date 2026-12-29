import { useINCoinsStore } from '../store/incoinsStore';
import { walletPhone, transactionTitle } from '../utils/incoins';
import React, { useState, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  SafeAreaView,
  StatusBar,
  useWindowDimensions,
  Linking,
  ImageBackground,
} from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../store/authStore';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { INTOWN_API_BASE } from '../utils/api';
import { useLocationStore } from '../store/locationStore';
import { buildRedemptionWhatsAppUrl, loadRedemptionProfile, RedemptionProfile } from '../utils/incoinsRedemption';


type PaymentTransaction = {
  transactionId: number;
  merchantId?: number | string | null;
  businessName?: string | null;
  totalPrice?: number | null;
  inTownPrice?: number | null;
  intownPrice?: number | null;
  intownSavings?: number | null;
  inTownSavings?: number | null;
  payablePrice?: number | null;
  transactionDate?: string | null;
};

type ActivityItem = {
  id: number;
  kind: 'POINTS' | 'PAYMENT';
  title: string;
  detail: string;
  value: number | null;
  date: string;
  sortDate: number;
};

type ActivityFilter = 'ALL' | 'POINTS' | 'PAYMENTS';

export default function RewardsScreen() {
  const router = useRouter();
  const { historyOnly: historyOnlyParam, from } = useLocalSearchParams<{ historyOnly?: string; from?: string }>();
  const historyOnly = historyOnlyParam === 'true';
  const { width } = useWindowDimensions();
  const { user, token } = useAuthStore();
  const { location } = useLocationStore();
  const redemptionRole = from === 'merchant' || from === 'dual-merchant' || user?.userType === 'merchant' ? 'merchant' : 'customer';
  const [redemptionProfile, setRedemptionProfile] = useState<RedemptionProfile | null>(null);
  const [redemptionLoading, setRedemptionLoading] = useState(true);
  const [redemptionError, setRedemptionError] = useState('');
  const [redemptionNotice, setRedemptionNotice] = useState('');
  const [redemptionRetry, setRedemptionRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    if (historyOnly) return;
    let active = true;
    setRedemptionProfile(null); setRedemptionLoading(true); setRedemptionError(''); setRedemptionNotice('');
    loadRedemptionProfile(redemptionRole, token).then(profile => { if (active) setRedemptionProfile(profile); })
      .catch(reason => { if (active) setRedemptionError(reason?.message || 'Unable to load your details. Please retry.'); })
      .finally(() => { if (active) setRedemptionLoading(false); });
    return () => { active = false; };
  }, [redemptionRole, token, historyOnly, user?.phone, redemptionRetry]));
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [paymentCustomerId, setPaymentCustomerId] = useState<string | null>(null);
  const wallet = useINCoinsStore();
  const balance = wallet.balance?.inCoins ?? null;
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ActivityFilter>('ALL');
  const [error, setError] = useState<string | null>(null);
  const loadedAccount = useRef('');

  const fetchData = useCallback(async (
    resolvedPhone: string,
    resolvedPaymentCustomerId: string | null,
    isActive: () => boolean = () => true,
  ) => {
    const sessionToken = useAuthStore.getState().token;
    const isCurrent = () => isActive() && useAuthStore.getState().token === sessionToken
      && useAuthStore.getState().user?.phone?.replace(/\D/g, '').slice(-10) === resolvedPhone;
    try {
      await useINCoinsStore.getState().refresh();
      if (!isCurrent()) return;
      const wallet = useINCoinsStore.getState();
      if (wallet.balanceError || wallet.historyError) throw new Error(wallet.balanceError || wallet.historyError);
      const pointActivity: ActivityItem[] = wallet.transactions.map(transaction => {
        const date = transaction.created ? new Date(transaction.created) : null;
        return { id: transaction.id, kind: 'POINTS', title: transactionTitle(transaction.transactionType),
          detail: transaction.description, value: transaction.coins,
          date: date && Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Date unavailable',
          sortDate: date && Number.isFinite(date.getTime()) ? date.getTime() : 0 };
      });
      const paymentHistoryResponse = !historyOnly && resolvedPaymentCustomerId
        ? await fetch(`${INTOWN_API_BASE}/transactions/customers/${encodeURIComponent(resolvedPaymentCustomerId)}`, { headers: { Accept: 'application/json' } }).catch(() => null)
        : null;

      let paymentActivity: ActivityItem[] = [];
      let paymentError: string | null = null;
      if (paymentHistoryResponse?.ok) {
        try {
          const paymentHistoryData = await paymentHistoryResponse.json();
          if (!Array.isArray(paymentHistoryData?.transactions)) {
            throw new Error('Purchase history response is invalid.');
          }
          const paymentTransactionsData = (paymentHistoryData.transactions as PaymentTransaction[])
            .filter((transaction) => Number.isSafeInteger(Number(transaction.transactionId)));
          paymentActivity = paymentTransactionsData.map((transaction): ActivityItem => {
            const amount = transaction.payablePrice ?? transaction.inTownPrice ?? transaction.totalPrice;
            const paid = amount == null ? null : Number(amount);
            const date = transaction.transactionDate ? new Date(transaction.transactionDate) : null;
            return {
              id: transaction.transactionId,
              kind: 'PAYMENT',
              title: transaction.businessName || 'INtown purchase',
              detail: `Payment · #ORD-${transaction.transactionId}`,
              value: paid !== null && Number.isFinite(paid) ? paid : null,
              date: date && Number.isFinite(date.getTime())
                ? date.toLocaleString()
                : 'Date unavailable',
              sortDate: date && Number.isFinite(date.getTime()) ? date.getTime() : 0,
            };
          }).filter((transaction) => Number.isSafeInteger(transaction.id));
        } catch (paymentLoadError) {
          console.error('[Rewards] Failed to parse purchase history:', paymentLoadError);
          paymentError = 'Purchase history could not be loaded.';
        }
      } else if (!historyOnly && resolvedPaymentCustomerId) {
        paymentError = paymentHistoryResponse
          ? `Purchase history could not be loaded (HTTP ${paymentHistoryResponse.status}).`
          : 'Purchase history is temporarily unavailable.';
      }

      if (!isCurrent()) return;

      setActivity([...pointActivity, ...paymentActivity].sort((a, b) => b.sortDate - a.sortDate));
      setError(paymentError);
    } catch (error) {
      console.error('[Rewards] Failed to fetch INCoins:', error);
      if (isCurrent()) {
        setError(
          historyOnly
            ? 'INCoins history is temporarily unavailable. Pull down to try again.'
            : 'Rewards are temporarily unavailable. Pull down to try again.',
        );
      }
    } finally {
      if (isCurrent()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [historyOnly]);

  const resolveCustomerId = useCallback(async (): Promise<string> => {
    return walletPhone(user?.phone ?? '');
  }, [user?.phone]);

  const resolvePaymentCustomerId = useCallback(async (): Promise<string | null> => {
    const storedCustomerId = await AsyncStorage.getItem('customer_id');
    const candidate = storedCustomerId || (user?.userType === 'member' || user?.userType === 'dual' ? user?.id : null);
    if (!candidate) return null;

    const numericId = Number(candidate);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      throw new Error('The payment history customer ID is invalid.');
    }
    return String(numericId);
  }, [user?.id, user?.userType]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const accountKey = `${user?.phone || ''}:${user?.id || ''}:${historyOnly}`;
      const firstLoad = loadedAccount.current !== accountKey;
      if (firstLoad) {
        setLoading(true);
        setCustomerId(null);
        setPaymentCustomerId(null);

        setActivity([]);
      }
      setError(null);

      const loadCustomerPoints = async () => {
        try {
          const [resolvedCustomerId, resolvedPaymentCustomerId] = await Promise.all([
            resolveCustomerId(),
            historyOnly ? Promise.resolve(null) : resolvePaymentCustomerId(),
          ]);

          if (!isActive) return;
          setCustomerId(resolvedCustomerId);
          setPaymentCustomerId(resolvedPaymentCustomerId);
          await fetchData(resolvedCustomerId, resolvedPaymentCustomerId, () => isActive);
          if (isActive) loadedAccount.current = accountKey;
        } catch (loadError) {
          console.error('[Rewards] Failed to resolve customer ID:', loadError);
          if (isActive) {
            setError(
              historyOnly
                ? 'We could not find your INCoins account. Please sign in again.'
                : 'We could not find your rewards account. Please sign in again.',
            );
            setLoading(false);
          }
        }
      };

      void loadCustomerPoints();
      return () => {
        isActive = false;
      };
    }, [fetchData, historyOnly, resolveCustomerId, resolvePaymentCustomerId, user?.phone, user?.id]),
  );

  const onRefresh = useCallback(() => {
    if (!customerId) return;
    setRefreshing(true);
    setError(null);
    void fetchData(customerId, paymentCustomerId);
  }, [customerId, fetchData, paymentCustomerId]);


  const pointActivity = activity.filter((item) => item.kind === 'POINTS');
  const paymentActivity = activity.filter((item) => item.kind === 'PAYMENT');
  const filteredActivity = historyOnly
    ? pointActivity
    : activeFilter === 'ALL'
      ? activity
      : activeFilter === 'POINTS'
        ? pointActivity
        : paymentActivity;
  const totalEarned = pointActivity.reduce((sum, item) => sum + Math.max(0, item.value ?? 0), 0);
  const averagePoints = pointActivity.length ? Math.round(totalEarned / pointActivity.length) : 0;
  const isCompact = width < 380;
  const isWide = width >= 760;
  const isDesktop = width >= 1280;
  const redeem = () => {
    if (!redemptionProfile || balance == null || !Number.isFinite(balance) || balance < 0) return;
    try {
      const url = buildRedemptionWhatsAppUrl(redemptionProfile, balance, location);
      // Open directly from the tap so mobile browsers retain user activation.
      void Linking.openURL(url).then(() => setRedemptionNotice('Send the prepared WhatsApp message to request redemption. Your INCoins remain unchanged until it is processed.'))
        .catch(() => setRedemptionError('Could not open WhatsApp. Please check that WhatsApp is available and try again.'));
    } catch (reason: any) { setRedemptionError(reason.message); }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#FF8A00" />
        <Text style={styles.loadingText}>Loading INCoins...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <LinearGradient
        colors={['#EF7900', '#D94E00']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, !historyOnly && styles.headerCompact]}
      >
        <View style={[styles.headerContent, isWide && styles.headerContentWide, isDesktop && styles.headerContentDesktop]}>
          <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/member-dashboard')} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerCopy}><Text style={[styles.headerTitle, !historyOnly && styles.headerTitleCompact]}>{historyOnly ? 'INCoins History' : 'Rewards'}</Text></View>
          <View style={styles.headerLogo} accessibilityLabel="Rewards"><Ionicons name="gift" size={23} color="#FFFFFF" /></View>
        </View>
      </LinearGradient>

      <FlatList
        data={filteredActivity}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        contentContainerStyle={[
          styles.listContent,
          width >= 760 && styles.listContentWide,
          isDesktop && styles.listContentDesktop,
          width < 760 && styles.listContentMobile,
          isCompact && styles.listContentCompact,
          !historyOnly && styles.listContentRewards,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#FF8A00']}
            tintColor="#FF8A00"
          />
        }
        ListHeaderComponent={
          <>
            {!historyOnly && (
              <>
                <Animated.View
                  entering={FadeInDown.duration(650).springify()}
                  layout={LinearTransition.springify()}
                  style={styles.cardWrapper}
                >
                  <LinearGradient
                    colors={['#FFAD3B', '#F47A00', '#DF5D00']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.card, { height: isDesktop ? 360 : isWide ? 320 : isCompact ? 250 : 280 }, isCompact && styles.cardCompact]}
                  >
                    <ImageBackground
                      pointerEvents="none"
                      source={require('../assets/rewards-banner.png')}
                      resizeMode="stretch"
                      style={styles.rewardsBannerImage}
                      imageStyle={styles.rewardsBannerImageStyle}
                    />
                    <View style={styles.cardGlow} />
                    <View style={styles.cardTop}>
                      <View style={styles.heroHeading}>
                        <View style={styles.heroHeadingIcon}><Ionicons name="trophy" size={22} color="#FFF" /></View>
                        <View><Text style={styles.heroTitle}>MY REWARDS</Text><Text style={styles.heroSubtitle}>Your rewards. Your benefits.</Text></View>
                      </View>
                      <TouchableOpacity
                        onPress={redeem}
                        disabled={redemptionLoading || !redemptionProfile || balance == null || !Number.isFinite(balance) || balance < 0}
                        accessibilityRole="button"
                        accessibilityLabel="Request INCoins redemption on WhatsApp"
                        testID="rewards-redeem-whatsapp"
                        style={[styles.claimButton, (redemptionLoading || !redemptionProfile || balance == null || !Number.isFinite(balance) || balance < 0) && { opacity: 0.55 }]}
                      >
                        {redemptionLoading ? <ActivityIndicator color="#8A430A" size="small" /> : <><Text style={styles.claimButtonText}>Claim INCoins</Text><Ionicons name="arrow-forward" size={13} color="#8A430A" /></>}
                      </TouchableOpacity>
                    </View>

                    <View style={[styles.balanceContainer, isCompact && styles.balanceContainerCompact]}>
                      <Text style={styles.balanceLabel}>AVAILABLE INCOINS</Text>
                      <Text style={[styles.balanceValue, isCompact && styles.balanceValueCompact]}>
                        <AnimatedNumber value={balance} precision={0} />
                        <Text style={styles.ptsUnit}> INCoins</Text>
                      </Text>
                      {!!redemptionError && <View><Text style={styles.redemptionMessage}>{redemptionError}</Text><TouchableOpacity onPress={() => setRedemptionRetry(value => value + 1)}><Text style={styles.redemptionRetry}>Retry</Text></TouchableOpacity></View>}
                      {!!redemptionNotice && <Text style={styles.redemptionMessage} accessibilityLiveRegion="polite">{redemptionNotice}</Text>}
                    </View>
                    <View style={[styles.heroStatsRow, isCompact && styles.heroStatsRowCompact]}>
                      <View style={[styles.heroStatCard, isCompact && styles.heroStatCardCompact]}><View style={styles.heroStatIcon}><Ionicons name="star" size={15} color="#76420B" /></View><View><Text style={styles.heroStatLabel}>Total Earned</Text><Text style={styles.heroStatValue}><AnimatedNumber value={totalEarned} /></Text><Text style={styles.heroStatCaption}>INCoins</Text></View></View>
                      <View style={[styles.heroStatCard, isCompact && styles.heroStatCardCompact]}><View style={styles.heroStatIcon}><Ionicons name="pie-chart" size={15} color="#76420B" /></View><View><Text style={styles.heroStatLabel}>Avg. INCoins</Text><Text style={styles.heroStatValue}><AnimatedNumber value={averagePoints} /></Text><Text style={styles.heroStatCaption}>Per Spend</Text></View></View>
                    </View>
                  </LinearGradient>
                </Animated.View>
                <View style={[styles.nextRewardRow, isCompact && styles.nextRewardRowCompact]}><Ionicons name="trophy-outline" size={17} color="#D99820" /><Text style={styles.nextRewardText}>Next Reward: <Text style={styles.nextRewardEmphasis}>Keep earning INCoins</Text></Text><View style={styles.rewardProgressTrack}><View style={styles.rewardProgressFill} /></View><TouchableOpacity style={styles.rewardDetails} onPress={() => router.push('/member-card')}><Text style={styles.rewardDetailsText}>Details</Text><Ionicons name="arrow-forward" size={12} color="#E65A00" /></TouchableOpacity></View>
                <TouchableOpacity style={styles.historyLink} onPress={() => router.push({ pathname: '/rewards', params: { historyOnly: 'true', from: String(from || 'member') } })} accessibilityRole="link" accessibilityLabel="Open INCoins History">
                  <View style={styles.historyLinkIcon}><Ionicons name="time-outline" size={19} color="#FF7900" /></View><View style={styles.historyLinkCopy}><Text style={styles.historyLinkTitle}>INCoins History</Text><Text style={styles.historyLinkSubtitle}>View INCoins earned &amp; claimed</Text></View><Ionicons name="chevron-forward" size={20} color="#A7A7A7" />
                </TouchableOpacity>
              </>
            )}

            <View style={styles.historyHeading}>
              <View>
                <Text style={styles.sectionEyebrow}>{historyOnly ? 'YOUR ACTIVITY' : 'YOUR ACTIVITY'}</Text>
                <Text style={styles.sectionTitle}>{historyOnly ? 'All Transaction history' : 'Transaction history'}</Text>
              </View>
              <View style={styles.historyCount}>
                <Text style={styles.historyCountText}><AnimatedNumber value={filteredActivity.length} /></Text>
              </View>
            </View>
            {error ? (
              <TouchableOpacity onPress={onRefresh} activeOpacity={0.8} style={styles.errorCard}>
                <Ionicons name="cloud-offline-outline" size={19} color="#FF8A00" />
                <Text style={styles.errorText}>{error}</Text>
                <Ionicons name="refresh-outline" size={17} color="#FF8A00" />
              </TouchableOpacity>
            ) : null}
            {!historyOnly && (
              <View style={styles.filterRow}>
                {([
                  { key: 'ALL', label: 'All activity' },
                  { key: 'POINTS', label: 'INCoins' },
                  { key: 'PAYMENTS', label: 'Payment history' },
                ] as const).map((filter) => (
                  <TouchableOpacity
                    key={filter.key}
                    onPress={() => setActiveFilter(filter.key)}
                    style={[
                      styles.filterButton,
                      activeFilter === filter.key && styles.filterButtonActive,
                    ]}
                    activeOpacity={0.68}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        activeFilter === filter.key && styles.filterTextActive,
                      ]}
                    >{filter.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={FadeInDown.delay(Math.min(index, 8) * 45).duration(500).springify()}
            layout={LinearTransition.springify()}
            style={[styles.historyItem, isCompact && styles.historyItemCompact]}
          >
            <View
              style={[
                styles.iconContainer,
                item.kind === 'POINTS' ? styles.creditBg : styles.paymentBg,
              ]}
            >
              {item.kind === 'POINTS' ? (
                <Ionicons name="wallet-outline" size={22} color="#F07800" />
              ) : (
                <Ionicons name="card-outline" size={22} color="#F07800" />
              )}
            </View>

            <View style={styles.historyInfo}>
              <Text style={styles.historyTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.historyDate}>{item.detail} · {item.date}</Text>
            </View>

            <Text
              style={[
                styles.historyPoints,
                isCompact && styles.historyPointsCompact,
                item.kind === 'POINTS' ? styles.creditText : styles.paymentText,
              ]}
            >
              {item.kind === 'PAYMENT' && item.value === null ? 'Amount unavailable' : <><AnimatedNumber
                value={item.value ?? 0} precision={2}
                prefix={(item.value ?? 0) >= 0 ? '+' : ''}
              />{item.kind === 'POINTS' && <Text style={{ fontSize: 11, fontWeight: '600' }}> INCoins</Text>}</>}
            </Text>
          </Animated.View>
        )}
        ListEmptyComponent={filteredActivity.length === 0 && !error ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name={activeFilter === 'PAYMENTS' ? 'card-outline' : 'gift-outline'}
                size={23}
                color="#FF9B24"
              />
            </View>
            <Text style={styles.emptyTitle}>
              {historyOnly
                ? 'No INCoins history yet'
                : activeFilter === 'PAYMENTS'
                  ? 'No payments to show yet'
                  : 'Your rewards journey starts here'}
            </Text>
            <Text style={styles.emptyText}>
              {historyOnly
                ? 'Your earned INCoins will appear here.'
                : activeFilter === 'PAYMENTS'
                  ? 'Your eligible purchase history will appear here.'
                  : 'Completed reward credits will appear here.'}
            </Text>
          </View>
        ) : null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  claimButton: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: '#FFFFFF',
    shadowColor: '#793000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24,
    shadowRadius: 4,
    elevation: 3,
  },
  claimButtonText: { color: '#D94E00', fontSize: 10, fontWeight: '900' },
  redemptionMessage: { color: '#FFF', fontSize: 12, lineHeight: 18, marginTop: 10 },
  redemptionRetry: { color: '#FFF', fontSize: 13, fontWeight: '700', textDecorationLine: 'underline', marginTop: 6 },
  container: {
    flex: 1,
    backgroundColor: '#FFF8F1',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
  },
  loadingText: {
    marginTop: 10,
    color: '#6F6257',
    fontSize: 14,
  },
  errorText: {
    flex: 1,
    color: '#A84416',
    fontSize: 14,
    marginHorizontal: 10,
    lineHeight: 19,
  },
  emptyText: {
    color: '#74685E',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 27,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.38)',
    shadowColor: '#9E3900',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 9,
  },
  headerContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  headerContentWide: {
    paddingHorizontal: 12,
  },
  headerContentDesktop: {
    paddingHorizontal: 28,
  },
  headerCopy: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerEyebrow: {
    color: '#FFE4C8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
  },
  headerTitle: {
    marginTop: 3,
    fontSize: 34,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  headerSubtitle: {
    marginTop: 4,
    color: '#FFEBD8',
    fontSize: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  headerLogo: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  listContent: {
    width: '100%',
    paddingHorizontal: 20,
    paddingBottom: 48,
    paddingTop: 24,
  },
  listContentWide: {
    paddingHorizontal: 32,
  },
  listContentDesktop: {
    paddingHorizontal: 48,
    paddingTop: 32,
    paddingBottom: 56,
  },
  listContentMobile: {
    maxWidth: 600,
    alignSelf: 'center',
  },
  listContentCompact: {
    paddingHorizontal: 14,
    paddingTop: 15,
  },
  listContentRewards: { paddingHorizontal: 12, paddingTop: 12 },
  rewardsBannerImage: { ...StyleSheet.absoluteFillObject },
  rewardsBannerImageStyle: { width: '100%', height: '100%', resizeMode: 'stretch' },
  headerCompact: { paddingTop: 8, paddingBottom: 8, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, shadowOpacity: 0.12, elevation: 3 },
  headerTitleCompact: { fontSize: 20, lineHeight: 26, marginTop: 0 },
  cardWrapper: {
    marginBottom: 0,
    borderRadius: 30,
    elevation: 13,
    shadowColor: '#9E3900',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 23,
  },
  card: {
    minHeight: 280,
    overflow: 'hidden',
    padding: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.72)',
    borderRadius: 30,
  },
  cardCompact: {
    minHeight: 250,
    padding: 16,
  },
  cardGlow: {
    position: 'absolute',
    width: 190,
    height: 190,
    top: -103,
    right: -63,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 95,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroHeadingIcon: { width: 54, height: 54, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', backgroundColor: 'rgba(122,45,0,0.22)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: '#71310C', fontSize: 26, lineHeight: 30, fontWeight: '900', letterSpacing: 0.5 },
  heroSubtitle: { color: '#71310C', fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(120, 47, 0, 0.48)',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 220, 145, 0.8)',
    borderRadius: 20,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  balanceContainer: {
    marginTop: 14,
    alignItems: 'center',
  },
  balanceContainerCompact: {
    marginTop: 12,
  },
  balanceLabel: {
    color: '#FFF9F0',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  balanceValue: {
    marginTop: 3,
    color: '#4A230B',
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -0.6,
    backgroundColor: '#F7C65A',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#FFF1BD',
    paddingHorizontal: 28,
    paddingVertical: 4,
  },
  balanceValueCompact: {
    fontSize: 27,
    paddingHorizontal: 17,
  },
  ptsUnit: { color: '#67340D', fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  heroStatsRow: { position: 'absolute', left: 26, right: 26, bottom: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  heroStatCard: { width: 200, minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,221,154,0.9)', backgroundColor: '#173454', shadowColor: '#552600', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  heroStatsRowCompact: { left: 12, right: 12, gap: 8 },
  heroStatCardCompact: { width: '48%', minHeight: 64, gap: 6, paddingHorizontal: 7, paddingVertical: 6 },
  heroStatIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#F6D06E', alignItems: 'center', justifyContent: 'center' },
  heroStatLabel: { color: '#FFDE91', fontSize: 11, lineHeight: 14, fontWeight: '700' },
  heroStatValue: { color: '#FFFFFF', fontSize: 22, lineHeight: 25, fontWeight: '900' },
  heroStatCaption: { color: '#FFCF5E', fontSize: 9, lineHeight: 11, fontWeight: '700' },
  nextRewardRow: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#F2DDC8', backgroundColor: '#FFFEFC' },
  nextRewardRowCompact: { minHeight: 88, flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, justifyContent: 'center' },
  nextRewardText: { color: '#7A3C17', fontSize: 14, fontWeight: '600', flexShrink: 1 },
  nextRewardEmphasis: { color: '#E85D04', fontWeight: '800' },
  rewardProgressTrack: { flex: 1, minWidth: 50, height: 9, borderRadius: 6, backgroundColor: '#FCE2CA', overflow: 'hidden' },
  rewardProgressFill: { width: '100%', height: '100%', borderRadius: 6, backgroundColor: '#E9540B' },
  rewardDetails: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rewardDetailsText: { color: '#E65A00', fontSize: 12, fontWeight: '800' },
  historyLink: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24, backgroundColor: '#FFFEFC', borderBottomWidth: 1, borderColor: '#F2DDC8', borderRadius: 0 },
  historyLinkIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#FFF1E1', alignItems: 'center', justifyContent: 'center' },
  historyLinkCopy: { flex: 1 },
  historyLinkTitle: { color: '#66310F', fontSize: 17, fontWeight: '800' },
  historyLinkSubtitle: { color: '#8A91A0', fontSize: 12, marginTop: 3 },
  balanceCreditButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 9,
    marginTop: 18,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.82)',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    elevation: 5,
    shadowColor: '#873700',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  balanceCreditButtonText: {
    color: '#3A2112',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  sectionTitle: {
    marginTop: 3,
    color: '#211811',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  historyHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionEyebrow: {
    color: '#FF8A00',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  historyCount: {
    minWidth: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: '#FFF0E1',
  },
  historyCountText: {
    color: '#E96B00',
    fontSize: 12,
    fontWeight: '700',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#FFF0E8',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    minHeight: 108,
    padding: 14,
    borderWidth: 1.2,
    borderColor: '#F0C779',
    borderRadius: 20,
    backgroundColor: '#FFF7E8',
    elevation: 3,
    shadowColor: '#7A3A10',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.075,
    shadowRadius: 7,
  },
  statCardCompact: {
    minHeight: 100,
    padding: 10,
  },
  statValue: {
    marginTop: 7,
    color: '#24180F',
    fontSize: 16,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 2,
    color: '#81766C',
    fontSize: 10,
  },
  statCardCompactValue: {
    fontSize: 14,
  },
  statCardCompactLabel: {
    fontSize: 9,
  },
  creditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  creditIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#FFF0E1',
  },
  creditHeaderText: {
    flex: 1,
    marginLeft: 10,
  },
  creditTitle: {
    color: '#231C16',
    fontSize: 17,
    fontWeight: '700',
  },
  creditSubtitle: {
    marginTop: 2,
    color: '#82766C',
    fontSize: 11,
  },
  creditModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
    backgroundColor: 'rgba(28, 20, 14, 0.58)',
  },
  creditModalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 13,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: '#F1E1D2',
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    elevation: 16,
    shadowColor: '#24170F',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 22,
  },
  creditModalHandle: {
    width: 38,
    height: 4,
    alignSelf: 'center',
    marginBottom: 17,
    borderRadius: 2,
    backgroundColor: '#E7DCD2',
  },
  creditModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalCloseButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: '#FFF4E9',
  },
  creditModalForm: {
    paddingBottom: 8,
  },
  creditManualCard: {
    paddingTop: 8,
  },
  creditFieldLabel: {
    marginTop: 12,
    marginBottom: 7,
    color: '#3A3028',
    fontSize: 12,
    fontWeight: '700',
  },
  creditSourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  creditSourceOption: {
    flex: 1,
    minWidth: 90,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E7D6C5',
    borderRadius: 12,
    backgroundColor: '#FFF9F4',
    alignItems: 'center',
  },
  creditSourceOptionActive: {
    borderColor: '#D95F00',
    backgroundColor: '#FFF0E1',
  },
  creditSourceOptionText: {
    color: '#5A463B',
    fontSize: 12,
    fontWeight: '700',
  },
  creditSourceOptionTextActive: {
    color: '#D95F00',
  },
  fieldLabel: {
    marginTop: 12,
    marginBottom: 7,
    color: '#3A3028',
    fontSize: 12,
    fontWeight: '700',
  },
  creditInput: {
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderWidth: 1.2,
    borderColor: '#E8D7C7',
    borderRadius: 14,
    backgroundColor: '#FFFEFC',
    color: '#231C16',
    fontSize: 14,
    shadowColor: '#7A3A10',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 4,
  },
  creditTextArea: {
    minHeight: 92,
    textAlignVertical: 'top',
  },
  creditInfoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 4,
    padding: 12,
    borderRadius: 13,
    backgroundColor: '#FFF4E8',
  },
  creditInfoText: {
    flex: 1,
    color: '#76543A',
    fontSize: 11,
    lineHeight: 16,
  },
  creditSubmitWrap: {
    marginTop: 1,
  },
  creditFormError: {
    marginTop: 11,
    color: '#B42318',
    fontSize: 12,
    lineHeight: 17,
  },
  creditSuccess: {
    marginTop: 11,
    color: '#18794E',
    fontSize: 12,
    lineHeight: 17,
  },
  creditSelectionCard: {
    padding: 17,
    borderWidth: 1,
    borderColor: '#F2DFC8',
    borderRadius: 20,
    backgroundColor: '#FFFDFC',
  },
  creditSelectionTitle: {
    marginTop: 10,
    color: '#231C16',
    fontSize: 18,
    fontWeight: '800',
  },
  creditSelectionSubtitle: {
    marginTop: 4,
    color: '#8A7B6F',
    fontSize: 11,
    lineHeight: 16,
  },
  creditSecondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#E7D6C5',
    borderRadius: 14,
    backgroundColor: '#FFF9F4',
  },
  creditSecondaryButtonText: {
    color: '#5A463B',
    fontSize: 12,
    fontWeight: '700',
  },
  creditPaymentCard: {
    marginTop: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E8DCCF',
    borderRadius: 18,
    backgroundColor: '#FFFDFB',
  },
  creditPaymentTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  creditPaymentIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#FFF0E1',
  },
  creditPaymentInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  creditPaymentTitle: {
    color: '#231C16',
    fontSize: 14,
    fontWeight: '700',
  },
  creditPaymentMeta: {
    marginTop: 2,
    color: '#8A7B6F',
    fontSize: 10,
  },
  creditPaymentAmount: {
    color: '#201713',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'right',
  },
  creditPaymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 42,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: '#EF7000',
  },
  creditPaymentButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  creditReceipt: {
    padding: 17,
    borderWidth: 1,
    borderColor: '#E8F0E9',
    borderRadius: 18,
    backgroundColor: '#FCFFFC',
  },
  creditReceiptIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    borderRadius: 24,
    backgroundColor: '#E8F5EC',
  },
  creditReceiptTitle: {
    marginTop: 11,
    color: '#18794E',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  creditReceiptPoints: {
    marginTop: 12,
    color: '#D86100',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  creditReceiptBalance: {
    marginTop: 3,
    color: '#65584E',
    fontSize: 12,
    textAlign: 'center',
  },
  creditReceiptDivider: {
    height: 1,
    marginVertical: 15,
    backgroundColor: '#EDE6DF',
  },
  creditReceiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 7,
  },
  creditReceiptLabel: {
    flex: 1,
    color: '#82766C',
    fontSize: 11,
  },
  creditReceiptValue: {
    flex: 1,
    color: '#30261E',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'right',
  },
  creditReceiptDone: {
    marginTop: 14,
  },
  creditEstimate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F2D5B8',
    borderRadius: 16,
    backgroundColor: '#FFF7EF',
  },
  creditEstimateCopy: {
    gap: 4,
  },
  creditEstimateLabel: {
    color: '#987B64',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  creditEstimateValue: {
    color: '#CF5E00',
    fontSize: 20,
    fontWeight: '800',
  },
  creditApiNote: {
    marginTop: 9,
    color: '#82766C',
    fontSize: 10,
    lineHeight: 15,
  },
  creditSubmitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    marginTop: 18,
    borderRadius: 15,
    backgroundColor: '#EF7000',
    borderWidth: 1,
    borderColor: '#D95F00',
  },
  creditSubmitDisabled: {
    backgroundColor: '#B9AEA4',
  },
  creditSubmitEnabled: {
    backgroundColor: '#EF7000',
    elevation: 3,
    shadowColor: '#A74400',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  creditSubmitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  filterButton: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.2,
    borderColor: '#E6D4C2',
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
  },
  filterButtonActive: {
    borderColor: '#D95F00',
    backgroundColor: '#FF8A00',
    elevation: 3,
    shadowColor: '#B64D00',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
  },
  filterText: {
    color: '#6E6258',
    fontSize: 11,
    fontWeight: '600',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderWidth: 1.2,
    borderColor: '#EAD9C9',
    borderRadius: 20,
    marginBottom: 10,
    shadowColor: '#63300D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.065,
    shadowRadius: 7,
    elevation: 2,
  },
  historyItemCompact: {
    paddingHorizontal: 11,
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  creditBg: {
    backgroundColor: '#FFF0E1',
  },
  paymentBg: {
    backgroundColor: '#FFF0E1',
  },
  historyInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#241D17',
  },
  historyDate: {
    fontSize: 12,
    color: '#867A70',
    marginTop: 2,
  },
  historyPoints: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  historyPointsCompact: {
    fontSize: 12,
  },
  creditText: {
    color: '#FFA12D',
  },
  paymentText: {
    color: '#302116',
  },
  emptyCard: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    borderWidth: 1,
    borderColor: '#F0E2D5',
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
  },
  emptyIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderRadius: 17,
    backgroundColor: '#FFF0E1',
  },
  emptyTitle: {
    marginBottom: 6,
    color: '#241D17',
    fontSize: 15,
    fontWeight: '600',
  },
});
