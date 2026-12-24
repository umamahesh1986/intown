import { BookingButton } from '../components/BookingUI';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Image, Alert, Platform, ScrollView, ActivityIndicator, Modal, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState, useEffect, useRef } from 'react';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuthStore } from '../store/authStore';
import { LoginRequiredModal } from '../components/LoginRequiredModal';
import { DateSpinnerModal, formatYmd } from '../components/DateSpinnerModal';
import { OfferShareCard, buildOfferShareText, shareOfferOnWhatsApp, shareOfferText, shareOfferAsImage } from '../components/OfferShareCard';
import { OfferAnalyticsCard } from '../components/OfferAnalyticsCard';
import { getSpecialOfferImageUrl, isSpecialOfferImageUrl, isSpecialOfferExpired } from '../utils/specialOffer';
import { INTOWN_API_BASE, getCategories, getProductsByCategory, uploadSpecialOfferImage, searchUserByPhoneAtBase, invalidateMerchantDetails } from '../utils/api';
import { loadMerchantProfile } from '../utils/merchantProfile';
import { merchantUpdatePayload } from '../utils/merchantUpdate';
import { getProfileImage, setProfileImage as saveProfileImage, profileImageEntries, uploadedProfileImage, freshProfileImageUrl, rememberUploadedProfileImage } from '../utils/profileImage';
import { getMerchantPlan, getMerchantPlanById, MerchantPlanId } from '../utils/merchantPlans';
import { MerchantPlansSection } from '../components/MerchantPlansSection';
import { DiscountSlabCode, getMerchantDiscountSlabs, updateMerchantDiscountSlabs } from '../utils/commissionApi';
import axios from 'axios';

const DISCOUNT_SLAB_RANGES: {
  slabCode: DiscountSlabCode;
  minAmount: number;
  maxAmount: number | null;
}[] = [
  { slabCode: 'SLAB_1', minAmount: 100, maxAmount: 1000 },
  { slabCode: 'SLAB_2', minAmount: 1000.01, maxAmount: 5000 },
  { slabCode: 'SLAB_3', minAmount: 5000.01, maxAmount: 10000 },
  { slabCode: 'SLAB_4', minAmount: 10000.01, maxAmount: null },
];

const pad2 = (n: number) => String(n).padStart(2, '0');
// ISO datetime (backend) → 'YYYY-MM-DD' (local)
const isoToYmd = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
// 'YYYY-MM-DD' → ISO at local end-of-day so the offer stays valid for the whole chosen day
const ymdToIsoEndOfDay = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).toISOString();
};

