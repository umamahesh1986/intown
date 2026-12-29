import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Animated, Easing, Platform, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { extractImageUrls } from '../utils/api';
import { categoryChipColor } from '../utils/categoryChipColor';
import { getActiveSpecialOffers, getSpecialOfferImageUrl } from '../utils/specialOffer';
import { NearbyOfferTag } from './NearbyOfferTag';

// Subtle looping glow + breathe used behind special-offer cards.
const usePulse = (enabled: boolean) => {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, pulse]);
  return pulse;
};

interface Props {
  shop: any;
  onPress: (shop: any) => void;
  testID?: string;
  memberStyle?: boolean;
}

export const hasSpecialOffer = (shop: any) => getActiveSpecialOffers(shop).length > 0;

// Shops with an active special offer first, keeping the original order otherwise.
export const sortSpecialOffersFirst = (shops: any[]) =>
  [...(shops || [])].sort((a, b) => Number(hasSpecialOffer(b)) - Number(hasSpecialOffer(a)));

// Horizontal "nearby shops" card used on the member & dual dashboards.
// Merchants with an active special offer get a highlighted treatment (ribbon, green frame, offer pill).
export const NearbyMerchantCard = ({ shop, onPress, testID, memberStyle = false }: Props) => {
  const { width: viewportWidth } = useWindowDimensions();
  const entrance = useRef(new Animated.Value(memberStyle ? 0 : 1)).current;
  useEffect(() => {
    if (!memberStyle) return;
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, memberStyle]);
  const cardWidth = memberStyle
    ? Math.min(360, Math.max(280, viewportWidth * 0.31))
    : Math.min(220, Math.max(160, viewportWidth * 0.165));
  const urls = extractImageUrls(shop.image ?? shop.s3ImageUrl);
  const imageUri = urls[0] ?? (typeof shop.image === 'string' ? shop.image : null);
  const shopName = shop.businessName || shop.shopName || shop.contactName || 'Shop';
  const category = shop.businessCategory || 'General';
  const offers = getActiveSpecialOffers(shop);
  const special = offers.length > 0;
  const offerImage = special ? getSpecialOfferImageUrl(shop) : null;
  const heroUri = offerImage || imageUri;
  const offerText = shop.offer || '';
  const pulse = usePulse(special);
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.75] });
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });
  const cardScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] });

  if (memberStyle) {
    const memberOffer = offerText || offers[0] || 'Member savings available';
    const rating = shop.rating ?? shop.averageRating;
    const detail = rating
      ? `${rating}${shop.ratingLabel ? ` ${shop.ratingLabel}` : ''}`
      : shop.isOpen === false ? 'Closed now' : shop.isOpen ? 'Open today' : (shop.address || 'Nearby partner');
    return (
      <Animated.View style={[styles.memberCardWrap, { width: cardWidth, opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }, { scale: cardScale }] }]}>
        <TouchableOpacity
          style={[styles.memberReferenceCard, special && styles.memberReferenceCardSpecial]}
          activeOpacity={0.88}
          onPress={() => onPress(shop)}
          testID={testID ?? `nearby-merchant-${shop.id}`}
        >
          <View style={styles.memberReferenceImageFrame}>
            {heroUri ? (
              <Image source={{ uri: heroUri }} style={styles.memberReferenceImage} resizeMode="stretch" />
            ) : (
              <Ionicons name="home" size={38} color="#FF8A00" />
            )}
          </View>
          <View style={styles.memberReferenceContent}>
            <LinearGradient colors={['#FF9A3D', '#D85812']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.memberReferenceCategory}>
              <Text style={styles.memberReferenceCategoryText} numberOfLines={1}>{category}</Text>
            </LinearGradient>
            <Text style={styles.memberReferenceName} numberOfLines={1}>{shopName}</Text>
            <View style={styles.memberReferenceDetail}>
              <Ionicons name={rating ? 'star' : shop.isOpen ? 'location' : 'location-outline'} size={16} color={rating ? '#D9A83E' : '#3D8A68'} />
              <Text style={styles.memberReferenceDetailText} numberOfLines={1}>{detail}</Text>
            </View>
            <LinearGradient colors={['#E1F2E4', '#C5E6CC']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.memberReferenceOffer}>
              <Ionicons name="pricetag" size={14} color="#397A50" />
              <Text style={styles.memberReferenceOfferText} numberOfLines={1}>{memberOffer}</Text>
            </LinearGradient>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.wrap, { width: cardWidth, opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]} testID={special ? `nearby-merchant-pulse-${shop.id}` : undefined}>
    <TouchableOpacity
      style={[styles.card, { width: cardWidth }, special && styles.cardSpecial]}
      activeOpacity={0.9}
      onPress={() => onPress(shop)}
      testID={testID ?? `nearby-merchant-${shop.id}`}
    >
      <View style={[styles.imageWrapper, { height: Math.max(84, cardWidth * 0.52) }]}>
        {heroUri ? (
          <Image source={{ uri: heroUri }} style={styles.image} resizeMode="contain" testID={offerImage ? `nearby-merchant-offer-image-${shop.id}` : undefined} />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="home" size={36} color="#FF8A00" />
          </View>
        )}
        {special ? (
          <>
            <View style={styles.imageTint} />
            <LinearGradient colors={['#FF8A00', '#FF4D00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ribbon} testID={`nearby-merchant-ribbon-${shop.id}`}>
              <Text style={styles.ribbonText}>SPECIAL OFFER</Text>
            </LinearGradient>
            <LinearGradient colors={['#FF8A00', '#FF4D00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.offerCountPill}>
              <Ionicons name="gift" size={11} color="#FFF" />
              <Text style={styles.offerCountText}>{offers.length > 1 ? `${offers.length} deals` : 'Deal'}</Text>
            </LinearGradient>
          </>
        ) : null}
        <View style={[styles.categoryBadge, { backgroundColor: categoryChipColor(category) }]}>
          <Text style={styles.categoryText}>{category}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.name} numberOfLines={1}>{shopName}</Text>
        <Text style={styles.contact} numberOfLines={1}>{shop.contactName && shop.contactName !== shopName ? shop.contactName : ' '}</Text>
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={13} color={shop.address ? '#888' : 'transparent'} />
            <Text style={styles.infoText} numberOfLines={1}>{shop.address || ' '}</Text>
          </View>
        <NearbyOfferTag offer={special ? offers[0] : offerText} special={special} />
      </View>
    </TouchableOpacity>
    </Animated.View>
  );
};

const GREEN = '#2E7D32';
const ORANGE = '#FF8A00';

const styles = StyleSheet.create({
  wrap: { width: 220, position: 'relative', alignSelf: 'stretch' },
  memberCardWrap: { width: 320, height: 150, position: 'relative' },
  memberReferenceCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: 2.5,
    borderColor: '#E28A38',
    borderRadius: 18,
    backgroundColor: '#FFFAEE',
    overflow: 'hidden',
    shadowColor: '#583A17',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 9,
    elevation: 5,
  },
  memberReferenceCardSpecial: { borderColor: '#E28A38' },
  memberReferenceImageFrame: {
    width: 112,
    height: 112,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#B58B4D',
    backgroundColor: '#F8EDDA',
  },
  memberReferenceImage: { width: '100%', height: '100%' },
  memberReferenceContent: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 5 },
  memberReferenceCategory: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#E4BD6F',
    shadowColor: '#843D15',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  memberReferenceCategoryText: { color: '#FFF', fontSize: 12, lineHeight: 15, fontWeight: '700' },
  memberReferenceName: { color: '#18553D', fontSize: 17, lineHeight: 21, fontWeight: '800' },
  memberReferenceDetail: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  memberReferenceDetailText: { flex: 1, color: '#62503B', fontSize: 13, lineHeight: 17 },
  memberReferenceOffer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'stretch',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C69B54',
    shadowColor: '#4A321D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
    elevation: 2,
  },
  memberReferenceOfferText: { flex: 1, color: '#315C3E', fontSize: 13, lineHeight: 17, fontWeight: '700' },
  card: {
    flex: 1,
    width: 220,
    borderWidth: 0.5,
    borderColor: 'transparent',
    backgroundColor: '#FFF',
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  memberCard: { borderWidth: 1, borderColor: '#FFE0C8', backgroundColor: '#FFFCF8', borderRadius: 20, shadowColor: '#9B430C', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 4 },
  memberCardSpecial: { borderWidth: 1.5, borderColor: '#F36A0A', shadowColor: '#F36A0A', shadowOpacity: 0.24 },
  cardSpecial: {
    borderWidth: 0.5,
    borderColor: '#FF8A00',
    shadowColor: '#FF8A00',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
  },
  topBar: { height: 4, backgroundColor: ORANGE },
  imageWrapper: { width: '100%', height: 120, backgroundColor: '#FFF3E0', position: 'relative' },
  memberImageWrapper: { backgroundColor: '#FFF0E1' },
  image: { width: '100%', height: '100%' },
  imagePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imageTint: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(27, 94, 32, 0.12)' },
  ribbon: {
    position: 'absolute',
    top: 14,
    left: -34,
    width: 150,
    paddingVertical: 4,
    backgroundColor: ORANGE,
    transform: [{ rotate: '-35deg' }],
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 4,
  },
  ribbonText: { color: '#FFF', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  offerCountPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF8A00',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  offerCountText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  categoryBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(255, 138, 0, 0.92)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  categoryBadgeSpecial: { backgroundColor: 'rgba(255, 138, 0, 0.92)' },
  categoryText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  content: { flex: 1, padding: 12, gap: 4 },
  name: { fontSize: 15, lineHeight: 20, minHeight: 20, fontWeight: '700', color: '#1A1A1A' },
  contact: { fontSize: 12, lineHeight: 16, minHeight: 16, color: '#666' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 16 },
  infoText: { fontSize: 12, lineHeight: 16, color: '#888', flex: 1 },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'stretch',
    minWidth: 0,
    marginTop: 4,
  },
  offerIcon: { marginTop: 2 },
  offerText: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 11, color: '#2E7D32', fontWeight: '600', lineHeight: 15 },
  specialBox: {
    marginTop: 6,
    backgroundColor: '#F1F8E9',
    borderLeftWidth: 3,
    borderLeftColor: ORANGE,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 3,
  },
  specialRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  specialText: { flex: 1, fontSize: 12, fontWeight: '700', color: GREEN, lineHeight: 17 },
  specialValid: { fontSize: 10.5, color: '#558B2F', fontWeight: '600' },
  specialMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: 20, gap: 6 },
  specialTimeLeft: { fontSize: 10.5, fontWeight: '800', color: '#2E7D32' },
  specialTimeLeftUrgent: { color: '#C62828' },
});
