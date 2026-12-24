// import React, { useEffect, useRef, useState } from 'react';
// import { Animated, Easing, ImageBackground, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
// import { Ionicons } from '@expo/vector-icons';

// const merchantBannerImages = [
//   require('../assets/merchanthero.png'),
//   require('../assets/merchantbanner1.png'),
//   require('../assets/merchantbanner2.png'),
//   require('../assets/merchantbanner3.png'),
// ];

// const merchantBannerSlides = [
//   { title: 'Welcome Back, Merchant!', subtitle: "Let's grow your business together", background: '#FFF4E8', accent: '#F36C0A' },
//   { title: 'Your Shop, Your Growth', subtitle: 'Manage orders and reach more local customers', background: '#FFF0E1', accent: '#E85D04' },
//   { title: 'Grow with INtown', subtitle: 'Build stronger connections in your community', background: '#FFF7EC', accent: '#D94F00' },
//   { title: 'More Customers, More Growth', subtitle: 'Bring your local business to more people', background: '#FFF3E5', accent: '#E85D04' },
// ];

// export function MerchantProfileHeader({ name, category, years, merchantStyle = false, onPress }: {
//   name: string; category: string; years?: string | number | null; merchantStyle?: boolean; onPress: () => void;
// }) {
//   const { width } = useWindowDimensions();
//   const compact = width < 600;
//   const bannerCopyProgress = useRef(new Animated.Value(1)).current;
//   const bannerScrollRef = useRef<ScrollView | null>(null);
//   const bannerIndex = useRef(0);
//   const [activeBanner, setActiveBanner] = useState(0);
//   const [measuredBannerWidth, setMeasuredBannerWidth] = useState(0);
//   const bannerWidth = measuredBannerWidth || width;
//   const bannerSlideWidth = bannerWidth;
//   const bannerHeight = Math.max(compact ? 160 : 180, bannerWidth / 4.5);
//   const value = String(years ?? '').trim();
//   const yearsLabel = /^\d+(?:\.\d+)?$/.test(value) ? `${value} ${Number(value) === 1 ? 'year' : 'years'}` : value;

//   useEffect(() => {
//     if (!merchantStyle) return;
//     const timer = setInterval(() => {
//       bannerIndex.current = (bannerIndex.current + 1) % merchantBannerImages.length;
//       setActiveBanner(bannerIndex.current);
//       bannerScrollRef.current?.scrollTo({ x: bannerIndex.current * bannerSlideWidth, animated: true });
//     }, 4500);
//     return () => clearInterval(timer);
//   }, [bannerSlideWidth, merchantStyle]);

//   useEffect(() => {
//     if (!merchantStyle) return;
//     bannerCopyProgress.setValue(0);
//     Animated.timing(bannerCopyProgress, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
//   }, [activeBanner, bannerCopyProgress, merchantStyle]);

