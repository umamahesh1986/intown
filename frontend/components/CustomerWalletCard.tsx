// import React, { useEffect, useRef } from 'react';
// import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
// import { Ionicons } from '@expo/vector-icons';
// import { LinearGradient } from 'expo-linear-gradient';

// interface Props {
//   balance: number | null;
//   unavailable: boolean;
//   today: number;
//   month: number;
//   year: number;
//   onOpen: () => void;
//   testID: string;
// }

// export function CustomerWalletCard({ balance, unavailable, today, month, year, onOpen, testID }: Props) {
//   const { width } = useWindowDimensions();
//   const compact = width < 900;
//   const glow = useRef(new Animated.Value(0)).current;
//   const buttonPulse = useRef(new Animated.Value(0)).current;
//   useEffect(() => {
//     const pulse = Animated.loop(Animated.sequence([
//       Animated.timing(glow, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
//       Animated.timing(glow, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
//     ]));
//     const buttonAnimation = Animated.loop(Animated.sequence([
//       Animated.timing(buttonPulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
//       Animated.timing(buttonPulse, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
//     ]));
//     pulse.start();
//     buttonAnimation.start();
//     return () => { pulse.stop(); buttonAnimation.stop(); };
//   }, [glow, buttonPulse]);
//   const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] });
//   const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.28] });
//   const leftTravel = glow.interpolate({ inputRange: [0, 1], outputRange: [-38, 26] });
//   const rightTravel = glow.interpolate({ inputRange: [0, 1], outputRange: [38, -26] });
//   const iconLift = glow.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
//   const buttonScale = buttonPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });
//   const amount = balance === null ? (unavailable ? 'Tap to access wallet' : '\u2014') : '\u20b9' + balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
//   return <View style={styles.card}>
//     <LinearGradient pointerEvents="none" colors={['#FFFFFF', '#FFFCF8', '#FFF1E7']} locations={[0, 0.52, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.95, y: 1 }} style={[StyleSheet.absoluteFillObject, styles.gradient]} />
//     <LinearGradient pointerEvents="none" colors={['rgba(255,138,0,0.12)', 'rgba(255,255,255,0.02)', 'rgba(255,138,0,0.08)']} locations={[0, 0.52, 1]} start={{ x: 0.9, y: 0 }} end={{ x: 0.15, y: 1 }} style={[StyleSheet.absoluteFillObject, styles.gradientGlow]} />
//     <Animated.View pointerEvents="none" style={[styles.glow, styles.glowLeft, { opacity: glowOpacity, transform: [{ translateX: leftTravel }, { scale: glowScale }] }]} />
//     <Animated.View pointerEvents="none" style={[styles.glow, styles.glowRight, { opacity: glowOpacity, transform: [{ translateX: rightTravel }, { scale: glowScale }] }]} />
//     <View style={[styles.content, !compact && styles.contentWide]}>
//       <View style={[styles.top, !compact && styles.identityWide]}>
//         <Animated.View style={[styles.icon, { transform: [{ translateY: iconLift }, { scale: glowScale }] }]}><Ionicons name="wallet" size={23} color="#FFFFFF" /></Animated.View>
//         <View style={styles.walletInfo}><Text style={styles.title}>INTOWN WALLET</Text><Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text></View>
//         {compact && <Animated.View style={{ transform: [{ scale: buttonScale }] }}><TouchableOpacity accessibilityRole="button" accessibilityLabel="View wallet" onPress={onOpen} activeOpacity={0.85} testID={testID} style={styles.button}><Text style={styles.buttonText}>View Wallet {'\u2192'}</Text></TouchableOpacity></Animated.View>}
//       </View>
//       <View style={[styles.savings, !compact && styles.savingsWide]}>{([['Savings', today, '🐷'], ['Month', month, '🗓️'], ['Year', year, '🌟']] as const).map(([label, value, icon], index) => <View style={[styles.stat, index > 0 && styles.statDivider]} key={label}><View style={styles.statHeading}><Text style={styles.statEmoji} accessibilityElementsHidden>{icon}</Text><Text style={styles.statLabel}>{label}</Text></View><Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={label + ' savings ' + value.toLocaleString('en-IN') + ' rupees'}>{'\u20b9'}{value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text></View>)}</View>
//       {!compact && <Animated.View style={{ transform: [{ scale: buttonScale }] }}><TouchableOpacity accessibilityRole="button" accessibilityLabel="View wallet" onPress={onOpen} activeOpacity={0.85} testID={testID} style={styles.button}><Text style={styles.buttonText}>View Wallet {'\u2192'}</Text></TouchableOpacity></Animated.View>}
//     </View>
//   </View>;
// }

