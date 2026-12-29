import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getActiveSpecialOffers, formatOfferTimeLeft, getSpecialOfferImageUrl } from '../utils/specialOffer';
import { getTrendingTaps } from '../utils/offerAnalytics';
import { extractImageUrls } from '../utils/api';

interface DealsStripProps {
  shops: any[];
  onPressShop: (shop: any) => void;
  loading?: boolean;
}

const formatKm = (d: any) => (typeof d === 'number' && isFinite(d) ? `${d.toFixed(1)} km` : '');

const UMA_GROCERY_SLIDE_IMAGES = [
  'https://images.unsplash.com/photo-1791359677724-c18b1f76feb0?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1767364084218-a18f3ea7e93f?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1764955307141-056b240923a1?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1796600063200-fe6b47057bc1?auto=format&fit=crop&w=1400&q=85',
];

// Horizontal "Deals near you" row for the member home — only shops with an active special offer,
// ranked by taps in the last 7 days (trending first), then by the original (distance) order.
export const DealsStrip = ({ shops, onPressShop, loading = false }: DealsStripProps) => {
  const { fontScale, width } = useWindowDimensions();
  const bannerWidth = Math.max(280, width - 36);
  const [now, setNow] = useState(Date.now());
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const baseDeals = useMemo(
    () =>
      (shops || [])
        .map((s) => ({ shop: s, offers: getActiveSpecialOffers(s, now) }))
        .filter((d) => d.offers.length > 0),
    [shops, now],
  );
  const idsKey = baseDeals.map((d) => String(d.shop.id)).join(',');
  const [taps, setTaps] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!idsKey) return;
    let alive = true;
    getTrendingTaps(idsKey.split(',')).then((t) => alive && setTaps(t));
    return () => {
      alive = false;
    };
  }, [idsKey, loading]);

  const deals = useMemo(
    () => [...baseDeals].sort((a, b) => (taps[String(b.shop.id)] || 0) - (taps[String(a.shop.id)] || 0)),
    [baseDeals, taps],
  );
  const umaImages = useMemo(() => {
    const umaDeal = deals.find(({ shop }) => {
      const name = shop.businessName || shop.shopName || shop.name || '';
      return String(name).toLowerCase().includes('uma grocery store');
    });
    if (!umaDeal) return [];
    const { shop } = umaDeal;
    const urls = [
      ...extractImageUrls(shop.s3ImageUrl),
      ...extractImageUrls(shop.images),
      ...extractImageUrls(shop.gallery),
      ...extractImageUrls(shop.imageUrls),
      typeof shop.image === 'string' ? shop.image : null,
      getSpecialOfferImageUrl(shop),
      ...UMA_GROCERY_SLIDE_IMAGES,
    ];
    return [...new Set(urls.filter((url): url is string => typeof url === 'string' && url.length > 0))].slice(0, 4);
  }, [deals]);
  const [umaSlideIndex, setUmaSlideIndex] = useState(0);
  useEffect(() => {
    if (umaImages.length < 2) {
      setUmaSlideIndex(0);
      return;
    }
    const timer = setInterval(() => setUmaSlideIndex(index => (index + 1) % umaImages.length), 3500);
    return () => clearInterval(timer);
  }, [umaImages.length]);
  if (deals.length === 0) {
    if (loading) return <View style={{ height: 94 * Math.max(1, fontScale) }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
    return (
      <View style={styles.section} testID="deals-strip-empty">
        <View style={styles.emptyCard}>
          <LinearGradient colors={['#FF8A00', '#FF4D00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.emptyTag}>
            <Ionicons name="flash" size={12} color="#FFF" />
            <Text style={styles.emptyTagText}>DEALS NEAR YOU</Text>
          </LinearGradient>
          <View style={styles.emptyCopy}>
            <Text style={styles.emptyTitle}>No active deals nearby</Text>
            <Text style={styles.emptySubtitle}>Check nearby partner stores for new offers.</Text>
          </View>
          {shops.length > 0 && (
            <TouchableOpacity onPress={() => onPressShop(shops[0])} style={styles.emptyButton} accessibilityRole="button" accessibilityLabel="Explore nearby partner stores">
              <Text style={styles.emptyButtonText}>Explore stores</Text>
              <Ionicons name="arrow-forward" size={12} color="#FFF" />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }
  const fullWidth = showAll || deals.length === 1;

  return (
    <View style={styles.section} testID="deals-strip">
      <ScrollView horizontal={!fullWidth} nestedScrollEnabled style={{ height: (showAll ? Math.min(deals.length, 3) * 224 : 224) * Math.max(1, fontScale), flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, fullWidth && styles.allRow]}>
        {deals.map(({ shop, offers }) => {
          const name = shop.businessName || shop.shopName || shop.name || 'Shop';
          const timeLeft = formatOfferTimeLeft(shop);
          const dealImage = getSpecialOfferImageUrl(shop) || (typeof shop.image === 'string' ? shop.image : null);
          const isUmaGrocery = String(name).toLowerCase().includes('uma grocery store');
          const bannerImage = isUmaGrocery && umaImages.length > 0 ? umaImages[umaSlideIndex % umaImages.length] : dealImage;
          return (
            <View key={String(shop.id)} style={[styles.card, { width: bannerWidth }, fullWidth && styles.fullCard]}>
              <TouchableOpacity style={styles.bannerPress} activeOpacity={0.9} onPress={() => onPressShop(shop)} testID={`deal-card-${shop.id}`}>
                {bannerImage ? (
                  <Image key={bannerImage} source={{ uri: bannerImage }} style={styles.image} resizeMode="cover" testID={`deal-image-${shop.id}`} />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Ionicons name="storefront" size={26} color="#FF8A00" />
                  </View>
                )}
                <LinearGradient pointerEvents="none" colors={['rgba(23,12,42,0.02)', 'rgba(23,12,42,0.12)', 'rgba(23,12,42,0.88)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFillObject} />
                {isUmaGrocery && (
                  <View style={styles.slideDots} accessibilityRole="radiogroup" accessibilityLabel="Uma Grocery Store images">
                    {umaImages.map((_, index) => (
                      <TouchableOpacity
                        key={`uma-slide-${index}`}
                        onPress={() => setUmaSlideIndex(index)}
                        style={[styles.slideDot, index === umaSlideIndex && styles.slideDotActive]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: index === umaSlideIndex }}
                        accessibilityLabel={`Image ${index + 1} of ${umaImages.length}`}
                        testID={`uma-grocery-slide-${index + 1}`}
                      />
                    ))}
                  </View>
                )}
                <LinearGradient colors={['#FF8A00', '#FF4D00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.tag}>
                  <Ionicons name="flash" size={13} color="#FFF" />
                  <Text style={styles.tagText}>DEALS NEAR YOU</Text>
                </LinearGradient>
                <View style={styles.bannerCopy}>
                  <Text style={styles.shop} numberOfLines={1}>{name}</Text>
                  <Text style={styles.offer} numberOfLines={2}>{offers[0]}</Text>
                  <View style={styles.bannerBottom}>
                    <View style={styles.viewOffer}><Text style={styles.viewOfferText}>View Offer</Text><Ionicons name="arrow-forward" size={14} color="#FFF" /></View>
                    <View style={styles.metaRow}>
                  {typeof shop.distance === 'number' && Number.isFinite(shop.distance) && (
                    <Text style={styles.meta}>
                      <Ionicons name="location-outline" size={12} color="#FFFFFF" /> {formatKm(shop.distance)}
                    </Text>
                  )}
                  {timeLeft && (
                    <View style={[styles.expiryPill, timeLeft.urgent && styles.expiryPillUrgent]} testID={`deal-expiry-${shop.id}`}>
                      <Ionicons name={timeLeft.urgent ? 'alarm-outline' : 'time-outline'} size={10} color={timeLeft.urgent ? '#C62828' : '#009B73'} />
                      <Text style={[styles.expiryText, timeLeft.urgent && styles.expiryTextUrgent]}>{timeLeft.urgent ? timeLeft.label : `Till ${new Date(shop.specialOfferEndDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}</Text>
                    </View>
                  )}
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
              <View style={styles.bannerControls}>
                <View style={styles.countPill}><Text style={styles.countText} testID="deals-strip-count">{deals.length} Active</Text></View>
                <TouchableOpacity onPress={() => setShowAll(value => !value)} accessibilityRole="button" accessibilityLabel={showAll ? 'Show less nearby deals' : 'Show all nearby deals'} testID="deals-see-all" style={styles.seeAllButton}>
                  <Text style={styles.seeAll}>{showAll ? 'Show less' : 'View All'} {'\u2192'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  section: { marginTop: 12, paddingHorizontal: 18 },
  emptyCard: { minHeight: 82, borderRadius: 12, borderWidth: 1, borderColor: '#EAD7C2', backgroundColor: '#FFF9F1', padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden' },
  emptyTag: { position: 'absolute', top: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomRightRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  emptyTagText: { color: '#FFF', fontSize: 8, fontWeight: '800', letterSpacing: 0.25 },
  emptyCopy: { flex: 1, minWidth: 0, marginTop: 11 },
  emptyTitle: { color: '#263449', fontSize: 12, fontWeight: '800' },
  emptySubtitle: { color: '#687487', fontSize: 9, lineHeight: 13, marginTop: 3 },
  emptyButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F36C0A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 7, marginTop: 12 },
  emptyButtonText: { color: '#FFF', fontSize: 8, fontWeight: '700' },
  bannerControls: { position: 'absolute', top: 8, right: 8, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: { backgroundColor: '#BDF3C8', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  countText: { color: '#15351E', fontWeight: '800', fontSize: 11 },
  seeAllButton: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(20,20,40,0.48)' },
  seeAll: { fontSize: 11, color: '#FFF', fontWeight: '800' },
  row: { gap: 14, paddingRight: 4, paddingBottom: 12, alignItems: 'stretch' },
  allRow: { paddingRight: 0, paddingBottom: 8 },
  fullCard: { width: '100%', height: 210 },
  card: {
    width: 320,
    height: 210,
    backgroundColor: '#FFF',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F9D7C7',
    padding: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  bannerPress: { ...StyleSheet.absoluteFillObject, borderRadius: 22, overflow: 'hidden' },
  cardTrending: { borderColor: '#FF8A00', borderWidth: 1.5 },
  trendingTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF6D00',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  trendingText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  metaTaps: { fontSize: 11, color: '#FF6D00', fontWeight: '700', marginTop: 4 },
  imageWrap: { height: 210, overflow: 'hidden', backgroundColor: '#F1F5F9', position: 'relative' },
  image: { width: '100%', height: '100%' },
  imagePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  slideDots: { position: 'absolute', bottom: 7, left: 0, right: 0, zIndex: 2, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7 },
  slideDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: '#FFF', backgroundColor: 'rgba(255,255,255,0.5)' },
  slideDotActive: { width: 20, backgroundColor: '#FF6B00', borderColor: '#FFF' },
  tag: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  bannerCopy: { position: 'absolute', left: 18, right: 18, bottom: 16, gap: 4 },
  bannerBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  viewOffer: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#F04E12', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  viewOfferText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  offer: { fontSize: 13, fontWeight: '700', color: '#FFF', lineHeight: 18, minHeight: 36, maxWidth: 580 },
  shop: { fontSize: 22, fontWeight: '900', color: '#FFF' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 0 },
  meta: { fontSize: 10, color: '#FFF' },
  metaValid: { fontSize: 11, color: '#558B2F', fontWeight: '600' },
  expiryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EAFBF3',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  expiryPillUrgent: { backgroundColor: '#FDECEC' },
  expiryText: { fontSize: 10, fontWeight: '700', color: '#009B73' },
  expiryTextUrgent: { color: '#C62828' },
});