//   if (merchantStyle) {
//     const shopCardHeight = Math.max(width < 600 ? 220 : 300, (width - 32) / 2.16);
//     return <View style={s.merchantStack}>
//       <View
//         style={[s.banner, { height: bannerHeight, backgroundColor: merchantBannerSlides[activeBanner].background }]}
//         onLayout={(event) => {
//           const nextWidth = Math.round(event.nativeEvent.layout.width);
//           if (nextWidth > 0 && nextWidth !== measuredBannerWidth) setMeasuredBannerWidth(nextWidth);
//         }}
//       >
//         <ScrollView
//           ref={bannerScrollRef}
//           style={s.bannerCarousel}
//           horizontal
//           pagingEnabled
//           showsHorizontalScrollIndicator={false}
//           onMomentumScrollEnd={(event) => {
//             bannerIndex.current = Math.round(event.nativeEvent.contentOffset.x / bannerSlideWidth);
//             setActiveBanner(bannerIndex.current);
//           }}
//         >
//           {merchantBannerImages.map((source, index) => <ImageBackground key={index} source={source} resizeMode="contain" style={[s.bannerImage, { width: bannerSlideWidth, height: bannerHeight, backgroundColor: merchantBannerSlides[index].background }]} imageStyle={s.bannerImageCorners}>
//             <Animated.View style={[s.bannerContent, compact && s.bannerContentMobile, { opacity: bannerCopyProgress, transform: [{ translateY: bannerCopyProgress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
//               <Text style={[s.bannerGreeting, compact && s.bannerGreetingCompact]}>{merchantBannerSlides[index].title}</Text>
//               <Text style={[s.bannerTagline, compact && s.bannerTaglineCompact]}>{merchantBannerSlides[index].subtitle}</Text>
//               <View style={[s.bannerUnderline, { backgroundColor: merchantBannerSlides[index].accent }]} />
//             </Animated.View>
//           </ImageBackground>)}
//         </ScrollView>
//         <View style={s.bannerDots}>
//           {merchantBannerImages.map((_, index) => <Pressable
//             key={index}
//             accessibilityRole="radio"
//             accessibilityLabel={`Show banner ${index + 1}`}
//             accessibilityState={{ selected: activeBanner === index }}
//             style={[s.bannerDot, activeBanner === index && s.bannerDotActive]}
//             onPress={() => {
//               bannerIndex.current = index;
//               setActiveBanner(index);
//               bannerScrollRef.current?.scrollTo({ x: index * bannerSlideWidth, animated: true });
//             }}
//           />)}
//         </View>
//       </View>
//       <TouchableOpacity style={[s.card, s.merchantCard, { minHeight: shopCardHeight }]} onPress={onPress} activeOpacity={0.9}
//         accessibilityRole="button" accessibilityLabel={`Edit ${name} merchant profile`} testID="merchant-profile-header">
//         <View pointerEvents="none" style={s.shopBannerBackground}>
//           <ImageBackground
//             source={require('../assets/shopbanner.png')}
//             resizeMode="contain"
//             style={s.shopBannerImageFill}
//             imageStyle={s.shopBannerImage}
//           />
//         </View>
//         <View style={s.shopCardContent}>
//           <View style={[s.restoredShopIcon, width < 600 && s.restoredShopIconCompact]}><Ionicons name="storefront" size={width < 600 ? 30 : 40} color="#FFF" /></View>
//           <Text style={[s.restoredShopTitle, width < 600 && s.restoredShopTitleCompact]}>My Shop</Text>
//           <Text style={[s.restoredShopCategory, width < 600 && s.restoredShopCategoryCompact]} numberOfLines={1}>{category}</Text>
//           <View style={s.shopDivider}><View style={s.shopDividerLine} /><Ionicons name="sparkles" size={18} color="#F59E0B" /><View style={s.shopDividerLine} /></View>
//         </View>
//       </TouchableOpacity>
//     </View>;
//   }

//   return <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.9}
//     accessibilityRole="button" accessibilityLabel={`Edit ${name} merchant profile`} testID="merchant-profile-header">
//       <View style={s.legacyIcon}><Ionicons name="storefront" size={38} color="#FFF" /></View>
//       <Text style={s.legacyName}>{name}</Text>
//       <Text style={s.legacyCategory}>{category}</Text>
//       {!!yearsLabel && <View style={s.legacyBadge}><Text style={s.legacyYears}>{yearsLabel}</Text></View>}
//   </TouchableOpacity>;
// }

