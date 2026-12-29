// import React from 'react';
// import {
//   Animated,
//   Easing,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
//   ImageBackground,
// } from 'react-native';
// import { useEffect, useRef } from 'react';
// import { Ionicons } from '@expo/vector-icons';

// interface Props {
//   balance: number | null;
//   unavailable: boolean;
//   today: number;
//   month: number;
//   year: number;
//   onOpen: () => void;
//   testID: string;
// }

// export function CustomerWalletCard({
//   balance,
//   unavailable,
//   today,
//   month,
//   year,
//   onOpen,
//   testID,
// }: Props) {
//   const coinMotion = useRef(new Animated.Value(0)).current;

//   useEffect(() => {
//     const coinLoop = Animated.loop(Animated.sequence([
//       Animated.timing(coinMotion, { toValue: 1, duration: 1250, easing: Easing.out(Easing.quad), useNativeDriver: true }),
//       Animated.delay(300),
//       Animated.timing(coinMotion, { toValue: 0, duration: 0, useNativeDriver: true }),
//       Animated.delay(250),
//     ]));
//     coinLoop.start();
//     return () => {
//       coinLoop.stop();
//     };
//   }, [coinMotion]);

//   const coinLift = coinMotion.interpolate({ inputRange: [0, 0.5, 1], outputRange: [2, -9, -2] });
//   const coinFade = coinMotion.interpolate({ inputRange: [0, 0.12, 0.82, 1], outputRange: [0, 1, 1, 0] });

//   const amount = balance === null
//     ? unavailable ? 'Tap to access wallet' : '\u2014'
//     : '\u20b9' + balance.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' INCoins';
//   const savings = [
//     { label: 'Today', value: today, icon: 'wallet-outline' as const },
//     { label: 'This Month', value: month, icon: 'calendar-outline' as const },
//     { label: 'This Year', value: year, icon: 'calendar-number-outline' as const },
//   ];

//   return (
//     <ImageBackground
//       source={require('../assets/customerwellet.png')}
//       resizeMode="cover"
//       imageStyle={styles.backgroundImage}
//       style={styles.card}
//     >
//       <View style={styles.content}>
//         <View style={styles.badges}>
//           <View style={styles.brandBadge}>
//             <View style={styles.badgeWalletWrap}>
//               <Ionicons name="wallet" size={13} color="#FFC83D" />
//               <Animated.View style={[styles.badgeCoin, styles.badgeCoinLeft, { opacity: coinFade, transform: [{ translateY: coinLift }] }]} />
//               <Animated.View style={[styles.badgeCoin, styles.badgeCoinRight, { opacity: coinFade, transform: [{ translateY: coinLift }] }]} />
//             </View>
//             <Text style={styles.brandBadgeText}>INTOWN ELITE WALLET</Text>
//           </View>
//           <View style={styles.memberBadge}>
//             <Ionicons name="star" size={11} color="#9B570A" />
//             <Text style={styles.memberBadgeText}>Premium Privilege Member</Text>
//           </View>
//         </View>

//         <View style={styles.details}>
//           <View style={styles.balancePanel}>
//             <Text style={styles.balanceLabel}>Current Wallet Balance</Text>
//             <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text>
//             <TouchableOpacity
//               accessibilityRole="button"
//               accessibilityLabel="View wallet"
//               onPress={onOpen}
//               activeOpacity={0.85}
//               testID={testID}
//               style={styles.button}
//             >
//               <Text style={styles.buttonText}>View Wallet</Text>
//               <Ionicons name="arrow-forward" size={15} color="#FFF" />
//             </TouchableOpacity>
//             <Text style={styles.tapHint}>Tap to access wallet</Text>
//           </View>

//           <View style={styles.savingsPanel}>
//             <Text style={styles.savingsTitle}>Member Savings</Text>
//             <Text style={styles.savingsCaption}>Your savings</Text>
//             {savings.map((item) => (
//               <View style={styles.savingRow} key={item.label}>
//                 <Ionicons name={item.icon} size={15} color="#FFE4A1" style={styles.savingIcon} />
//                 <View style={styles.savingCopy}>
//                   <Text style={styles.savingLabel}>{item.label}</Text>
//                   <Text style={styles.savingValue} numberOfLines={1} adjustsFontSizeToFit>
//                     ₹{item.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
//                   </Text>
//                 </View>
//               </View>
//             ))}
//           </View>
//         </View>
//       </View>
//     </ImageBackground>
//   );
// }

