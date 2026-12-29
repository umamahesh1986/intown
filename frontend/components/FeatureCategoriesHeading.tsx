import { createElement } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function FeatureCategoriesHeading() {
  return (
    <View style={styles.wrap}>
      <View style={styles.titleRow}>
        <View style={styles.badge}>
          <Ionicons name="trophy" size={14} color="#FFF4CF" />
        </View>
        <Text accessibilityRole="header" style={styles.title}>FAVOURITE CATEGORIES</Text>
      </View>
      <View style={styles.waveRow}>
        <View style={styles.waves}>
          {Platform.OS === 'web' ? createElement('svg', {
            width: 180, height: 13, viewBox: '0 0 180 13', fill: 'none', 'aria-hidden': true,
          },
          createElement('path', { d: 'M1 8 C26 9 37 3 61 4 C84 5 99 10 122 8 C146 6 158 2 179 3', stroke: '#D85C17', strokeWidth: 1.6 }),
          createElement('path', { d: 'M5 10 C29 11 43 5 65 6 C89 7 101 11 124 9 C146 7 160 4 176 5', stroke: '#B9A989', strokeWidth: 0.8 }),
          createElement('path', { d: 'M21 4 C42 6 54 10 77 9 C101 8 115 3 139 4 C154 5 165 7 178 8', stroke: '#D6C9AE', strokeWidth: 0.7 })) : <>
            <View style={styles.waveOrange} />
            <View style={styles.waveGold} />
            <View style={styles.waveGray} />
          </>}
        </View>
        <Ionicons name="sparkles" size={11} color="#D5A63A" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  badge: {
    width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#A83B16', borderWidth: 1, borderColor: '#E4B64E',
  },
  title: { color: '#4A321D', fontFamily: 'serif', fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
  waveRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 31, marginTop: -2, gap: 3 },
  waves: { width: 180, height: 13, justifyContent: 'center', overflow: 'hidden' },
  waveOrange: { position: 'absolute', left: 0, right: 0, top: 4, height: 5, borderTopWidth: 2, borderTopColor: '#D85C17', borderRadius: 60, transform: [{ rotate: '-1deg' }, { skewX: '-20deg' }] },
  waveGold: { position: 'absolute', left: 7, right: 2, top: 2, height: 7, borderTopWidth: 1, borderTopColor: '#D5A63A', borderRadius: 60, transform: [{ rotate: '2deg' }, { skewX: '-18deg' }] },
  waveGray: { position: 'absolute', left: 2, right: 10, top: 6, height: 5, borderTopWidth: 1, borderTopColor: 'rgba(120, 112, 100, 0.55)', borderRadius: 60, transform: [{ rotate: '-2deg' }, { skewX: '-16deg' }] },
});
