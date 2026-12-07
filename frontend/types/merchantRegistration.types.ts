export type MerchantRegistrationStep =
  | 'contact'
  | 'shop'
  | 'location'
  | 'offer'
  | 'bank'
  | 'membership'
  | 'success';

export interface MerchantContactDetails {
  contactName: string;
  yearsInBusiness: number;
  branches: number;
  email: string;
  phoneNumber: string;
  address: string;
  referredBy: string;
}

export interface MerchantShopDetails {
  businessName: string;
  businessCategory: string;
  categoryList: number[];
  description: string;
  pincode: string;
}

export interface MerchantShopLocation {
  latitude: number;
  longitude: number;
  shopImages: string[];
  openTime: string;
  closeTime: string;
  breakStart: string;
  breakEnd: string;
  weekOff: string[];
}

export interface MerchantOfferDetails {
  discountAmount: number;
  pickAtShopAvailable: boolean;
  slotBookingAvailable: boolean;
}

export interface MerchantBankDetails {
  accountHolderName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
}

export type MerchantDocumentKey =
  | 'aadhaarFront'
  | 'aadhaarBack'
  | 'panCard'
  | 'cancelledCheque'
  | 'bankPassbook';
