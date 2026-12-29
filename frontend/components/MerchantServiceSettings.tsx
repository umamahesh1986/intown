import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { INTOWN_API_BASE } from '../utils/api';
import { merchantRecord } from '../utils/merchantProfile';
import { MerchantCardAccent } from './MerchantCardAccent';

type MerchantServices = { isPickupEnabled: boolean | null; isSlotBookingEnabled: boolean | null; merchantSubscriptionPlan: string | null };

export function MerchantServiceSettings({ merchantId, token, from = 'merchant', compact = false }: { merchantId: string | null; token: string | null; from?: 'merchant' | 'dual-merchant'; compact?: boolean }) {
  const router = useRouter();
  const [profile, setProfile] = useState<MerchantServices | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!merchantId || !token) throw new Error('Sign in to manage your services.');
    const response = await fetch(`${INTOWN_API_BASE}/merchant/${encodeURIComponent(merchantId)}`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Unable to load service settings.');
    const data = merchantRecord(await response.json());
    if (!data || String(data.id) !== merchantId) throw new Error('Service settings are unavailable.');
    return { isPickupEnabled: typeof data.isPickupEnabled === 'boolean' ? data.isPickupEnabled : null, isSlotBookingEnabled: typeof data.isSlotBookingEnabled === 'boolean' ? data.isSlotBookingEnabled : null, merchantSubscriptionPlan: typeof data.merchantSubscriptionPlan === 'string' ? data.merchantSubscriptionPlan : null };
  }, [merchantId, token]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setProfile(null); setError('');
    void load().then(data => { if (active) setProfile(data); }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [load]));

  if (!profile && !error) return <View style={[styles.card, compact && styles.cardCompact]}><MerchantCardAccent /><ActivityIndicator color="#FF7900" /></View>;
  return <View style={[styles.card, compact && styles.cardCompact]}>
    <MerchantCardAccent />
    <View style={styles.row}><Text style={[styles.title, compact && styles.titleCompact]}>Customer services</Text><TouchableOpacity accessibilityRole="link" accessibilityLabel="Update customer services" style={[styles.updateButton, compact && styles.updateButtonCompact]} onPress={() => router.push({ pathname: '/account', params: { from, section: 'services' } })}><Ionicons name="create-outline" size={compact ? 10 : 14} color="#EA6A00" /><Text style={[styles.update, compact && styles.updateCompact]}>Update</Text><Ionicons name="chevron-forward" size={compact ? 10 : 13} color="#EA6A00" /></TouchableOpacity></View>
    {compact && <Text style={styles.compactSubtitle}>Update your service settings</Text>}
    {!compact && profile?.merchantSubscriptionPlan && profile.merchantSubscriptionPlan.toUpperCase() !== 'LAUNCH' && <Text style={styles.copy}>Available with the LAUNCH plan.</Text>}
    {!compact && profile && ([['isPickupEnabled', 'Pick @ Shop'], ['isSlotBookingEnabled', 'Book a slot']] as const).map(([key, label]) => <View key={key} style={styles.row}><Text style={styles.label}>{label}</Text><View style={[styles.badge, profile[key] === true ? styles.enabledBadge : styles.disabledBadge]}><Text style={profile[key] === true ? styles.enabled : styles.disabled}>{profile[key] === null ? 'Unavailable' : profile[key] ? 'Enabled' : 'Disabled'}</Text></View></View>)}
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({ card: { position: 'relative', overflow: 'hidden', marginHorizontal: 16, marginTop: 16, padding: 16, paddingTop: 20, backgroundColor: '#FFFEFC', borderRadius: 20, borderWidth: 1, borderColor: '#F4D8BE', shadowColor: '#A64D15', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 9, elevation: 2 }, cardCompact: { marginHorizontal: 0, marginTop: 0, padding: 7, borderRadius: 12 }, title: { fontSize: 15, fontWeight: '800', color: '#17243B', marginBottom: 4 }, titleCompact: { fontSize: 7, marginBottom: 0 }, updateButton: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF2E4', borderWidth: 1, borderColor: '#F4D2B1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 }, updateButtonCompact: { paddingHorizontal: 5, paddingVertical: 4, gap: 2 }, update: { color: '#D95708', fontSize: 12, fontWeight: '800' }, updateCompact: { fontSize: 7 }, compactSubtitle: { fontSize: 6, lineHeight: 8, color: '#7B6A5E', marginTop: 3 }, copy: { color: '#7B6A5E', fontSize: 12, marginTop: 4 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }, label: { color: '#334155', fontSize: 14, fontWeight: '600' }, badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }, enabledBadge: { backgroundColor: '#ECFDF5' }, disabledBadge: { backgroundColor: '#FFF2E4' }, enabled: { color: '#059669', fontSize: 12, fontWeight: '600' }, disabled: { color: '#A6551C', fontSize: 12, fontWeight: '600' }, error: { color: '#B42318', fontSize: 12, marginTop: 8 } });