// const s = StyleSheet.create({
//   card: { marginHorizontal: 12, marginTop: 16, backgroundColor: '#FFF', borderRadius: 18, borderWidth: 1, borderColor: '#F0F3F8', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 24, minHeight: 224, shadowColor: '#94A3B8', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 3, elevation: 1 },
//   merchantStack: { gap: 0 },
//   banner: { width: '100%', margin: 0, padding: 0, borderRadius: 18, overflow: 'hidden' },
//   bannerSlidesMobile: { height: '58%' },
//   bannerCarousel: { flex: 1, width: '100%' },
//   bannerImage: { justifyContent: 'flex-start' },
//   bannerImageCorners: { borderRadius: 18 },
//   bannerContent: { width: '100%', alignSelf: 'center', alignItems: 'center', paddingHorizontal: 20, paddingTop: 28 },
//   bannerContentMobile: { width: '100%', paddingHorizontal: 14, paddingTop: 22 },
//   bannerGreeting: { color: '#E85D04', fontSize: 28, lineHeight: 34, fontWeight: '900', textAlign: 'center' },
//   bannerGreetingCompact: { color: '#E85D04', fontSize: 20, lineHeight: 25 },
//   bannerTagline: { color: '#B45309', fontSize: 15, lineHeight: 20, fontWeight: '700', marginTop: 5, textAlign: 'center' },
//   bannerTaglineCompact: { color: '#B45309', fontSize: 12, lineHeight: 16 },
//   bannerUnderline: { width: 54, height: 5, borderRadius: 3, backgroundColor: '#F36C0A', marginTop: 10 },
//   bannerDots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 8 },
//   bannerDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: '#B45309' },
//   bannerDotActive: { backgroundColor: '#F36C0A', borderColor: '#FFF', borderWidth: 2 },
//   merchantCard: { marginHorizontal: 16, marginTop: 0, backgroundColor: '#FFF9F1', borderRadius: 24, borderColor: '#FFE2BF', alignItems: 'center', justifyContent: 'center', paddingVertical: 28, overflow: 'hidden', shadowColor: '#B45309', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.16, shadowRadius: 20, elevation: 5 },
//   shopCardContent: { zIndex: 1, alignItems: 'center', justifyContent: 'center' },
//   shopBannerBackground: { ...StyleSheet.absoluteFillObject, borderRadius: 24, overflow: 'hidden' },
//   shopBannerImageFill: { width: '100%', height: '100%' },
//   shopBannerImage: { borderRadius: 24 },
//   restoredShopIcon: { width: 92, height: 92, borderRadius: 26, backgroundColor: '#FF7900', alignItems: 'center', justifyContent: 'center', shadowColor: '#C65A00', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 6 },
//   restoredShopIconCompact: { width: 68, height: 68, borderRadius: 20 },
//   restoredShopTitle: { color: '#17243A', fontSize: 30, lineHeight: 37, fontWeight: '900', marginTop: 22 },
//   restoredShopTitleCompact: { fontSize: 23, lineHeight: 29, marginTop: 14 },
//   restoredShopCategory: { color: '#8B8985', fontSize: 18, lineHeight: 24, fontWeight: '500', marginTop: 10, maxWidth: '90%' },
//   restoredShopCategoryCompact: { fontSize: 14, lineHeight: 19, marginTop: 5 },
//   shopDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 28 },
//   shopDividerLine: { width: 72, height: 1, backgroundColor: '#F59E0B' },
//   legacyIcon: { width: 80, height: 80, borderRadius: 17, backgroundColor: '#387DF8', alignItems: 'center', justifyContent: 'center', marginBottom: 14, shadowColor: '#2563EB', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.16, shadowRadius: 3, elevation: 3 },
//   legacyName: { color: '#17243A', fontSize: 20, lineHeight: 25, fontWeight: '800', textAlign: 'center' },
//   legacyCategory: { color: '#94A3B8', fontSize: 12, lineHeight: 18, fontWeight: '500', textAlign: 'center', marginTop: 1 },
//   legacyBadge: { backgroundColor: '#F2F6F9', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 5, marginTop: 11 },
//   legacyYears: { color: '#647E9F', fontSize: 11, lineHeight: 15 },
// });

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ImageBackground,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const merchantBannerImages = [
  require('../assets/merchanthero.png'),
  require('../assets/merchantbanner1.png'),
  require('../assets/merchantbanner2.png'),
  require('../assets/merchantbanner3.png'),
];

