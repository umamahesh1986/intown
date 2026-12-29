import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AnimatedNumber } from './AnimatedNumber';
import { compactNumber } from '../utils/compactNumber';

interface StatItem {
  label: string;
  value: number;
}

interface SavingsStatCardsProps {
  items: StatItem[];
  testIDPrefix?: string;
  variant?: 'default' | 'business';
}

const StatCard = ({ item, testIDPrefix, businessStyle, index }: { item: StatItem; testIDPrefix: string; businessStyle: boolean; index: number }) => {
  const key = item.label.toLowerCase();
  return (
    <View style={[cardStyles.card, businessStyle && cardStyles.businessCard, businessStyle && index === 0 && cardStyles.businessCardPrimary]} testID={`${testIDPrefix}-card-${key}`}>
      <View style={cardStyles.glowTop} />
      <View style={cardStyles.glowBottom} />
      <Text style={[cardStyles.label, businessStyle && cardStyles.businessLabel]}>{item.label.toUpperCase()}</Text>
      <View style={[cardStyles.valueRow, businessStyle && cardStyles.businessValueRow]}>
        <Text style={[cardStyles.rupee, businessStyle && index !== 0 && cardStyles.businessValue]}>₹</Text>
        <AnimatedNumber value={item.value} format={compactNumber} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} accessibilityLabel={`${item.label}: ₹${item.value.toLocaleString('en-IN')}`} style={[cardStyles.value, businessStyle && index !== 0 && cardStyles.businessValue, businessStyle && index === 0 && cardStyles.businessPrimaryValue]} testID={`${testIDPrefix}-value-${key}`} />
      </View>
    </View>
  );
};

export const SavingsStatCards = ({ items, testIDPrefix = 'stat', variant = 'default' }: SavingsStatCardsProps) => (
  <View style={[cardStyles.row, variant === 'business' && cardStyles.businessRow]} testID={`${testIDPrefix}-cards`}>
    {items.map((item, index) => (
      <StatCard key={item.label.toLowerCase()} item={item} testIDPrefix={testIDPrefix} businessStyle={variant === 'business'} index={index} />
    ))}
  </View>
);

const cardStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 12,
  },
  businessRow: { gap: 5, marginHorizontal: 0, marginTop: 5 },
  card: {
    flex: 1,
    backgroundColor: '#FF7A00',
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 14,
    overflow: 'hidden',
    shadowColor: '#FF7A00',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  businessCard: {
    minHeight: 40,
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: '#FFF8EF',
    borderWidth: 1,
    borderColor: '#E7B98F',
    shadowOpacity: 0,
    elevation: 0,
  },
  businessCardPrimary: {
    backgroundColor: '#FF7900',
    borderColor: '#FF7900',
    shadowColor: '#FF7900',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 2,
  },
  glowTop: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  glowBottom: {
    position: 'absolute',
    bottom: -34,
    left: -16,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,196,120,0.35)',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  businessLabel: { color: '#A95A20', fontSize: 7, letterSpacing: 0.2 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 8,
    gap: 2,
  },
  businessValueRow: { marginTop: 0, gap: 1 },
  rupee: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  value: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', lineHeight: 30, flexShrink: 1 },
  businessValue: { color: '#C45B12', fontSize: 12, fontWeight: '800', lineHeight: 14 },
  businessPrimaryValue: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', lineHeight: 14 },
});
