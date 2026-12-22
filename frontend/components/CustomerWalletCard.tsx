import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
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

export function CustomerWalletCard({ balance, unavailable, today, month, year, onOpen, testID }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [glow]);
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.08, 0.2] });
  const amount = balance === null ? (unavailable ? 'Tap to access wallet' : '\u2014') : '\u20b9' + balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <View style={styles.card}>
    <LinearGradient pointerEvents="none" colors={['#111A5B', '#28116D', '#48117D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFillObject, styles.gradient]} />
    <Animated.View pointerEvents="none" style={[styles.glow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
    <View style={[styles.content, !compact && styles.contentWide]}>
      <View style={[styles.top, !compact && styles.identityWide]}>
        <View style={styles.icon}><Ionicons name="wallet" size={23} color="#FFFFFF" /></View>
        <View style={styles.walletInfo}><Text style={styles.title}>INTOWN WALLET</Text><Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text></View>
        {compact && <TouchableOpacity accessibilityRole="button" accessibilityLabel="View wallet" onPress={onOpen} testID={testID} style={styles.button}><Text style={styles.buttonText}>View Wallet {'\u2192'}</Text></TouchableOpacity>}
      </View>
      <View style={[styles.savings, !compact && styles.savingsWide]}>{([['Savings', today, '🐷'], ['Month', month, '🗓️'], ['Year', year, '🌟']] as const).map(([label, value, icon], index) => <View style={[styles.stat, index > 0 && styles.statDivider]} key={label}><View style={styles.statHeading}><Text style={styles.statEmoji} accessibilityElementsHidden>{icon}</Text><Text style={styles.statLabel}>{label}</Text></View><Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={label + ' savings ' + value.toLocaleString('en-IN') + ' rupees'}>{'\u20b9'}{value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text></View>)}</View>
      {!compact && <TouchableOpacity accessibilityRole="button" accessibilityLabel="View wallet" onPress={onOpen} testID={testID} style={styles.button}><Text style={styles.buttonText}>View Wallet {'\u2192'}</Text></TouchableOpacity>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  gradient: { borderRadius: 24 },
  glow: { position: 'absolute', width: 120, height: 120, top: 8, right: 24, borderRadius: 100, backgroundColor: '#FF57CE' },
  card: { marginHorizontal: 18, marginTop: 4, marginBottom: 8, backgroundColor: '#101A54', borderRadius: 24, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 15, borderWidth: 1, borderColor: '#5142B7', shadowColor: '#A412AA', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 8 },
  content: { gap: 12 },
  contentWide: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identityWide: { flex: 1.1, minWidth: 170 },
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#4A2C9E', alignItems: 'center', justifyContent: 'center' },
  walletInfo: { flex: 1, minWidth: 0 }, title: { color: '#D6D2FF', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 }, balance: { color: '#FFF', fontSize: 22, fontWeight: '800', marginTop: 3 },
  button: { backgroundColor: '#FF7900', borderRadius: 22, paddingHorizontal: 15, paddingVertical: 11 }, buttonText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  savings: { flexDirection: 'row', alignItems: 'center', gap: 8 }, savingsWide: { flex: 1.6 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 7 }, statDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.28)' }, statHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 }, statEmoji: { fontSize: 15 }, statLabel: { color: '#C9C7F5', fontSize: 11, fontWeight: '700', letterSpacing: 0.2 }, statValue: { color: '#FFF', fontSize: 16, fontWeight: '800', marginTop: 4 },
});