const merchantBannerSlides = [
  {
    title: 'Welcome Back, Merchant!',
    subtitle: "Let's grow your business together",
    background: '#FFF4E8',
    accent: '#F36C0A',
  },
  {
    title: 'Your Shop, Your Growth',
    subtitle: 'Manage orders and reach more local customers',
    background: '#FFF0E1',
    accent: '#E85D04',
  },
  {
    title: 'Grow with INtown',
    subtitle: 'Build stronger connections in your community',
    background: '#FFF7EC',
    accent: '#D94F00',
  },
  {
    title: 'More Customers, More Growth',
    subtitle: 'Bring your local business to more people',
    background: '#FFF3E5',
    accent: '#E85D04',
  },
];

export function MerchantProfileHeader({
  name,
  category,
  years,
  merchantStyle = false,
  onPress,
}: {
  name: string;
  category: string;
  years?: string | number | null;
  merchantStyle?: boolean;
  onPress: () => void;
}) {
  const { width } = useWindowDimensions();
  const compact = width < 600;

  const bannerCopyProgress = useRef(new Animated.Value(1)).current;
  const bannerScrollRef = useRef<ScrollView | null>(null);
  const bannerIndex = useRef(0);

  const [activeBanner, setActiveBanner] = useState(0);
  const [measuredBannerWidth, setMeasuredBannerWidth] = useState(0);

  const bannerWidth = measuredBannerWidth || width;

  const bannerHeight = compact
    ? Math.max(210, Math.min(260, width * 0.62))
    : Math.max(260, Math.min(360, bannerWidth / 3.5));

  const value = String(years ?? '').trim();

  const yearsLabel = /^\d+(?:\.\d+)?$/.test(value)
    ? `${value} ${Number(value) === 1 ? 'year' : 'years'}`
    : value;

  useEffect(() => {
    if (!merchantStyle) return;

    const timer = setInterval(() => {
      bannerIndex.current =
        (bannerIndex.current + 1) % merchantBannerImages.length;

      setActiveBanner(bannerIndex.current);

      bannerScrollRef.current?.scrollTo({
        x: bannerIndex.current * bannerWidth,
        animated: true,
      });
    }, 4500);

    return () => clearInterval(timer);
  }, [bannerWidth, merchantStyle]);

  useEffect(() => {
    if (!merchantStyle) return;

    bannerCopyProgress.setValue(0);

    Animated.timing(bannerCopyProgress, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeBanner, bannerCopyProgress, merchantStyle]);

  if (merchantStyle) {
    const shopCardHeight = Math.max(
      width < 600 ? 220 : 300,
      (width - 32) / 2.16,
    );

    return (
      <View style={s.merchantStack}>
        {/* PREMIUM BANNER */}
        <View
          style={[
            s.banner,
            {
              height: bannerHeight,
              backgroundColor:
                merchantBannerSlides[activeBanner].background,
            },
          ]}
          onLayout={(event) => {
            const nextWidth = Math.round(event.nativeEvent.layout.width);

            if (nextWidth > 0 && nextWidth !== measuredBannerWidth) {
              setMeasuredBannerWidth(nextWidth);
            }
          }}
        >
          <ScrollView
            ref={bannerScrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={s.bannerCarousel}
            onMomentumScrollEnd={(event) => {
              const nextIndex = Math.round(
                event.nativeEvent.contentOffset.x / bannerWidth,
              );

              bannerIndex.current = nextIndex;
              setActiveBanner(nextIndex);
            }}
          >
            {merchantBannerImages.map((source, index) => (
              <View
                key={index}
                style={[
                  s.bannerSlide,
                  {
                    width: bannerWidth,
                    height: bannerHeight,
                    backgroundColor:
                      merchantBannerSlides[index].background,
                  },
                ]}
              >
                {/* LEFT TEXT */}
                <Animated.View
                  style={[
                    s.bannerTextSide,
                    compact && s.bannerTextSideMobile,
                    {
                      opacity: bannerCopyProgress,
                      transform: [
                        {
                          translateY: bannerCopyProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [10, 0],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <View style={s.bannerEyebrow}>
                    <View style={s.bannerEyebrowDot} />
                    <Text style={s.bannerEyebrowText}>
                      INTOWN MERCHANT
                    </Text>
                  </View>

                  <Text
                    style={[
                      s.bannerGreeting,
                      compact && s.bannerGreetingCompact,
                    ]}
                  >
                    {merchantBannerSlides[index].title}
                  </Text>

                  <Text
                    style={[
                      s.bannerTagline,
                      compact && s.bannerTaglineCompact,
                    ]}
                  >
                    {merchantBannerSlides[index].subtitle}
                  </Text>

                  <View
                    style={[
                      s.bannerUnderline,
                      {
                        backgroundColor:
                          merchantBannerSlides[index].accent,
                      },
                    ]}
                  />

                  {!compact && (
                    <Text style={s.bannerBottomText}>
                      Grow locally. Succeed together.
                    </Text>
                  )}
                </Animated.View>

                {/* RIGHT IMAGE */}
                <View
                  style={[
                    s.bannerImageSide,
                    compact && s.bannerImageSideMobile,
                  ]}
                >
                  <View
                    style={[
                      s.bannerImageFrame,
                      compact && s.bannerImageFrameMobile,
                    ]}
                  >
                    <Image
                      source={source}
                      resizeMode="cover"
                      style={s.bannerImage}
                    />
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* BOTTOM RADIO BUTTONS */}
          <View style={s.bannerDots}>
            {merchantBannerImages.map((_, index) => (
              <Pressable
                key={index}
                accessibilityRole="radio"
                accessibilityLabel={`Show banner ${index + 1}`}
                accessibilityState={{
                  selected: activeBanner === index,
                }}
                onPress={() => {
                  bannerIndex.current = index;
                  setActiveBanner(index);

                  bannerScrollRef.current?.scrollTo({
                    x: index * bannerWidth,
                    animated: true,
                  });
                }}
                style={[
                  s.bannerDot,
                  activeBanner === index && s.bannerDotActive,
                ]}
              />
            ))}
          </View>
        </View>

        {/* MY SHOP CARD */}
        <TouchableOpacity
          style={[
            s.card,
            s.merchantCard,
            { minHeight: shopCardHeight },
          ]}
          onPress={onPress}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${name} merchant profile`}
          testID="merchant-profile-header"
        >
          <View pointerEvents="none" style={s.shopBannerBackground}>
            <ImageBackground
              source={require('../assets/shopbanner.png')}
              resizeMode="contain"
              style={s.shopBannerImageFill}
              imageStyle={s.shopBannerImage}
            />
          </View>

          <View style={s.shopCardContent}>
            <View
              style={[
                s.restoredShopIcon,
                width < 600 && s.restoredShopIconCompact,
              ]}
            >
              <Ionicons
                name="storefront"
                size={width < 600 ? 30 : 40}
                color="#FFF"
              />
            </View>

            <Text
              style={[
                s.restoredShopTitle,
                width < 600 && s.restoredShopTitleCompact,
              ]}
            >
              My Shop
            </Text>

            <Text
              style={[
                s.restoredShopCategory,
                width < 600 && s.restoredShopCategoryCompact,
              ]}
              numberOfLines={1}
            >
              {category}
            </Text>

            <View style={s.shopDivider}>
              <View style={s.shopDividerLine} />
              <Ionicons name="sparkles" size={18} color="#F59E0B" />
              <View style={s.shopDividerLine} />
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={s.card}
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${name} merchant profile`}
      testID="merchant-profile-header"
    >
      <View style={s.legacyIcon}>
        <Ionicons name="storefront" size={38} color="#FFF" />
      </View>

      <Text style={s.legacyName}>{name}</Text>
      <Text style={s.legacyCategory}>{category}</Text>

      {!!yearsLabel && (
        <View style={s.legacyBadge}>
          <Text style={s.legacyYears}>{yearsLabel}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 12,
    marginTop: 16,
    backgroundColor: '#FFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F0F3F8',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
    minHeight: 224,
    shadowColor: '#94A3B8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 3,
    elevation: 1,
  },

  merchantStack: {
    gap: 0,
  },

  banner: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E8C894',
    shadowColor: '#A45B1A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  },

  bannerCarousel: {
    flex: 1,
    width: '100%',
  },

  bannerSlide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 36,
  },

  bannerTextSide: {
    flex: 0.85,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingRight: 14,
  },

  bannerTextSideMobile: {
    flex: 0.85,
    paddingRight: 5,
  },

  bannerEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 7,
  },

  bannerEyebrowDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#F36C0A',
    shadowColor: '#F36C0A',
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 2,
  },

  bannerEyebrowText: {
    color: '#B45309',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  bannerGreeting: {
    color: '#873900',
    fontSize: 29,
    lineHeight: 36,
    fontWeight: '900',
    textAlign: 'left',
  },

  bannerGreetingCompact: {
    fontSize: 23,
    lineHeight: 27,
  },

  bannerTagline: {
    color: '#854B22',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'left',
  },

  bannerTaglineCompact: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },

  bannerUnderline: {
    width: 48,
    height: 4,
    borderRadius: 3,
    marginTop: 13,
  },

  bannerBottomText: {
    color: '#A16232',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 12,
  },

  bannerImageSide: {
    flex: 1.4,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  bannerImageSideMobile: {
    flex: 1.15,
  },

  bannerImageFrame: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#E8C894',
    backgroundColor: '#FFF9F0',
    shadowColor: '#9A5317',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 3,
  },

  bannerImageFrameMobile: {
    borderRadius: 18,
  },

  bannerImage: {
    width: '100%',
    height: '100%',
  },

  bannerDots: {
    position: 'absolute',
    bottom: 11,
    left: 0,
    right: 0,
    zIndex: 5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },

  bannerDot: {
    width: 11,
    height: 11,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E85D04',
  },

  bannerDotActive: {
    width: 30,
    height: 11,
    borderRadius: 10,
    backgroundColor: '#F36C0A',
    borderColor: '#F36C0A',
  },

  merchantCard: {
    marginHorizontal: 16,
    marginTop: 0,
    backgroundColor: '#FFF9F1',
    borderRadius: 24,
    borderColor: '#FFE2BF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    overflow: 'hidden',
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 5,
  },

  shopCardContent: {
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  shopBannerBackground: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    overflow: 'hidden',
  },

  shopBannerImageFill: {
    width: '100%',
    height: '100%',
  },

  shopBannerImage: {
    borderRadius: 24,
  },

  restoredShopIcon: {
    width: 92,
    height: 92,
    borderRadius: 26,
    backgroundColor: '#FF7900',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#C65A00',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },

  restoredShopIconCompact: {
    width: 68,
    height: 68,
    borderRadius: 20,
  },

  restoredShopTitle: {
    color: '#17243A',
    fontSize: 30,
    lineHeight: 37,
    fontWeight: '900',
    marginTop: 22,
  },

  restoredShopTitleCompact: {
    fontSize: 23,
    lineHeight: 29,
    marginTop: 14,
  },

  restoredShopCategory: {
    color: '#8B8985',
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '500',
    marginTop: 10,
    maxWidth: '90%',
  },

  restoredShopCategoryCompact: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: 5,
  },

  shopDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 28,
  },

  shopDividerLine: {
    width: 72,
    height: 1,
    backgroundColor: '#F59E0B',
  },

  legacyIcon: {
    width: 80,
    height: 80,
    borderRadius: 17,
    backgroundColor: '#387DF8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 3,
  },

  legacyName: {
    color: '#17243A',
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    textAlign: 'center',
  },

  legacyCategory: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 1,
  },

  legacyBadge: {
    backgroundColor: '#F2F6F9',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 11,
  },

  legacyYears: {
    color: '#647E9F',
    fontSize: 11,
    lineHeight: 15,
  },
});
