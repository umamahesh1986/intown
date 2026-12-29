// import { useEffect, useState } from 'react';
// import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions, Image } from 'react-native';
// import { Ionicons } from '@expo/vector-icons';
// import { LinearGradient } from 'expo-linear-gradient';
// import { SECTION_HEADING_TYPOGRAPHY } from './GradientSectionHeading';
// import { MerchantCardAccent } from './MerchantCardAccent';
// import { useRouter } from 'expo-router';
// import { formatOfferValidTill, getActiveSpecialOffers, isSpecialOfferExpired, SpecialOfferSource } from '../utils/specialOffer';

// export function MerchantOfferSummary({ merchant, from }: { merchant: SpecialOfferSource | null; from: 'merchant' | 'dual-merchant' }) {
//   const router = useRouter();
//   const { width } = useWindowDimensions();
//   const wide = width >= 700;
//   const [now, setNow] = useState(Date.now());
//   useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
//   const offers = getActiveSpecialOffers(merchant, now);
//   const expired = isSpecialOfferExpired(merchant, now);
//   const active = offers.length > 0;
//   return <View style={[styles.card, wide && styles.cardWide]} testID="merchant-offer-summary">
//     <MerchantCardAccent />
//     <View style={[styles.row, wide && styles.rowWide]}>
//       <LinearGradient colors={['#FF9B0B', '#FF7900']} style={[styles.icon, wide && styles.iconWide]}><Ionicons name="pricetag-outline" size={wide ? 24 : 21} color="#FFF" /></LinearGradient>
//       <View style={styles.heading}><Text style={styles.title}>Seasonal special offer</Text><Text style={styles.status}>{expired ? 'Ended · hidden from customers' : active ? 'Live for customers' : 'No active special offer'}</Text></View>
//       <View style={[styles.badge, active && styles.activeBadge]}><View style={[styles.dot, active && styles.activeDot]} /><Text style={[styles.badgeText, active && styles.activeText]}>{active ? 'Active' : 'Inactive'}</Text></View>
//     </View>
//     {!!offers.length && <Text style={styles.offer} numberOfLines={2}>{offers.join(' · ')}</Text>}
//     <View style={styles.divider} />
//     <View style={[styles.detailsRow, wide && styles.detailsRowWide]}>
//       <View style={styles.datePill}><Ionicons name="calendar-outline" size={13} color="#F58200" /><Text style={styles.date}>End date: <Text style={styles.dateValue}>{formatOfferValidTill(merchant) || 'Not set'}</Text></Text></View>
//       <Image source={require('../assets/specialoffers.png')} style={styles.offerImage} resizeMode="cover" accessibilityLabel="Special offer and discount illustration" />
//     </View>
//     <TouchableOpacity style={[styles.button, wide && styles.buttonWide]} onPress={() => router.push({ pathname: '/account', params: { from, section: 'offer' } })} accessibilityRole="button" testID="merchant-manage-offer">
//       <Ionicons name="create-outline" size={16} color="#FF6900" /><Text style={styles.buttonText}>Edit / stop special offer</Text><Ionicons name="chevron-forward" size={16} color="#FF6900" />
//     </TouchableOpacity>
//   </View>;
// }

// const styles = StyleSheet.create({
//   card: { backgroundColor: '#FFF', borderRadius: 26, marginHorizontal: 16, marginTop: 16, padding: 16, paddingTop: 20, borderWidth: 1, borderColor: '#FFE0BC', gap: 12, overflow: 'hidden', shadowColor: '#D78B43', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 3 },
//   cardWide: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 20, gap: 14, borderRadius: 24 },
//   row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, rowWide: { gap: 13 }, icon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFC36B' }, iconWide: { width: 54, height: 54, borderRadius: 18 }, heading: { flex: 1, minWidth: 0, paddingTop: 3 }, title: { ...SECTION_HEADING_TYPOGRAPHY, color: '#142136', textTransform: 'uppercase' },
//   status: { fontSize: 11, color: '#73839B', lineHeight: 16, marginTop: 2 }, offer: { fontSize: 13, lineHeight: 20, color: '#182030' },
//   badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#DFE7F2', backgroundColor: '#F0F4F9', borderRadius: 20 }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#94A3BC' }, badgeText: { fontSize: 10, fontWeight: '600', color: '#64758F' }, activeBadge: { backgroundColor: '#EAFBF1', borderColor: '#BFECD1' }, activeDot: { backgroundColor: '#16A368' }, activeText: { color: '#12804F' },
//   divider: { height: 1, backgroundColor: '#EFF2F7' }, detailsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 }, detailsRowWide: { gap: 16 }, datePill: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#FFE192', backgroundColor: '#FFFBEE', borderRadius: 20 }, date: { fontSize: 11, color: '#9B5400' }, dateValue: { color: '#17243B', fontWeight: '700' }, offerImage: { flex: 1, height: 86, borderRadius: 16, borderWidth: 1, borderColor: '#FFD6B0', backgroundColor: '#FFF3E6' },
//   button: { width: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEE', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 18, borderWidth: 1, borderColor: '#FFDC79' }, buttonWide: { minHeight: 50, paddingHorizontal: 17, borderRadius: 20 }, buttonText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#FF6900' },
// });

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  Animated,
  Easing,
  Image,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SECTION_HEADING_TYPOGRAPHY } from './GradientSectionHeading';
