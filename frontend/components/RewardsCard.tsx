
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  useWindowDimensions,
  Image,
} from 'react-native';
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

export const RewardsCard = ({
  stats,
  loading,
  error,
  onOpen,
  onHistory,
  onRedeem,
  testIDPrefix = 'rewards',
}: RewardsCardProps) => {
  const { width: screenWidth } = useWindowDimensions();

  const [cardWidth, setCardWidth] = React.useState(screenWidth - 36);
  const [hoveredMetric, setHoveredMetric] =
    React.useState<'total' | 'average' | null>(null);

  const mobile = cardWidth < 600;
  const tablet = cardWidth >= 600 && cardWidth < 1000;

  const backgroundFloat = React.useRef(new Animated.Value(0)).current;
  const intro = React.useRef(new Animated.Value(0)).current;
  const buttonPulse = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const native = Platform.OS !== 'web';

    const backgroundAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(backgroundFloat, {
          toValue: 1,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
        Animated.timing(backgroundFloat, {
          toValue: 0,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
      ])
    );

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(buttonPulse, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
        Animated.timing(buttonPulse, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
      ])
    );

    Animated.timing(intro, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    }).start();

    backgroundAnimation.start();
    pulseAnimation.start();

    return () => {
      backgroundAnimation.stop();
      pulseAnimation.stop();
    };
  }, [backgroundFloat, buttonPulse, intro]);

  const backgroundY = backgroundFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -13],
  });

  const buttonScale = buttonPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });

  const introY = intro.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  const panelHeight = mobile ? 235 : tablet ? 265 : 290;

  const total = stats?.totalEarned ?? 0;
  const balance = stats?.balance ?? total;

  const { next } = tierFor(total);
  const current = tierFor(total).current;

  const progress = next
    ? Math.min(
        1,
        Math.max(0, (total - current.min) / (next.min - current.min))
      )
    : 1;

  const unavailable = loading || error || !stats;

  const animatedProgress = useAnimatedNumber(
    unavailable ? 0 : progress * 100
  );

  const yesterday = stats?.yesterdayEarned ?? null;

  const setHover = (metric: 'total' | 'average') => {
    setHoveredMetric(metric);
  };

  const clearHover = () => {
    setHoveredMetric(null);
  };

  const renderMetric = (
    type: 'total' | 'average',
    label: string,
    value: number | undefined,
    hint: string,
    icon: 'star' | 'pie-chart'
  ) => {
    const active = hoveredMetric === type;

    return (
      <Animated.View
        style={[
          styles.metric,
          mobile && styles.metricMobile,
          tablet && styles.metricTablet,
          {
            backgroundColor: active ? '#E95B0B' : '#FFFFFF',
            borderColor: active ? '#FFFFFF' : '#FFE0C4',
            transform: [{ translateY: introY }],
            opacity: intro,
          },
        ]}
      >
        <Pressable
          style={styles.metricContents}
          onHoverIn={() => setHover(type)}
          onHoverOut={clearHover}
          onTouchMove={() => setHover(type)}
          onTouchEnd={clearHover}
          onTouchCancel={clearHover}
        >
          <View
            style={[
              styles.metricIcon,
              mobile && styles.metricIconMobile,
              active && styles.metricIconActive,
            ]}
          >
            <Ionicons
              name={icon}
              size={mobile ? 14 : 17}
              color={active ? '#FFFFFF' : '#E96A13'}
            />
          </View>

          <View style={styles.metricCopy}>
            <Text
              style={[
                styles.metricLabel,
                mobile && styles.metricLabelMobile,
                active && styles.metricTextActive,
              ]}
            >
              {label}
            </Text>

            <AnimatedNumber
              value={unavailable ? null : value}
              style={[
                styles.metricValue,
                mobile && styles.metricValueMobile,
                active && styles.metricTextActive,
              ]}
            />

            <Text
              style={[
                styles.metricHint,
                mobile && styles.metricHintMobile,
                active && styles.metricTextActive,
              ]}
            >
              {hint}
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <View style={styles.wrapper} testID={`${testIDPrefix}-card`}>
      <View
        style={[
          merchantCardSurface,
          styles.card,
          { height: panelHeight },
        ]}
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (Math.abs(cardWidth - width) > 1) {
            setCardWidth(width);
          }
        }}
      >
        {/* ANIMATED BACKGROUND */}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.backgroundAnimation,
            { transform: [{ translateY: backgroundY }] },
          ]}
        >
          <Image
            source={require('../assets/rewards-banner.png')}
            resizeMode="stretch"
            style={styles.bannerImage}
          />
        </Animated.View>

        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(255,248,238,0.12)',
            'rgba(255,231,203,0.12)',
            'rgba(255,174,105,0.10)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

        <MerchantCardAccent />

        {/* HEADER */}

        <Animated.View
          style={[
            styles.header,
            mobile && styles.headerMobile,
            tablet && styles.headerTablet,
            {
              opacity: intro,
              transform: [{ translateY: introY }],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.headerLeft}
            onPress={onOpen}
            activeOpacity={0.8}
            accessibilityRole="button"
            testID={`${testIDPrefix}-open`}
          >
            <LinearGradient
              colors={['#FF9B38', '#ED5B0A', '#C94308']}
              style={[
                styles.trophyIcon,
                mobile && styles.trophyIconMobile,
                tablet && styles.trophyIconTablet,
              ]}
            >
              <Ionicons
                name="trophy"
                size={mobile ? 17 : tablet ? 21 : 25}
                color="#FFFFFF"
              />
            </LinearGradient>

            <View style={styles.headerCopy}>
              <Text
                style={[
                  styles.title,
                  mobile && styles.titleMobile,
                  tablet && styles.titleTablet,
                ]}
              >
                MY REWARDS
              </Text>

              <Text
                style={[
                  styles.subtitle,
                  mobile && styles.subtitleMobile,
                ]}
              >
                Your rewards. Your benefits.
              </Text>
            </View>
          </TouchableOpacity>

          <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
            <TouchableOpacity
              style={[
                styles.claimButton,
                mobile && styles.claimButtonMobile,
              ]}
              onPress={onRedeem}
              activeOpacity={0.85}
              accessibilityRole="button"
              testID={`${testIDPrefix}-redeem`}
            >
              <Text
                style={[
                  styles.claimText,
                  mobile && styles.claimTextMobile,
                ]}
              >
                Claim INCoins
              </Text>

              <Ionicons
                name="arrow-forward-circle"
                size={mobile ? 14 : 18}
                color="#E95B0B"
              />
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>

        {/* AVAILABLE INCOINS - TOP CENTER */}

        <Animated.View
          style={[
            styles.balanceCard,
            mobile && styles.balanceCardMobile,
            tablet && styles.balanceCardTablet,
            {
              opacity: intro,
              transform: [{ translateY: introY }],
            },
          ]}
        >
          <LinearGradient
            colors={['#FFFFFF', '#FFF7EB', '#FFE9D1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.balanceGradient}
          >
            <View style={styles.balanceTop}>
              <View style={styles.walletIcon}>
                <Ionicons
                  name="wallet"
                  size={mobile ? 13 : 16}
                  color="#E96A13"
                />
              </View>

              <Text
                style={[
                  styles.balanceLabel,
                  mobile && styles.balanceLabelMobile,
                ]}
              >
                AVAILABLE INCOINS
              </Text>
            </View>

            <View style={styles.balanceAmountRow}>
              <AnimatedNumber
                value={unavailable ? null : balance}
                placeholder={loading ? '…' : '--'}
                style={[
                  styles.balanceValue,
                  mobile && styles.balanceValueMobile,
                ]}
                testID={`${testIDPrefix}-balance`}
              />

              <Text
                style={[
                  styles.balanceUnit,
                  mobile && styles.balanceUnitMobile,
                ]}
              >
                INCoins
              </Text>
            </View>

            <Text style={styles.balanceCaption}>
              Your rewards balance
            </Text>
          </LinearGradient>
        </Animated.View>

        {/* BOTTOM LEFT AND RIGHT METRIC CARDS */}

        <View
          style={[
            styles.metricsRow,
            mobile && styles.metricsRowMobile,
            tablet && styles.metricsRowTablet,
          ]}
        >
          {renderMetric(
            'total',
            'Total Earned',
            total,
            'INCoins',
            'star'
          )}

          {renderMetric(
            'average',
            'Avg. INCoins',
            stats?.averagePoints,
            'Per Spend',
            'pie-chart'
          )}
        </View>
      </View>

      {/* NEXT REWARD */}

      <View style={styles.detailsPanel}>
        <View
          style={[
            styles.goal,
            mobile && styles.goalMobile,
          ]}
          testID={`${testIDPrefix}-goal`}
        >
          <View
            style={[
              styles.goalLabelWrap,
              mobile && styles.goalLabelWrapMobile,
            ]}
          >
            <Ionicons name="trophy" size={18} color="#D69A25" />

            <Text
              style={[
                styles.goalLabel,
                mobile && styles.goalLabelMobile,
              ]}
            >
              Next Reward:{' '}
              <Text style={styles.goalTier}>
                {next ? `${next.name} Tier` : 'Top tier reached'}
              </Text>
            </Text>
          </View>

          <View
            style={[
              styles.track,
              mobile && styles.trackMobile,
            ]}
          >
            <LinearGradient
              colors={['#FFB12B', '#F36A13', '#D9470B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[
                styles.fill,
                { width: `${Math.round(animatedProgress)}%` },
              ]}
            />
          </View>

          <AnimatedNumber
            value={unavailable ? null : Math.round(progress * 100)}
            suffix="%"
            style={[
              styles.goalPercent,
              mobile && styles.goalPercentMobile,
            ]}
          />

          <TouchableOpacity onPress={onOpen} activeOpacity={0.7}>
            <Text style={styles.goalDetailsText}>Details →</Text>
          </TouchableOpacity>
        </View>

        {/* HISTORY */}

        <TouchableOpacity
          style={[
            styles.history,
            mobile && styles.historyMobile,
          ]}
          onPress={onHistory}
          activeOpacity={0.75}
          accessibilityRole="button"
          testID={`${testIDPrefix}-history`}
        >
          <View style={styles.historyRow}>
            <View style={styles.historyIcon}>
              <Ionicons
                name="time-outline"
                size={20}
                color="#EF750F"
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.historyTitle}>
                INCoins History
              </Text>

              <Text style={styles.historySub}>
                View INCoins earned & claimed
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color="#A0A0A0"
            />
          </View>

          {yesterday != null && yesterday > 0 && (
            <View style={styles.yesterdayPill}>
              <AnimatedNumber
                value={yesterday}
                prefix="+"
                suffix=" INCoins yesterday"
                style={styles.yesterdayText}
              />
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    marginBottom: 16,
  },

  card: {
    marginHorizontal: 18,
    borderRadius: 25,
    overflow: 'hidden',
    padding: 0,
    backgroundColor: '#FFB36F',
    borderWidth: 1,
    borderColor: '#F9D6B7',
    shadowColor: '#9B430C',
    shadowOpacity: 0.15,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },

  backgroundAnimation: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '108%',
  },

  bannerImage: {
    width: '100%',
    height: '100%',
  },

  /* HEADER */

  header: {
    position: 'absolute',
    top: 18,
    left: 25,
    right: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 5,
  },

  headerMobile: {
    top: 12,
    left: 11,
    right: 11,
  },

  headerTablet: {
    top: 15,
    left: 17,
    right: 17,
  },

  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },

  headerCopy: {
    flexShrink: 1,
  },

  trophyIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.8)',
  },

  trophyIconMobile: {
    width: 33,
    height: 33,
    borderRadius: 11,
  },

  trophyIconTablet: {
    width: 41,
    height: 41,
    borderRadius: 13,
  },

  title: {
    color: '#71300C',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  titleMobile: {
    fontSize: 13,
    letterSpacing: 0.3,
  },

  titleTablet: {
    fontSize: 18,
  },

  subtitle: {
    color: '#8C451D',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },

  subtitleMobile: {
    fontSize: 9,
  },

  claimButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FFE2C8',
    shadowColor: '#A84B0B',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },

  claimButtonMobile: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 3,
  },

  claimText: {
    color: '#D94D0A',
    fontSize: 12,
    fontWeight: '900',
  },

  claimTextMobile: {
    fontSize: 9,
  },

  /* AVAILABLE INCOINS - CENTER TOP */

  balanceCard: {
    position: 'absolute',
    top: 82,
    alignSelf: 'center',
    width: 245,
    borderRadius: 17,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.95)',
    shadowColor: '#91400E',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
    zIndex: 3,
  },

  balanceCardMobile: {
    top: 59,
    width: 185,
    borderRadius: 14,
  },

  balanceCardTablet: {
    top: 70,
    width: 215,
  },

  balanceGradient: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    alignItems: 'center',
  },

  balanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  walletIcon: {
    width: 25,
    height: 25,
    borderRadius: 9,
    backgroundColor: '#FFF0DE',
    alignItems: 'center',
    justifyContent: 'center',
  },

  balanceLabel: {
    color: '#914616',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },

  balanceLabelMobile: {
    fontSize: 8,
    letterSpacing: 0.7,
  },

  balanceAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 7,
    marginTop: 3,
  },

  balanceValue: {
    color: '#71300C',
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 36,
  },

  balanceValueMobile: {
    fontSize: 25,
    lineHeight: 30,
  },

  balanceUnit: {
    color: '#D65B12',
    fontSize: 11,
    fontWeight: '900',
  },

  balanceUnitMobile: {
    fontSize: 9,
  },

  balanceCaption: {
    color: '#A66C42',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },

  /* BOTTOM METRIC CARDS */

  metricsRow: {
    position: 'absolute',
    bottom: 17,
    left: 25,
    right: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    zIndex: 4,
  },

  metricsRowMobile: {
    bottom: 12,
    left: 12,
    right: 12,
    gap: 9,
  },

  metricsRowTablet: {
    bottom: 15,
    left: 18,
    right: 18,
    gap: 12,
  },

  metric: {
    flex: 1,
    maxWidth: 155,
    minHeight: 64,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 7,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#9C450D',
    shadowOpacity: 0.16,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },

  metricTablet: {
    maxWidth: 140,
    minHeight: 60,
  },

  metricMobile: {
    maxWidth: 125,
    minHeight: 53,
    borderRadius: 12,
    paddingHorizontal: 5,
    paddingVertical: 5,
  },

  metricContents: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },

  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#FFF1D9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  metricIconMobile: {
    width: 22,
    height: 22,
    borderRadius: 7,
  },

  metricIconActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },

  metricCopy: {
    flexShrink: 1,
    minWidth: 0,
  },

  metricLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B94E0C',
  },

  metricLabelMobile: {
    fontSize: 8,
  },

  metricValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#E95B0B',
    marginTop: 1,
  },

  metricValueMobile: {
    fontSize: 14,
  },

  metricHint: {
    fontSize: 9,
    fontWeight: '700',
    color: '#C45A13',
    marginTop: 1,
  },

  metricHintMobile: {
    fontSize: 7,
  },

  metricTextActive: {
    color: '#FFFFFF',
  },

  /* DETAILS */

  detailsPanel: {
    marginHorizontal: 18,
    marginTop: 0,
    borderRadius: 22,
    backgroundColor: '#FFFCF8',
    borderWidth: 1,
    borderColor: '#F3DCC7',
    overflow: 'hidden',
    shadowColor: '#9B430C',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },

  goal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 20,
    paddingVertical: 17,
    minHeight: 82,
    borderBottomWidth: 1,
    borderBottomColor: '#F3E4D7',
  },

  goalMobile: {
    flexWrap: 'wrap',
    gap: 9,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },

  goalLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },

  goalLabelWrapMobile: {
    width: '100%',
  },

  goalLabel: {
    fontSize: 15,
    color: '#71300C',
    fontWeight: '600',
  },

  goalLabelMobile: {
    fontSize: 13,
  },

  goalTier: {
    fontWeight: '900',
    color: '#D95A0B',
  },

  track: {
    flex: 1,
    height: 9,
    borderRadius: 10,
    backgroundColor: '#F0E1D2',
    overflow: 'hidden',
  },

  trackMobile: {
    minWidth: 50,
    height: 8,
  },

  fill: {
    height: '100%',
    borderRadius: 10,
  },

  goalPercent: {
    fontSize: 17,
    color: '#71300C',
    fontWeight: '900',
  },

  goalPercentMobile: {
    fontSize: 14,
  },

  goalDetailsText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#E95B0B',
  },

  /* HISTORY */

  history: {
    paddingHorizontal: 20,
    paddingVertical: 13,
    gap: 9,
  },

  historyMobile: {
    paddingHorizontal: 13,
    paddingVertical: 11,
  },

  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  historyIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FFF0DE',
    alignItems: 'center',
    justifyContent: 'center',
  },

  historyTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#71300C',
  },

  historySub: {
    fontSize: 11,
    color: '#8A94A6',
    marginTop: 2,
  },

  yesterdayPill: {
    alignSelf: 'flex-start',
    marginLeft: 54,
    backgroundColor: '#E8F5E9',
    borderRadius: 30,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  yesterdayText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2E7D32',
  },
});