// const styles = StyleSheet.create({
//   gradient: { borderRadius: 24 },
//   gradientGlow: { borderRadius: 24 },
//   glow: { position: 'absolute', width: 120, height: 120, top: 8, borderRadius: 60, backgroundColor: '#B94700' },
//   glowLeft: { left: 42 },
//   glowRight: { right: 24, top: undefined, bottom: 4 },
//   card: { marginHorizontal: 18, marginTop: 4, marginBottom: 8, backgroundColor: '#FFFCF8', borderRadius: 24, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18, borderWidth: 1.5, borderColor: '#D8B981', shadowColor: '#A94B13', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.14, shadowRadius: 16, elevation: 5 },
//   content: { gap: 12 },
//   contentWide: { flexDirection: 'row', alignItems: 'center', gap: 16 },
//   top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
//   identityWide: { flex: 1.1, minWidth: 170 },
//   icon: { width: 54, height: 54, borderRadius: 18, backgroundColor: '#F36C0A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFD68A', shadowColor: '#E77A16', shadowOpacity: 0.25, shadowRadius: 8, elevation: 3 },
//   walletInfo: { flex: 1, minWidth: 0 }, title: { color: '#3C2A1C', fontSize: 13, fontWeight: '900', letterSpacing: 0.6 }, balance: { color: '#3C2A1C', fontSize: 22, fontWeight: '800', marginTop: 3 },
//   button: { backgroundColor: '#F56A0A', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 13, borderWidth: 2, borderColor: '#FFB45F', shadowColor: '#D95C00', shadowOpacity: 0.22, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
//   savings: { flexDirection: 'row', alignItems: 'center', gap: 8 }, savingsWide: { flex: 1.6 },
//   stat: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 7 }, statDivider: { borderLeftWidth: 1, borderLeftColor: '#E8D4B6' }, statHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 }, statEmoji: { fontSize: 15 }, statLabel: { color: '#665B50', fontSize: 11, fontWeight: '700', letterSpacing: 0.2 }, statValue: { color: '#3C2A1C', fontSize: 17, fontWeight: '900', marginTop: 4 },
// });

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
  onOpen: () => void;
  testID: string;
}

