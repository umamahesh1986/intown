import React from 'react';
import { Image, ImageProps, ImageStyle, StyleProp } from 'react-native';

const memberImageAssets = {
  referralHero: require('../assets/referral/gift1.png'),
  customerToCustomer: require('../assets/referral/ctoc.png'),
  customerToMerchant: require('../assets/referral/ctom.png'),
  merchantToCustomer: require('../assets/referral/mtoc.png'),
  merchantToMerchant: require('../assets/referral/mtom.png'),
  referralCoins: require('../assets/referral/coines.png'),
  referralFriendGift: require('../assets/referral/gift1.png'),
} as const;

export type MemberImageName = keyof typeof memberImageAssets;

interface MemberImagesProps {
  name: MemberImageName;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageProps['resizeMode'];
}

export default function MemberImages({ name, style, resizeMode = 'contain' }: MemberImagesProps) {
  return (
    <Image
      source={memberImageAssets[name]}
      style={style}
      resizeMode={resizeMode}
      accessibilityElementsHidden
    />
  );
}