import { MerchantCardAccent } from './MerchantCardAccent';
import { useRouter } from 'expo-router';

import {
  formatOfferValidTill,
  getActiveSpecialOffers,
  isSpecialOfferExpired,
  SpecialOfferSource,
} from '../utils/specialOffer';

export function MerchantOfferSummary({
  merchant,
  from,
  compact = false,
}: {
  merchant: SpecialOfferSource | null;
  from: 'merchant' | 'dual-merchant';
  compact?: boolean;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();

  // Responsive breakpoints
  const isDesktop = width >= 1024;
  const isTablet = width >= 768 && width < 1024;
  const isSmallMobile = width < 380;

  const [now, setNow] = useState(Date.now());

  // Responsive image dimensions
  const imageWidth = compact ? 105 : isDesktop
    ? 250
    : isTablet
    ? 205
    : isSmallMobile
    ? 125
    : 155;

  const imageHeight = compact ? 88 : isDesktop
    ? 170
    : isTablet
    ? 140
    : isSmallMobile
    ? 88
    : 108;

  // Responsive animation sizes
  const giftSize = isDesktop ? 36 : isTablet ? 31 : 25;
  const secondGiftSize = isDesktop ? 31 : isTablet ? 27 : 22;
  const offerFontSize = isDesktop ? 15 : isTablet ? 13 : 11;
  const percentSize = isDesktop ? 43 : isTablet ? 38 : 31;
  const percentFontSize = isDesktop ? 23 : isTablet ? 21 : 17;

  // Animation values
  const giftOneY = useRef(new Animated.Value(0)).current;
  const giftTwoY = useRef(new Animated.Value(0)).current;
  const offerY = useRef(new Animated.Value(0)).current;
  const percentY = useRef(new Animated.Value(0)).current;

  const giftOneOpacity = useRef(new Animated.Value(0)).current;
  const giftTwoOpacity = useRef(new Animated.Value(0)).current;
  const offerOpacity = useRef(new Animated.Value(0)).current;
  const percentOpacity = useRef(new Animated.Value(0)).current;

  // Refresh offer status
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  const offers = getActiveSpecialOffers(merchant, now);
  const expired = isSpecialOfferExpired(merchant, now);
  const active = offers.length > 0;

  // Individual animation
  const animateElement = (
    translateY: Animated.Value,
    opacity: Animated.Value,
    delay: number,
    distance: number
  ) => {
    return Animated.loop(
      Animated.sequence([
        Animated.delay(delay),

        // Come out of image
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: -distance,
            duration: 850,
            easing: Easing.out(Easing.back(1.4)),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),

        // Stay visible
        Animated.delay(450),

        // Go back inside image
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: 0,
            duration: 750,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0,
            duration: 650,
            useNativeDriver: true,
          }),
        ]),

        Animated.delay(250),
      ])
    );
  };

  // Start animations
  useEffect(() => {
    const animations = [
      animateElement(giftOneY, giftOneOpacity, 0, isDesktop ? 55 : 42),
      animateElement(giftTwoY, giftTwoOpacity, 450, isDesktop ? 48 : 38),
      animateElement(offerY, offerOpacity, 850, isDesktop ? 40 : 30),
      animateElement(percentY, percentOpacity, 1250, isDesktop ? 45 : 35),
    ];

    animations.forEach(animation => animation.start());

    return () => {
      animations.forEach(animation => animation.stop());
    };
  }, []);

  return (
    <View
      style={[
        styles.card,
        isDesktop && styles.cardDesktop,
        isTablet && styles.cardTablet,
        compact && styles.cardCompact,
      ]}
      testID="merchant-offer-summary"
    >
      <MerchantCardAccent />

      {/* Header */}
      <View style={styles.row}>
        <LinearGradient
          colors={['#FF9B0B', '#FF7900']}
          style={[
            styles.icon,
            compact && styles.iconCompact,
            isDesktop && styles.iconDesktop,
          ]}
        >
          <Ionicons
            name="pricetag-outline"
            size={compact ? 15 : isDesktop ? 26 : 21}
            color="#FFF"
          />
        </LinearGradient>

        <View style={styles.heading}>
          <Text style={[styles.title, compact && styles.titleCompact]} numberOfLines={2}>
            Seasonal special offer
          </Text>

          <Text style={[styles.status, compact && styles.statusCompact]} numberOfLines={2}>
            {expired
              ? 'Ended · hidden from customers'
              : active
              ? 'Live for customers'
              : 'No active special offer'}
          </Text>
        </View>

        <View style={[styles.badge, compact && styles.badgeCompact, active && styles.activeBadge]}>
          <View style={[styles.dot, active && styles.activeDot]} />
          <Text style={[styles.badgeText, compact && styles.badgeTextCompact, active && styles.activeText]}>
            {active ? 'Active' : 'Inactive'}
          </Text>
        </View>
      </View>

      {/* Actual Offer Details */}
      {!!offers.length && (
        <Text style={styles.offer} numberOfLines={2}>
          {offers.join(' · ')}
        </Text>
      )}

      <View style={styles.divider} />

      {/* Date + Responsive Illustration */}
      <View
        style={[
          styles.detailsRow,
          compact && styles.detailsRowCompact,
          isSmallMobile && styles.detailsRowSmall,
        ]}
      >
        {/* End Date */}
        <View style={[styles.datePill, compact && styles.datePillCompact]}>
          <Ionicons
            name="calendar-outline"
            size={14}
            color="#F58200"
          />

          <Text style={[styles.date, compact && styles.dateCompact]}>
            End date:{' '}
            <Text style={styles.dateValue}>
              {formatOfferValidTill(merchant) || 'Not set'}
            </Text>
          </Text>
        </View>

        {/* Illustration */}
        <View
          style={[
            styles.giftContainer,
            {
              width: imageWidth,
              height: imageHeight,
              marginLeft: isDesktop ? 24 : isTablet ? 18 : 12,
            },
          ]}
        >
          {/* Static Main Image */}
          <Image
            source={require('../assets/specialoffers.png')}
            style={styles.offerImage}
            resizeMode="cover"
          />

          {/* First Gift */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.giftOne,
              {
                opacity: giftOneOpacity,
                transform: [{ translateY: giftOneY }],
              },
            ]}
          >
            <Ionicons
              name="gift"
              size={giftSize}
              color="#FF7900"
            />
          </Animated.View>

          {/* Second Gift */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.giftTwo,
              {
                opacity: giftTwoOpacity,
                transform: [{ translateY: giftTwoY }],
              },
            ]}
          >
            <Ionicons
              name="gift"
              size={secondGiftSize}
              color="#F5A623"
            />
          </Animated.View>

          {/* OFFER Label */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.floatingOffer,
              {
                opacity: offerOpacity,
                transform: [{ translateY: offerY }],
              },
            ]}
          >
            <Text
              style={[
                styles.floatingOfferText,
                { fontSize: offerFontSize },
              ]}
            >
              OFFER
            </Text>
          </Animated.View>

          {/* Percentage Symbol */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.floatingPercent,
              {
                width: percentSize,
                height: percentSize,
                borderRadius: percentSize / 2,
                opacity: percentOpacity,
                transform: [{ translateY: percentY }],
              },
            ]}
          >
            <Text
              style={[
                styles.floatingPercentText,
                { fontSize: percentFontSize },
              ]}
            >
              %
            </Text>
          </Animated.View>
        </View>
      </View>

      {/* Edit Button */}
      <TouchableOpacity
        style={[
          styles.button,
          isDesktop && styles.buttonDesktop,
          compact && styles.buttonCompact,
        ]}
        onPress={() =>
          router.push({
            pathname: '/account',
            params: {
              from,
              section: 'offer',
            },
          })
        }
        accessibilityRole="button"
        testID="merchant-manage-offer"
        activeOpacity={0.75}
      >
        <Ionicons
          name="create-outline"
          size={compact ? 13 : 17}
          color="#FF6900"
        />

        <Text style={[styles.buttonText, compact && styles.buttonTextCompact]} numberOfLines={1}>
          Edit / stop special offer
        </Text>

        <Ionicons
          name="chevron-forward"
          size={compact ? 13 : 17}
          color="#FF6900"
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF',
    borderRadius: 26,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    paddingTop: 20,
    borderWidth: 1,
    borderColor: '#FFE0BC',
    gap: 12,
    overflow: 'hidden',
    shadowColor: '#D78B43',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  cardCompact: {
    marginHorizontal: 0,
    marginTop: 0,
    padding: 8,
    borderRadius: 14,
    gap: 6,
  },

  cardDesktop: {
    paddingHorizontal: 24,
    paddingTop: 25,
    paddingBottom: 22,
    gap: 16,
    borderRadius: 28,
  },

  cardTablet: {
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 14,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  icon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFC36B',
  },
  iconCompact: { width: 27, height: 27, borderRadius: 9 },

  iconDesktop: {
    width: 56,
    height: 56,
    borderRadius: 18,
  },

  heading: {
    flex: 1,
    minWidth: 0,
    paddingTop: 3,
  },

  title: {
    ...SECTION_HEADING_TYPOGRAPHY,
    color: '#142136',
    textTransform: 'uppercase',
  },
  titleCompact: { fontSize: 8, lineHeight: 10 },
  statusCompact: { fontSize: 7, lineHeight: 9 },
  badgeCompact: { paddingHorizontal: 4, paddingVertical: 2, gap: 2 },
  badgeTextCompact: { fontSize: 6 },

  status: {
    fontSize: 11,
    color: '#73839B',
    lineHeight: 16,
    marginTop: 2,
  },

  offer: {
    fontSize: 13,
    lineHeight: 20,
    color: '#182030',
  },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#DFE7F2',
    backgroundColor: '#F0F4F9',
    borderRadius: 20,
  },

  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#94A3BC',
  },

  badgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64758F',
  },

  activeBadge: {
    backgroundColor: '#EAFBF1',
    borderColor: '#BFECD1',
  },

  activeDot: {
    backgroundColor: '#16A368',
  },

  activeText: {
    color: '#12804F',
  },

  divider: {
    height: 1,
    backgroundColor: '#EFF2F7',
  },

  // Date and image layout
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 8,
    flexWrap: 'nowrap',
    minHeight: 170,
  },

  detailsRowSmall: {
    minHeight: 105,
    gap: 2,
  },
  detailsRowCompact: { minHeight: 88, gap: 5 },

  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#FFE192',
    backgroundColor: '#FFFBEE',
    borderRadius: 20,
    flexShrink: 0,
  },
  datePillCompact: { flex: 1, minWidth: 0, paddingHorizontal: 5, paddingVertical: 6, gap: 3, borderRadius: 9 },
  dateCompact: { fontSize: 8, lineHeight: 11, flexShrink: 1 },

  date: {
    fontSize: 11,
    color: '#9B5400',
  },

  dateValue: {
    color: '#17243B',
    fontWeight: '700',
  },

  // Main Image
  giftContainer: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    overflow: 'visible',
  },

  offerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFD6B0',
  },

  giftOne: {
    position: 'absolute',
    left: '25%',
    top: '45%',
    zIndex: 3,
  },

  giftTwo: {
    position: 'absolute',
    right: '22%',
    top: '48%',
    zIndex: 3,
  },

  floatingOffer: {
    position: 'absolute',
    top: '12%',
    left: '5%',
    backgroundColor: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFD49D',
    elevation: 4,
    zIndex: 4,
  },

  floatingOfferText: {
    fontWeight: '900',
    color: '#F58200',
    letterSpacing: 1,
  },

  floatingPercent: {
    position: 'absolute',
    top: '15%',
    right: '5%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF7900',
    borderWidth: 2,
    borderColor: '#FFD49D',
    elevation: 5,
    zIndex: 5,
  },

  floatingPercentText: {
    color: '#FFF',
    fontWeight: '900',
  },

  button: {
    width: '100%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEE',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFDC79',
  },
  buttonCompact: { minHeight: 30, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 9, gap: 3 },
  buttonTextCompact: { fontSize: 8 },

  buttonDesktop: {
    minHeight: 54,
    paddingHorizontal: 19,
    borderRadius: 20,
  },

  buttonText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#FF6900',
  },
});
