import { CHECKOUT_LOGO } from '../utils/branding';
import { useINCoinsStore } from '../store/incoinsStore';
import { registrationReferralMessage } from '../utils/referralRegistration';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  ActivityIndicator,
  Image,
  Modal,
  Keyboard,
} from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerMerchant, extractImageUrls } from '../utils/api';
import { useAuthStore } from '../store/authStore';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import {
  getCategories,
  getProductsByCategory,
  INTOWN_API_BASE,
} from '../utils/api';
import { styles } from '../styles/register-merchant.styles';
import { MERCHANT_PLANS, MERCHANT_GST_RATE, MerchantPlanId, setMerchantPlan } from '../utils/merchantPlans';
import { loadRazorpayWebScript, openRazorpayWeb } from '../utils/razorpayWeb';
import { validateBreakTimes } from '../utils/businessTimings';
import { getMerchantDiscountSlabs, updateMerchantDiscountSlabs } from '../utils/commissionApi';
import { LEGAL_CONTENT } from '../utils/legalContent';
import { LegalDocumentModal } from '../components/LegalDocumentModal';





export default function RegisterMerchant() {
  const DUMMY_CATEGORIES = [
    { id: 1, name: 'Grocery' },
    { id: 2, name: 'Fruits & Vegetables' },
    { id: 3, name: 'Medical Store' },
    { id: 4, name: 'Bakery' },
  ];

  const router = useRouter();
  const params = useLocalSearchParams<{
    latitude?: string;
    longitude?: string;
    returnTo?: string;
  }>();
  const returnTo = params.returnTo ?? '/login';
  const { setUserType, user, token } = useAuthStore();
  const draftKey = 'register_merchant_draft';

  /* ================= ORIGINAL STATES (UNCHANGED) ================= */

  const [step, setStep] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const stepLabels = ['Contact Details', 'Shop Details', 'Location Details', 'Offer Management', 'Bank Details'];
  const nextStepLabels = ['Shop', 'Location', 'Offers', 'Bank', 'Payment'];
  const [contactName, setContactName] = useState('');
  const [businessName, setBusinessName] = useState('');

  const [businessCategory, setBusinessCategory] = useState('');
  const [description, setDescription] = useState('');
  const [yearsInBusiness, setYearsInBusiness] = useState('');
  const [branches, setBranches] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pincode, setPincode] = useState('');
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [address, setAddress] = useState('');
  const [introducedBy, setIntroducedBy] = useState('');
  const [images, setImages] = useState<string[]>([]);

  // New business timing & offer fields
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [breakStartAt, setBreakStartAt] = useState('');
  const [breakEndAt, setBreakEndAt] = useState('');
  const timingErrors = validateBreakTimes(openAt, closeAt, breakStartAt, breakEndAt);
  const [weekOff, setWeekOff] = useState('');
  const [discountSlabs, setDiscountSlabs] = useState(['2', '3', '5', '10']);
  const [editedDiscountSlabs, setEditedDiscountSlabs] = useState<number[]>([]);
  const [activeDiscountSlab, setActiveDiscountSlab] = useState<number | null>(null);
  const [showDiscountSlabDetails, setShowDiscountSlabDetails] = useState(false);
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [confirmBankAccountNumber, setConfirmBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [kycDocuments, setKycDocuments] = useState<Record<string, string>>({});
  const [isPickupEnabled, setPickupEnabled] = useState(false);
  const [isSlotBookingEnabled, setSlotBookingEnabled] = useState(false);
  const [isDeliveryEnabled, setDeliveryEnabled] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState<string | null>(null);
  const DAYS_OF_WEEK = ['None', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [successMerchantId, setSuccessMerchantId] = useState<string | number | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buildImageFormData = async (files: string[], inTownIdValue: string | number) => {
    const formData = new FormData();
    for (let index = 0; index < files.length; index += 1) {
      const img = files[index];
      const fileName = `merchant_${inTownIdValue}_${index + 1}.jpg`;
      if (Platform.OS === 'web') {
        const blobSource = img.startsWith('data:')
          ? img
          : img.startsWith('http') || img.startsWith('blob:')
            ? img
            : `data:image/jpeg;base64,${img}`;
        const response = await fetch(blobSource);
        const blob = await response.blob();
        formData.append('file', blob, fileName);
      } else {
        const uriValue = img.startsWith('data:')
          ? img
          : img.startsWith('file:') || img.startsWith('content:')
            ? img
            : `data:image/jpeg;base64,${img}`;
        formData.append(
          'file',
          {
            uri: uriValue,
            name: fileName,
            type: 'image/jpeg',
          } as any
        );
      }
    }
    return formData;
  };

  const uploadImagesToS3 = async (inTownIdValue: string | number, files: string[]) => {
    if (!files.length) return;
    const url = `${INTOWN_API_BASE}/s3/upload?userType=IN_MERCHANT&inTownId=${inTownIdValue}`;
    const formData = await buildImageFormData(files, inTownIdValue);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
      },
      body: formData,
    });
    const raw = await res.text();
    let parsed: any = raw;
    try {
      parsed = raw ? JSON.parse(raw) : raw;
    } catch {
      // keep raw string if not JSON
    }
    if (!res.ok) {
      throw new Error(
        typeof parsed === 'string' ? parsed : JSON.stringify(parsed)
      );
    }
    return parsed;
  };

  const fetchMerchantImages = async (merchantIdValue: string | number) => {
    const res = await fetch(`${INTOWN_API_BASE}/s3?merchantId=${merchantIdValue}`);
    if (!res.ok) {
      throw new Error(`Image fetch failed: ${res.status}`);
    }
    const data = await res.json();
    const images = extractImageUrls(data?.s3ImageUrl);
    if (!images.length) return;
    await AsyncStorage.setItem('merchant_profile_image', images[0]);
    await AsyncStorage.setItem('merchant_shop_images', JSON.stringify(images));
  };
  const addImages = (newImages: string[]) => {
    setImages((prev) => Array.from(new Set([...prev, ...newImages])));
  };

  const removeImage = (indexToRemove: number) => {
    setImages((prev) => prev.filter((_, index) => index !== indexToRemove));
  };

  const getImagePreviewSource = (value: string) => {
    if (!value) return null;
    // Return as-is for URIs
    return { uri: value };
  };

  const handlePickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Please allow photo library access');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.5,
        base64: false,
      });

      if (result.canceled) return;
      
      const newImages: string[] = [];
      if (result.assets && result.assets.length > 0) {
        result.assets.forEach((asset: any) => {
          if (asset.uri) {
            newImages.push(asset.uri);
          }
        });
      }
      
      console.log('Selected images:', newImages);
      if (newImages.length > 0) {
        addImages(newImages);
      }
    } catch (error) {
      console.error('Image pick error:', error);
      Alert.alert('Error', 'Unable to pick images');
    }
  };

  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Please allow camera access');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.5,
        allowsEditing: true,
        base64: false,
      });

      if (result.canceled) return;
      
      const imageUri = result.assets?.[0]?.uri;
      console.log('Camera image:', imageUri);
      if (imageUri) {
        addImages([imageUri]);
      }
    } catch (error) {
      console.error('Camera error:', error);
      Alert.alert('Error', 'Unable to open camera');
    }
  };
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<any>({});

  /* ================= JOINING FEE PAYMENT STATE ================= */
  const GST_RATE = 1 + MERCHANT_GST_RATE;
  const PLANS = MERCHANT_PLANS.filter(plan => plan.id !== 'FREE').map(plan => plan.id === 'START' ? { ...plan, basePrice: 0 } : plan);
  const [selectedPlanId, setSelectedPlanId] = useState<MerchantPlanId>('START');
  const selectedPlan = PLANS.find(p => p.id === selectedPlanId) || PLANS[0];
  const JOINING_FEE_AMOUNT = Math.round(selectedPlan.basePrice * GST_RATE * 100) / 100;
  const RAZORPAY_KEY_ID = 'rzp_live_RrNfvARmKIkZ7C';
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string>('');
  const [paymentDetails, setPaymentDetails] = useState<{
    razorpayPaymentId?: string;
    razorpayOrderId?: string;
    razorpaySignature?: string;
  } | null>(null);

  /* ================= BACKEND CATEGORY FLOW (NEW) ================= */

  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const VISIBLE_CATEGORY_COUNT = 9;
  const [showAllCategories, setShowAllCategories] = useState(false);

  const [productsByCategory, setProductsByCategory] = useState<
    Record<number, { id: number; name: string }[]>
  >({});

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);

  const [products, setProducts] = useState<{ id: number; name: string }[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [showProductModal, setShowProductModal] = useState(false);

  const [hasOtherProducts, setHasOtherProducts] = useState(false);
  const [customProductsCsv, setCustomProductsCsv] = useState('');
  const [customProducts, setCustomProducts] =
    useState<{ id: number; name: string }[]>([]);

  // Check if all mandatory fields are filled
  const introducedByValid =
    !introducedBy ||
    introducedBy.trim().length === 0 ||
    /^\d{10}$/.test(introducedBy.trim());
  const isFormValid =
    businessName.trim().length > 0 &&
    contactName.trim().length > 0 &&
    selectedCategoryId !== null &&
    description.trim().length > 0 &&
    yearsInBusiness.trim().length > 0 &&
    branches.trim().length > 0 &&
    pincode.trim().length > 0 &&
    location !== null && location.latitude !== undefined && location.longitude !== undefined &&
    introducedByValid &&
    (selectedPlanId === 'START' || paymentCompleted) &&
    !!bankAccountName.trim() && !!bankAccountNumber && bankAccountNumber === confirmBankAccountNumber &&
    /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(bankIfsc) &&
    agreedToTerms &&
    Object.keys(timingErrors).length === 0;

  // Fields required BEFORE the merchant can pay the joining fee.
  // Kept lightweight so the button becomes clickable as soon as the
  // core business identity is filled; deeper validation runs inside
  // handlePayJoiningFee before actually calling Razorpay.
  const canInitiatePayment =
    !paymentCompleted &&
    !isPaying &&
    agreedToTerms &&
    businessName.trim().length > 0 &&
    contactName.trim().length > 0 &&
    selectedCategoryId !== null;

  /* ================= AUTO-POPULATE PHONE NUMBER ================= */

  useEffect(() => {
    const loadPhoneNumber = async () => {
      try {
        // Try to get from authStore first
        if (user?.phone) {
          let phone = user.phone;
          // Clean phone number: remove +91 or 91 prefix, keep only 10 digits
          phone = phone.replace(/\D/g, '');
          if (phone.startsWith('91') && phone.length > 10) {
            phone = phone.substring(2);
          }
          if (phone.length === 10) {
            setPhoneNumber(phone);
            return;
          }
        }

        // Fallback: get from AsyncStorage
        const userData = await AsyncStorage.getItem('user_data');
        if (userData) {
          const parsed = JSON.parse(userData);
          if (parsed.phone) {
            let phone = parsed.phone;
            // Clean phone number: remove +91 or 91 prefix, keep only 10 digits
            phone = phone.replace(/\D/g, '');
            if (phone.startsWith('91') && phone.length > 10) {
              phone = phone.substring(2);
            }
            if (phone.length === 10) {
              setPhoneNumber(phone);
            }
          }
        }
      } catch (error) {
        console.error('Error loading phone number:', error);
      }
    };

    loadPhoneNumber();
  }, [user]);

  /* ================= FETCH CATEGORIES & AUTO-DETECT LOCATION ================= */

  useEffect(() => {
    fetchCategories();
    // Auto-detect current GPS location on form load
    autoDetectLocation();
  }, []);

  const autoDetectLocation = async () => {
    // Don't overwrite if location is already set (from draft or map picker)
    if (location?.latitude && location?.longitude) return;

    try {
      if (Platform.OS === 'web') {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setLocation({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              });
              console.log('[Register] Auto-detected web location:', position.coords.latitude, position.coords.longitude);
            },
            (err) => console.warn('[Register] Web GPS error:', err.message),
            { enableHighAccuracy: false, timeout: 10000 }
          );
        }
      } else {
        const { requestLocationPermission, getCurrentCoordinates } = require('../utils/location');
        const hasPermission = await requestLocationPermission();
        if (hasPermission) {
          const coords = await getCurrentCoordinates();
          if (coords?.latitude && coords?.longitude) {
            setLocation({ latitude: coords.latitude, longitude: coords.longitude });
            console.log('[Register] Auto-detected mobile location:', coords.latitude, coords.longitude);
          }
        }
      }
    } catch (e) {
      console.warn('[Register] Auto-detect location failed:', e);
    }
  };

  const fetchCategories = async () => {
    try {
      const data = await getCategories(true);


      let finalCategories: { id: number; name: string }[] = [];

      if (Array.isArray(data) && data.length > 0) {
        finalCategories = data;
      } else if (Array.isArray(data?.data) && data.data.length > 0) {
        finalCategories = data.data;
      } else {
        finalCategories = DUMMY_CATEGORIES;
      }

      setCategories(finalCategories);

    } catch (err) {
      console.warn('Category API failed, using dummy categories');

      setCategories(DUMMY_CATEGORIES);

    }
  };



  /* ================= CATEGORY TOGGLE (BACKEND) ================= */

  const selectCategory = async (cat: { id: number; name: string }) => {
    // If same category clicked again, do nothing
    if (selectedCategoryId === cat.id) return;

    // Set selected category
    setSelectedCategoryId(cat.id);
    setBusinessCategory(cat.name);

    // Clear previously selected products
    setSelectedProductIds([]);
    setProducts([]);
    resetOtherProducts();


    try {
      const prodData = await getProductsByCategory(cat.id);

      setProducts(Array.isArray(prodData) ? prodData : []);

      // ✅ OPEN POPUP ONLY AFTER PRODUCTS ARE READY
      setShowProductModal(true);

    } catch (error) {
      console.error('Failed to fetch products by category', error);
      setProducts([]);

      // ✅ STILL OPEN POPUP FOR CSV ENTRY
      setShowProductModal(true);
    }
  };



  const toggleProduct = (productId: number) => {
    setSelectedProductIds(prev =>
      prev.includes(productId)
        ? prev.filter(id => id !== productId)
        : [...prev, productId]
    );
  };

  /* ================= CSV → PRODUCTS (UNCHANGED) ================= */

  /* ================= CSV → PRODUCTS (AUTO SELECT) ================= */

  useEffect(() => {
    if (!hasOtherProducts || !customProductsCsv.trim()) {
      setCustomProducts([]);
      return;
    }

    const csvProducts = customProductsCsv
      .split(',')
      .map(p => p.trim())
      .filter(Boolean)
      .map((name, index) => ({
        id: 9000 + index, // temporary frontend ID
        name,
      }));

    setCustomProducts(csvProducts);

    // ✅ AUTO-SELECT CSV PRODUCTS
    setSelectedProductIds(prev => {
      const csvIds = csvProducts.map(p => p.id);
      return Array.from(new Set([...prev, ...csvIds]));
    });

  }, [customProductsCsv, hasOtherProducts]);

  /* ================= RESET CSV PRODUCTS STATE ================= */

  const resetOtherProducts = () => {
    setHasOtherProducts(false);
    setCustomProductsCsv('');
    setCustomProducts([]);
  };



  useEffect(() => {
    if (params.latitude && params.longitude) {
      const lat = Number(params.latitude);
      const lng = Number(params.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setLocation({ latitude: lat, longitude: lng });
      }
    }
  }, [params.latitude, params.longitude]);

  const saveDraft = async () => {
    try {
      const draft = {
        contactName,
        businessName,
        businessCategory,
        description,
        yearsInBusiness,
        branches,
        email,
        phoneNumber,
        pincode,
        address,
        introducedBy,
        location,
        images,
        agreedToTerms,
        selectedCategoryId,
        selectedProductIds,
        hasOtherProducts,
        customProductsCsv,
        openAt,
        closeAt,
        breakStartAt,
        breakEndAt,
        weekOff,
        discountSlabs,
        editedDiscountSlabs,
        isPickupEnabled,
        isSlotBookingEnabled,
        isDeliveryEnabled,
      };
      await AsyncStorage.setItem(draftKey, JSON.stringify(draft));
    } catch (error) {
      console.error('Failed to save merchant draft', error);
    }
  };

  const restoreDraft = async () => {
    try {
      const stored = await AsyncStorage.getItem(draftKey);
      if (!stored) return;
      const draft = JSON.parse(stored);
      if (!draft) return;
      setContactName(draft.contactName ?? '');
      setBusinessName(draft.businessName ?? '');
      setBusinessCategory(draft.businessCategory ?? '');
      setDescription(draft.description ?? '');
      setYearsInBusiness(draft.yearsInBusiness ?? '');
      setBranches(draft.branches ?? '');
      setEmail(draft.email ?? '');
      if (draft.phoneNumber) setPhoneNumber(draft.phoneNumber);
      setPincode(draft.pincode ?? '');
      setAddress(draft.address ?? '');
      setIntroducedBy(draft.introducedBy ?? '');
      if (
        draft.location &&
        Number.isFinite(draft.location.latitude) &&
        Number.isFinite(draft.location.longitude)
      ) {
        setLocation({
          latitude: draft.location.latitude,
          longitude: draft.location.longitude,
        });
      }
      setImages(Array.isArray(draft.images) ? draft.images : []);
      setAgreedToTerms(Boolean(draft.agreedToTerms));
      setSelectedCategoryId(
        typeof draft.selectedCategoryId === 'number' ? draft.selectedCategoryId : null
      );
      setSelectedProductIds(
        Array.isArray(draft.selectedProductIds) ? draft.selectedProductIds : []
      );
      setHasOtherProducts(Boolean(draft.hasOtherProducts));
      setCustomProductsCsv(draft.customProductsCsv ?? '');
      setOpenAt(draft.openAt ?? '');
      setCloseAt(draft.closeAt ?? '');
      setBreakStartAt(draft.breakStartAt ?? '');
      setBreakEndAt(draft.breakEndAt ?? '');
      setWeekOff(draft.weekOff ?? '');
      setDiscountSlabs(Array.isArray(draft.discountSlabs) && draft.discountSlabs.length === 4
        ? draft.discountSlabs.map((value: unknown) => String(value))
        : ['2', '3', '5', '10']);
      setEditedDiscountSlabs(Array.isArray(draft.editedDiscountSlabs)
        ? draft.editedDiscountSlabs.filter((index: unknown) => Number.isInteger(index) && Number(index) >= 0 && Number(index) < 4)
        : []);
      setPickupEnabled(draft.isPickupEnabled === true);
      setSlotBookingEnabled(draft.isSlotBookingEnabled === true);
      setDeliveryEnabled(draft.isDeliveryEnabled === true);
      if (draft.isPickupEnabled === true || draft.isSlotBookingEnabled === true) setSelectedPlanId('LAUNCH');
    } catch (error) {
      console.error('Failed to restore merchant draft', error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const loadPickedLocation = async () => {
        try {
          await restoreDraft();
          const stored = await AsyncStorage.getItem(
            'location_picker_register_merchant'
          );
          if (!stored) return;
          const parsed = JSON.parse(stored);
          if (
            parsed &&
            Number.isFinite(parsed.latitude) &&
            Number.isFinite(parsed.longitude)
          ) {
            setLocation({
              latitude: parsed.latitude,
              longitude: parsed.longitude,
            });
          }
          await AsyncStorage.removeItem('location_picker_register_merchant');
        } catch (error) {
          console.error('Failed to load picked location', error);
        }
      };

      loadPickedLocation();
    }, [])
  );

  const handleSelectLocation = async () => {
    await saveDraft();
    router.push({ pathname: '/location-picker', params: { returnTo: '/register-merchant' } });
  };

  /* ================= LOCATION PICKER ================= */

  const pickLocation = async () => {
    try {
      // 🌐 WEB HANDLING (IMPORTANT)
      if (Platform.OS === 'web') {
        if (!navigator.geolocation) {
          Alert.alert('Error', 'Geolocation not supported in this browser');
          return;
        }

        navigator.geolocation.getCurrentPosition(
          position => {
            setLocation({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            });

            Alert.alert('Location Set', 'Location captured successfully');
          },
          error => {
            console.error('Web location error:', error);
            Alert.alert('Location Error', 'Please allow location and try again');
          },
          { enableHighAccuracy: true }
        );

        return;
      }

      // 📱 MOBILE HANDLING
      let { status } = await Location.getForegroundPermissionsAsync();

      if (status !== 'granted') {
        const permission =
          await Location.requestForegroundPermissionsAsync();
        status = permission.status;
      }

      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please allow location permission to continue'
        );
        return;
      }

      // Small delay for first-time permission
      await new Promise(resolve => setTimeout(resolve, 800));

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });

      Alert.alert('Location Set', 'Location captured successfully');
    } catch (error) {
      console.error('Location error:', error);
      Alert.alert('Location Error', 'Unable to get location');
    }
  };



  /* ================= VALIDATION (UNCHANGED) ================= */

  const validateForm = (currentStep?: number) => {
    const newErrors: any = { ...timingErrors };
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // BUSINESS
    if (!contactName.trim()) newErrors.contactName = 'Required';
    if (!businessName.trim()) newErrors.businessName = 'Required';
    if (!description.trim()) newErrors.description = 'Required';
    if (selectedCategoryId === null) newErrors.businessCategory = 'Select a category';
    if (!businessCategory) newErrors.businessCategory = 'Required';
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      newErrors.location = 'Required';
    }
    // YEARS IN BUSINESS
    if (!yearsInBusiness) {
      newErrors.yearsInBusiness = 'Required';
    } else if (isNaN(Number(yearsInBusiness))) {
      newErrors.yearsInBusiness = 'Must be a number';
    }

    // BRANCHES
    if (!branches) {
      newErrors.branches = 'Required';
    } else if (isNaN(Number(branches))) {
      newErrors.branches = 'Must be a number';
    }



    // EMAIL (optional)
    if (email && !emailRegex.test(email)) {
      newErrors.email = 'Enter a valid email address';
    }


    // PHONE (India – 10 digits)
    if (!phoneNumber) {
      newErrors.phoneNumber = 'Phone number is required';
    } else if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      newErrors.phoneNumber = 'Enter valid 10-digit mobile number';
    }

    // PINCODE (India – 6 digits)
    if (!pincode) {
      newErrors.pincode = 'Pincode is required';
    } else if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      newErrors.pincode = 'Enter valid 6-digit pincode';
    }

    // LOCATION (required only on mobile, NOT web)
    if (Platform.OS !== 'web' && !location) {
      newErrors.location = 'Location required';
    }



    // INTRODUCED BY (optional, but if entered must be a 10-digit phone)
    if (introducedBy && introducedBy.trim().length > 0) {
      if (!/^\d{10}$/.test(introducedBy.trim())) {
        newErrors.introducedBy = 'Introduced By must be a valid 10-digit mobile number';
      }
    }

    // TERMS
    if (!agreedToTerms) newErrors.terms = 'Accept terms';

    const slabValues = discountSlabs.map(value => Number(value));
    if (discountSlabs.some(value => !/^\d+(\.\d{1,2})?$/.test(value)) || slabValues.some(value => !Number.isFinite(value) || value < 1 || value > 50)) {
      newErrors.discountSlabs = 'Enter each discount from 1.00% to 50.00%, with up to two decimal places.';
    } else if (slabValues.some((value, index) => index > 0 && value < slabValues[index - 1])) {
      newErrors.discountSlabs = 'Discounts must stay the same or increase with each bill range.';
    }

    if (!bankAccountName.trim()) newErrors.bankAccountName = 'Required';
    if (!bankAccountNumber) newErrors.bankAccountNumber = 'Required';
    if (!(/^\d+$/.test(bankAccountNumber) && bankAccountNumber === confirmBankAccountNumber)) {
      newErrors.confirmBankAccountNumber = 'Account numbers must match';
    }
    if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(bankIfsc)) newErrors.bankIfsc = 'Enter 4 letters, 0, then 6 letters or digits';

    const stepFields = [
      ['contactName', 'email', 'phoneNumber', 'introducedBy'],
      ['businessName', 'businessCategory', 'description', 'pincode', 'yearsInBusiness', 'branches'],
      ['location', ...Object.keys(timingErrors)],
      ['discountSlabs'],
      ['bankAccountName', 'bankAccountNumber', 'confirmBankAccountNumber', 'bankIfsc', 'terms'],
    ];
    const relevantErrors = currentStep === undefined ? newErrors : Object.fromEntries(
      Object.entries(newErrors).filter(([field]) => (stepFields[currentStep] || []).includes(field))
    );
    setErrors(relevantErrors);
    if (currentStep === undefined && Object.keys(relevantErrors).length > 0) {
      const firstInvalidStep = stepFields.findIndex(fields => fields.some(field => field in relevantErrors));
      if (firstInvalidStep >= 0) {
        setStep(firstInvalidStep);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }
    }
    return Object.keys(relevantErrors).length === 0;
  };


  /* ================= JOINING FEE PAYMENT HANDLER ================= */

  const handlePayJoiningFee = async () => {
    if (paymentPending.current || registrationPending.current || paymentCompleted) return;
    setPaymentError('');
    if (!agreedToTerms) {
      setPaymentError('Please accept the Terms & Conditions before selecting a pack and paying.');
      return;
    }
    if (selectedPlanId === 'START') { await handleRegister(); return; }
    if (Object.keys(timingErrors).length > 0) {
      setPaymentError(Object.values(timingErrors).join('\n'));
      return;
    }

    // Validate required fields before opening Razorpay
    const missing: string[] = [];
    if (!businessName.trim()) missing.push('Business Name');
    if (!contactName.trim()) missing.push('Contact Name');
    if (selectedCategoryId === null) missing.push('Business Category');
    if (!description.trim()) missing.push('Description');
    if (!yearsInBusiness.trim()) missing.push('Years in Business');
    if (!branches.trim()) missing.push('Branches');
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) missing.push('Valid 10-digit Phone Number');
    if (!/^[1-9][0-9]{5}$/.test(pincode)) missing.push('Valid 6-digit Pincode');
    if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      missing.push('Shop Location');
    }
    if (!introducedByValid) missing.push('Valid Introduced By phone (or leave empty)');

    if (missing.length > 0) {
      // Use inline banner (Alert.alert is often invisible on mobile web / in-app browsers)
      const msg = 'Please fill: ' + missing.join(', ');
      setPaymentError(msg);
      console.warn('[Register] Cannot pay joining fee — missing fields:', missing);
      // Best-effort: also try the native alert as a secondary channel
      try { Alert.alert('Fill Required Fields', 'Please fill the following before paying the joining fee:\n\n• ' + missing.join('\n• ')); } catch {}
      return;
    }

    if (!validateForm()) {
      setPaymentError('Please correct the highlighted fields before paying.');
      return;
    }
    paymentPending.current = true;
    setIsPaying(true);
    let paymentVerified = false;
    try {
      // Step 1: Create Order
      // Associate the selected merchant tier with the order before checkout.
      const createOrderRes = await fetch(`${INTOWN_API_BASE}/payment/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          mobileNumber: phoneNumber,
          amount: JOINING_FEE_AMOUNT,
          description: `Merchant ${selectedPlanId} Plan Registration`,
          merchantPlan: selectedPlanId,
          notes: {
            type: 'MERCHANT_JOINING',
            phoneNumber: String(phoneNumber),
            contactName: String(contactName || ''),
            businessName: String(businessName || ''),
            businessCategory: String(businessCategory || ''),
          },
        }),
      });

      if (!createOrderRes.ok) {
        const errData = await createOrderRes.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || `Order creation failed (${createOrderRes.status})`);
      }

      const orderData = await createOrderRes.json();

      // Backend returns `amount` in rupees (e.g. 499.00); Razorpay Checkout expects paise.
      const amountRupees = Number(orderData.amount ?? JOINING_FEE_AMOUNT);
      const amountPaise = Math.round(amountRupees * 100);

      const razorpayOptions: any = {
        description: 'INtown Merchant Joining Fee',
        image: CHECKOUT_LOGO,
        currency: orderData.currency || 'INR',
        key: orderData.keyId || RAZORPAY_KEY_ID,
        amount: String(amountPaise),
        name: 'INtown',
        order_id: orderData.razorpayOrderId,
        prefill: {
          contact: phoneNumber,
          name: contactName,
          email: email || '',
        },
        theme: { color: '#FF8A00' },
      };

      // Step 2: Open Razorpay (native or web)
      let paymentResponse: any;
      if (Platform.OS === 'web') {
        const ok = await loadRazorpayWebScript();
        if (!ok) throw new Error('Unable to load Razorpay. Please check your internet connection.');
        paymentResponse = await openRazorpayWeb(razorpayOptions);
      } else {
        let RazorpayCheckout: any;
        try {
          RazorpayCheckout = require('react-native-razorpay').default;
        } catch (e) {
          throw new Error('Payment module not available. Please update the app.');
        }
        paymentResponse = await RazorpayCheckout.open(razorpayOptions);
      }

      // Step 3: Verify Payment
      const verifyRes = await fetch(`${INTOWN_API_BASE}/payment/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          razorpayPaymentId: paymentResponse.razorpay_payment_id,
          razorpayOrderId: paymentResponse.razorpay_order_id,
          razorpaySignature: paymentResponse.razorpay_signature,
          amount: amountPaise,
          mobileNumber: phoneNumber,
        }),
      });

      const verifyData = await verifyRes.json().catch(() => ({}));

      if (!verifyRes.ok || verifyData?.status === 'FAILED') {
        throw new Error(verifyData?.message || 'Payment verification failed');
      }

      const verifiedPayment = {
        razorpayPaymentId: paymentResponse.razorpay_payment_id,
        razorpayOrderId: paymentResponse.razorpay_order_id,
        razorpaySignature: paymentResponse.razorpay_signature,
      };
      paymentVerified = true;
      setPaymentDetails(verifiedPayment);
      setPaymentCompleted(true);
      setPaymentError('');
      await handleRegister(verifiedPayment);
    } catch (err: any) {
      if (paymentVerified) {
        setPaymentError('Payment received, but registration could not finish. Retry registration below without paying again.');
        return;
      }
      console.error('Joining fee payment error:', err);
      setPaymentCompleted(false);
      setPaymentDetails(null);
      const cancelled = err?.code === 'PAYMENT_CANCELLED' || String(err?.description || '').toLowerCase().includes('cancel');
      const msg = cancelled
        ? 'Payment was cancelled. Please retry to continue registration.'
        : (err?.message || err?.description || 'Payment failed. Please retry to continue registration.');
      setPaymentError(msg);
      Alert.alert(cancelled ? 'Payment Cancelled' : 'Payment Failed', msg);
    } finally {
      paymentPending.current = false;
      setIsPaying(false);
    }
  };

  /* ================= SUBMIT (UNCHANGED) ================= */

  const registrationPending = useRef(false);
  const paymentPending = useRef(false);
  const handleRegister = async (verifiedPayment?: NonNullable<typeof paymentDetails>) => {
    if (registrationPending.current) return;
    if (!validateForm()) {
      setPaymentError(verifiedPayment || paymentCompleted
        ? 'Payment received. Correct the highlighted fields, then retry registration without paying again.'
        : 'Please correct the highlighted fields before completing registration.');
      return;
    }
    const registrationPayment = verifiedPayment ?? (paymentCompleted ? paymentDetails : null);
    if (selectedPlanId !== 'START' && !registrationPayment?.razorpayPaymentId) {
      Alert.alert('Payment Required', `Please pay the ${selectedPlan.name} pack fee before completing registration.`);
      return;
    }

    registrationPending.current = true;
    setPaymentError('');
    setIsLoading(true);
    // ✅ MERGE EXISTING PRODUCTS + CSV PRODUCTS
    const allProducts = [...products, ...customProducts];

    const productNames = allProducts
      .filter(p => selectedProductIds.includes(p.id))
      .map(p => p.name);



    const payload = {
      businessName,
      contactName,
      businessCategory,
      description,
      fromYears: yearsInBusiness,
      branchesOfBusiness: branches,
      email,
      phoneNumber,
      pincode: Number(pincode),
      userType: 'IN_MERCHANT',
      platform:'IOS',
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      address,
      introducedBy,
      images,
      agreedToTerms,
      categoryList: selectedCategoryId ? [selectedCategoryId] : [],
      productIds: selectedProductIds.map(id => id.toString()),
      productNames,
      openAt,
      closeAt,
      breakStartAt,
      breakEndAt,
      weekOff,
      ...(editedDiscountSlabs.length > 0 ? {
        slabs: editedDiscountSlabs.map(index => ({
          slabCode: `SLAB_${index + 1}`,
          discountPercent: Number(discountSlabs[index]),
        })),
      } : {}),
      isPickupEnabled,
      isSlotBookingEnabled,
      isDeliveryEnabled,
      subscriptionPlan: selectedPlanId,
      joiningFee: JOINING_FEE_AMOUNT,
      bankAccountName, bankAccountNumber, bankIfsc,
      bankDetails: { accountHolderName: bankAccountName, accountNumber: bankAccountNumber, ifscCode: bankIfsc },
      kycDocuments,
      joiningFeePaid: selectedPlanId !== 'START',
      razorpayPaymentId: registrationPayment?.razorpayPaymentId ?? null,
      razorpayOrderId: registrationPayment?.razorpayOrderId ?? null,
      razorpaySignature: registrationPayment?.razorpaySignature ?? null,
    };

    try {
      const response = await registerMerchant(payload);

      const merchantId =
        response?.merchantId ??
        response?.id ??
        response?.data?.merchantId ??
        response?.data?.id ??
        null;
      const inTownId =
        response?.id ??
        response?.data?.id ??
        response?.inTownId ??
        response?.data?.inTownId ??
        response?.intownId ??
        response?.data?.intownId ??
        null;
      let discountSaveWarning = false;
      if (merchantId) {
        if (!token) {
          discountSaveWarning = true;
        } else {
          try {
            await getMerchantDiscountSlabs(merchantId, token);
            if (editedDiscountSlabs.length > 0) {
              await updateMerchantDiscountSlabs(
                merchantId,
                editedDiscountSlabs.map(index => ({
                  slabCode: `SLAB_${index + 1}` as 'SLAB_1' | 'SLAB_2' | 'SLAB_3' | 'SLAB_4',
                  discountPercent: Number(discountSlabs[index]),
                })),
                token,
              );
            }
          } catch (error) {
            console.error('Could not save merchant discount slabs', error);
            discountSaveWarning = true;
          }
        }
      } else {
        discountSaveWarning = true;
      }
      if (merchantId) {
        await AsyncStorage.setItem('merchant_id', String(merchantId));
      }
      // Remember the pack bought at registration (shown on Privilege page / My Account)
      await setMerchantPlan(merchantId, selectedPlanId);
      if (contactName) {
        await AsyncStorage.setItem('merchant_contact_name', contactName);
      }
      if (businessName) {
        await AsyncStorage.setItem('merchant_shop_name', businessName);
      }
      if (description) {
        await AsyncStorage.setItem('merchant_description', description);
      }
      await AsyncStorage.removeItem(draftKey);
      if (location?.latitude != null && location?.longitude != null) {
        await AsyncStorage.setItem('merchant_location_lat', String(location.latitude));
        await AsyncStorage.setItem('merchant_location_lng', String(location.longitude));
      }
      if (inTownId) {
        try {
          await uploadImagesToS3(inTownId, images);
          await fetchMerchantImages(inTownId);
        } catch (error) {
          console.error('S3 upload failed:', error);
        }
      }

      const popupMessage = `Your merchant account has been created successfully!\nMerchant ID: ${merchantId ?? 'N/A'
        }${discountSaveWarning ? '\n\nDiscount slabs could not be saved. Please save them from Account after signing in.' : ''}`;
      const referralMessage = registrationReferralMessage(response);
      setSuccessMessage(referralMessage ? `${popupMessage}\n\n${referralMessage}` : popupMessage);
      useINCoinsStore.getState().clear();
      void useINCoinsStore.getState().refresh();
      setSuccessMerchantId(merchantId ?? null);
      setShowSuccessPopup(true);
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
      successTimerRef.current = setTimeout(() => {
        handleSuccessClose(merchantId);
      }, 5000);
    } catch (error: any) {


      // Show error message with details
      const errorMessage = error.message || 'Registration failed. Please try again.';
      setPaymentError(`Payment received, but registration could not finish. ${errorMessage} Retry registration below without paying again.`);
      Alert.alert(
        'Registration Failed',
        errorMessage,
        [{ text: 'OK' }]
      );
    } finally {
      registrationPending.current = false;
      setIsLoading(false);
    }

  };

  const handleSuccessClose = async (merchantIdValue?: string | number | null) => {
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    setShowSuccessPopup(false);
    const nextUserType = user?.userType === 'member' || user?.userType === 'dual'
      ? 'dual'
      : 'merchant';
    await setUserType(nextUserType);
    await AsyncStorage.setItem('user_role', nextUserType);
    await AsyncStorage.setItem('user_type', nextUserType === 'dual' ? 'dual' : 'IN_MERCHANT');
    const resolvedId = merchantIdValue ?? successMerchantId;
    router.replace({
      pathname: nextUserType === 'dual' ? '/dual-dashboard' : '/merchant-dashboard',
      params: resolvedId ? { merchantId: String(resolvedId) } : {},
    });
  };

  useEffect(() => {
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const filteredCategories = categories.filter(cat =>
    cat.name.toLowerCase().includes(businessCategory.toLowerCase())
  );

  const displayedCategories = showAllCategories
    ? filteredCategories
    : filteredCategories.slice(0, VISIBLE_CATEGORY_COUNT);



  /* ================= UI (UNCHANGED) ================= */

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(returnTo as any);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => step > 0 ? setStep(step - 1) : handleBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1A1A1A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Merchant Registration</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView ref={scrollRef} style={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {step < 5 && <View style={styles.progressContainer} accessibilityRole="progressbar" accessibilityLabel={`${stepLabels[step]}, step ${step + 1} of 5`} accessibilityValue={{ min: 0, max: 5, now: step + 1 }}>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${((step + 1) / stepLabels.length) * 100}%` }]} /></View>
            <View style={styles.progressLabels}><Text style={styles.progressCurrent}>{stepLabels[step]}</Text><View style={styles.progressNext}><Text style={styles.progressNextText}>Next: {nextStepLabels[step]}</Text><Ionicons name="arrow-forward" size={15} color="#FF720D" /></View></View>
          </View>}

          {step < 5 && !!paymentError && <Text style={styles.errorText} accessibilityLiveRegion="polite">{paymentError}</Text>}

          {step === 0 && (
          <View style={styles.stepCard}>
          {/* CONTACT DETAILS */}
          <View style={styles.sectionHeader}>
            <Ionicons name="person-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Contact Details</Text>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Contact Name *</Text>
            <TextInput
              style={[styles.input, errors.contactName && styles.inputError]}
              value={contactName}
              onChangeText={setContactName}
            />
            {errors.contactName && <Text style={styles.errorText}>{errors.contactName}</Text>}
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={[styles.input, errors.email && styles.inputError]}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Phone Number *</Text>
            <TextInput
              style={[styles.input, styles.disabledInput]}
              value={phoneNumber}
              editable={false}
            />
            <Text style={styles.helperText}>Verified login number — read-only</Text>
            {errors.phoneNumber && <Text style={styles.errorText}>{errors.phoneNumber}</Text>}
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Address</Text>
            <TextInput
              style={styles.textArea}
              value={address}
              onChangeText={setAddress}
              multiline
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Referred By</Text>
            <TextInput
              style={[styles.input, errors.introducedBy && styles.inputError]}
              value={introducedBy}
              onChangeText={(text) => setIntroducedBy(text.replace(/[^0-9]/g, '').slice(0, 10))}
              placeholder="Optional 10-digit phone number"
              keyboardType="number-pad"
              maxLength={10}
              testID="register-merchant-introduced-by-input"
            />
            {errors.introducedBy && <Text style={styles.errorText}>{errors.introducedBy}</Text>}
          </View>

          </View>
          )}
          {step === 1 && (
          <View style={styles.stepCard}>
          {/* SHOP DETAILS */}
          <View style={styles.sectionHeader}>
            <Ionicons name="storefront-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Shop Details</Text>
          </View>

          {/* SHOP NAME */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Business Name *</Text>
            <TextInput
              style={styles.input}
              value={businessName}
              onChangeText={setBusinessName}
            />
          </View>


          {/* CONTACT NAME */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Contact Name *</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} />
          </View>

          {/* BUSINESS CATEGORY */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Business Category *</Text>
            <TextInput
              style={styles.input}
              value={businessCategory}
              onChangeText={(text) => { setBusinessCategory(text); setSelectedCategoryId(null); setSelectedProductIds([]); }}
              placeholder="Search categories..."
            />
          </View>

          <View style={styles.categoryGrid}>
            {displayedCategories.map(cat => {
              const isSelected = selectedCategoryId === cat.id;


              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.categoryCard,
                    isSelected && styles.categoryCardSelected,

                  ]}
                  onPress={() => selectCategory(cat)}

                >
                  <Text
                    style={[
                      styles.categoryText,
                      isSelected && styles.categoryTextSelected,
                    ]}
                  >
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}

          </View>
          {filteredCategories.length > VISIBLE_CATEGORY_COUNT && (
            <TouchableOpacity
              onPress={() => setShowAllCategories(prev => !prev)}
              style={{ alignSelf: 'center', marginTop: 8 }}
            >
              <Text style={{ color: '#2196F3', fontWeight: '600' }}>
                {showAllCategories ? 'Show Less' : 'Show More'}
              </Text>
            </TouchableOpacity>
          )}

          {/* SELECT / EDIT PRODUCTS BUTTON */}
          {selectedCategoryId && products.length > 0 && (
            <TouchableOpacity
              style={styles.selectProductsBtn}
              onPress={() => setShowProductModal(true)}
            >
              <Ionicons name="pricetags-outline" size={18} color="#FF8A00" />
              <Text style={styles.selectProductsBtnText}>
                {selectedProductIds.length > 0 ? 'Edit Products' : 'Select Products'}
              </Text>
              {selectedProductIds.length > 0 && (
                <View style={styles.productCountBadge}>
                  <Text style={styles.productCountText}>{selectedProductIds.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {/* SELECTED PRODUCTS LIST */}
          {selectedProductIds.length > 0 && (
            <View style={styles.selectedProductsContainer}>
              <Text style={styles.selectedProductsTitle}>Selected Products</Text>
              <View style={styles.selectedProductsList}>
                {selectedProductIds.map(pid => {
                  const product = products.find(p => p.id === pid) || customProducts.find(p => p.id === pid);
                  if (!product) return null;
                  return (
                    <View key={pid} style={styles.selectedProductChip}>
                      <Text style={styles.selectedProductChipText}>{product.name}</Text>
                      <TouchableOpacity
                        onPress={() => setSelectedProductIds(prev => prev.filter(id => id !== pid))}
                        style={styles.removeProductBtn}
                      >
                        <Ionicons name="close-circle" size={18} color="#FF8A00" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* DESCRIPTION */}
          <View style={styles.formGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Description *</Text>
              <Text
                style={[
                  styles.charCounter,
                  description.length >= 250 && styles.charCounterMax,
                ]}
                testID="description-char-counter"
              >
                {description.length}/250
              </Text>
            </View>
            <TextInput
              style={styles.textArea}
              value={description}
              onChangeText={(t) => setDescription(t.slice(0, 250))}
              maxLength={250}
              multiline
              placeholder="Tell customers about your shop (max 250 characters)"
              placeholderTextColor="#B0B0B0"
              testID="description-input"
            />
            <Text style={styles.helperText}>Max 250 characters.</Text>
          </View>

          {/* YEARS IN BUSINESS */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Years in Business *</Text>
            <TextInput
              style={[styles.input, errors.yearsInBusiness && styles.inputError]}
              value={yearsInBusiness}
              onChangeText={(text) => setYearsInBusiness(text.replace(/[^0-9]/g, '').slice(0, 3))}
              keyboardType="numeric"
            />
            {errors.yearsInBusiness && <Text style={styles.errorText}>{errors.yearsInBusiness}</Text>}
          </View>

          {/* BRANCHES */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Branches *</Text>
            <TextInput
              style={[styles.input, errors.branches && styles.inputError]}
              value={branches}
              onChangeText={(text) => setBranches(text.replace(/[^0-9]/g, '').slice(0, 4))}
              keyboardType="numeric"
            />
            {errors.branches && <Text style={styles.errorText}>{errors.branches}</Text>}
          </View>

          {/* EMAIL */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
            />
          </View>


          {/* PHONE NUMBER */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Phone Number *</Text>

            <TextInput
              style={[styles.input, styles.disabledInput]}
              value={phoneNumber}
              onChangeText={t =>
                setPhoneNumber(t.replace(/[^0-9]/g, '').slice(0, 10))
              }
              keyboardType="number-pad"
              maxLength={10}
              placeholder="Enter 10-digit mobile number"
              editable={false}
            />

            {/* HELPER TEXT */}
            <Text style={styles.helperText}>
              This is your logged-in phone number
            </Text>

            {/* ERROR TEXT */}
            {errors.phoneNumber && (
              <Text style={styles.errorText}>{errors.phoneNumber}</Text>
            )}
          </View>


          {/* PINCODE */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Pincode *</Text>

            <TextInput
              style={styles.input}
              value={pincode}
              onChangeText={t =>
                setPincode(t.replace(/[^0-9]/g, '').slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Enter 6-digit pincode"
            />

            {/* HELPER TEXT */}
            <Text style={styles.helperText}>
              Must be a valid 6-digit Indian pincode
            </Text>

            {/* ERROR TEXT */}
            {errors.pincode && (
              <Text style={styles.errorText}>{errors.pincode}</Text>
            )}
          </View>

          </View>
          )}
          {step === 2 && (
          <View style={styles.stepCard}>
          {/* SHOP LOCATION */}
          <View style={styles.sectionHeader}>
            <Ionicons name="location-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Shop Location</Text>
          </View>

          {/* LOCATION */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Shop Location *</Text>

            {/* Auto-detected location display */}
            {location ? (
              <View style={styles.locationDisplay}>
                <View style={styles.locationCoords}>
                  <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                  <Text style={styles.locationCoordsText}>
                    {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.changeLocationBtn}
                  onPress={handleSelectLocation}
                >
                  <Ionicons name="map-outline" size={16} color="#FF8A00" />
                  <Text style={styles.changeLocationText}>Change on Map</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.locationButton, errors.location && styles.inputError]}
                onPress={handleSelectLocation}
              >
                <Ionicons name="location" size={20} color="#FF8A00" />
                <Text style={styles.locationButtonText}>
                  Detecting current location...
                </Text>
              </TouchableOpacity>
            )}
          </View>


          {errors.location && <Text style={styles.errorText}>{errors.location}</Text>}

          {/* SHOP IMAGES */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Shop Images</Text>
            <View style={styles.imageActions}>
              <TouchableOpacity
                style={styles.imageButton}
                onPress={handleTakePhoto}
              >
                <Ionicons name="camera" size={18} color="#FF8A00" />
                <Text style={styles.imageButtonText}>Take Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.imageButton}
                onPress={handlePickFromGallery}
              >
                <Ionicons name="images" size={18} color="#FF8A00" />
                <Text style={styles.imageButtonText}>Choose Images</Text>
              </TouchableOpacity>
            </View>
            {images.length > 0 && (
              <View style={styles.imagesPreviewContainer}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.imagesPreview}
                  contentContainerStyle={styles.imagesPreviewContent}
                >
                  {images.map((uri, index) => (
                    <View key={`img-${index}`} style={styles.imageThumbContainer}>
                      <Image
                        source={{ uri: uri }}
                        style={styles.imageThumb}
                        resizeMode="contain"
                      />
                      <TouchableOpacity
                        style={styles.removeImageButton}
                        onPress={() => removeImage(index)}
                      >
                        <Ionicons name="close-circle" size={24} color="#FF3B30" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
            {images.length > 0 && (
              <Text style={styles.imageCountText}>{images.length} image(s) selected</Text>
            )}
          </View>

          {/* INTRODUCED BY */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Reffrered By
              <Text style={styles.slug}> (Phone number only)</Text>
            </Text>
            <TextInput
              style={[styles.input, errors.introducedBy && styles.inputError]}
              value={introducedBy}
              onChangeText={(text) => {
                // Allow only digits, max 10
                const digitsOnly = text.replace(/\D/g, '').slice(0, 10);
                setIntroducedBy(digitsOnly);
              }}
              placeholder="Enter introducer's 10-digit mobile number"
              placeholderTextColor="#999"
              keyboardType="number-pad"
              maxLength={10}
              testID="register-merchant-introduced-by-input"
            />
            {errors.introducedBy && <Text style={styles.errorText}>{errors.introducedBy}</Text>}
          </View>

          {/* ================= BUSINESS TIMINGS ================= */}
          <View style={styles.sectionHeader}>
            <Ionicons name="time-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Business Timings</Text>
          </View>

          {/* ROW 1: Open Time / Close Time */}
          <View style={styles.timeRow}>
            <View style={styles.timeField}>
              <Text style={styles.label}>Open Time</Text>
              <TouchableOpacity
                style={styles.timePickerBtn}
                onPress={() => setShowTimePicker('openAt')}
              >
                <Ionicons name="time-outline" size={18} color="#FF8A00" />
                <Text style={styles.timePickerText}>
                  {openAt || 'Select'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.timeField}>
              <Text style={styles.label}>Close Time</Text>
              <TouchableOpacity
                style={styles.timePickerBtn}
                onPress={() => setShowTimePicker('closeAt')}
                data-testid="close-time-picker"
              >
                <Ionicons name="time-outline" size={18} color="#FF8A00" />
                <Text style={styles.timePickerText}>
                  {closeAt || 'Select'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ROW 2: Break Start / Break End */}
          <View style={[styles.timeRow, Object.keys(timingErrors).length > 0 && { marginBottom: 0 }]}>
            <View style={styles.timeField}>
              <Text style={styles.label}>Break Start</Text>
              <TouchableOpacity
                style={styles.timePickerBtn}
                onPress={() => setShowTimePicker('breakStartAt')}
                data-testid="break-start-picker"
              >
                <Ionicons name="cafe-outline" size={18} color="#FF8A00" />
                <Text style={styles.timePickerText}>
                  {breakStartAt || 'Select'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.timeField}>
              <Text style={styles.label}>Break End</Text>
              <TouchableOpacity
                style={styles.timePickerBtn}
                onPress={() => setShowTimePicker('breakEndAt')}
                data-testid="break-end-picker"
              >
                <Ionicons name="cafe-outline" size={18} color="#FF8A00" />
                <Text style={styles.timePickerText}>
                  {breakEndAt || 'Select'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {Object.entries(timingErrors).map(([field, message]) => <Text key={field} style={styles.errorText} accessibilityLiveRegion="polite">{message}</Text>)}

          {/* ROW 3: Week Off */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Week Off</Text>
            <View style={styles.dayChipsContainer}>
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
                        const current = weekOff ? weekOff.split(',').map(d => d.trim()).filter(d => d && d !== 'None') : [];
                        if (selected) {
                          setWeekOff(current.filter(d => d !== day).join(', '));
                        } else {
                          setWeekOff([...current, day].join(', '));
                        }
                      }
                    }}
                  >
                    <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>
                      {day === 'None' ? 'None' : day.slice(0, 3)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {weekOff ? <Text style={styles.helperText}>Off: {weekOff}</Text> : null}
          </View>

          </View>
          )}
          {step === 3 && (
          <View style={styles.stepCard}>
          {/* OFFER MANAGEMENT */}
          <View style={styles.sectionHeader}>
            <Ionicons name="pricetag-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Offer Management</Text>
          </View>

          {/* DISCOUNT SLABS */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Discount slabs</Text>
            <View style={{ marginTop: 6, flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'flex-start', gap: 3 }}>
            {[
              { code: 'SLAB_1', range: '₹100.00 – ₹1,000.00', example: '₹1,000 bill → ₹20 discount → merchant gets ₹980' },
              { code: 'SLAB_2', range: '₹1,000.01 – ₹5,000.00', example: '₹1,100 bill → ₹33 discount → merchant gets ₹1,067' },
              { code: 'SLAB_3', range: '₹5,000.01 – ₹10,000.00', example: '₹6,000 bill → ₹300 discount → merchant gets ₹5,700' },
              { code: 'SLAB_4', range: '₹10,000.01 and above', example: '₹12,000 bill → ₹1,200 discount → merchant gets ₹10,800' },
            ].map((slab, index) => (
              <TouchableOpacity
                key={slab.code}
                style={{ width: '22.5%', maxWidth: 90, minHeight: 58, padding: 4, marginBottom: 8, borderRadius: 8, borderWidth: 1, borderColor: '#FDBA74', backgroundColor: '#FFF1E6', elevation: 1, justifyContent: 'center', flexGrow: 0, flexShrink: 0 }}
                onPress={() => {
                  setActiveDiscountSlab(index);
                  setShowDiscountSlabDetails(true);
                  setEditedDiscountSlabs(previous => previous.includes(index) ? previous : [...previous, index].sort((a, b) => a - b));
                }}
                disabled={isLoading || isPaying || paymentCompleted}
                accessibilityRole="radio"
                accessibilityState={{ checked: activeDiscountSlab === index }}
                accessibilityLabel={`${slab.code.replace('_', ' ')}, ${slab.range}, ${discountSlabs[index]} percent`}
                testID={`merchant-radio-discount-${slab.code.toLowerCase()}`}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 3 }}>
                  <Ionicons name={activeDiscountSlab === index ? 'radio-button-on' : 'radio-button-off'} size={15} color={activeDiscountSlab === index ? '#16A34A' : '#DC2626'} />
                  <Text style={[styles.label, { color: '#7C2D12', fontWeight: '700', fontSize: 9, marginBottom: 0, marginLeft: 3 }]}>{slab.code.replace('_', ' ')}</Text>
                </View>
                <Text style={{ color: '#C2410C', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{discountSlabs[index]}%</Text>
              </TouchableOpacity>
            ))}
            </View>
            {!!errors.discountSlabs && <Text style={styles.errorText}>{errors.discountSlabs}</Text>}
          </View>

          <Modal
            visible={showDiscountSlabDetails}
            transparent
            animationType="fade"
            onRequestClose={() => setShowDiscountSlabDetails(false)}
          >
            <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', padding: 22 }}>
              <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
                {activeDiscountSlab !== null && (() => {
                  const details = [
                    { code: 'SLAB_1', range: '₹100.00 – ₹1,000.00', example: '₹1,000 bill → ₹20 discount → merchant gets ₹980' },
                    { code: 'SLAB_2', range: '₹1,000.01 – ₹5,000.00', example: '₹1,100 bill → ₹33 discount → merchant gets ₹1,067' },
                    { code: 'SLAB_3', range: '₹5,000.01 – ₹10,000.00', example: '₹6,000 bill → ₹300 discount → merchant gets ₹5,700' },
                    { code: 'SLAB_4', range: '₹10,000.01 and above', example: '₹12,000 bill → ₹1,200 discount → merchant gets ₹10,800' },
                  ][activeDiscountSlab];
                  return (
                    <>
                      <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>{details.code.replace('_', ' ')} details</Text>
                      <Text style={styles.label}>Bill amount range</Text>
                      <Text style={[styles.helperText, { marginBottom: 14 }]}>{details.range}</Text>
                      <Text style={styles.label}>Reference example</Text>
                      <Text style={[styles.helperText, { marginBottom: 14 }]}>{details.example}</Text>
                      <Text style={styles.label}>Your discount percentage</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <TextInput
                          style={[styles.input, { flex: 1 }]}
                          value={discountSlabs[activeDiscountSlab]}
                          onChangeText={value => {
                            const selectedIndex = activeDiscountSlab;
                            if (selectedIndex === null) return;
                            setDiscountSlabs(previous => previous.map((item, itemIndex) => itemIndex === selectedIndex ? value.replace(/[^0-9.]/g, '').slice(0, 5) : item));
                            setEditedDiscountSlabs(previous => previous.includes(selectedIndex) ? previous : [...previous, selectedIndex].sort((a, b) => a - b));
                          }}
                          keyboardType="decimal-pad"
                          editable={!isLoading && !isPaying && !paymentCompleted}
                          placeholder="Enter 1.00 to 50.00"
                          placeholderTextColor="#999"
                          accessibilityLabel={`${details.code.replace('_', ' ')} discount percentage`}
                          testID={`merchant-input-discount-${details.code.toLowerCase()}`}
                        />
                        <Text style={styles.label}>%</Text>
                      </View>
                      {!!errors.discountSlabs && <Text style={[styles.errorText, { marginTop: 8 }]}>{errors.discountSlabs}</Text>}
                      <TouchableOpacity
                        style={{ backgroundColor: '#FF8A00', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 18 }}
                        onPress={() => setShowDiscountSlabDetails(false)}
                        testID="merchant-close-discount-details"
                      >
                        <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Done</Text>
                      </TouchableOpacity>
                    </>
                  );
                })()}
              </View>
            </View>
          </Modal>

          <View style={styles.formGroup}>
            {[
              { label: 'Pick @ shop is available', value: isPickupEnabled, setValue: setPickupEnabled, id: 'pickup' },
              { label: 'Book a slot is available', value: isSlotBookingEnabled, setValue: setSlotBookingEnabled, id: 'slot-booking' },
              { label: 'Is delivery available?', value: isDeliveryEnabled, setValue: setDeliveryEnabled, id: 'delivery' },
            ].map((option) => (
              <TouchableOpacity
                key={option.id}
                style={[styles.row, { marginBottom: 12 }]}
                accessibilityRole="checkbox"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: option.value, disabled: isPaying || isLoading || paymentCompleted }}
                disabled={isPaying || isLoading || paymentCompleted}
                testID={`merchant-${option.id}-checkbox`}
                onPress={() => {
                  const enabled = !option.value;
                  option.setValue(enabled);
                  if (enabled && option.id !== 'delivery') setSelectedPlanId('LAUNCH');
                }}
              >
                <Ionicons name={option.value ? 'checkbox' : 'square-outline'} size={24} color={option.value ? '#FF8A00' : '#64748B'} />
                <Text style={{ marginLeft: 8, flex: 1, color: '#1A1A1A' }}>{option.label}</Text>
              </TouchableOpacity>
            ))}
            {(isPickupEnabled || isSlotBookingEnabled) && <Text style={styles.helperText}>These features require the LAUNCH plan.</Text>}
          </View>

          </View>
          )}
          {step === 4 && (
          <View style={styles.stepCard}>
          <View style={styles.sectionHeader}><Ionicons name="card-outline" size={18} color="#FF8A00" /><Text style={styles.sectionTitle}>Bank Details & KYC</Text></View>
          {[
            { label: 'Name as per Bank Account', value: bankAccountName, change: setBankAccountName, error: errors.bankAccountName },
            { label: 'Bank Account Number', value: bankAccountNumber, change: setBankAccountNumber, error: errors.bankAccountNumber },
            { label: 'Confirm Bank Account Number', value: confirmBankAccountNumber, change: setConfirmBankAccountNumber, error: errors.confirmBankAccountNumber },
            { label: 'Bank IFSC Code', value: bankIfsc, change: setBankIfsc, error: errors.bankIfsc },
          ].map(field => <View style={styles.formGroup} key={field.label}><Text style={styles.label}>{field.label} *</Text><TextInput style={[styles.input, field.error && styles.inputError]} value={field.value} onChangeText={field.change} autoCapitalize={field.label.includes('IFSC') ? 'characters' : 'none'} editable={!isLoading && !isPaying} />{field.error && <Text style={styles.errorText}>{field.error}</Text>}</View>)}
          <Text style={styles.label}>KYC Documents</Text>
          {['Aadhaar Card Front', 'Aadhaar Card Back', 'PAN Card', 'Cancelled Cheque', 'Bank Passbook'].map(document => (
            <View key={document} style={styles.formGroup}>
              <Text style={styles.label}>{document}</Text>
              {kycDocuments[document] ? (
                <View>
                  <Image source={{ uri: kycDocuments[document] }} style={styles.kycPreview} resizeMode="contain" accessibilityLabel={document + ' preview'} />
                  <TouchableOpacity onPress={() => setKycDocuments(previous => { const updated = { ...previous }; delete updated[document]; return updated; })} accessibilityRole="button" accessibilityLabel={'Remove ' + document}>
                    <Text style={styles.kycRemoveText}>Remove image</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              <TouchableOpacity style={styles.imageButton} disabled={isLoading || isPaying} onPress={async () => {
                try {
                  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5, base64: true });
                  if (result.canceled) return;
                  const asset = result.assets[0];
                  if (!asset?.base64) { Alert.alert('Image unavailable', 'Please choose the image again.'); return; }
                  setKycDocuments(previous => ({ ...previous, [document]: 'data:image/jpeg;base64,' + asset.base64 }));
                } catch {
                  Alert.alert('Image unavailable', 'Unable to select the image. Please try again.');
                }
              }}><Text style={styles.imageButtonText}>{kycDocuments[document] ? 'Change' : 'Choose'} {document}</Text></TouchableOpacity>
            </View>
          ))}
          <View style={styles.row}><Switch value={agreedToTerms} onValueChange={setAgreedToTerms} /><Text style={{ flex: 1 }}> I accept the <Text onPress={() => setShowTerms(true)} style={{ color: '#FF720D' }}>Terms & Conditions</Text></Text></View>
          {errors.terms && <Text style={styles.errorText}>{errors.terms}</Text>}
          <LegalDocumentModal visible={showTerms} onClose={() => setShowTerms(false)} title="Terms & Conditions" html={LEGAL_CONTENT.terms} />

          </View>
          )}
          {step === 5 && (
          <View style={styles.stepCard}>
          {/* JOINING FEE PAYMENT — Growth Pack Selector */}
          <View style={styles.sectionHeader}>
            <Ionicons name="rocket-outline" size={18} color="#FF8A00" />
            <Text style={styles.sectionTitle}>Merchant Growth Pack</Text>
          </View>
          <Text style={styles.growthPackSubtitle}>
            Choose the pack that fits your business. Both are one-time — no monthly fees.
          </Text>

          <View style={styles.plansRow}>
            {PLANS.map((plan) => {
              const isSelected = selectedPlanId === plan.id;
              const isPlanDisabled = !agreedToTerms || paymentCompleted || isPaying || (plan.id === 'START' && (isPickupEnabled || isSlotBookingEnabled));
              return (
                <TouchableOpacity
                  key={plan.id}
                  activeOpacity={0.85}
                  style={[styles.planCard, isSelected && styles.planCardSelected, isPlanDisabled && styles.planCardDisabled]}
                  disabled={isPlanDisabled}
                  accessibilityState={{ disabled: isPlanDisabled, selected: isSelected }}
                  onPress={() => !isPlanDisabled && setSelectedPlanId(plan.id)}
                  testID={`plan-card-${plan.id.toLowerCase()}`}
                >
                  {plan.recommended && (
                    <View style={styles.planRecommendedBadge}>
                      <Ionicons name="star" size={10} color="#FFFFFF" />
                      <Text style={styles.planRecommendedText}>RECOMMENDED</Text>
                    </View>
                  )}
                  <View style={styles.planHeaderRow}>
                    <View style={styles.planRadio}>
                      {isSelected ? (
                        <View style={styles.planRadioInner} />
                      ) : null}
                    </View>
                    <Text style={styles.planName}>{plan.name}</Text>
                  </View>
                  <View style={styles.planPriceRow}>
                    <Text style={styles.planCurrency}>₹</Text>
                    <Text style={styles.planPrice}>{plan.basePrice}</Text>
                    <Text style={styles.planPriceSuffix}>+ GST</Text>
                  </View>
                  <Text style={styles.planPriceFinal}>
                    You pay ₹{(plan.basePrice * GST_RATE).toFixed(2)}
                  </Text>

                  <View style={styles.planDivider} />

                  <View style={styles.planFeatures}>
                    {plan.features.map((f, idx) => (
                      <View key={idx} style={styles.planFeatureRow}>
                        <Ionicons
                          name={f.included ? 'checkmark-circle' : 'close-circle'}
                          size={14}
                          color={f.included ? '#0C8A4A' : '#CCCCCC'}
                        />
                        <Text
                          style={[
                            styles.planFeatureText,
                            !f.included && styles.planFeatureTextMuted,
                          ]}
                          numberOfLines={2}
                        >
                          {f.label}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {isSelected && !paymentCompleted && (
                    <View style={styles.planSelectedBadge}>
                      <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                      <Text style={styles.planSelectedBadgeText}>Selected</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.feeCard} testID="merchant-joining-fee-card">
            {paymentCompleted && <View style={styles.paymentReceivedBanner} testID="payment-received-banner"><Ionicons name="checkmark-circle" size={20} color="#0C8A4A" /><Text style={styles.paymentReceivedText}>{isLoading ? 'Payment received. Completing registration...' : `${selectedPlan.name} pack payment received successfully`}</Text></View>}

            {!!paymentError && (
              <View style={styles.paymentErrorBanner} testID="payment-error-banner">
                <Ionicons name="alert-circle" size={18} color="#D32F2F" />
                <Text style={styles.paymentErrorText}>{paymentError}</Text>
              </View>
            )}
          </View>

          {/* Retry registration only if a verified payment could not be registered. */}
          {paymentCompleted && !!paymentError && !showSuccessPopup && (
          <TouchableOpacity
            style={[styles.submitBtn, (!isFormValid || isLoading) && styles.submitBtnDisabled]}
            onPress={() => void handleRegister()}
            disabled={!isFormValid || isLoading || isPaying}
            testID="register-as-merchant-btn"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.submitText}>Retry Registration</Text>
            )}
          </TouchableOpacity>
          )}

          </View>
          )}
          <View style={{ height: 40 }} />

        </ScrollView>
        <View style={styles.stepFooter}>
          {step > 0 && <TouchableOpacity style={styles.stepBackButton} onPress={() => { setStep(step - 1); scrollRef.current?.scrollTo({ y: 0, animated: false }); }}><Text style={styles.stepBackText}>Back</Text></TouchableOpacity>}
          {step < 5 && <TouchableOpacity style={styles.stepNextButton} onPress={() => { Keyboard.dismiss(); if (validateForm(step)) { setStep(step + 1); } scrollRef.current?.scrollTo({ y: 0, animated: false }); }} testID="merchant-step-continue"><Text style={styles.stepNextText}>Save & Continue</Text></TouchableOpacity>}
          {step === 5 && !paymentCompleted && <TouchableOpacity style={[styles.stepNextButton, (isLoading || isPaying) && styles.payFeeBtnDisabled]} onPress={handlePayJoiningFee} disabled={isLoading || isPaying} testID="pay-joining-fee-btn">{isPaying || isLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.stepNextText}>{selectedPlanId === 'START' ? 'Complete Registration' : `Pay ${selectedPlan.name} ?${selectedPlan.basePrice}/- + GST`}</Text>}</TouchableOpacity>}
        </View>
      </KeyboardAvoidingView>
      {/* PRODUCT SELECTION POPUP */}
      {showProductModal && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => {
            Keyboard.dismiss();
            setShowProductModal(false);
          }}
        >
        <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 12 }}>
          <View style={[styles.modalBox, { maxHeight: '100%' }]}>

            <Text style={styles.modalTitle}>
              Select Products ({businessCategory})
            </Text>

            <ScrollView
              style={{ maxHeight: 300, flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
            >
              {[...products, ...customProducts].map(product => {
                const checked = selectedProductIds.includes(product.id);

                return (
                  <TouchableOpacity
                    key={product.id}
                    style={styles.productRow}
                    onPress={() => toggleProduct(product.id)}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? '#2196F3' : '#999'}
                    />
                    <Text style={styles.productText}>{product.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>


            {/* OTHER PRODUCTS */}
            <View style={styles.row}>
              <Switch value={hasOtherProducts} onValueChange={setHasOtherProducts} />
              <Text style={{ marginLeft: 8 }}>Add other products</Text>
            </View>

            {hasOtherProducts && (
              <TextInput
                style={styles.input}
                testID="merchant-custom-products-input"
                placeholder="Enter products separated by comma"
                value={customProductsCsv}
                onChangeText={setCustomProductsCsv}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
              />
            )}

            {/* ACTION BUTTONS */}
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  resetOtherProducts();
                  setShowProductModal(false);
                }}
              >
                <Text>Cancel</Text>
              </TouchableOpacity>


              <TouchableOpacity
                style={styles.okBtn}
                onPress={() => {
                  Keyboard.dismiss();
                  setShowProductModal(false);
                }}
              >
                <Text style={{ color: '#FFF', fontWeight: '600' }}>OK</Text>
              </TouchableOpacity>

            </View>

          </View>
        </View>
        </KeyboardAvoidingView>
        </SafeAreaView>
        </Modal>
      )}

      {/* TIME PICKER MODAL */}
      <Modal visible={!!showTimePicker} transparent animationType="fade">
        <View style={styles.popupOverlay}>
          <View style={styles.wheelPickerCard}>
            <Text style={styles.wheelPickerTitle}>
              {showTimePicker === 'openAt' ? 'Open Time' :
               showTimePicker === 'closeAt' ? 'Close Time' :
               showTimePicker === 'breakStartAt' ? 'Break Start' : 'Break End'}
            </Text>

            <View style={styles.wheelRow}>
              {/* Hour Column */}
              <View style={styles.spinnerColumn}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const h = cv ? parseInt(cv.split(':')[0]) : 9;
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  const next = h >= 12 ? 1 : h + 1;
                  setter(`${String(next).padStart(2, '0')}:${parts[1] || '00'} ${ampm}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerValueBox}>
                  <Text style={styles.spinnerValue}>
                    {(() => { const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt; return cv ? cv.split(':')[0] : '09'; })()}
                  </Text>
                </View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const h = cv ? parseInt(cv.split(':')[0]) : 9;
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  const next = h <= 1 ? 12 : h - 1;
                  setter(`${String(next).padStart(2, '0')}:${parts[1] || '00'} ${ampm}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>

              <Text style={styles.wheelColon}>:</Text>

              {/* Minute Column */}
              <View style={styles.spinnerColumn}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const MINS = [0,5,10,15,20,25,30,35,40,45,50,55];
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const m = cv ? parseInt(cv.replace(/\s*(AM|PM)$/i, '').split(':')[1]) : 0;
                  const idx = MINS.indexOf(m);
                  const next = MINS[(idx + 1) % MINS.length];
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setter(`${parts[0] || '09'}:${String(next).padStart(2, '0')} ${ampm}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerValueBox}>
                  <Text style={styles.spinnerValue}>
                    {(() => { const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt; const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00']; return parts[1] || '00'; })()}
                  </Text>
                </View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const MINS = [0,5,10,15,20,25,30,35,40,45,50,55];
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const m = cv ? parseInt(cv.replace(/\s*(AM|PM)$/i, '').split(':')[1]) : 0;
                  const idx = MINS.indexOf(m);
                  const next = MINS[(idx - 1 + MINS.length) % MINS.length];
                  const parts = cv ? cv.replace(/\s*(AM|PM)$/i, '').split(':') : ['09', '00'];
                  const ampm = cv?.includes('PM') ? 'PM' : 'AM';
                  setter(`${parts[0] || '09'}:${String(next).padStart(2, '0')} ${ampm}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>

              {/* AM/PM Column */}
              <View style={styles.spinnerColumn}>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const timePart = cv ? cv.replace(/\s*(AM|PM)$/i, '').trim() : '09:00';
                  const current = cv?.includes('PM') ? 'PM' : 'AM';
                  setter(`${timePart} ${current === 'AM' ? 'PM' : 'AM'}`);
                }}>
                  <Ionicons name="chevron-up" size={28} color="#AAA" />
                </TouchableOpacity>
                <View style={styles.spinnerValueBox}>
                  <Text style={styles.spinnerValue}>
                    {(() => { const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt; return cv?.includes('PM') ? 'PM' : 'AM'; })()}
                  </Text>
                </View>
                <TouchableOpacity style={styles.spinnerArrow} onPress={() => {
                  const cv = showTimePicker === 'openAt' ? openAt : showTimePicker === 'closeAt' ? closeAt : showTimePicker === 'breakStartAt' ? breakStartAt : breakEndAt;
                  const setter = showTimePicker === 'openAt' ? setOpenAt : showTimePicker === 'closeAt' ? setCloseAt : showTimePicker === 'breakStartAt' ? setBreakStartAt : setBreakEndAt;
                  const timePart = cv ? cv.replace(/\s*(AM|PM)$/i, '').trim() : '09:00';
                  const current = cv?.includes('PM') ? 'PM' : 'AM';
                  setter(`${timePart} ${current === 'AM' ? 'PM' : 'AM'}`);
                }}>
                  <Ionicons name="chevron-down" size={28} color="#AAA" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.wheelActions}>
              <TouchableOpacity onPress={() => setShowTimePicker(null)} style={styles.wheelCancelBtn}>
                <Text style={styles.wheelCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowTimePicker(null)} style={styles.wheelSaveBtn}>
                <Text style={styles.wheelSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showSuccessPopup} transparent animationType="fade">
        <View style={styles.popupOverlay}>
          <View style={styles.popupCard}>
            <Text style={styles.popupTitle}>Registration Successful</Text>
            <Text style={styles.popupMessage}>{successMessage}</Text>
            <TouchableOpacity
              style={styles.popupButton}
              onPress={() => handleSuccessClose(null)}
            >
              <Text style={styles.popupButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}


