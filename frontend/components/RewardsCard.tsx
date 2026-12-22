import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing, Platform, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { tierFor, RewardsInsights } from '../utils/rewardsInsights';
import { AnimatedNumber, useAnimatedNumber } from './AnimatedNumber';
import { MerchantCardAccent, merchantCardSurface } from './MerchantCardAccent';

export interface RewardsCardStats extends Partial<RewardsInsights> {
  totalEarned: number;
  transactionCount: number;
  averagePoints: number;
  balance?: number;
}

interface RewardsCardProps {
  stats: RewardsCardStats | null;
  loading?: boolean;
  error?: boolean;
  onOpen: () => void;
  onHistory: () => void;
  onRedeem: () => void;
  testIDPrefix?: string;
}


export const RewardsCard = ({ stats, loading, error, onOpen, onHistory, onRedeem, testIDPrefix = 'rewards' }: RewardsCardProps) => {
  const { width: screenWidth } = useWindowDimensions();
  const [measuredCardWidth, setMeasuredCardWidth] = React.useState<number | null>(null);
  const cardWidth = measuredCardWidth ?? Math.max(0, screenWidth - 36);
  const viewportWidth = measuredCardWidth == null ? screenWidth : measuredCardWidth + 36;
  const mobile = viewportWidth < 640;
  const compact = viewportWidth < 900;
  const bannerPulse = React.useRef(new Animated.Value(0)).current;
  const buttonPulse = React.useRef(new Animated.Value(0)).current;
  const statsIntro = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(bannerPulse, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(bannerPulse, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [bannerPulse]);
  React.useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(buttonPulse, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(buttonPulse, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    Animated.timing(statsIntro, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
    pulse.start();
    return () => pulse.stop();
  }, [buttonPulse, statsIntro]);
  const bannerScale = bannerPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const bannerLift = bannerPulse.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const buttonScale = buttonPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] });
  const statsOpacity = statsIntro;
  const statsLift = statsIntro.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const panelHeight = mobile ? 318 : Math.min(306, Math.max(260, cardWidth * 0.17));
  const metricWidth = mobile ? '40%' : compact ? '25%' : '18%';
  const metricsHeight = mobile ? 60 : compact ? 84 : 160;
  const bannerArtHeight = mobile ? 230 : compact ? 170 : panelHeight;
  const total = stats?.totalEarned ?? 0;
  const balance = stats?.balance ?? total;
  const { current, next } = tierFor(total);
  const progress = next ? Math.min(1, Math.max(0, (total - current.min) / (next.min - current.min))) : 1;
  const toGo = next ? Math.max(0, next.min - total) : 0;
  const unavailable = loading || error || !stats;
  const animatedProgress = useAnimatedNumber(unavailable ? 0 : progress * 100);

  const monthDelta =
    stats?.thisMonthEarned != null && stats?.lastMonthEarned != null && stats.lastMonthEarned > 0
      ? Math.round(((stats.thisMonthEarned - stats.lastMonthEarned) / stats.lastMonthEarned) * 100)
      : null;
  const yesterday = stats?.yesterdayEarned ?? null;

  return (
    <View style={styles.wrapper} testID={`${testIDPrefix}-card`}>
      <View
        style={[merchantCardSurface, styles.card, { height: panelHeight }]}
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (measuredCardWidth == null || Math.abs(measuredCardWidth - width) > 1) setMeasuredCardWidth(width);
        }}
      >
        <Animated.Image pointerEvents="none" source={require('../assets/rewards-banner.png')} resizeMode="cover" style={[styles.bannerArt, { height: bannerArtHeight, transform: [{ scale: bannerScale }, { translateY: bannerLift }] }]} />
      <MerchantCardAccent />
      <TouchableOpacity style={[styles.header, compact && styles.headerCompact]} onPress={onOpen} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Open My Rewards" testID={`${testIDPrefix}-open`}>
        <View style={[styles.trophyIcon, compact && styles.trophyIconCompact]}><Ionicons name="trophy" size={compact ? 20 : 30} color="#FFD34F" /></View>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, mobile && styles.titleMobile]}>MY REWARDS</Text>
          <Text style={[styles.headerSubtitle, mobile && styles.headerSubtitleMobile]}>Available INCoins</Text>
        </View>
      </TouchableOpacity>

      <View style={[styles.balance, compact && styles.balanceCompact, mobile && styles.balanceMobile]}>
        <View style={styles.balanceGlow} />
        <View style={{ flex: 1 }}>
          <View style={styles.balanceLabelRow}>
            <Text style={styles.balanceLabel}>AVAILABLE INCoins</Text>
            <View style={styles.liveDot} />
          </View>
          <View style={styles.balanceRow}>
            <AnimatedNumber value={unavailable ? null : balance} placeholder={loading ? '…' : '--'} style={styles.balanceValue} testID={`${testIDPrefix}-balance`} />
          </View>
        </View>
        <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
          <TouchableOpacity style={[styles.redeemBtn, compact && styles.redeemBtnCompact]} onPress={onRedeem} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Claim INCoins" testID={`${testIDPrefix}-redeem`}>
            <Text style={[styles.redeemText, compact && styles.redeemTextCompact]}>Claim INCoins</Text>
            <Ionicons name="arrow-forward" size={14} color="#FF7A00" />
          </TouchableOpacity>
        </Animated.View>
      </View>

      <View style={[styles.metricsRow, { height: metricsHeight }]}>
        <Animated.View style={[styles.metric, styles.metricLeft, { width: metricWidth }, compact && styles.metricCompact, mobile && styles.metricMobile, !mobile && compact && styles.metricTablet, { opacity: statsOpacity, transform: [{ translateY: statsLift }] }]}>
          <View style={[styles.metricIcon, compact && styles.metricIconCompact, !mobile && compact && styles.metricIconTablet]}>
            <Ionicons name="star" size={compact ? 16 : 24} color="#FF9D00" />
          </View>
          <View style={styles.metricCopy}>
            <Text style={[styles.metricLabel, compact && styles.metricLabelCompact, !mobile && compact && styles.metricLabelTablet, mobile && styles.metricLabelMobile, !compact && styles.metricLabelDesktop]}>Total Earned</Text>
            <AnimatedNumber value={unavailable ? null : total} style={[styles.metricValue, compact && styles.metricValueCompact, !mobile && compact && styles.metricValueTablet, mobile && styles.metricValueMobile, !compact && styles.metricValueDesktop]} />
            <Text style={[styles.metricHint, compact && styles.metricHintCompact, !mobile && compact && styles.metricHintTablet, mobile && styles.metricHintMobile, !compact && styles.metricHintDesktop, monthDelta != null && monthDelta < 0 && styles.metricHintNeg]} accessibilityLabel={monthDelta == null ? `${stats?.transactionCount ?? 0} transactions` : `${monthDelta}% month over month`}>INCoins</Text>
          </View>
        </Animated.View>
        <Animated.View style={[styles.metric, styles.metricRight, { width: metricWidth }, compact && styles.metricRightCompact, mobile && styles.metricRightMobile, !mobile && compact && styles.metricRightTablet, { opacity: statsOpacity, transform: [{ translateY: statsLift }] }]}>
          <View style={[styles.metricIcon, compact && styles.metricIconCompact, !mobile && compact && styles.metricIconTablet]}>
            <Ionicons name="pie-chart" size={compact ? 16 : 24} color="#F15A24" />
          </View>
          <View style={styles.metricCopy}>
            <Text style={[styles.metricLabel, compact && styles.metricLabelCompact, !mobile && compact && styles.metricLabelTablet, mobile && styles.metricLabelMobile, !compact && styles.metricLabelDesktop]}>Avg. INCoins</Text>
            <AnimatedNumber value={unavailable ? null : stats?.averagePoints} style={[styles.metricValue, compact && styles.metricValueCompact, !mobile && compact && styles.metricValueTablet, mobile && styles.metricValueMobile, !compact && styles.metricValueDesktop]} />
            <Text style={[styles.metricHint, compact && styles.metricHintCompact, !mobile && compact && styles.metricHintTablet, mobile && styles.metricHintMobile, !compact && styles.metricHintDesktop, styles.metricHintOrange]}>Per Spend</Text>
          </View>
        </Animated.View>
      </View>
      </View>

      <View style={styles.detailsPanel}>
        <View style={[styles.goal, mobile && styles.goalMobile]} testID={`${testIDPrefix}-goal`}>
          <View style={[styles.goalLabelWrap, mobile && styles.goalLabelWrapMobile]}>
            <Ionicons name="trophy" size={mobile ? 17 : 20} color="#D6AA35" />
            <Text style={[styles.goalLabel, mobile && styles.goalLabelMobile]}>Goal: <Text style={styles.goalTier}>{next ? `${next.name} Tier` : 'Top tier reached'}</Text></Text>
          </View>
          <View style={[styles.track, mobile && styles.trackMobile]}>
            <LinearGradient colors={['#155BEA', '#7A20D5', '#C43CCF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fill, { width: `${Math.round(animatedProgress)}%` }]} />
          </View>
          <AnimatedNumber value={unavailable ? null : Math.round(progress * 100)} suffix="%" style={[styles.goalPercent, mobile && styles.goalPercentMobile]} />
          <TouchableOpacity onPress={onOpen} accessibilityRole="button" accessibilityLabel="View reward tier details" style={[styles.goalDetails, mobile && styles.goalDetailsMobile]}>
            <Text style={[styles.goalDetailsText, mobile && styles.goalDetailsTextMobile]}>View Details {'\u2192'}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={[styles.history, mobile && styles.historyMobile]} onPress={onHistory} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Open INCoins history" testID={`${testIDPrefix}-history`}>
        <View style={styles.historyRow}>
        <View style={styles.historyIcon}>
          <Ionicons name="time-outline" size={18} color="#FF8C00" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.historyTitle}>INCoins History</Text>
          <Text style={styles.historySub}>View INCoins earned & claimed</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#9AA3B2" />
        </View>
        {yesterday != null && yesterday > 0 && (
          <View style={styles.yesterdayPill}>
            <AnimatedNumber value={yesterday} prefix="+" suffix=" INCoins yesterday" style={styles.yesterdayText} />
          </View>
        )}
      </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 14, gap: 0 },
  card: {
    marginHorizontal: 18,
    marginTop: 0,
    marginBottom: 0,
    backgroundColor: 'transparent',
    borderColor: '#FAD4E8',
    borderRadius: 24,
    padding: 0,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  bannerArt: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%' },
  header: { position: 'absolute', left: 24, top: 22, zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerCompact: { left: 14, top: 14, gap: 8 },
  headerCopy: { flex: 1 },
  trophyIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(255,190,48,0.22)', alignItems: 'center', justifyContent: 'center' },
  trophyIconCompact: { width: 44, height: 44, borderRadius: 22 },
  headerSubtitle: { color: 'rgba(255,255,255,0.94)', fontSize: 15, marginTop: 2 },
  title: { fontSize: 25, fontWeight: '900', color: '#FFFFFF' },
  titleMobile: { fontSize: 17 },
  headerSubtitleMobile: { fontSize: 11 },
  balance: { position: 'absolute', top: 36, left: '55%', right: 24, height: 70, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  balanceCompact: { top: 12, left: 'auto', right: 14, height: 44, width: 148 },
  balanceMobile: { top: 14, left: undefined, right: 10, width: 136 },
  balanceGlow: { position: 'absolute', right: -30, top: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.14)' },
  balanceLabelRow: { display: 'none' },
  balanceLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 11, fontWeight: '800', letterSpacing: 0.9 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFE08A' },
  balanceRow: { display: 'none' },
  balanceValue: { color: '#FFF', fontSize: 34, fontWeight: '900', lineHeight: 38 },
  balanceUnit: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  balanceSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
  redeemBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF', borderRadius: 999, paddingHorizontal: 32, paddingVertical: 15 },
  redeemBtnCompact: { paddingHorizontal: 14, paddingVertical: 10, gap: 5 },
  redeemText: { color: '#F04E12', fontSize: 17, fontWeight: '800' },
  redeemTextCompact: { fontSize: 13 },
  metricsRow: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  metric: { position: 'absolute', bottom: 0, width: '20%', minHeight: 160, flexDirection: 'row', backgroundColor: 'rgba(45,12,86,0.98)', borderRadius: 80, paddingHorizontal: 24, paddingVertical: 12, alignItems: 'center', justifyContent: 'flex-start', gap: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  metricLeft: { left: '16%' },
  metricRight: { right: '14%' },
  metricCompact: { left: '5%', minHeight: 80, paddingHorizontal: 8, gap: 6 },
  metricRightCompact: { right: '5%', minHeight: 80, paddingHorizontal: 8, gap: 6 },
  metricTablet: { minHeight: 80, paddingHorizontal: 8, gap: 6 },
  metricRightTablet: { right: '5%' },
  metricMobile: { left: '4%', minHeight: 56, paddingHorizontal: 6, gap: 4 },
  metricRightMobile: { right: '4%', minHeight: 56, paddingHorizontal: 6, gap: 4 },
  metricIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,205,74,0.2)', alignItems: 'center', justifyContent: 'center' },
  metricIconCompact: { width: 26, height: 26, borderRadius: 13 },
  metricIconTablet: { width: 32, height: 32, borderRadius: 16 },
  metricCopy: { minWidth: 0, alignItems: 'flex-start' },
  metricValue: { fontSize: 34, fontWeight: '900', color: '#FFFFFF' },
  metricValueCompact: { fontSize: 22 },
  metricValueTablet: { fontSize: 22 },
  metricValueMobile: { fontSize: 18 },
  metricValueDesktop: { fontSize: 30 },
  metricLabel: { fontSize: 17, color: 'rgba(255,255,255,0.96)', marginTop: 1 },
  metricLabelCompact: { fontSize: 11 },
  metricLabelTablet: { fontSize: 12 },
  metricLabelMobile: { fontSize: 10 },
  metricLabelDesktop: { fontSize: 15 },
  metricHint: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginTop: 1 },
  metricHintCompact: { fontSize: 10 },
  metricHintTablet: { fontSize: 10 },
  metricHintMobile: { fontSize: 9 },
  metricHintDesktop: { fontSize: 13 },
  metricHintNeg: { color: '#C62828' },
  metricHintOrange: { color: '#FFE08A' },
  detailsPanel: { marginHorizontal: 18, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.94)', borderWidth: 1, borderColor: '#F4E8F2', shadowColor: '#7F3A85', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4, overflow: 'hidden' },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 24, paddingVertical: 18, minHeight: 92, borderBottomWidth: 1, borderBottomColor: '#F0E8F2' },
  goalMobile: { flexWrap: 'wrap', gap: 10, paddingHorizontal: 14, paddingVertical: 13, minHeight: 86 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 0 },
  goalLabelWrapMobile: { width: '100%', gap: 8 },
  goalLabel: { fontSize: 22, color: '#10123E', fontWeight: '600' },
  goalLabelMobile: { fontSize: 15 },
  goalTier: { fontWeight: '800' },
  track: { flex: 1, height: 12, borderRadius: 8, backgroundColor: '#E7D9F3', marginVertical: 0, overflow: 'hidden' },
  trackMobile: { minWidth: 56, height: 9 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: '#FF8C00' },
  goalPercent: { color: '#10123E', fontSize: 22, fontWeight: '900' },
  goalPercentMobile: { fontSize: 15 },
  goalDetails: { paddingLeft: 6 },
  goalDetailsMobile: { paddingLeft: 0 },
  goalDetailsText: { color: '#F04E12', fontSize: 22, fontWeight: '800' },
  goalDetailsTextMobile: { fontSize: 14 },
  goalMeta: { fontSize: 11.5, color: '#8A94A6' },
  history: { gap: 10, marginHorizontal: 0, marginTop: 0, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 0, backgroundColor: 'transparent' },
  historyMobile: { paddingHorizontal: 14, paddingVertical: 12 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  historyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFF1E0', alignItems: 'center', justifyContent: 'center' },
  historyTitle: { fontSize: 20, fontWeight: '800', color: '#10123E' },
  historySub: { fontSize: 15, color: '#8A94A6', marginTop: 1 },
  yesterdayPill: { alignSelf: 'flex-start', marginLeft: 44, backgroundColor: '#E8F5E9', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  yesterdayText: { fontSize: 11, fontWeight: '800', color: '#2E7D32' },
});
