import { MerchantCardAccent, merchantCardSurface } from './MerchantCardAccent';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { GradientSectionHeading } from './GradientSectionHeading';

export function MerchantOrderHistoryLink({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  return <TouchableOpacity style={[merchantCardSurface, styles.card, compact && styles.cardCompact]} onPress={() => router.push({ pathname: '/merchant-orders', params: { tab: 'ALL' } })} accessibilityRole="button" accessibilityLabel="View all merchant orders and order details" testID="merchant-order-history-link">
      <MerchantCardAccent />
    <View style={[styles.icon, compact && styles.iconCompact]}><Ionicons name="receipt-outline" size={compact ? 13 : 23} color="#FFF" /></View>
    <View style={{ flex: 1 }}>{compact ? <Text style={styles.compactHeading}>Order history</Text> : <GradientSectionHeading>Order history</GradientSectionHeading>}<Text style={[styles.subtitle, compact && styles.subtitleCompact]} numberOfLines={2}>View all orders, items and status updates</Text></View>
    <View style={styles.action}><Ionicons name="chevron-forward" size={20} color="#FF7900" /></View>
  </TouchableOpacity>;
}
const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFEFC', borderRadius: 20, borderWidth: 1, borderColor: '#F4D8BE', shadowColor: '#A64D15', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 9, elevation: 2 },
  cardCompact: { marginHorizontal: 0, marginTop: 0, padding: 7, gap: 6, borderRadius: 12 },
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#F36C0A', alignItems: 'center', justifyContent: 'center' },
  iconCompact: { width: 25, height: 25, borderRadius: 8 },
  action: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFF0E2', alignItems: 'center', justifyContent: 'center' },
  subtitle: { fontSize: 12, lineHeight: 18, color: '#72819B', marginTop: 4 },
  subtitleCompact: { fontSize: 7, lineHeight: 9, marginTop: 2 },
  compactHeading: { color: '#F36C0A', fontSize: 8, lineHeight: 10, fontWeight: '800', textTransform: 'uppercase' },
});