// const styles = StyleSheet.create({
//   card: {
//     marginHorizontal: 18,
//     marginTop: 4,
//     marginBottom: 8,
//     minHeight: 184,
//     borderRadius: 20,
//     overflow: 'hidden',
//     borderWidth: 1,
//     borderColor: '#FFD886',
//     backgroundColor: '#F56A05',
//     shadowColor: '#A94B13',
//     shadowOffset: { width: 0, height: 6 },
//     shadowOpacity: 0.2,
//     shadowRadius: 14,
//     elevation: 5,
//   },
//   backgroundImage: {
//     borderRadius: 20,
//   },
//   content: {
//     paddingHorizontal: 14,
//     paddingVertical: 12,
//     zIndex: 2,
//   },
//   badges: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     justifyContent: 'space-between',
//     gap: 8,
//     marginBottom: 10,
//   },
//   brandBadge: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 5,
//     backgroundColor: 'rgba(158, 61, 0, 0.36)',
//     borderColor: 'rgba(255, 219, 143, 0.8)',
//     borderWidth: 1,
//     borderRadius: 18,
//     paddingHorizontal: 9,
//     paddingVertical: 5,
//   },
//   brandBadgeText: {
//     color: '#FFF2D4',
//     fontSize: 9,
//     fontWeight: '800',
//     letterSpacing: 0.45,
//   },
//   badgeWalletWrap: {
//     width: 15,
//     height: 16,
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   badgeCoin: {
//     position: 'absolute',
//     width: 4,
//     height: 4,
//     borderRadius: 2,
//     backgroundColor: '#FFD45E',
//     borderWidth: 0.5,
//     borderColor: '#FFF1C6',
//   },
//   badgeCoinLeft: { left: 0, top: 2 },
//   badgeCoinRight: { right: 0, top: 2 },
//   memberBadge: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 4,
//     backgroundColor: '#FFE5A7',
//     borderRadius: 18,
//     paddingHorizontal: 9,
//     paddingVertical: 5,
//   },
//   memberBadgeText: {
//     color: '#854609',
//     fontSize: 9,
//     fontWeight: '800',
//   },
//   details: {
//     flexDirection: 'row',
//     alignItems: 'stretch',
//   },
//   balancePanel: {
//     flex: 1.08,
//     justifyContent: 'center',
//     paddingRight: 12,
//   },
//   balanceLabel: {
//     color: '#FFF0D5',
//     fontSize: 11,
//     fontWeight: '600',
//   },
//   balance: {
//     color: '#FFF5DD',
//     fontSize: 23,
//     fontWeight: '900',
//     letterSpacing: 0.1,
//     marginTop: 2,
//     textShadowColor: 'rgba(124, 48, 0, 0.25)',
//     textShadowOffset: { width: 0, height: 2 },
//     textShadowRadius: 3,
//   },
//   button: {
//     alignSelf: 'flex-start',
//     flexDirection: 'row',
//     alignItems: 'center',
//     gap: 7,
//     backgroundColor: '#FF8A18',
//     borderRadius: 22,
//     borderWidth: 1,
//     borderColor: '#FFD27E',
//     paddingHorizontal: 13,
//     paddingVertical: 7,
//     marginTop: 8,
//     shadowColor: '#9F3D00',
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.2,
//     shadowRadius: 4,
//     elevation: 2,
//   },
//   buttonText: {
//     color: '#FFF',
//     fontSize: 11,
//     fontWeight: '800',
//   },
//   tapHint: {
//     color: 'rgba(255, 237, 204, 0.78)',
//     fontSize: 9,
//     marginTop: 4,
//   },
//   savingsPanel: {
//     flex: 0.92,
//     borderLeftWidth: 1,
//     borderLeftColor: 'rgba(255, 225, 173, 0.46)',
//     paddingLeft: 12,
//     justifyContent: 'center',
//   },
//   savingsTitle: {
//     color: '#FFF4DD',
//     fontSize: 12,
//     fontWeight: '800',
//   },
//   savingsCaption: {
//     color: 'rgba(255, 231, 187, 0.82)',
//     fontSize: 9,
//     marginTop: 1,
//     marginBottom: 3,
//   },
//   savingRow: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     minHeight: 25,
//   },
//   savingIcon: {
//     marginRight: 6,
//   },
//   savingCopy: {
//     flex: 1,
//     minWidth: 0,
//   },
//   savingLabel: {
//     color: 'rgba(255, 237, 204, 0.83)',
//     fontSize: 9,
//     lineHeight: 11,
//   },
//   savingValue: {
//     color: '#FFF7E8',
//     fontSize: 11,
//     lineHeight: 13,
//     fontWeight: '800',
//   },
// });

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ImageBackground,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

interface Props {
  balance: number | null;
  unavailable: boolean;
  today: number;
  month: number;
  year: number;
  showSavings?: boolean;
  showMemberBadge?: boolean;
  balanceLabel?: string;
  largeBalanceLabel?: boolean;
  showTapHint?: boolean;
  showBrandText?: boolean;
  onOpen: () => void;
  testID: string;
}

export function CustomerWalletCard({
  balance,
  unavailable,
  today,
  month,
  year,
  showSavings = true,
  showMemberBadge = true,
  balanceLabel = 'Current Wallet Balance',
  largeBalanceLabel = false,
  showTapHint = true,
  showBrandText = true,
  onOpen,
  testID,
}: Props) {
  const { width } = useWindowDimensions();

  const coinMotion = useRef(new Animated.Value(0)).current;

  const horizontalMargin = width < 360 ? 12 : 18;
  const cardWidth = Math.max(0, width - horizontalMargin * 2);

  // Responsive card dimensions
  const cardHeight = Math.max(
    184,
    Math.min(230, cardWidth / 2.15)
  );

  useEffect(() => {
    const coinLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(coinMotion, {
          toValue: 1,
          duration: 1250,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(300),
        Animated.timing(coinMotion, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(250),
      ])
    );

    coinLoop.start();

    return () => {
      coinLoop.stop();
    };
  }, [coinMotion]);

  const coinLift = coinMotion.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [5, -3, -12],
  });

  const coinFade = coinMotion.interpolate({
    inputRange: [0, 0.12, 0.82, 1],
    outputRange: [0, 1, 1, 0],
  });

  const amount =
    balance === null
      ? unavailable
        ? showTapHint ? 'Tap to access wallet' : '—'
        : '\u2014'
      : '\u20b9' +
        balance.toLocaleString('en-IN', {
          maximumFractionDigits: 2,
        }) +
        ' INCoins';

  const savings = [
    { label: 'Today', value: today, icon: 'wallet-outline' as const },
    { label: 'This Month', value: month, icon: 'calendar-outline' as const },
    { label: 'This Year', value: year, icon: 'calendar-number-outline' as const },
  ];

  return (
    <ImageBackground
      source={require('../assets/customerwellet.png')}
      resizeMode="stretch"
      imageStyle={styles.backgroundImage}
      style={[
        styles.card,
        {
          width: cardWidth,
          height: cardHeight,
          marginHorizontal: horizontalMargin,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={[styles.badges, !showBrandText && styles.badgesWalletTop]}>
          <View style={[styles.brandBadge, !showBrandText && styles.brandBadgeIconOnly]}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255, 205, 108, 0.42)', 'rgba(190, 67, 0, 0.9)', 'rgba(132, 45, 0, 0.86)']}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={[StyleSheet.absoluteFillObject, styles.badgeGradient]}
            />
            <View style={styles.badgeWalletWrap}>
              <Ionicons
                name="wallet"
                size={20}
                color="#FFC83D"
              />

              <Animated.View
                style={[
                  styles.badgeCoin,
                  styles.badgeCoinLeft,
                  {
                    opacity: coinFade,
                    transform: [{ translateY: coinLift }],
                  },
                ]}
              ><Text style={styles.badgeCoinText}>₹</Text></Animated.View>

              <Animated.View
                style={[
                  styles.badgeCoin,
                  styles.badgeCoinRight,
                  {
                    opacity: coinFade,
                    transform: [{ translateY: coinLift }],
                  },
                ]}
              ><Text style={styles.badgeCoinText}>₹</Text></Animated.View>
            </View>

            {showBrandText && <Text style={styles.brandBadgeText}>INTOWN ELITE WALLET</Text>}
          </View>

          {showMemberBadge && <View style={styles.memberBadge}>
            <LinearGradient
              pointerEvents="none"
              colors={['#FFF4CF', '#FFD779', '#F0AD3C']}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={[StyleSheet.absoluteFillObject, styles.badgeGradient]}
            />
            <Ionicons
              name="star"
              size={11}
              color="#9B570A"
            />

            <Text style={styles.memberBadgeText}>
              Premium Privilege Member
            </Text>
          </View>}
        </View>

        <View style={styles.details}>
          <View style={[styles.balancePanel, !showSavings && styles.balancePanelFull]}>
            <Text style={[styles.balanceLabel, largeBalanceLabel && styles.balanceLabelLarge, !showSavings && styles.centeredBalanceText]}>{balanceLabel}</Text>

            <Text
              style={[styles.balance, !showSavings && styles.centeredBalanceText]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {amount}
            </Text>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View wallet"
              onPress={onOpen}
              activeOpacity={0.85}
              testID={testID}
              style={[styles.button, !showSavings && styles.centeredWalletButton]}
            >
              <LinearGradient
                pointerEvents="none"
                colors={['#FFB846', '#FF7818', '#E94B00']}
                locations={[0, 0.48, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.buttonGradient}
              />
              <View pointerEvents="none" style={styles.buttonGloss} />
              <Text style={styles.buttonText}>
                View Wallet
              </Text>

              <Ionicons
                name="arrow-forward"
                size={15}
                color="#FFF"
              />
            </TouchableOpacity>

            {showTapHint && <Text style={styles.tapHint}>Tap to access wallet</Text>}
          </View>

          {showSavings && <View style={styles.savingsPanel}>
            <Text style={styles.savingsTitle}>Member Savings</Text>
            <Text style={styles.savingsCaption}>Your savings</Text>
            {savings.map((item) => (
              <View style={styles.savingRow} key={item.label}>
                <Ionicons name={item.icon} size={15} color="#FFE4A1" style={styles.savingIcon} />
                <View style={styles.savingCopy}>
                  <Text style={styles.savingLabel}>{item.label}</Text>
                  <Text style={styles.savingValue} numberOfLines={1} adjustsFontSizeToFit>
                    ₹{item.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </Text>
                </View>
              </View>
            ))}
          </View>}

        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFD886',
    backgroundColor: '#F56A05',

    shadowColor: '#A94B13',
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 5,
  },

  backgroundImage: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },

  content: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
  },

  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 10,
  },
  badgesWalletTop: { position: 'absolute', top: 10, right: 9, marginBottom: 0, zIndex: 5 },

  brandBadge: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderColor: '#FFD987',
    borderWidth: 1.2,
    borderRadius: 18,
    paddingHorizontal: 9,
    paddingVertical: 5,
    shadowColor: '#7C2C00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 2,
  },
  brandBadgeIconOnly: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 13 },

  badgeGradient: {
    borderRadius: 18,
  },

  brandBadgeText: {
    color: '#FFF2D4',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.45,
  },

  badgeWalletWrap: {
    width: 24,
    height: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeCoin: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FFD45E',
    borderWidth: 0.7,
    borderColor: '#FFF1C6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCoinText: { color: '#A94B00', fontSize: 5, lineHeight: 7, fontWeight: '900' },

  badgeCoinLeft: {
    left: 0,
    top: 2,
  },

  badgeCoinRight: {
    right: 0,
    top: 2,
  },

  memberBadge: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#FFF0C3',
    borderRadius: 18,
    paddingHorizontal: 9,
    paddingVertical: 5,
    shadowColor: '#853E00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24,
    shadowRadius: 3,
    elevation: 2,
  },

  memberBadgeText: {
    color: '#854609',
    fontSize: 9,
    fontWeight: '800',
  },

  details: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },

  balancePanel: {
    flex: 1.08,
    minWidth: 0,
    justifyContent: 'center',
    paddingRight: 12,
  },
  balancePanelFull: { flex: 1, alignItems: 'center', paddingRight: 0 },
  centeredBalanceText: { textAlign: 'center', alignSelf: 'center' },
  centeredWalletButton: { alignSelf: 'center' },

  balanceLabel: {
    color: '#FFF0D5',
    fontSize: 11,
    fontWeight: '600',
  },
  balanceLabelLarge: { fontSize: 16, lineHeight: 21, fontWeight: '700' },

  balance: {
    color: '#FFF5DD',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 0.1,
    marginTop: 2,
    textShadowColor: 'rgba(124, 48, 0, 0.25)',
    textShadowOffset: {
      width: 0,
      height: 2,
    },
    textShadowRadius: 3,
  },

  button: {
    position: 'relative',
    overflow: 'hidden',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFE2A0',
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginTop: 8,

    shadowColor: '#7C2C00',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.36,
    shadowRadius: 6,
    elevation: 4,
  },

  buttonGradient: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
  },

  buttonGloss: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    height: '42%',
    borderRadius: 16,
    backgroundColor: 'rgba(255, 239, 191, 0.16)',
  },

  buttonText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },

  tapHint: {
    color: 'rgba(255, 237, 204, 0.78)',
    fontSize: 9,
    marginTop: 4,
  },

  savingsPanel: {
    flex: 0.92,
    minWidth: 0,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 225, 173, 0.46)',
    paddingLeft: 12,
    justifyContent: 'center',
  },

  savingsTitle: {
    color: '#FFF4DD',
    fontSize: 12,
    fontWeight: '800',
  },

  savingsCaption: {
    color: 'rgba(255, 231, 187, 0.82)',
    fontSize: 9,
    marginTop: 1,
    marginBottom: 3,
  },

  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 25,
  },

  savingIcon: {
    marginRight: 6,
  },

  savingCopy: {
    flex: 1,
    minWidth: 0,
  },

  savingLabel: {
    color: 'rgba(255, 237, 204, 0.83)',
    fontSize: 9,
    lineHeight: 11,
  },

  savingValue: {
    color: '#FFF7E8',
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '800',
  },
});