export default function Account() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string; section?: string }>();
  // Scroll to the Offer card when opened from the "offer expiring" notification
  const scrollRef = useRef<ScrollView>(null);
  const offerCardY = useRef<number | null>(null);
  const scrolledToOffer = useRef(false);
  const scrollToOfferIfRequested = () => {
    if (params?.section === 'offer' && offerCardY.current != null && !scrolledToOffer.current) {
      scrolledToOffer.current = true;
      setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, offerCardY.current! - 12), animated: true }), 250);
    }
  };
  const { user, token, updateProfile, isAuthenticated, isGuest } = useAuthStore();
  const [showLoginModal, setShowLoginModal] = useState(false);

  useEffect(() => {
    setShowLoginModal(isGuest || !isAuthenticated);
  }, [isGuest, isAuthenticated]);

  const [editing, setEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [userType, setUserType] = useState<string | null>(null);
  const [merchantId, setMerchantId] = useState<string | null>(null);
  const [merchantPlan, setMerchantPlanState] = useState<MerchantPlanId | null>(null);

  // Current INtown pack (kept on-device until the merchant API exposes it); refresh on focus after upgrades
  useFocusEffect(
    useCallback(() => {
      getMerchantPlan(merchantId).then(setMerchantPlanState);
    }, [merchantId]),
  );
  const [isMerchant, setIsMerchant] = useState(false);
  const [discountDrafts, setDiscountDrafts] = useState<Record<string, string>>({});
  const [savedDiscountDrafts, setSavedDiscountDrafts] = useState<Record<string, string>>({});
  const [discountLoading, setDiscountLoading] = useState(false);
  const [discountError, setDiscountError] = useState('');
  const [discountSaveError, setDiscountSaveError] = useState('');
  const [discountSaveStatus, setDiscountSaveStatus] = useState('');
  const [savingDiscountSlab, setSavingDiscountSlab] = useState<DiscountSlabCode | null>(null);
  const loadDiscountSlabs = useCallback(async () => {
    if (!isMerchant) return;
    if (!merchantId || !token) {
      setDiscountError(!merchantId ? 'Merchant details are unavailable.' : 'Please sign in again to load discount slabs.');
      return;
    }
    setDiscountLoading(true);
    setDiscountError('');
    try {
      const slabs = await getMerchantDiscountSlabs(merchantId, token);
      const drafts = Object.fromEntries(DISCOUNT_SLAB_RANGES.map(({ slabCode }) => {
        const slab = slabs.find(item => item.slabCode === slabCode);
        if (!slab) throw new Error(`Discount settings are missing ${slabCode}.`);
        return [slabCode, String(slab.discountPercent)];
      }));
      setDiscountDrafts(drafts);
      setSavedDiscountDrafts(drafts);
    } catch (error: any) {
      setDiscountError(error?.message || 'Could not load merchant discount slabs.');
    } finally {
      setDiscountLoading(false);
    }
  }, [isMerchant, merchantId, token]);
  useFocusEffect(useCallback(() => { void loadDiscountSlabs(); }, [loadDiscountSlabs]));

  const saveDiscountSlab = async (slabCode: DiscountSlabCode) => {
    const discountPercent = Number(discountDrafts[slabCode]);
    const slabValues = DISCOUNT_SLAB_RANGES.map(slab => Number(discountDrafts[slab.slabCode]));
    if (DISCOUNT_SLAB_RANGES.some(slab => !/^\d+(\.\d{1,2})?$/.test(discountDrafts[slab.slabCode] ?? '') || !Number.isFinite(Number(discountDrafts[slab.slabCode])) || Number(discountDrafts[slab.slabCode]) < 1 || Number(discountDrafts[slab.slabCode]) > 50)) {
      setDiscountSaveError('Enter each discount from 1.00% to 50.00%, with up to two decimal places.');
      return;
    }
    if (slabValues.some((value, index) => index > 0 && value < slabValues[index - 1])) {
      setDiscountSaveError('Discounts must stay the same or increase across bill ranges.');
      return;
    }
    if (Number(savedDiscountDrafts[slabCode]) === discountPercent) return;
    if (savingDiscountSlab === slabCode) return;
    if (!token) {
      setDiscountSaveError('Please sign in again before saving discount slabs.');
      return;
    }

    setSavingDiscountSlab(slabCode);
    setDiscountSaveError('');
    setDiscountSaveStatus('');
    try {
      const resolvedMerchantId = merchantId?.trim() || (await AsyncStorage.getItem('merchant_id'))?.trim();
      if (!resolvedMerchantId) {
        setDiscountSaveError('Merchant details are unavailable. Please reload your account and try again.');
        return;
      }
      const updatedSlabs = await updateMerchantDiscountSlabs(
        resolvedMerchantId,
        [{ slabCode, discountPercent }],
        token,
      );
      const savedSlab = updatedSlabs.find(item => item.slabCode === slabCode);
      if (!savedSlab) throw new Error(`The saved discounts are missing ${slabCode}. Please reload and try again.`);
      const savedValue = String(savedSlab.discountPercent);
      setDiscountDrafts(previous => ({ ...previous, [slabCode]: savedValue }));
      setSavedDiscountDrafts(previous => ({ ...previous, [slabCode]: savedValue }));
      setDiscountSaveStatus(`${slabCode.replace('_', ' ')} saved.`);
    } catch (error: any) {
      setDiscountSaveError(error?.message || 'Could not save discount slabs.');
    } finally {
      setSavingDiscountSlab(null);
    }
  };

  const serviceEditOpened = useRef(false);
  useEffect(() => {
    if (params.section === 'services' && !serviceEditOpened.current && !isProfileLoading && !profileError && isMerchant) {
      serviceEditOpened.current = true;
      setEditing(true);
    }
  }, [params.section, isProfileLoading, profileError, isMerchant]);
  const [hasMerchantIdentity, setHasMerchantIdentity] = useState(false);
  const [isDualUser, setIsDualUser] = useState(false);

  // Basic fields
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState((user as any)?.email ?? '');

  // Merchant-specific fields
  const [contactName, setContactName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [description, setDescription] = useState('');
  const [branches, setBranches] = useState('');
  const [fromYears, setFromYears] = useState('');
  const [isPickupEnabled, setPickupEnabled] = useState(false);
  const [isSlotBookingEnabled, setSlotBookingEnabled] = useState(false);
  const [slotCapacity, setSlotCapacity] = useState('1');
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [breakStartAt, setBreakStartAt] = useState('');
  const [breakEndAt, setBreakEndAt] = useState('');
  const [weekOff, setWeekOff] = useState('');
  const [offer, setOffer] = useState('');
  const [specialOffersText, setSpecialOffersText] = useState(''); // one offer per line → specialOffers[]
  const [specialOfferEndDate, setSpecialOfferEndDate] = useState(''); // 'YYYY-MM-DD'
  const [savedOfferEndIso, setSavedOfferEndIso] = useState('');
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [specialOfferImageUrl, setSpecialOfferImageUrl] = useState<string | null>(null); // saved banner
  const [pendingOfferImageUri, setPendingOfferImageUri] = useState<string | null>(null); // picked, not yet uploaded
  const [isUploadingOfferImage, setIsUploadingOfferImage] = useState(false);
  const offerShareRef = useRef<View>(null);
  const shareImageReadyRef = useRef(false);
  const specialOfferList = specialOffersText.split('\n').map(s => s.trim()).filter(Boolean);
  // End date already passed → customers no longer see the offer (Deals strip / shop page hide it)
  const effectiveOfferEnd = savedOfferEndIso && isoToYmd(savedOfferEndIso) === specialOfferEndDate
    ? savedOfferEndIso : specialOfferEndDate ? ymdToIsoEndOfDay(specialOfferEndDate) : null;
  const isOfferExpired = isSpecialOfferExpired({ specialOfferEndDate: effectiveOfferEnd });
  const offerShareProps = {
    shopName: name || 'Our shop',
    offers: specialOfferList,
    validTill: specialOfferEndDate ? formatYmd(specialOfferEndDate) : undefined,
    currentOffer: offer || undefined,
    imageUrl: specialOfferImageUrl,
  };
  const [shopLat, setShopLat] = useState<number | null>(null);
  const [shopLng, setShopLng] = useState<number | null>(null);

  // Profile image
  const [profileImage, setProfileImage] = useState<string | null>(null);
  // Cached contextual images (so dual-user tab switch is instant)
  const [merchantImageCache, setMerchantImageCache] = useState<string | null>(null);
  const [customerImageCache, setCustomerImageCache] = useState<string | null>(null);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [pendingImageBase64, setPendingImageBase64] = useState<string | null>(null);
  const [isSavingImage, setIsSavingImage] = useState(false);

  // Merchant shop images (multi-image gallery shown on merchant-dashboard carousel)
  const [shopImages, setShopImages] = useState<string[]>([]);          // already uploaded URLs
  const [pendingShopImages, setPendingShopImages] = useState<string[]>([]); // newly picked local URIs
  const [isUploadingShopImages, setIsUploadingShopImages] = useState(false);

  // Time picker
  const [showTimePicker, setShowTimePicker] = useState<string | null>(null);
  const DAYS_OF_WEEK = ['None', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Categories
  const [categories, setCategories] = useState<any[]>([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  // Products
  const [products, setProducts] = useState<any[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [customProductsList, setCustomProductsList] = useState<string[]>([]);
  const [newProductInput, setNewProductInput] = useState('');

  useEffect(() => {
    loadCategories();
  }, []);

  const editingRef = useRef(editing);
  const selectedMerchantContext = useRef<boolean | undefined>(undefined);
  const profileLoadId = useRef(0);
  editingRef.current = editing;
  useFocusEffect(
    useCallback(() => {
      // Keep unsaved edits when returning from a picker.
      if (!editingRef.current) void loadProfileData(selectedMerchantContext.current);
    }, [params?.from])
  );

  // When returning from /location-picker, pick up the freshly chosen shop coords
  // (location-picker writes them to AsyncStorage key `location_picker_account`).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const raw = await AsyncStorage.getItem('location_picker_account');
          if (!raw || !active) return;
          const parsed = JSON.parse(raw);
          if (
            typeof parsed?.latitude === 'number' &&
            typeof parsed?.longitude === 'number'
          ) {
            setShopLat(parsed.latitude);
            setShopLng(parsed.longitude);
          }
        } catch (e) {
          console.warn('[Account] reading location_picker_account failed:', e);
        }
      })();
      return () => {
        active = false;
      };
    }, [])
  );

  const loadCategories = async () => {
    try {
      const cats = await getCategories(true);
      setCategories(cats || []);
    } catch (e) {}
  };

  const loadProfileData = async (merchantContext?: boolean) => {
    const loadId = ++profileLoadId.current;
    setIsProfileLoading(true);
    setProfileError(null);
    try {
      const [storedImage, storedMerchantImage, storedCustomerImage, storedUserType, storedMerchantId, storedUserRole, storedUserData, searchResp, storedShopImagesRaw] = await Promise.all([
        AsyncStorage.getItem('user_profile_image'),
        getProfileImage('merchant'),
        getProfileImage('customer'),
        AsyncStorage.getItem('user_type'),
        AsyncStorage.getItem('merchant_id'),
        AsyncStorage.getItem('user_role'),
        AsyncStorage.getItem('user_data'),
        AsyncStorage.getItem('user_search_response'),
        AsyncStorage.getItem('merchant_shop_images'),
      ]);

      if (storedUserType) setUserType(storedUserType);
      if (storedMerchantId) setMerchantId(storedMerchantId);

      // Detect merchant from ALL available signals
      const lowerType = (storedUserType ?? '').toLowerCase();
      const lowerRole = (storedUserRole ?? '').toLowerCase();
      const fromParam = String(params?.from ?? '').toLowerCase();
      const storedCustomerId = await AsyncStorage.getItem('customer_id');
      let hasMerchantData = false;
      let parsedSearch: any = null;

      if (searchResp) {
        try {
          parsedSearch = JSON.parse(searchResp);
          hasMerchantData = !!(parsedSearch?.merchant?.id);
        } catch {}
      }

      let parsedUserData: any = null;
      if (storedUserData) {
        try { parsedUserData = JSON.parse(storedUserData); } catch {}
      }

      // A user is "dual" if they have BOTH a merchant_id and a customer_id,
      // OR user_type was stored as 'dual', OR `from` param indicates dual context.
      const dualUser =
        lowerType === 'dual' ||
        fromParam.startsWith('dual-') ||
        (!!storedMerchantId && !!storedCustomerId) ||
        (hasMerchantData && !!parsedSearch?.customer?.id);
      setIsDualUser(dualUser);

      // `from` route param wins — let the dashboard explicitly choose which profile to load.
      // Falls back to inferred user-type / role / data signals if no param given.
      let merchantUser: boolean;
      if (fromParam === 'dual-merchant' || fromParam === 'merchant') {
        merchantUser = true;
      } else if (fromParam === 'dual-customer' || fromParam === 'member' || fromParam === 'user') {
        merchantUser = false;
      } else {
        merchantUser =
          lowerType.includes('merchant') ||
          lowerType === 'dual' ||
          lowerType === 'in_merchant' ||
          lowerRole.includes('merchant') ||
          lowerRole === 'dual' ||
          !!storedMerchantId ||
          hasMerchantData ||
          (parsedUserData?.userType === 'merchant');
      }

      merchantUser = merchantContext ?? merchantUser;
      // Login search data can contain only an identity, rather than the full profile.
      setIsMerchant(merchantUser);
      if (merchantUser) {
        try {
          const merchant = await loadMerchantProfile(
            user?.phone || parsedUserData?.phone || '',
            parsedSearch?.merchant,
            storedMerchantId,
            phone => searchUserByPhoneAtBase(phone, INTOWN_API_BASE),
            async id => (await axios.get(
              `${INTOWN_API_BASE}/merchant/${encodeURIComponent(id)}`,
              { headers: { Accept: 'application/json' }, timeout: 15000 }
            )).data
          );
          if (loadId !== profileLoadId.current) return;
          parsedSearch = { ...parsedSearch, merchant };
          hasMerchantData = true;
          setMerchantId(String(merchant.id));
          await AsyncStorage.multiSet([
            ['merchant_id', String(merchant.id)],
            ['user_search_response', JSON.stringify(parsedSearch)],
          ]);
        } catch (error) {
          if (loadId !== profileLoadId.current) return;
          console.warn('[Account] Could not refresh merchant profile:', error);
          setProfileError('Could not load your merchant profile. Please retry.');
          return;
        }
      }

      if (loadId !== profileLoadId.current) return;
      setIsMerchant(merchantUser);
      // Any merchant identity (even when viewing the customer profile as a dual user) → no customer INCoins rewards link
      setHasMerchantIdentity(
        merchantUser || !!storedMerchantId || hasMerchantData || lowerType.includes('merchant') || lowerType === 'dual' || lowerRole.includes('merchant'),
      );

      // Profile image — pick context-specific cache so dual users don't see
      // the other side's image. Falls back to the generic `user_profile_image`.
      setMerchantImageCache(storedMerchantImage || null);
      setCustomerImageCache(storedCustomerImage || null);
      const contextualImage = merchantUser ? storedMerchantImage : storedCustomerImage;
      const effectiveImage = contextualImage || storedImage || null;
      if (effectiveImage) setProfileImage(effectiveImage);

      // Load merchant shop images list (for the carousel on merchant-dashboard)
      if (storedShopImagesRaw) {
        try {
          const parsed = JSON.parse(storedShopImagesRaw);
          if (Array.isArray(parsed)) {
            setShopImages(parsed.filter((u: any) => typeof u === 'string' && u.length > 0));
          }
        } catch {
          // ignore parse errors
        }
      }

      // If no merchantId stored but found in search response, save it
      if (!storedMerchantId && parsedSearch?.merchant?.id) {
        const mid = String(parsedSearch.merchant.id);
        setMerchantId(mid);
        await AsyncStorage.setItem('merchant_id', mid);
      }

      // Load merchant fields from search response
      let resolvedName = '';
      if (merchantUser && parsedSearch?.merchant) {
        const m = parsedSearch.merchant;
        resolvedName = m.shopName || m.businessName || m.contactName || '';
        setName(resolvedName);
        setContactName(m.contactName || '');
        setEmail(m.email || '');
        setBusinessCategory(m.businessCategory || '');
        setDescription(m.description || '');
        setBranches(m.branchesOfBusiness == null ? '' : String(m.branchesOfBusiness));
        setFromYears(m.fromYears == null ? '' : String(m.fromYears));
        setOpenAt(m.openAt || '');
        setPickupEnabled(m.isPickupEnabled === true);
        setSlotBookingEnabled(m.isSlotBookingEnabled === true);
        setSlotCapacity(String(m.slotCapacity || 1));
        setCloseAt(m.closeAt || '');
        setBreakStartAt(m.breakStartAt || '');
        setBreakEndAt(m.breakEndAt || '');
        setWeekOff(m.weekOff || '');
        setOffer(m.offer || '');
        setSpecialOffersText(Array.isArray(m.specialOffers) ? m.specialOffers.filter(Boolean).join('\n') : typeof m.specialOffers === 'string' ? m.specialOffers : '');
        setSpecialOfferImageUrl(getSpecialOfferImageUrl(m));
        if (Array.isArray(m.s3ImageUrl)) {
          const images = m.s3ImageUrl
            .map((image: any) => typeof image === 'string' ? image : image?.s3ImageUrl || image?.url)
            .filter((url: any): url is string => typeof url === 'string' && !!url && !isSpecialOfferImageUrl(url));
          setShopImages(images);
          await AsyncStorage.setItem('merchant_shop_images', JSON.stringify(images));
        }
        setSpecialOfferEndDate(isoToYmd(m.specialOfferEndDate));
        setSavedOfferEndIso(m.specialOfferEndDate || '');
        setShopLat(m.latitude ?? null);
        setShopLng(m.longitude ?? null);

        if (m.businessCategory) {
          const cat = categories.find(c => c.name === m.businessCategory);
          if (cat) loadProductsForCategory(cat.id);
        }
        // Load existing product names from API
        if (m.productNames && Array.isArray(m.productNames)) {
          setCustomProductsList(m.productNames);
        }
      } else if (parsedSearch?.customer) {
        resolvedName = parsedSearch.customer.contactName || parsedSearch.customer.name || '';
        setName(resolvedName);
        setEmail(parsedSearch.customer.email || '');
      }

      // Fallback name from user_data (use the just-resolved value — `name` state is stale here)
      if (parsedUserData && !resolvedName && !name) {
        if (parsedUserData.name) setName(parsedUserData.name);
        if (parsedUserData.email) setEmail(parsedUserData.email);
      }
    } catch (e) {
      console.error('Error loading profile:', e);
      if (loadId === profileLoadId.current) setProfileError('Could not load your profile. Please retry.');
    } finally {
      if (loadId === profileLoadId.current) setIsProfileLoading(false);
    }
  };

  const loadProductsForCategory = async (catId: number) => {
    try {
      const prods = await getProductsByCategory(catId);
      setProducts(prods || []);
    } catch (e) {}
  };

  const onSave = async (endOverride?: unknown) => {
    if (isProfileLoading || profileError) return;
    const offerEndIso = typeof endOverride === 'string' ? endOverride : effectiveOfferEnd;
    if (isMerchant && specialOfferList.length && !offerEndIso) {
      Alert.alert('Choose an end date', 'Set when this seasonal special offer should stop appearing to customers.');
      return;
    }
    setIsSaving(true);
    try {
      // Resolve merchantId from state OR fallback to AsyncStorage so the PATCH
      // always fires even when state hasn't been hydrated (dual-user case).
      const resolvedMerchantId =
        (merchantId && String(merchantId).trim()) ||
        ((await AsyncStorage.getItem('merchant_id')) || '').trim();

      if (isMerchant && resolvedMerchantId) {
        // Upload the special-offer banner first (merchant registration S3 upload API)
        if (pendingOfferImageUri) {
          setIsUploadingOfferImage(true);
          try {
            const url = await uploadSpecialOfferImage(resolvedMerchantId, pendingOfferImageUri);
            setSpecialOfferImageUrl(`${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}`);
            setPendingOfferImageUri(null);
          } catch (e: any) {
            console.warn('[Account] special offer image upload failed', e?.message || e);
            Alert.alert('Image Upload Failed', 'Could not upload the special offer image. Your other changes were not saved — please try again.');
            return;
          } finally {
            setIsUploadingOfferImage(false);
          }
        }
        // Start from the cached merchant object (sent back as the WHOLE object)
        // and overlay all edited fields on top.
        const searchResp = await AsyncStorage.getItem('user_search_response');
        let baseMerchant: any = {};
        if (searchResp) {
          try {
            const parsed = JSON.parse(searchResp);
            if (parsed?.merchant && typeof parsed.merchant === 'object') {
              baseMerchant = { ...parsed.merchant };
            }
          } catch {
            // ignore parse issues
          }
        }

        const capacity = Number(slotCapacity);
        if (!Number.isSafeInteger(capacity) || capacity < 1) { Alert.alert('Invalid capacity', 'Enter a positive whole number for slot capacity.'); return; }
        const edited: any = {
          isPickupEnabled,
          isSlotBookingEnabled,
          slotCapacity: capacity,
          shopName: name,
          businessName: name,
          contactName,
          email,
          businessCategory,
          description,
          fromYears,
          branchesOfBusiness: branches,
          openAt,
          closeAt,
          breakStartAt,
          breakEndAt,
          weekOff,
          offer,
          specialOffers: specialOffersText.split('\n').map(s => s.trim()).filter(Boolean),
          productNames: customProductsList.filter(p => p.trim()),
        };
        // Backend PATCH ignores null, so only send the end date when one is set
        if (offerEndIso) edited.specialOfferEndDate = offerEndIso;
        if (shopLat != null && shopLng != null) {
          edited.latitude = shopLat;
          edited.longitude = shopLng;
        }

        const payload = merchantUpdatePayload({ ...baseMerchant, ...edited });

        // PATCH merchant update API — surface failures in the Alert rather
        // than swallowing them silently.
        try {
          console.log('[Account] PATCH /merchant payload', payload);
          const patchRes = await axios.patch(
            `${INTOWN_API_BASE}/merchant/${resolvedMerchantId}`,
            payload,
            {
              headers: { 'Content-Type': 'application/json' },
              timeout: 15000,
            }
          );
          console.log('[Account] PATCH response', patchRes?.status, patchRes?.data);
        } catch (e: any) {
          console.warn(
            '[Account] Merchant update API error:',
            e?.response?.status,
            e?.response?.data || e?.message
          );
          Alert.alert(
            'Update Failed',
            e?.response?.data?.message ||
              e?.message ||
              'Could not update merchant profile. Please try again.'
          );
          return;
        }

        // Update AsyncStorage
        await AsyncStorage.setItem('merchant_shop_name', name);
        await AsyncStorage.setItem('merchant_contact_name', contactName);
        // Picker write-through is consumed — clear so a stale pick doesn't
        // re-apply on the next visit
        await AsyncStorage.removeItem('location_picker_account');

        // Mirror the merged merchant object into the cached search response
        if (searchResp) {
          try {
            const data = JSON.parse(searchResp);
            data.merchant = { ...baseMerchant, ...payload };
            await AsyncStorage.setItem('user_search_response', JSON.stringify(data));
          } catch {}
        }
        invalidateMerchantDetails(resolvedMerchantId);
        setSavedOfferEndIso(payload.specialOfferEndDate || '');
        setSpecialOfferEndDate(isoToYmd(payload.specialOfferEndDate));
      } else if (isMerchant && !resolvedMerchantId) {
        Alert.alert('Update Failed', 'Could not resolve merchant id. Please re-login and try again.');
        return;
      } else {
        await AsyncStorage.setItem('customer_name', name);
      }

      // Commit the basic profile only after the merchant PATCH succeeds.
      updateProfile({ name } as any);
      const storedUserData = await AsyncStorage.getItem('user_data');
      if (storedUserData) {
        const ud = JSON.parse(storedUserData);
        ud.name = name;
        ud.email = email;
        await AsyncStorage.setItem('user_data', JSON.stringify(ud));
      }
      Alert.alert(typeof endOverride === 'string' ? 'Special offer stopped' : 'Success', typeof endOverride === 'string' ? 'The special offer has ended. Customers will no longer see it after their offers refresh.' : 'Your profile has been updated successfully.');
      setEditing(false);
    } catch (e) {
      console.error('Error saving:', e);
      Alert.alert('Error', 'Failed to save. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Image functions
  const handleTakePhoto = async () => {
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') { Alert.alert('Permission required'); return; }
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
      if (!result.canceled && result.assets?.length) {
        setPendingImageUri(result.assets[0].uri);
        setPendingImageBase64(result.assets[0].base64 ?? null);
      }
    } catch (e) { Alert.alert('Error', 'Unable to open camera.'); }
  };

  const handlePickImage = async () => {
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') { Alert.alert('Permission required'); return; }
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
      if (!result.canceled && result.assets?.length) {
        setPendingImageUri(result.assets[0].uri);
        setPendingImageBase64(result.assets[0].base64 ?? null);
      }
    } catch (e) { Alert.alert('Error', 'Unable to open gallery.'); }
  };

  // ===== SHOP IMAGES (Merchant only) =====
  const handlePickShopImages = async () => {
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') { Alert.alert('Permission required'); return; }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.5,
        base64: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const uris = result.assets.map(a => a.uri).filter(Boolean) as string[];
      setPendingShopImages(prev => Array.from(new Set([...prev, ...uris])));
    } catch (e) {
      console.error('[Account] handlePickShopImages error:', e);
      Alert.alert('Error', 'Unable to pick images.');
    }
  };

  const handleTakeShopPhoto = async () => {
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') { Alert.alert('Permission required'); return; }
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.5,
        allowsEditing: true,
        base64: false,
      });
      if (result.canceled) return;
      const uri = result.assets?.[0]?.uri;
      if (uri) setPendingShopImages(prev => Array.from(new Set([...prev, uri])));
    } catch (e) {
      Alert.alert('Error', 'Unable to open camera.');
    }
  };

  const handleRemovePendingShopImage = (idx: number) => {
    setPendingShopImages(prev => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveExistingShopImage = (idx: number) => {
    // Local-only removal (no backend delete endpoint wired). Updates the cached list
    // so the merchant-dashboard carousel reflects the change immediately.
    const next = shopImages.filter((_, i) => i !== idx);
    setShopImages(next);
    AsyncStorage.setItem('merchant_shop_images', JSON.stringify(next));
  };

  const handleUploadShopImages = async () => {
    if (!pendingShopImages.length) return;
    const id = (merchantId || (await AsyncStorage.getItem('merchant_id')) || '').trim();
    if (!id) {
      Alert.alert('Missing merchant id', 'Cannot upload shop images until your merchant account is fully set up.');
      return;
    }
    setIsUploadingShopImages(true);
    try {
      const uploadUrl = `${INTOWN_API_BASE}/s3/upload?userType=IN_MERCHANT&inTownId=${id}`;
      const formData = new FormData();
      for (let i = 0; i < pendingShopImages.length; i++) {
        const uri = pendingShopImages[i];
        const fileName = `merchant_${id}_${Date.now()}_${i}.jpg`;
        if (Platform.OS === 'web') {
          const r = await fetch(uri);
          const blob = await r.blob();
          formData.append('file', blob, fileName);
        } else {
          formData.append('file', { uri, name: fileName, type: 'image/jpeg' } as any);
        }
      }
      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
      });
      if (!uploadRes.ok) {
        const txt = await uploadRes.text();
        console.warn('[Account] shop images upload failed', uploadRes.status, txt);
        Alert.alert('Upload Failed', 'Could not upload shop images. Please try again.');
        return;
      }

      // Refresh canonical list from server
      try {
        const listRes = await fetch(`${INTOWN_API_BASE}/s3?merchantId=${id}`);
        if (listRes.ok) {
          const listData = await listRes.json();
          const imgs: any = listData?.s3ImageUrl;
          if (Array.isArray(imgs) && imgs.length > 0) {
            const clean = imgs.filter((u: any) => typeof u === 'string' && u.length > 0 && !isSpecialOfferImageUrl(u));
            setShopImages(clean);
            await AsyncStorage.setItem('merchant_shop_images', JSON.stringify(clean));
          }
        }
      } catch (e) {
        console.warn('[Account] /s3 list refresh failed:', e);
      }

      setPendingShopImages([]);
      Alert.alert('Success', 'Shop images updated.');
    } catch (e) {
      console.error('[Account] handleUploadShopImages error:', e);
      Alert.alert('Error', 'Failed to upload shop images.');
    } finally {
      setIsUploadingShopImages(false);
    }
  };

  // Tab switch (only for dual users)
  const handleSwitchTab = (toMerchant: boolean) => {
    if (toMerchant === isMerchant) return;
    selectedMerchantContext.current = toMerchant;
    setIsMerchant(toMerchant);
    void loadProfileData(toMerchant);
    setEditing(false);
    setPendingImageUri(null);
    setPendingImageBase64(null);
    // Swap image cache instantly
    setProfileImage(toMerchant ? merchantImageCache : customerImageCache);
  };

  const handleUpdateProfileImage = async () => {
    if (!pendingImageUri) return;
    setIsSavingImage(true);
    try {
      // Resolve effective userType using THREE signals (priority order):
      //   1. `from` route param (e.g. `dual-merchant`, `dual-customer`, `user`, `member`, `merchant`)
      //   2. Stored `user_type` value ('in_Merchant' / 'in_Customer' / 'dual' / 'new_user')
      //   3. Local `isMerchant` flag (derived from search response / merchant_id)
      // NOTE: Backend currently only supports IN_CUSTOMER and IN_MERCHANT — User dashboard
      // uploads are mirrored to IN_CUSTOMER until backend adds an IN_USER endpoint.
      const fromParam = String(params?.from ?? '').toLowerCase();
      const lowerUserType = (userType ?? '').toLowerCase();

      let userTypeParam: 'IN_CUSTOMER' | 'IN_MERCHANT';
      let idKey: 'merchant_id' | 'customer_id';

      if (fromParam === 'dual-merchant' || fromParam === 'merchant') {
        userTypeParam = 'IN_MERCHANT';
        idKey = 'merchant_id';
      } else if (
        fromParam === 'dual-customer' ||
        fromParam === 'member' ||
        fromParam === 'user'   // User dashboard → backend treats as IN_CUSTOMER
      ) {
        userTypeParam = 'IN_CUSTOMER';
        idKey = 'customer_id';
      } else if (lowerUserType === 'in_merchant' || lowerUserType.includes('merchant')) {
        userTypeParam = 'IN_MERCHANT';
        idKey = 'merchant_id';
      } else if (
        lowerUserType === 'in_customer' ||
        lowerUserType.includes('customer') ||
        lowerUserType === 'new_user' ||
        lowerUserType === 'user'
      ) {
        userTypeParam = 'IN_CUSTOMER';
        idKey = 'customer_id';
      } else if (lowerUserType === 'dual') {
        // No explicit `from` param on dual dashboard → fall back to whichever side has data
        userTypeParam = isMerchant ? 'IN_MERCHANT' : 'IN_CUSTOMER';
        idKey = isMerchant ? 'merchant_id' : 'customer_id';
      } else {
        userTypeParam = isMerchant ? 'IN_MERCHANT' : 'IN_CUSTOMER';
        idKey = isMerchant ? 'merchant_id' : 'customer_id';
      }

      // Resolve inTownId from THREE sources (state, then storage, then by key).
      const storedMerchantIdRaw = await AsyncStorage.getItem('merchant_id');
      const storedCustomerIdRaw = await AsyncStorage.getItem('customer_id');
      const candidate =
        userTypeParam === 'IN_MERCHANT'
          ? (merchantId || storedMerchantIdRaw)
          : storedCustomerIdRaw;
      const inTownId = candidate ? String(candidate).trim() : '';

      // No backend id available — store locally so the UI still updates
      if (!inTownId) {
        console.warn('[Account] No inTownId resolved for upload', {
          userTypeParam,
          idKey,
          merchantId,
          storedMerchantIdRaw,
          storedCustomerIdRaw,
        });
        await AsyncStorage.setItem('user_profile_image', pendingImageUri);
        setProfileImage(pendingImageUri);
        setPendingImageUri(null);
        Alert.alert('Saved locally', 'Image saved locally. It will sync when your account is fully set up.');
        return;
      }

      // 1) Upload via the same S3 endpoint used during registration
      const uploadUrl = `${INTOWN_API_BASE}/s3/upload?userType=${userTypeParam}&inTownId=${inTownId}`;
      const fileName = `${userTypeParam.toLowerCase()}_${inTownId}_${Date.now()}.jpg`;
      const formData = new FormData();
      if (Platform.OS === 'web') {
        const r = await fetch(pendingImageUri);
        const blob = await r.blob();
        formData.append('file', blob, fileName);
      } else {
        formData.append('file', { uri: pendingImageUri, name: fileName, type: 'image/jpeg' } as any);
      }

      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
      });

      if (!uploadRes.ok) {
        const txt = await uploadRes.text();
        console.warn('[Account] s3 upload failed', uploadRes.status, txt);
        Alert.alert('Upload Failed', 'Could not upload the image. Please try again.');
        return;
      }

      // Select the uploaded file explicitly; list entries can be objects or URLs.
      let uploaded: any = null;
      try { uploaded = await uploadRes.json(); } catch {}
      let canonicalUrl = uploadedProfileImage(uploaded, fileName);
      const uploadEntries = profileImageEntries(uploaded);
      if (!canonicalUrl && uploadEntries.length === 1) canonicalUrl = uploadEntries[0].url;
      try {
        const roleQuery = userTypeParam === 'IN_MERCHANT' ? 'merchantId' : 'customerId';
        const listRes = await fetch(`${INTOWN_API_BASE}/s3?${roleQuery}=${encodeURIComponent(inTownId)}`, { cache: 'no-store' });
        if (listRes.ok) {
          const listData = await listRes.json();
          canonicalUrl = uploadedProfileImage(listData, fileName) || canonicalUrl;
          const urls = profileImageEntries(listData).map(entry => entry.url);
          if (userTypeParam === 'IN_MERCHANT') {
            await AsyncStorage.setItem('merchant_shop_images', JSON.stringify(urls));
            setShopImages(urls);
            invalidateMerchantDetails(inTownId);
          }
        }
      } catch (error) {
        console.warn('[Account] Could not refresh uploaded image list:', error);
      }
      if (!canonicalUrl) throw new Error('The uploaded image URL could not be confirmed. Please retry.');

      // Persist + reflect everywhere
      const finalUrl = freshProfileImageUrl(canonicalUrl);
      await rememberUploadedProfileImage(userTypeParam === 'IN_MERCHANT' ? 'merchant' : 'customer', canonicalUrl);
      await saveProfileImage(userTypeParam === 'IN_MERCHANT' ? 'merchant' : 'customer', finalUrl);
      if (userTypeParam === 'IN_MERCHANT') {
        await AsyncStorage.setItem('merchant_profile_image', finalUrl);
        setMerchantImageCache(finalUrl);
      } else {
        await AsyncStorage.setItem('customer_profile_image', finalUrl);
        setCustomerImageCache(finalUrl);
      }
      setProfileImage(finalUrl);
      setPendingImageUri(null);
      Alert.alert('Success', 'Profile image updated.');
    } catch (e) {
      console.error('[Account] handleUpdateProfileImage error:', e);
      Alert.alert('Error', 'Failed to update image.');
    } finally {
      setIsSavingImage(false);
    }
  };

  // Time picker helpers
  const getTimeValue = (field: string) => {
    if (field === 'openAt') return openAt;
    if (field === 'closeAt') return closeAt;
    if (field === 'breakStartAt') return breakStartAt;
    return breakEndAt;
  };
  const setTimeValue = (field: string, val: string) => {
    if (field === 'openAt') setOpenAt(val);
    else if (field === 'closeAt') setCloseAt(val);
    else if (field === 'breakStartAt') setBreakStartAt(val);
    else setBreakEndAt(val);
  };

  const renderField = (
    label: string,
    value: string,
    setter?: (v: string) => void,
    opts?: { multiline?: boolean; keyboardType?: string; placeholder?: string; emptyText?: string },
  ) => (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      {editing && setter ? (
        <TextInput
          style={[styles.input, opts?.multiline && styles.textArea]}
          value={value}
          onChangeText={setter}
          multiline={opts?.multiline}
          keyboardType={opts?.keyboardType as any}
          placeholder={opts?.placeholder}
          placeholderTextColor="#999"
          testID={`account-input-${label.toLowerCase().replace(/\s+/g, '-')}`}
        />
      ) : (
        <Text style={styles.value} testID={`account-value-${label.toLowerCase().replace(/\s+/g, '-')}`}>
          {value || opts?.emptyText || 'Not provided'}
        </Text>
      )}
    </View>
  );

  const renderTimeField = (label: string, field: string) => (
    <View style={styles.timeFieldHalf}>
      <Text style={styles.label}>{label}</Text>
      {editing ? (
        <TouchableOpacity style={styles.timeBtn} onPress={() => setShowTimePicker(field)}>
          <Ionicons name="time-outline" size={16} color="#FF8A00" />
          <Text style={styles.timeBtnText}>{getTimeValue(field) || 'Select'}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.value}>{getTimeValue(field) || 'N/A'}</Text>
      )}
    </View>
  );

  return (
    <>
      <LoginRequiredModal
        isVisible={showLoginModal}
        onDismiss={() => setShowLoginModal(false)}
        message="Please log in to view your account"
      />
      {isAuthenticated && !isGuest && (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.title}>My Account</Text>
        <TouchableOpacity onPress={() => setEditing(!editing)} disabled={isProfileLoading || !!profileError}>
          <Text style={styles.editBtn}>{editing ? 'Cancel' : 'Edit'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} ref={scrollRef}>
        {isProfileLoading && (
          <View style={styles.card} testID="account-profile-loading">
            <ActivityIndicator color="#FF8A00" />
            <Text style={styles.value}>Loading profile...</Text>
          </View>
        )}
        {!!profileError && (
          <View style={styles.card} testID="account-profile-error">
            <Text style={styles.value}>{profileError}</Text>
            <TouchableOpacity onPress={() => loadProfileData(isMerchant)}>
              <Text style={styles.editBtn}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {/* Dual-user context tabs */}
        {isDualUser && (
          <View style={styles.dualTabs} testID="account-dual-tabs">
            <TouchableOpacity
              style={[styles.dualTab, !isMerchant && styles.dualTabActiveCustomer]}
              onPress={() => handleSwitchTab(false)}
              activeOpacity={0.85}
              testID="account-tab-customer"
            >
              <Ionicons
                name="person"
                size={16}
                color={!isMerchant ? '#0C8A4A' : '#94A3B8'}
              />
              <Text
                style={[
                  styles.dualTabText,
                  { color: !isMerchant ? '#0C8A4A' : '#64748B' },
                ]}
              >
                Customer
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dualTab, isMerchant && styles.dualTabActiveMerchant]}
              onPress={() => handleSwitchTab(true)}
              activeOpacity={0.85}
              testID="account-tab-merchant"
            >
              <Ionicons
                name="storefront"
                size={16}
                color={isMerchant ? '#B45309' : '#94A3B8'}
              />
              <Text
                style={[
                  styles.dualTabText,
                  { color: isMerchant ? '#B45309' : '#64748B' },
                ]}
              >
                Merchant
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* PROFILE IMAGE */}
        <View style={styles.profileCard}>
          <View style={styles.profileImageWrapper}>
            {pendingImageUri || profileImage ? (
              <Image source={{ uri: pendingImageUri || profileImage! }} style={styles.profileImage} resizeMode="contain" />
            ) : (
              <View style={styles.profilePlaceholder}>
                <Ionicons name="person" size={40} color="#FF8A00" />
              </View>
            )}
          </View>
          <View style={styles.profileActions}>
            <TouchableOpacity style={styles.profileButton} onPress={handleTakePhoto}>
              <Ionicons name="camera" size={16} color="#FF8A00" />
              <Text style={styles.profileButtonText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.profileButton} onPress={handlePickImage}>
              <Ionicons name="image" size={16} color="#FF8A00" />
              <Text style={styles.profileButtonText}>Upload Gallery</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.updateButton, !pendingImageUri && styles.updateButtonDisabled]}
            onPress={handleUpdateProfileImage}
            disabled={!pendingImageUri || isSavingImage}
          >
            <Text style={styles.updateButtonText}>{isSavingImage ? 'Updating...' : 'Update Profile Image'}</Text>
          </TouchableOpacity>
        </View>

        {/* BASIC INFO */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Basic Information</Text>
          {renderField('Name', name, setName)}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Phone</Text>
            <Text style={styles.value}>{user?.phone ?? '-'}</Text>
          </View>

          {renderField('Email', email, setEmail, { keyboardType: 'email-address' })}

          {editing && !isMerchant && (
            <TouchableOpacity style={[styles.saveBtn, isSaving && styles.saveBtnDisabled]} onPress={onSave} disabled={isSaving}>
              <Text style={styles.saveText}>{isSaving ? 'Saving...' : 'Save Changes'}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* MERCHANT-SPECIFIC FIELDS */}
        {isMerchant && !isProfileLoading && !profileError && (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Business Details</Text>

              {/* INtown pack (START / LAUNCH) with upgrade shortcut to the Privilege page */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>INtown Pack</Text>
                <View style={styles.planRow}>
                  <View style={[styles.planPill, merchantPlan === 'LAUNCH' && styles.planPillTop]}>
                    <Ionicons name={merchantPlan === 'LAUNCH' ? 'rocket' : 'storefront'} size={13} color={merchantPlan === 'LAUNCH' ? '#2E7D32' : '#FF8A00'} />
                    <Text style={[styles.planPillText, merchantPlan === 'LAUNCH' && styles.planPillTextTop]} testID="account-value-merchant-plan">
                      {merchantPlan ? `${merchantPlan} · ₹${getMerchantPlanById(merchantPlan)?.basePrice}/-` : 'Not recorded'}
                    </Text>
                  </View>
                  {merchantPlan !== 'LAUNCH' && (
                    <TouchableOpacity style={styles.planUpgradeBtn} onPress={() => router.push('/plans')} testID="account-upgrade-plan-btn">
                      <Text style={styles.planUpgradeText}>{merchantPlan ? 'Upgrade to LAUNCH' : 'Choose pack'}</Text>
                      <Ionicons name="chevron-forward" size={14} color="#FFF" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {renderField('Contact Name', contactName, setContactName)}

              {/* Business Category */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Business Category</Text>
                {editing ? (
                  <TouchableOpacity style={styles.selectBtn} onPress={() => setShowCategoryModal(true)}>
                    <Text style={styles.selectBtnText}>{businessCategory || 'Select Category'}</Text>
                    <Ionicons name="chevron-down" size={18} color="#666" />
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.value}>{businessCategory || 'Not set'}</Text>
                )}
              </View>

              {/* Products */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Products</Text>

                {/* Existing products list */}
                {customProductsList.length > 0 && (
                  <View style={styles.chipList}>
                    {customProductsList.map((pName, idx) => (
                      <View key={`custom-${idx}`} style={styles.chip}>
                        <Text style={styles.chipText}>{pName}</Text>
                        {editing && (
                          <TouchableOpacity onPress={() => setCustomProductsList(prev => prev.filter((_, i) => i !== idx))}>
                            <Ionicons name="close-circle" size={16} color="#FF5252" />
                          </TouchableOpacity>
                        )}
                      </View>
                    ))}
                  </View>
                )}

                {/* Category products selector */}
                {editing && businessCategory && products.length > 0 && (
                  <TouchableOpacity style={[styles.selectBtn, { marginTop: 8 }]} onPress={() => setShowProductModal(true)}>
                    <Text style={styles.selectBtnText}>Select from Category Products</Text>
                    <Ionicons name="chevron-down" size={18} color="#666" />
                  </TouchableOpacity>
                )}

                {/* Add new product input */}
                {editing && (
                  <View style={styles.addProductRow}>
                    <TextInput
                      style={styles.addProductInput}
                      placeholder="Add new product..."
                      placeholderTextColor="#999"
                      value={newProductInput}
                      onChangeText={setNewProductInput}
                      onSubmitEditing={() => {
                        if (newProductInput.trim()) {
                          setCustomProductsList(prev => [...prev, newProductInput.trim()]);
                          setNewProductInput('');
                        }
                      }}
                    />
                    <TouchableOpacity
                      style={[styles.addProductBtn, !newProductInput.trim() && styles.addProductBtnDisabled]}
                      disabled={!newProductInput.trim()}
                      onPress={() => {
                        if (newProductInput.trim()) {
                          setCustomProductsList(prev => [...prev, newProductInput.trim()]);
                          setNewProductInput('');
                        }
                      }}
                    >
                      <Ionicons name="add" size={22} color={newProductInput.trim() ? '#FFF' : '#CCC'} />
                    </TouchableOpacity>
                  </View>
                )}

                {!editing && customProductsList.length === 0 && (
                  <Text style={styles.value}>No products added</Text>
                )}
              </View>

              {renderField('Description', description, setDescription, { multiline: true })}
              {renderField('Years in Business', fromYears, setFromYears, { keyboardType: 'numeric' })}
              {renderField('Branches', branches, setBranches, { keyboardType: 'numeric' })}
            </View>

            {/* SHOP IMAGES */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Shop Images</Text>

              {/* Existing uploaded images */}
              {shopImages.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.shopImagesScroll}
                  contentContainerStyle={styles.shopImagesScrollContent}
                >
                  {shopImages.map((uri, idx) => (
                    <View key={`shop-${idx}`} style={styles.shopThumbWrap}>
                      <Image source={{ uri }} style={styles.shopThumb} resizeMode="contain" />
                      {editing && (
                        <TouchableOpacity
                          style={styles.shopThumbRemove}
                          onPress={() => handleRemoveExistingShopImage(idx)}
                          testID={`shop-image-remove-${idx}`}
                        >
                          <Ionicons name="close-circle" size={22} color="#FF3B30" />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </ScrollView>
              )}

              {/* Editing controls */}
              {editing && (
                <>
                  <View style={styles.shopImageButtonsRow}>
                    <TouchableOpacity
                      style={styles.shopImageButton}
                      onPress={handleTakeShopPhoto}
                      testID="shop-image-take-photo"
                    >
                      <Ionicons name="camera" size={16} color="#FF8A00" />
                      <Text style={styles.shopImageButtonText}>Take Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.shopImageButton}
                      onPress={handlePickShopImages}
                      testID="shop-image-pick"
                    >
                      <Ionicons name="images" size={16} color="#FF8A00" />
                      <Text style={styles.shopImageButtonText}>Choose Images</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Pending (newly picked, not yet uploaded) */}
                  {pendingShopImages.length > 0 && (
                    <>
                      <Text style={styles.pendingHint}>{pendingShopImages.length} image(s) ready to upload</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.shopImagesScroll}
                        contentContainerStyle={styles.shopImagesScrollContent}
                      >
                        {pendingShopImages.map((uri, idx) => (
                          <View key={`pending-${idx}`} style={styles.shopThumbWrap}>
                            <Image source={{ uri }} style={[styles.shopThumb, styles.pendingThumb]} resizeMode="contain" />
                            <TouchableOpacity
                              style={styles.shopThumbRemove}
                              onPress={() => handleRemovePendingShopImage(idx)}
                              testID={`shop-image-pending-remove-${idx}`}
                            >
                              <Ionicons name="close-circle" size={22} color="#FF3B30" />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </ScrollView>
                      <TouchableOpacity
                        style={[styles.uploadShopBtn, isUploadingShopImages && styles.uploadShopBtnDisabled]}
                        onPress={handleUploadShopImages}
                        disabled={isUploadingShopImages}
                        testID="shop-image-upload"
                      >
                        {isUploadingShopImages
                          ? <ActivityIndicator color="#FFF" />
                          : <Text style={styles.uploadShopBtnText}>Upload Shop Images</Text>}
                      </TouchableOpacity>
                    </>
                  )}
                </>
              )}

              {!editing && shopImages.length === 0 && (
                <Text style={styles.value}>No shop images added</Text>
              )}
            </View>

            {/* SHOP LOCATION */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Shop Location</Text>
              {shopLat && shopLng ? (
                <View style={styles.locationDisplay}>
                  <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                  <Text style={styles.locationText}>{shopLat.toFixed(4)}, {shopLng.toFixed(4)}</Text>
                </View>
              ) : (
                <Text style={styles.value}>Not set</Text>
              )}
              {editing && (
                <TouchableOpacity style={styles.mapBtn} onPress={() => router.push({ pathname: '/location-picker', params: { returnTo: '/account' } })}>
                  <Ionicons name="map-outline" size={16} color="#FF8A00" />
                  <Text style={styles.mapBtnText}>Change on Map</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Pick @ Shop</Text>
              <Text style={styles.label}>Allow customers to place pickup orders</Text>
              <Switch accessibilityLabel="Enable Pick @ Shop" testID="account-pickup-switch" value={isPickupEnabled} disabled={!editing || merchantPlan !== 'LAUNCH'} onValueChange={setPickupEnabled} trackColor={{ false: '#CBD5E1', true: '#FFB86A' }} thumbColor={isPickupEnabled ? '#FF7900' : '#F1F5F9'} />
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Slot Booking</Text>
              <Text style={styles.label}>Enable one-hour bookings</Text>
              <Switch accessibilityLabel="Enable slot booking" value={isSlotBookingEnabled} disabled={!editing || merchantPlan !== 'LAUNCH'} onValueChange={setSlotBookingEnabled} trackColor={{ false: '#CBD5E1', true: '#FFB86A' }} thumbColor={isSlotBookingEnabled ? '#FF7900' : '#F1F5F9'} />
            </View>
            {/* BUSINESS TIMINGS */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Business Timings</Text>
              <View style={styles.timeRow}>
                {renderTimeField('Open', 'openAt')}
                {renderTimeField('Close', 'closeAt')}
              </View>
              <View style={styles.timeRow}>
                {renderTimeField('Break Start', 'breakStartAt')}
                {renderTimeField('Break End', 'breakEndAt')}
              </View>

              {/* Week Off */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Week Off</Text>
                {editing ? (
                  <View style={styles.dayChips}>
                    {DAYS_OF_WEEK.map(day => {
                      const selected = weekOff.split(',').map(d => d.trim()).includes(day);
                      return (
                        <TouchableOpacity
                          key={day}
                          style={[styles.dayChip, selected && styles.dayChipSelected]}
                          onPress={() => {
                            if (day === 'None') {
                              setWeekOff(selected ? '' : 'None');
                            } else {
                              const current = weekOff.split(',').map(d => d.trim()).filter(d => d && d !== 'None');
                              setWeekOff(selected ? current.filter(d => d !== day).join(', ') : [...current, day].join(', '));
                            }
                          }}
                        >
                          <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>{day === 'None' ? 'None' : day.slice(0, 3)}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.value}>{weekOff || 'None'}</Text>
                )}
              </View>
            </View>

            {/* OFFER */}
            <View
              style={[styles.card, params?.section === 'offer' && styles.cardHighlight]}
              testID="account-offer-card"
              onLayout={(e) => { offerCardY.current = e.nativeEvent.layout.y; scrollToOfferIfRequested(); }}
            >
              <Text style={styles.sectionTitle}>Offer</Text>
              {renderField('Current Offer', offer, setOffer, { multiline: true })}
              <View testID="special-offer-field">
                {/* Special offer banner image (shown to customers on dashboards & shop page) */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Special Offer Image</Text>
                  {(pendingOfferImageUri || specialOfferImageUrl) ? (
                    <Image
                      source={{ uri: pendingOfferImageUri || specialOfferImageUrl || '' }}
                      style={styles.offerImagePreview}
                      resizeMode="contain"
                      testID="special-offer-image-preview"
                    />
                  ) : (
                    !editing && <Text style={styles.value}>No image added</Text>
                  )}
                  {editing && (
                    <View style={styles.offerImageActions}>
                      <TouchableOpacity
                        style={styles.offerImageBtn}
                        disabled={isUploadingOfferImage}
                        onPress={async () => {
                          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                          if (!perm.granted) { Alert.alert('Permission needed', 'Allow photo access to pick an offer image.'); return; }
                          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: Platform.OS !== 'web', aspect: [16, 9], quality: 0.8 });
                          if (!result.canceled && result.assets?.[0]?.uri) setPendingOfferImageUri(result.assets[0].uri);
                        }}
                        testID="special-offer-image-pick-btn"
                      >
                        <Ionicons name="image-outline" size={16} color="#FF8A00" />
                        <Text style={styles.offerImageBtnText}>{specialOfferImageUrl || pendingOfferImageUri ? 'Change image' : 'Add image'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.offerImageBtn}
                        disabled={isUploadingOfferImage}
                        onPress={async () => {
                          const perm = await ImagePicker.requestCameraPermissionsAsync();
                          if (!perm.granted) { Alert.alert('Permission needed', 'Allow camera access to take an offer photo.'); return; }
                          const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: Platform.OS !== 'web', aspect: [16, 9], quality: 0.8 });
                          if (!result.canceled && result.assets?.[0]?.uri) setPendingOfferImageUri(result.assets[0].uri);
                        }}
                        testID="special-offer-image-camera-btn"
                      >
                        <Ionicons name="camera-outline" size={16} color="#FF8A00" />
                        <Text style={styles.offerImageBtnText}>Camera</Text>
                      </TouchableOpacity>
                      {pendingOfferImageUri && (
                        <TouchableOpacity style={styles.offerImageBtn} onPress={() => setPendingOfferImageUri(null)} testID="special-offer-image-discard-btn">
                          <Ionicons name="close-circle-outline" size={16} color="#D32F2F" />
                          <Text style={[styles.offerImageBtnText, { color: '#D32F2F' }]}>Discard</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                  {editing && pendingOfferImageUri && (
                    <Text style={styles.fieldHint}>New image will be uploaded when you tap &quot;Save All Changes&quot;.</Text>
                  )}
                </View>
                {editing ? (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Special Offer</Text>
                    <TextInput
                      style={[styles.input, styles.textArea]}
                      value={specialOffersText}
                      onChangeText={setSpecialOffersText}
                      multiline
                      placeholder={'One offer per line, e.g.\nFlat 20% off on orders above ₹500\nFree delivery on weekends'}
                      placeholderTextColor="#999"
                      testID="account-input-special-offer"
                    />
                  </View>
                ) : (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Special Offer</Text>
                    {specialOffersText ? (
                      specialOffersText.split('\n').map((o, i) => (
                        <Text key={i} style={styles.value} testID={`account-value-special-offer-${i}`}>• {o}</Text>
                      ))
                    ) : (
                      <Text style={styles.value} testID="account-value-special-offer">No special offer added</Text>
                    )}
                  </View>
                )}
                <Text style={styles.fieldHint}>Shown in the Special Offer section of your shop page for customers.</Text>
                <Text style={styles.fieldHint}>Set a seasonal end date below. For a new season, update the offer and choose a new end date, then save your changes.</Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Special Offer Valid Till</Text>
                  {editing ? (
                    <TouchableOpacity style={styles.timeBtn} onPress={() => setShowEndDatePicker(true)} testID="account-special-offer-end-date-btn">
                      <Ionicons name="calendar-outline" size={16} color="#FF8A00" />
                      <Text style={styles.timeBtnText}>{specialOfferEndDate ? formatYmd(specialOfferEndDate) : 'Select end date'}</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={[styles.value, isOfferExpired && styles.expiredValue]} testID="account-value-special-offer-end-date">
                      {specialOfferEndDate ? formatYmd(specialOfferEndDate) : 'No end date'}
                    </Text>
                  )}
                </View>
                {!editing && specialOfferList.length > 0 && !isOfferExpired && (
                  <TouchableOpacity style={[styles.offerImageBtn, { marginVertical: 12 }]} disabled={isSaving} onPress={() => onSave(new Date(Date.now() - 1000).toISOString())} testID="account-stop-special-offer">
                    <Ionicons name="stop-circle-outline" size={18} color="#D32F2F" />
                    <Text style={[styles.offerImageBtnText, { color: '#D32F2F' }]}>{isSaving ? 'Stopping...' : 'Stop special offer now'}</Text>
                  </TouchableOpacity>
                )}
                {isOfferExpired && (
                  <View style={styles.expiredBanner} testID="account-offer-expired-banner">
                    <Ionicons name="alert-circle" size={16} color="#C62828" />
                    <Text style={styles.expiredBannerText}>
                      This offer ended on {formatYmd(specialOfferEndDate)} and is hidden from customers. Tap Edit to update it for a new season and choose a future end date.
                    </Text>
                  </View>
                )}

                {/* Share the special offer (view mode only, when there is one) */}
                {!editing && specialOfferList.length > 0 && !isOfferExpired && (
                  <View style={styles.shareRow} testID="offer-share-row">
                    <TouchableOpacity
                      style={[styles.shareBtn, styles.shareWhatsApp]}
                      onPress={() => shareOfferOnWhatsApp(buildOfferShareText(offerShareProps))}
                      testID="offer-share-whatsapp-btn"
                    >
                      <Ionicons name="logo-whatsapp" size={16} color="#FFF" />
                      <Text style={styles.shareBtnText}>WhatsApp</Text>
                    </TouchableOpacity>
                    {Platform.OS !== 'web' && (
                      <TouchableOpacity
                        style={[styles.shareBtn, styles.shareImage]}
                        onPress={() => shareOfferAsImage(offerShareRef, () => !specialOfferImageUrl || shareImageReadyRef.current)}
                        testID="offer-share-image-btn"
                      >
                        <Ionicons name="image-outline" size={16} color="#FFF" />
                        <Text style={styles.shareBtnText}>Share Image</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.shareBtn, styles.shareMore]}
                      onPress={() => shareOfferText(buildOfferShareText(offerShareProps))}
                      testID="offer-share-more-btn"
                    >
                      <Ionicons name="share-social-outline" size={16} color="#2E7D32" />
                      <Text style={[styles.shareBtnText, { color: '#2E7D32' }]}>More</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Offer analytics — views / taps / customers this week */}
                {!editing && specialOfferList.length > 0 && (
                  <OfferAnalyticsCard merchantId={merchantId} refreshKey={specialOffersText} />
                )}
              </View>
            </View>

            {/* DISCOUNT */}
            <View style={styles.card} testID="account-discount-card">
              <Text style={styles.sectionTitle}>Discount</Text>
              <Text style={styles.fieldHint}>Set a discount from 1.00% to 50.00% for each bill range. Select Save slab to apply a change to new bills. The selected rate applies to the full bill, including split wallet and UPI payments.</Text>
              {discountLoading && <ActivityIndicator color="#FF7900" style={{ marginBottom: 12 }} />}
              {!!discountError && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.discountError}>{discountError}</Text>
                  <TouchableOpacity onPress={() => void loadDiscountSlabs()} disabled={discountLoading} testID="account-discount-retry">
                    <Text style={styles.offerImageBtnText}>Retry loading discounts</Text>
                  </TouchableOpacity>
                </View>
              )}
              {DISCOUNT_SLAB_RANGES.map(slab => {
                const range = slab.maxAmount == null
                  ? `₹${slab.minAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}+`
                  : `₹${slab.minAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} – ₹${slab.maxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                return (
                  <View key={slab.slabCode} style={styles.fieldGroup} testID={`account-discount-${slab.slabCode.toLowerCase()}`}>
                    <Text style={styles.label}>{slab.slabCode.replace('_', ' ')} · {range}</Text>
                    <View style={styles.discountInputRow}>
                      <TextInput
                        style={[styles.input, savingDiscountSlab === slab.slabCode && styles.disabledInput]}
                        value={discountDrafts[slab.slabCode] ?? ''}
                        onChangeText={value => {
                          setDiscountSaveError('');
                          setDiscountSaveStatus('');
                          setDiscountDrafts(previous => ({ ...previous, [slab.slabCode]: value.replace(/[^0-9.]/g, '').slice(0, 6) }));
                        }}
                        editable={!discountLoading && !savingDiscountSlab}
                        keyboardType="decimal-pad"
                        placeholder="Enter discount"
                        placeholderTextColor="#999"
                        testID={`account-input-discount-${slab.slabCode.toLowerCase()}`}
                        accessibilityLabel={`${slab.slabCode.replace('_', ' ')} discount percentage`}
                      />
                      <Text style={styles.discountSuffix}>%</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.offerImageBtn, { alignSelf: 'flex-start', marginTop: 8 }, (discountLoading || savingDiscountSlab || Number(discountDrafts[slab.slabCode]) === Number(savedDiscountDrafts[slab.slabCode])) && styles.disabledInput]}
                      onPress={() => void saveDiscountSlab(slab.slabCode)}
                      disabled={discountLoading || savingDiscountSlab !== null || Number(discountDrafts[slab.slabCode]) === Number(savedDiscountDrafts[slab.slabCode])}
                      testID={`account-save-discount-${slab.slabCode.toLowerCase()}`}
                    >
                      <Text style={styles.offerImageBtnText}>{savingDiscountSlab === slab.slabCode ? 'Saving…' : 'Save slab'}</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
              {!!discountSaveError && <Text style={styles.discountError}>{discountSaveError}</Text>}
              {savingDiscountSlab && <Text style={styles.fieldHint}>Saving {savingDiscountSlab.replace('_', ' ')}…</Text>}
              {!!discountSaveStatus && <Text style={styles.discountSaveStatus}>{discountSaveStatus}</Text>}
            </View>

            {/* Off-screen card captured for "Share Image" */}
            {specialOfferList.length > 0 && (
              <View style={styles.offscreen} pointerEvents="none">
                <OfferShareCard ref={offerShareRef} {...offerShareProps} onImageReady={(r) => { shareImageReadyRef.current = r; }} />
              </View>
            )}

            {/* SAVE BUTTON */}
            {editing && (
              <TouchableOpacity style={[styles.saveBtn, styles.saveBtnFull, isSaving && styles.saveBtnDisabled]} onPress={onSave} disabled={isSaving}>
                {isSaving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText}>Save All Changes</Text>}
              </TouchableOpacity>
            )}
          </>
        )}

        {/* QUICK LINKS */}
        {!isMerchant && (
        <View style={styles.menuCard}>
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/payment-history')}>
            <View style={styles.menuIconWrap}><Ionicons name="receipt-outline" size={20} color="#FF8A00" /></View>
            <View style={styles.menuTextWrap}>
              <Text style={styles.menuTitle}>Payment History</Text>
              <Text style={styles.menuSubtitle}>View past transactions and savings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#CCC" />
          </TouchableOpacity>
          {!hasMerchantIdentity && (
            <>
              <View style={styles.menuDivider} />
              <TouchableOpacity style={styles.menuItem} onPress={() => router.push({ pathname: '/rewards', params: { from: isMerchant ? 'merchant' : 'customer' } })} testID="account-my-rewards-link">
                <View style={styles.menuIconWrap}><Ionicons name="gift-outline" size={20} color="#FF8A00" /></View>
                <View style={styles.menuTextWrap}>
                  <Text style={styles.menuTitle}>My Rewards</Text>
                  <Text style={styles.menuSubtitle}>View your INCoins balance and activity</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#CCC" />
              </TouchableOpacity>
            </>
          )}
          <View style={styles.menuDivider} />
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/plans')}>
            <View style={[styles.menuIconWrap, { backgroundColor: '#E8F5E9' }]}><Ionicons name="diamond-outline" size={20} color="#4CAF50" /></View>
            <View style={styles.menuTextWrap}>
              <Text style={styles.menuTitle}>Subscription Privilege</Text>
              <Text style={styles.menuSubtitle}>Manage or upgrade your Privilege</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#CCC" />
          </TouchableOpacity>
          <View style={styles.menuDivider} />
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/savings')}>
            <View style={[styles.menuIconWrap, { backgroundColor: '#F0F4FF' }]}><Ionicons name="wallet-outline" size={20} color="#2196F3" /></View>
            <View style={styles.menuTextWrap}>
              <Text style={styles.menuTitle}>My Savings</Text>
              <Text style={styles.menuSubtitle}>Track your savings breakdown</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#CCC" />
          </TouchableOpacity>
        </View>
        )}

        {/* MERCHANT PACKS — choose / upgrade with Razorpay (18% GST included) */}
        {isMerchant && (
          <View style={styles.packsSection} testID="account-merchant-packs">
            <Text style={styles.sectionTitle}>INtown Packs</Text>
            <MerchantPlansSection showHero={false} onPlanChanged={setMerchantPlanState} />
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* CATEGORY MODAL */}
      <Modal visible={showCategoryModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Category</Text>
            <ScrollView style={{ maxHeight: 400 }}>
              {categories.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.modalItem, businessCategory === cat.name && styles.modalItemSelected]}
                  onPress={() => {
                    setBusinessCategory(cat.name);
                    loadProductsForCategory(cat.id);
                    setSelectedProductIds([]);
                    setShowCategoryModal(false);
                  }}
                >
                  <Text style={[styles.modalItemText, businessCategory === cat.name && styles.modalItemTextSelected]}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalClose} onPress={() => setShowCategoryModal(false)}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* PRODUCT MODAL */}
      <Modal visible={showProductModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Products</Text>
            <ScrollView style={{ maxHeight: 400 }}>
              {products.map(p => {
                const selected = selectedProductIds.includes(p.id);
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.modalItem, selected && styles.modalItemSelected]}
                    onPress={() => {
                      if (selected) {
                        setSelectedProductIds(prev => prev.filter(id => id !== p.id));
                        setCustomProductsList(prev => prev.filter(n => n !== p.name));
                      } else {
                        setSelectedProductIds(prev => [...prev, p.id]);
                        if (!customProductsList.includes(p.name)) {
                          setCustomProductsList(prev => [...prev, p.name]);
                        }
                      }
                    }}
                  >
                    <Text style={[styles.modalItemText, selected && styles.modalItemTextSelected]}>{p.name}</Text>
                    {selected && <Ionicons name="checkmark" size={18} color="#FF8A00" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={styles.modalClose} onPress={() => setShowProductModal(false)}>
              <Text style={styles.modalCloseText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* TIME PICKER MODAL */}
      <Modal visible={!!showTimePicker} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {showTimePicker === 'openAt' ? 'Open Time' : showTimePicker === 'closeAt' ? 'Close Time' : showTimePicker === 'breakStartAt' ? 'Break Start' : 'Break End'}
            </Text>
            <View style={styles.spinnerRow}>
              {/* Hour */}
              <View style={styles.spinnerCol}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = getTimeValue(showTimePicker!);
                  const h = cv ? parseInt(cv.split(':')[0]) : 9;
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${String(h >= 12 ? 1 : h + 1).padStart(2, '0')}:${parts[1] || '00'} ${ampm}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerBox}><Text style={styles.spinnerText}>{getTimeValue(showTimePicker!)?.split(':')[0] || '09'}</Text></View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = getTimeValue(showTimePicker!);
                  const h = cv ? parseInt(cv.split(':')[0]) : 9;
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${String(h <= 1 ? 12 : h - 1).padStart(2, '0')}:${parts[1] || '00'} ${ampm}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>
              <Text style={styles.colonText}>:</Text>
              {/* Minute */}
              <View style={styles.spinnerCol}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const MINS = [0,5,10,15,20,25,30,35,40,45,50,55];
                  const cv = getTimeValue(showTimePicker!);
                  const m = cv ? parseInt(cv.replace(/\s*(AM|PM)$/i, '').split(':')[1]) : 0;
                  const next = MINS[(MINS.indexOf(m) + 1) % MINS.length];
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${parts[0] || '09'}:${String(next).padStart(2, '0')} ${ampm}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerBox}><Text style={styles.spinnerText}>{(() => { const cv = getTimeValue(showTimePicker!); const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00']; return parts[1] || '00'; })()}</Text></View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const MINS = [0,5,10,15,20,25,30,35,40,45,50,55];
                  const cv = getTimeValue(showTimePicker!);
                  const m = cv ? parseInt(cv.replace(/\s*(AM|PM)$/i, '').split(':')[1]) : 0;
                  const next = MINS[(MINS.indexOf(m) - 1 + MINS.length) % MINS.length];
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${parts[0] || '09'}:${String(next).padStart(2, '0')} ${ampm}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>
              {/* AM/PM */}
              <View style={styles.spinnerCol}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = getTimeValue(showTimePicker!);
                  const timePart = cv ? cv.replace(/\s*(AM|PM)$/i, '').trim() : '09:00';
                  const current = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${timePart} ${current === 'AM' ? 'PM' : 'AM'}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerBox}><Text style={styles.spinnerText}>{getTimeValue(showTimePicker!)?.includes('PM') ? 'PM' : 'AM'}</Text></View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = getTimeValue(showTimePicker!);
                  const timePart = cv ? cv.replace(/\s*(AM|PM)$/i, '').trim() : '09:00';
                  const current = cv?.includes('PM') ? 'PM' : 'AM';
                  setTimeValue(showTimePicker!, `${timePart} ${current === 'AM' ? 'PM' : 'AM'}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>
            </View>
            <TouchableOpacity style={styles.modalClose} onPress={() => setShowTimePicker(null)}>
              <Text style={styles.modalCloseText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <DateSpinnerModal
        visible={showEndDatePicker}
        title="Special Offer Valid Till"
        value={specialOfferEndDate}
        onChange={value => { setSpecialOfferEndDate(value); setSavedOfferEndIso(''); }}
        onClose={() => setShowEndDatePicker(false)}
      />
    </SafeAreaView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#F5F5F5' },
  dualTabs: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dualTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
  },
  dualTabActiveCustomer: {
    backgroundColor: '#E8F5E9',
  },
  dualTabActiveMerchant: {
    backgroundColor: '#FFF3E0',
  },
  dualTabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, marginTop: 32 },
  backButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 22, fontWeight: '700', marginLeft: 8 },
  editBtn: { color: '#FF8A00', fontWeight: '600', fontSize: 16 },
  profileCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 16, alignItems: 'center' },
  profileImageWrapper: { width: 96, height: 96, borderRadius: 48, overflow: 'hidden', borderWidth: 2, borderColor: '#FF8A00', marginBottom: 12 },
  profileImage: { width: '100%', height: '100%' },
  profilePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF3E0' },
  profileActions: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  profileButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF3E0', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  profileButtonText: { marginLeft: 6, color: '#FF8A00', fontWeight: '600', fontSize: 12 },
  updateButton: { backgroundColor: '#FF8A00', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  updateButtonDisabled: { backgroundColor: '#F4B183' },
  updateButtonText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardHighlight: { borderWidth: 2, borderColor: '#FF8A00' },
  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  shareWhatsApp: { backgroundColor: '#25D366' },
  shareImage: { backgroundColor: '#FF8A00' },
  shareMore: { backgroundColor: '#E8F5E9' },
  shareBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  offscreen: { position: 'absolute', left: -5000, top: 0, opacity: 0 },
  offerImagePreview: { width: '100%', aspectRatio: 16 / 9, borderRadius: 10, backgroundColor: '#F1F8E9', marginBottom: 8 },
  offerImageActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  offerImageBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#FFD8A8', backgroundColor: '#FFF7EE', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  offerImageBtnText: { color: '#FF8A00', fontWeight: '700', fontSize: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', marginBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F0F0F0', paddingBottom: 8 },
  fieldGroup: { marginBottom: 12 },
  fieldHint: { fontSize: 11, color: '#999', marginTop: -6, marginBottom: 12 },
  discountError: { color: '#B42318', fontSize: 12, marginBottom: 8 },
  discountInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  discountSuffix: { color: '#475569', fontSize: 14, fontWeight: '700' },
  discountSaveStatus: { color: '#16803C', fontSize: 12, marginTop: 4 },
  packsSection: { marginHorizontal: 16, marginTop: 8 },
  planRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  planPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF3E0',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  planPillTop: { backgroundColor: '#E8F5E9' },
  planPillText: { fontSize: 13, fontWeight: '800', color: '#B36B00' },
  planPillTextTop: { color: '#2E7D32' },
  planUpgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF8A00',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  planUpgradeText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  expiredValue: { color: '#C62828' },
  expiredBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FDECEC',
    borderWidth: 1,
    borderColor: '#F5C2C2',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  expiredBannerText: { flex: 1, fontSize: 12, color: '#B71C1C', lineHeight: 17, fontWeight: '600' },
  label: { fontSize: 12, color: '#777', marginBottom: 4 },
  value: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  input: { borderWidth: 1, borderColor: '#DDD', borderRadius: 8, padding: 10, fontSize: 15, color: '#1A1A1A' },
  disabledInput: { backgroundColor: '#F5F5F5', color: '#777' },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  selectBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#DDD', borderRadius: 8, padding: 12 },
  selectBtnText: { fontSize: 15, color: '#333' },
  chipList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF3E0', borderRadius: 16, paddingVertical: 4, paddingLeft: 10, paddingRight: 6, gap: 4 },
  chipText: { fontSize: 12, color: '#333', fontWeight: '500' },
  addProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  addProductInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: '#1A1A1A',
  },
  addProductBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#FF8A00',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addProductBtnDisabled: {
    backgroundColor: '#E0E0E0',
  },
  // Shop Images (Merchant)
  shopImagesScroll: {
    marginTop: 4,
    marginBottom: 12,
  },
  shopImagesScrollContent: {
    paddingRight: 12,
    paddingVertical: 8,
  },
  shopThumbWrap: {
    position: 'relative',
    marginRight: 12,
  },
  shopThumb: {
    width: 84,
    height: 84,
    borderRadius: 8,
    backgroundColor: '#EEE',
  },
  pendingThumb: {
    opacity: 0.85,
    borderWidth: 2,
    borderColor: '#FF8A00',
  },
  shopThumbRemove: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    zIndex: 10,
  },
  shopImageButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  shopImageButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#FFD9B3',
    gap: 6,
  },
  shopImageButtonText: {
    color: '#FF8A00',
    fontWeight: '600',
    fontSize: 13,
  },
  pendingHint: {
    marginTop: 10,
    fontSize: 12,
    color: '#FF8A00',
    fontWeight: '600',
  },
  uploadShopBtn: {
    backgroundColor: '#FF8A00',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  uploadShopBtnDisabled: {
    backgroundColor: '#F4B183',
  },
  uploadShopBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
  locationDisplay: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  locationText: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: '#FF8A00', backgroundColor: '#FFF8F0' },
  mapBtnText: { fontSize: 14, fontWeight: '600', color: '#FF8A00' },
  timeRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  timeFieldHalf: { flex: 1 },
  timeBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#DDD', borderRadius: 8, padding: 10, gap: 8 },
  timeBtnText: { fontSize: 14, color: '#333' },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#DDD', backgroundColor: '#FFF' },
  dayChipSelected: { backgroundColor: '#FF8A00', borderColor: '#FF8A00' },
  dayChipText: { fontSize: 13, fontWeight: '600', color: '#555' },
  dayChipTextSelected: { color: '#FFF' },
  saveBtn: { backgroundColor: '#FF8A00', padding: 14, borderRadius: 10, marginTop: 16, alignItems: 'center' },
  saveBtnFull: { marginBottom: 16 },
  saveBtnDisabled: { backgroundColor: '#F4B183' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  menuCard: { backgroundColor: '#fff', borderRadius: 12, padding: 4, marginTop: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12 },
  menuIconWrap: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#FFF3E0', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  menuTextWrap: { flex: 1 },
  menuTitle: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  menuSubtitle: { fontSize: 12, color: '#999', marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: '#F0F0F0', marginHorizontal: 12 },
  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 20, maxHeight: '80%' },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  modalItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 8, marginBottom: 4 },
  modalItemSelected: { backgroundColor: '#FFF3E0' },
  modalItemText: { fontSize: 15, color: '#333' },
  modalItemTextSelected: { color: '#FF8A00', fontWeight: '600' },
  modalClose: { backgroundColor: '#FF8A00', padding: 14, borderRadius: 10, marginTop: 12, alignItems: 'center' },
  modalCloseText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
  // Time Spinner
  spinnerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  spinnerCol: { alignItems: 'center', flex: 1 },
  spinnerArrow: { padding: 8 },
  spinnerBox: { borderWidth: 1, borderColor: '#DDD', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, minWidth: 56, alignItems: 'center', backgroundColor: '#FAFAFA', marginVertical: 4 },
  spinnerText: { fontSize: 22, fontWeight: '700', color: '#1A1A1A' },
  colonText: { fontSize: 24, fontWeight: '700', color: '#1A1A1A', marginHorizontal: 2 },
});
