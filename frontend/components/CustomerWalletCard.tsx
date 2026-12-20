import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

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
  const amount = balance === null ? (unavailable ? 'Tap to access wallet' : '\u2014') : '\u20b9' + balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <View style={styles.card}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="View wallet" onPress={onOpen} testID={testID} style={styles.top}>
      <View style={styles.icon}><Ionicons name="wallet-outline" size={20} color="#FFFFFF" /></View>
      <View style={styles.walletInfo}><Text style={styles.title}>INTOWN WALLET</Text><Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text></View>
      <View style={styles.button}><Text style={styles.buttonText}>View Wallet {'\u2192'}</Text></View>
    </TouchableOpacity>
    <View style={styles.divider} />
    <Text style={styles.savingsLabel}>Savings</Text><View style={styles.savings}>{([['TODAY', today], ['MONTH', month], ['YEAR', year]] as const).map(([label, value]) => <View style={styles.stat} key={label}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={label + ' savings ' + value.toLocaleString('en-IN') + ' rupees'}>{'\u20b9'}{value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text></View>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 12, marginBottom: 12, backgroundColor: '#111B30', borderRadius: 17, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#293448', alignItems: 'center', justifyContent: 'center' },
  walletInfo: { flex: 1, minWidth: 0 }, title: { color: '#A9BCD6', fontSize: 10, fontWeight: '600' }, balance: { color: '#FFF', fontSize: 18, fontWeight: '800', marginTop: 3 },
  button: { backgroundColor: '#FF720D', borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9 }, buttonText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#2B3548', marginTop: 14, marginBottom: 10 }, savings: { flexDirection: 'row', alignItems: 'center', gap: 6 }, savingsLabel: { color: '#A9BCD6', fontSize: 11, marginBottom: 7 },
  stat: { flex: 1, backgroundColor: '#293448', borderRadius: 8, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 3 }, statLabel: { color: '#A9BCD6', fontSize: 9 }, statValue: { color: '#FFF', fontSize: 13, fontWeight: '800', marginTop: 2 },
});
