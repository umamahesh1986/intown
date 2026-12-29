import React from 'react';
import { Alert, SafeAreaView, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../store/authStore';
import { referralShareMessage } from '../utils/incoins';
import MemberImages from './MemberImages';
import type { MemberImageName } from './MemberImages';

const referralTypes: { title: string; icon: 'person' | 'storefront'; image: MemberImageName }[] = [
  { title: 'Customer → Customer', icon: 'person', image: 'customerToCustomer' },
  { title: 'Customer → Merchant', icon: 'person', image: 'customerToMerchant' },
  { title: 'Merchant → Customer', icon: 'storefront', image: 'merchantToCustomer' },
  { title: 'Merchant → Merchant', icon: 'storefront', image: 'merchantToMerchant' },
];

const steps = [
  { icon: 'share-social' as const, title: 'Share Your\nReferral Link' },
  { icon: 'people' as const, title: 'Your Friend\nJoins' },
  { icon: 'trophy' as const, title: 'Both Get', detail: '300 INCoins + ₹10 Cashback' },
];

function RewardAmount({ cashback = false }: { cashback?: boolean }) {
  return (
    <View style={styles.amountRow}>
      <View style={[styles.amountIcon, cashback && styles.cashbackIcon]}>
        {cashback
          ? <Ionicons name="wallet" size={22} color="#F57A00" />
          : <MemberImages name="referralCoins" style={styles.amountCoinAsset} />}
      </View>
      <View>
        <Text style={styles.amount}>{cashback ? '₹10' : '300'}</Text>
        <Text style={styles.amountLabel}>{cashback ? 'Cashback' : 'INCoins'}</Text>
      </View>
    </View>
  );
}

export default function ReferralRewardsPage() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, isAuthenticated, isGuest } = useAuthStore();
  const compact = width < 760;
  const phoneHero = width < 560;
  const singleColumn = width < 600;
  const smallPhone = width < 390;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/member-dashboard');
  };

  const shareReferral = async () => {
    if (!isAuthenticated || isGuest || !user?.phone) {
      Alert.alert('Sign in required', 'Sign in with your registered phone number to share your referral.');
      return;
    }
    try {
      await Share.share({ message: referralShareMessage(user.phone) });
    } catch {
      Alert.alert('Unable to share', 'Please try sharing your referral again.');
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={['#FF6A00', '#FFF9F5', '#FFF9F5']} locations={[0, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.5 }} style={[styles.hero, compact && styles.heroCompact, phoneHero && styles.heroPhone]}>
          {phoneHero ? (
            <>
              <View pointerEvents="none" style={styles.heroPhoneTopSweep} />
              <View pointerEvents="none" style={styles.heroPhoneGoldRibbon} />
              <View pointerEvents="none" style={styles.heroPhoneLightRibbon} />
              <View pointerEvents="none" style={styles.heroPhoneRightRing} />
              <View pointerEvents="none" style={styles.heroPhoneRightShape} />
            </>
          ) : (
            <>
              <View pointerEvents="none" style={styles.heroOrangeSweep} />
              <View pointerEvents="none" style={styles.heroCurveOuter} />
              <View pointerEvents="none" style={styles.heroCurveInner} />
            </>
          )}
          <View pointerEvents="none" style={styles.heroGlow} />
          {!smallPhone && <Ionicons name="sparkles" size={27} color="#FFB313" style={styles.heroSparkLeft} />}
          {!smallPhone && <Ionicons name="sparkles" size={18} color="#FF7900" style={styles.heroSparkRight} />}
          <View pointerEvents="none" style={styles.heroDotOne} />
          <View pointerEvents="none" style={styles.heroDotTwo} />
          <TouchableOpacity onPress={goBack} accessibilityRole="button" accessibilityLabel="Back" style={[styles.backButton, compact && styles.backButtonCompact, phoneHero && styles.backButtonPhone, smallPhone && styles.backButtonPhoneSmall]}>
            <Ionicons name="arrow-back" size={compact ? 21 : 27} color="#211610" />
          </TouchableOpacity>
          <View style={[styles.headingPill, compact && styles.headingPillCompact, phoneHero && styles.headingPillPhone, smallPhone && styles.headingPillPhoneSmall]}><Ionicons name="gift" size={compact ? 24 : 31} color="#F14B00" /><Text style={[styles.heading, compact && styles.headingCompact]}>Referral Rewards</Text></View>
          <Text style={[styles.heroTitle, compact && styles.heroTitleCompact, phoneHero && styles.heroTitlePhone, smallPhone && styles.heroTitlePhoneSmall]}>{phoneHero ? <>Refer &amp;{'\n'}Earn{'\n'}<Text style={styles.heroAccent}>Together!</Text></> : <>Refer &amp; Earn <Text style={styles.heroAccent}>Together!</Text></>}</Text>
          <Text style={[styles.heroSubtitle, compact && styles.heroSubtitleCompact, phoneHero && styles.heroSubtitlePhone]}>Invite your friends and{phoneHero ? '\nget rewarded with\n' : ' get rewarded with\n'}INCoins and Cashback!</Text>
          <MemberImages name="referralHero" style={[styles.heroGift, compact && styles.heroGiftCompact, phoneHero && { width: width * 0.54, height: width * 0.54, right: -width * 0.06, top: 102, opacity: 1 }]} />
        </LinearGradient>

        <View style={[styles.referralGrid, compact && styles.referralGridCompact]}>
          {referralTypes.map((item) => (
            <View key={item.title} style={[styles.referralCard, singleColumn && styles.referralCardSingle]}>
              <LinearGradient colors={['#FF7100', '#F33F05']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.typePill}>
                <Ionicons name={item.icon} size={23} color="#FFF" />
                <Text style={styles.typeTitle}>{item.title}</Text>
              </LinearGradient>
              <View style={styles.cardContent}>
                <MemberImages name={item.image} style={styles.peopleImage} />
                <View style={styles.cardAmounts}><RewardAmount /><View style={styles.amountDivider} /><RewardAmount cashback /></View>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.successPanel, compact && styles.successPanelCompact]}>
          <LinearGradient colors={['#FF7200', '#F34505']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.successTitlePill, compact && styles.successTitlePillCompact]}>
            <Ionicons name="trophy" size={compact ? 18 : 24} color="#FFE274" /><Text style={[styles.successTitle, compact && styles.successTitleCompact]}>For Every Successful Referral</Text><Ionicons name="chevron-forward" size={compact ? 16 : 22} color="#FFE274" />
          </LinearGradient>
          <View style={[styles.benefitRow, compact && styles.benefitRowCompact]}>
            <View style={styles.benefit}>
              <Text style={styles.benefitHeading}>You (Referrer) Get</Text>
              <View style={styles.benefitDetails}><MemberImages name="referralCoins" style={styles.benefitImage} /><View><Text style={styles.benefitValue}>300 <Text style={styles.plus}>+ ₹10</Text></Text><Text style={styles.benefitLabel}>INCoins　 Cashback</Text></View></View>
            </View>
            <View style={[styles.benefitDivider, compact && styles.benefitDividerCompact]} />
            <View style={styles.benefit}>
              <Text style={styles.benefitHeading}>Your Friend (Referred) Gets</Text>
              <View style={styles.benefitDetails}><MemberImages name="referralFriendGift" style={styles.benefitImage} /><View><Text style={styles.benefitValue}>300 <Text style={styles.plus}>+ ₹10</Text></Text><Text style={styles.benefitLabel}>INCoins　 Cashback</Text></View></View>
            </View>
          </View>
        </View>

        <View style={styles.howSection}>
          <View style={styles.sectionHeading}><View style={styles.rule} /><Text style={[styles.howTitle, compact && styles.howTitleCompact]}>How It Works?</Text><View style={styles.rule} /></View>
          <View style={[styles.steps, compact && styles.stepsCompact]}>
            {steps.map((step, index) => (
              <React.Fragment key={step.title}>
                <View style={styles.stepCard}>
                  <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
                  <Ionicons name={step.icon} size={50} color="#F25705" />
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  {step.detail && <Text style={styles.stepDetail}>{step.detail}</Text>}
                </View>
                {index < steps.length - 1 && <Ionicons name={compact ? 'chevron-down' : 'chevron-forward'} size={compact ? 24 : 32} color="#626262" />}
              </React.Fragment>
            ))}
          </View>
        </View>

        <TouchableOpacity onPress={shareReferral} accessibilityRole="button" accessibilityLabel="Share Now and Earn Big" style={styles.shareButton}>
          <LinearGradient colors={['#FF7800', '#F34205']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.shareGradient, compact && styles.shareGradientCompact]}>
            <View style={[styles.shareIcon, compact && styles.shareIconCompact]}><Ionicons name="arrow-redo" size={compact ? 22 : 28} color="#402416" /></View>
            <Text style={[styles.shareText, compact && styles.shareTextCompact]}>Share Now &amp; Earn Big!</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFF9F5' },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', paddingBottom: 28, gap: 20 },
  hero: { minHeight: 315, paddingTop: 30, paddingHorizontal: 24, alignItems: 'center', overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroCompact: { minHeight: 270, paddingTop: 22, paddingHorizontal: 14 },
  heroPhone: { minHeight: 370, paddingTop: 0, paddingHorizontal: 0, alignItems: 'stretch' },
  heroOrangeSweep: { position: 'absolute', left: -115, top: -260, width: 420, height: 500, borderRadius: 240, backgroundColor: '#FF6B00', transform: [{ rotate: '38deg' }] },
  heroPhoneTopSweep: { position: 'absolute', left: -75, top: -174, width: '125%', height: 285, backgroundColor: '#FF6900', borderBottomLeftRadius: 160, borderBottomRightRadius: 200, transform: [{ rotate: '-5deg' }] },
  heroPhoneGoldRibbon: { position: 'absolute', right: -166, top: -174, width: 510, height: 92, borderRadius: 50, backgroundColor: '#FFC34D', transform: [{ rotate: '-47deg' }] },
  heroPhoneLightRibbon: { position: 'absolute', right: -155, top: -193, width: 510, height: 56, borderRadius: 30, backgroundColor: '#FFE8B5', transform: [{ rotate: '-47deg' }] },
  heroPhoneRightRing: { position: 'absolute', right: -154, top: 112, width: 325, height: 300, borderRadius: 165, borderWidth: 15, borderColor: '#FFC15B', backgroundColor: '#FFEED7', opacity: 0.72 },
  heroPhoneRightShape: { position: 'absolute', right: -137, top: 132, width: 285, height: 270, borderRadius: 145, backgroundColor: '#FF8A00', opacity: 0.88 },
  heroCurveOuter: { position: 'absolute', left: -115, top: -231, width: 485, height: 500, borderRadius: 250, borderWidth: 11, borderColor: '#FFB13D', transform: [{ rotate: '38deg' }] },
  heroCurveInner: { position: 'absolute', left: -101, top: -217, width: 455, height: 480, borderRadius: 240, borderWidth: 3, borderColor: '#FFE1A1', transform: [{ rotate: '38deg' }] },
  heroGlow: { position: 'absolute', right: -90, top: 84, width: 250, height: 180, borderRadius: 125, backgroundColor: '#FFE7C5', opacity: 0.48 },
  heroSparkLeft: { position: 'absolute', top: 44, left: '69%' },
  heroSparkRight: { position: 'absolute', top: 106, right: 138, zIndex: 1 },
  heroDotOne: { position: 'absolute', width: 10, height: 10, borderRadius: 5, right: 72, top: 50, backgroundColor: '#FF9D00' },
  heroDotTwo: { position: 'absolute', width: 7, height: 7, borderRadius: 4, right: 34, top: 112, backgroundColor: '#F36A00' },
  backButton: { position: 'absolute', left: 30, top: 25, zIndex: 2, width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFF8F2', alignItems: 'center', justifyContent: 'center', elevation: 4 },
  backButtonCompact: { left: 8, top: 12, width: 38, height: 38, borderRadius: 19 },
  backButtonPhone: { left: 8, top: 22, width: 52, height: 52, borderRadius: 26 },
  backButtonPhoneSmall: { width: 44, height: 44, borderRadius: 22 },
  headingPill: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 27, borderRadius: 38, borderWidth: 2, borderColor: '#FFD0A8', backgroundColor: '#FFE9D9' },
  headingPillCompact: { gap: 8, paddingVertical: 7, paddingHorizontal: 17 },
  headingPillPhone: { position: 'absolute', top: 22, left: '22%', right: '22%', alignSelf: 'center', paddingHorizontal: 9, gap: 7, zIndex: 2 },
  headingPillPhoneSmall: { left: '16%', right: '18%' },
  headingPillSmall: { marginLeft: 30, paddingHorizontal: 12, gap: 6 },
  heading: { fontSize: 28, color: '#181411', fontWeight: '900' },
  headingCompact: { fontSize: 20 },
  heroTitle: { marginTop: 26, fontSize: 58, lineHeight: 68, fontWeight: '900', fontStyle: 'italic', color: '#171312', textAlign: 'center' },
  heroTitleCompact: { fontSize: 36, lineHeight: 44 },
  heroTitleSmall: { fontSize: 31, lineHeight: 36, maxWidth: 280, marginTop: 19, zIndex: 1 },
  heroTitlePhone: { position: 'absolute', left: 16, top: 113, width: '54%', maxWidth: 280, marginTop: 0, fontSize: 40, lineHeight: 43, textAlign: 'left', zIndex: 2 },
  heroTitlePhoneSmall: { fontSize: 34, lineHeight: 37, width: '55%' },
  heroAccent: { color: '#F04413' },
  heroSubtitle: { marginTop: 10, fontSize: 24, lineHeight: 30, color: '#181411', textAlign: 'center', fontWeight: '500' },
  heroSubtitleCompact: { fontSize: 16, lineHeight: 21, marginTop: 7, maxWidth: 340 },
  heroSubtitlePhone: { position: 'absolute', left: 16, top: 264, width: '58%', maxWidth: 290, marginTop: 0, textAlign: 'left', fontSize: 16, lineHeight: 21, zIndex: 2 },
  heroGift: { position: 'absolute', right: 8, top: 42, width: 170, height: 170 },
  heroGiftCompact: { width: 118, height: 118, right: -5, top: 88, opacity: 0.38 },
  heroGiftSmall: { width: 86, height: 86, right: 2, top: 83, opacity: 0.78 },
  referralGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 25, rowGap: 26 },
  referralGridCompact: { paddingHorizontal: 14, rowGap: 22 },
  referralCard: { width: '48.5%', minHeight: 216, borderWidth: 3, borderColor: '#FFD09A', borderRadius: 27, backgroundColor: '#FFFDFC', padding: 10, paddingTop: 25, position: 'relative', justifyContent: 'flex-end' },
  referralCardSingle: { width: '100%' },
  typePill: { position: 'absolute', top: -18, left: '12%', right: '12%', minHeight: 48, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 10 },
  typeTitle: { color: '#FFF', fontWeight: '900', fontSize: 16, textAlign: 'center' },
  cardContent: { flexDirection: 'row', alignItems: 'center', minHeight: 165 },
  peopleImage: { flex: 1, height: 160, minWidth: 0 },
  cardAmounts: { width: '38%', backgroundColor: '#FFF1DD', borderRadius: 15, paddingHorizontal: 7, paddingVertical: 6 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 55 },
  amountIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFE29C', alignItems: 'center', justifyContent: 'center' },
  amountCoinAsset: { width: 28, height: 28, borderRadius: 14, overflow: 'hidden' },
  cashbackIcon: { backgroundColor: '#FFD6A8' },
  amount: { fontSize: 23, lineHeight: 25, fontWeight: '900', color: '#161311' },
  amountLabel: { fontSize: 11, fontWeight: '800', color: '#15110F' },
  amountDivider: { height: 1, backgroundColor: '#FFC88A' },
  successPanel: { marginHorizontal: 24, marginTop: 16, borderWidth: 3, borderColor: '#FFD15E', borderRadius: 32, backgroundColor: '#FFF0C4', padding: 17, paddingTop: 34, position: 'relative' },
  successPanelCompact: { marginHorizontal: 14, paddingHorizontal: 10, paddingTop: 31 },
  successTitlePill: { position: 'absolute', top: -23, left: '20%', right: '20%', minHeight: 52, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 10 },
  successTitlePillCompact: { left: '6%', right: '6%', minHeight: 44, top: -21, gap: 5 },
  successTitle: { color: '#FFF', fontSize: 20, fontWeight: '900', textAlign: 'center', flexShrink: 1 },
  successTitleCompact: { fontSize: 14 },
  benefitRow: { flexDirection: 'row', alignItems: 'center' },
  benefitRowCompact: { flexDirection: 'column' },
  benefit: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  benefitHeading: { color: '#FFF', backgroundColor: '#F65A0A', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 8, fontSize: 16, fontWeight: '900', overflow: 'hidden', textAlign: 'center' },
  benefitDetails: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  benefitImage: { width: 88, height: 88, borderRadius: 16, backgroundColor: '#FFF', overflow: 'hidden' },
  benefitValue: { fontSize: 37, lineHeight: 41, color: '#171310', fontWeight: '900' },
  plus: { color: '#E9510B' },
  benefitLabel: { fontSize: 16, fontWeight: '800', color: '#171310' },
  benefitDivider: { width: 2, height: 100, backgroundColor: '#F47B2E', marginHorizontal: 8 },
  benefitDividerCompact: { width: '85%', height: 2, marginVertical: 10 },
  howSection: { paddingHorizontal: 28, gap: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rule: { flex: 1, height: 2, backgroundColor: '#F15A13' },
  howTitle: { color: '#171312', fontSize: 34, fontWeight: '900' },
  howTitleCompact: { fontSize: 25 },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  stepsCompact: { flexDirection: 'column' },
  stepCard: { flex: 1, minHeight: 175, borderRadius: 27, borderWidth: 2, borderColor: '#FFF', backgroundColor: '#FFF0E8', alignItems: 'center', justifyContent: 'center', padding: 12, position: 'relative' },
  stepNumber: { position: 'absolute', top: -17, width: 38, height: 38, borderRadius: 19, backgroundColor: '#F65B08', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF' },
  stepNumberText: { color: '#FFF', fontWeight: '900', fontSize: 20 },
  stepTitle: { color: '#171312', fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 6 },
  stepDetail: { color: '#171312', fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 3 },
  shareButton: { marginHorizontal: '11%', marginTop: 8, marginBottom: 8, borderRadius: 50, overflow: 'hidden', borderWidth: 4, borderColor: '#FFD49D', elevation: 5 },
  shareGradient: { minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 18 },
  shareGradientCompact: { minHeight: 64, gap: 9, paddingHorizontal: 9 },
  shareIcon: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  shareIconCompact: { width: 42, height: 42, borderRadius: 21 },
  shareText: { color: '#FFF', fontSize: 27, fontWeight: '900', textAlign: 'center' },
  shareTextCompact: { fontSize: 18, flexShrink: 1 },
});