export function CustomerWalletCard({
  balance,
  unavailable,
  today,
  month,
  year,
  onOpen,
  testID,
}: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 900;

  const glow = useRef(new Animated.Value(0)).current;
  const buttonPulse = useRef(new Animated.Value(0)).current;
  const coinProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const buttonAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(buttonPulse, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(buttonPulse, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const coinAnimation = Animated.loop(
      Animated.sequence([
        Animated.delay(250),
        Animated.timing(coinProgress, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(350),
        Animated.timing(coinProgress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    pulse.start();
    buttonAnimation.start();
    coinAnimation.start();

    return () => {
      pulse.stop();
      buttonAnimation.stop();
      coinAnimation.stop();
    };
  }, [glow, buttonPulse, coinProgress]);

  const glowScale = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.12],
  });

  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.12, 0.28],
  });

  const leftTravel = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [-38, 26],
  });

  const rightTravel = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [38, -26],
  });

  const iconLift = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3],
  });

  const buttonScale = buttonPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });

  // Coins come out of the wallet and return inside.
  const coinY = coinProgress.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0, -27, -16, 12],
  });

  const coinX1 = coinProgress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, -13, 0],
  });

  const coinX2 = coinProgress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 13, 0],
  });

  const coinOpacity = coinProgress.interpolate({
    inputRange: [0, 0.12, 0.8, 1],
    outputRange: [0, 1, 1, 0],
  });

  const coinScale = coinProgress.interpolate({
    inputRange: [0, 0.25, 0.7, 1],
    outputRange: [0.5, 1, 0.9, 0.4],
  });

  const amount =
    balance === null
      ? unavailable
        ? 'Tap to access wallet'
        : '\u2014'
      : '\u20b9' +
        balance.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

  return (
    <View style={styles.card}>
      <LinearGradient
        pointerEvents="none"
        colors={['#FFFFFF', '#FFFCF8', '#FFF1E7']}
        locations={[0, 0.52, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.95, y: 1 }}
        style={[StyleSheet.absoluteFillObject, styles.gradient]}
      />

      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(255,138,0,0.12)',
          'rgba(255,255,255,0.02)',
          'rgba(255,138,0,0.08)',
        ]}
        locations={[0, 0.52, 1]}
        start={{ x: 0.9, y: 0 }}
        end={{ x: 0.15, y: 1 }}
        style={[StyleSheet.absoluteFillObject, styles.gradientGlow]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          styles.glowLeft,
          {
            opacity: glowOpacity,
            transform: [
              { translateX: leftTravel },
              { scale: glowScale },
            ],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          styles.glowRight,
          {
            opacity: glowOpacity,
            transform: [
              { translateX: rightTravel },
              { scale: glowScale },
            ],
          },
        ]}
      />

      <View style={[styles.content, !compact && styles.contentWide]}>
        <View style={[styles.top, !compact && styles.identityWide]}>
          
          {/* Wallet icon with flying coins */}
          <View style={styles.walletIconWrapper}>
            <Animated.View
              style={[
                styles.icon,
                {
                  transform: [
                    { translateY: iconLift },
                    { scale: glowScale },
                  ],
                },
              ]}
            >
              <Ionicons name="wallet" size={23} color="#FFFFFF" />
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.coin,
                styles.coinOne,
                {
                  opacity: coinOpacity,
                  transform: [
                    { translateX: coinX1 },
                    { translateY: coinY },
                    { scale: coinScale },
                  ],
                },
              ]}
            >
              <Ionicons name="logo-usd" size={12} color="#8A4B00" />
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.coin,
                styles.coinTwo,
                {
                  opacity: coinOpacity,
                  transform: [
                    { translateX: coinX2 },
                    { translateY: coinY },
                    { scale: coinScale },
                  ],
                },
              ]}
            >
              <Ionicons name="logo-usd" size={10} color="#8A4B00" />
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.coin,
                styles.coinThree,
                {
                  opacity: coinOpacity,
                  transform: [
                    { translateY: coinY },
                    { scale: coinScale },
                  ],
                },
              ]}
            >
              <Ionicons name="logo-usd" size={9} color="#8A4B00" />
            </Animated.View>
          </View>

          <View style={styles.walletInfo}>
            <Text style={styles.title}>INTOWN WALLET</Text>
            <Text
              style={styles.balance}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {amount}
            </Text>
          </View>

          {compact && (
            <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="View wallet"
                onPress={onOpen}
                activeOpacity={0.85}
                testID={testID}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  View Wallet {'\u2192'}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>

        <View style={[styles.savings, !compact && styles.savingsWide]}>
          {(
            [
              ['Savings', today, '🐷'],
              ['Month', month, '🗓️'],
              ['Year', year, '🌟'],
            ] as const
          ).map(([label, value, icon], index) => (
            <View
              style={[
                styles.stat,
                index > 0 && styles.statDivider,
              ]}
              key={label}
            >
              <View style={styles.statHeading}>
                <Text
                  style={styles.statEmoji}
                  accessibilityElementsHidden
                >
                  {icon}
                </Text>
                <Text style={styles.statLabel}>{label}</Text>
              </View>

              <Text
                style={styles.statValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={
                  label +
                  ' savings ' +
                  value.toLocaleString('en-IN') +
                  ' rupees'
                }
              >
                {'\u20b9'}
                {value.toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })}
              </Text>
            </View>
          ))}
        </View>

        {!compact && (
          <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View wallet"
              onPress={onOpen}
              activeOpacity={0.85}
              testID={testID}
              style={styles.button}
            >
              <Text style={styles.buttonText}>
                View Wallet {'\u2192'}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gradient: {
    borderRadius: 24,
  },

  gradientGlow: {
    borderRadius: 24,
  },

  glow: {
    position: 'absolute',
    width: 120,
    height: 120,
    top: 8,
    borderRadius: 60,
    backgroundColor: '#B94700',
  },

  glowLeft: {
    left: 42,
  },

  glowRight: {
    right: 24,
    top: undefined,
    bottom: 4,
  },

  card: {
    marginHorizontal: 18,
    marginTop: 4,
    marginBottom: 8,
    backgroundColor: '#FFFCF8',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
    borderWidth: 1.5,
    borderColor: '#D8B981',
    shadowColor: '#A94B13',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 5,
  },

  content: {
    gap: 12,
  },

  contentWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },

  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  identityWide: {
    flex: 1.1,
    minWidth: 170,
  },

  walletIconWrapper: {
    width: 58,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    zIndex: 2,
  },

  icon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#F36C0A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFD68A',
    shadowColor: '#E77A16',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
    zIndex: 2,
  },

  coin: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#FFD76A',
    borderWidth: 1.5,
    borderColor: '#E9A52C',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    elevation: 4,
  },

  coinOne: {
    top: 5,
    left: 8,
  },

  coinTwo: {
    top: 5,
    right: 8,
  },

  coinThree: {
    top: 0,
    alignSelf: 'center',
  },

  walletInfo: {
    flex: 1,
    minWidth: 0,
  },

  title: {
    color: '#3C2A1C',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  balance: {
    color: '#3C2A1C',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 3,
  },

  button: {
    backgroundColor: '#F56A0A',
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderWidth: 2,
    borderColor: '#FFB45F',
    shadowColor: '#D95C00',
    shadowOpacity: 0.22,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  savings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  savingsWide: {
    flex: 1.6,
  },

  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 7,
  },

  statDivider: {
    borderLeftWidth: 1,
    borderLeftColor: '#E8D4B6',
  },

  statHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  statEmoji: {
    fontSize: 15,
  },

  statLabel: {
    color: '#665B50',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  statValue: {
    color: '#3C2A1C',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 4,
  },
});
