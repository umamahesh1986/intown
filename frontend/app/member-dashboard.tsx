import { BRAND_LOGO } from '../utils/branding';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  TouchableOpacity,
  Pressable,
  TouchableWithoutFeedback,
  Animated,
  Dimensions,
  Image,
  Easing,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import {
  CATEGORY_IMAGE_LIST,
  FALLBACK_CATEGORY_IMAGE,
} from '../utils/categoryImageList';

import { createElement, useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { useLocationStore } from '../store/locationStore';
import {
  getCategories,
  getAllNearbyShops,
  getNearbyShopsByCategory,
  getCustomerProfile,
  getMerchantImageByShopId,
  enrichShopsWithMerchantDetails,
  extractImageUrls,  INTOWN_API_BASE,} from '../utils/api';
import { setNavShop } from '../utils/navCache';
import { CustomerWalletCard } from '../components/CustomerWalletCard';
import { GradientSectionHeading } from '../components/GradientSectionHeading';
import { DealsStrip } from '../components/DealsStrip';
import { NearbyMerchantCard, sortSpecialOffersFirst, hasSpecialOffer } from '../components/NearbyMerchantCard';
import { trackOfferEvent } from '../utils/offerAnalytics';


import {
  getUserLocationWithDetails,
  searchLocations,
  setManualLocation,
  isPlusCode,
} from '../utils/location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NotificationBell from '../components/NotificationBell';
import Footer from '../components/Footer'
import { CATEGORY_ICON_MAP } from '../utils/categoryIconMap';
import { FontStylesWithFallback } from '../utils/fonts';
import { formatDistance } from '../utils/formatDistance';
import { getSavingsPeriodTotals } from '../utils/savingsTotals';
import { getWalletDetails } from '../utils/walletApi';
import { refreshProfileImage as fetchProfileImage, pickPrimaryS3Url, setProfileImage as saveProfileImage } from '../utils/profileImage';
import CommonBottomTabs from "../components/CommonBottomTabs";

const { width } = Dimensions.get('window');

// ===== MEMBER CAROUSEL CONFIG =====
const SLIDE_WIDTH = Math.round(width);
const CAROUSEL_HEIGHT = 160;

const MEMBER_CAROUSEL_IMAGES = [
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner1.jpg' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner2.png' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner3.png' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner4.png' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner5.png' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner6.png' },
  { uri: 'https://intown-dev.s3.ap-south-1.amazonaws.com/CarouselImages/Banner7.png' },
];
// =================================

// Category images from Unsplash/Pexels - mapped to API category names




const SEARCH_ITEMS = [
  'Grocery',
  'Vegetables',
  'Fruits',
  'Salon',
  'Restaurant',
  'Pharmacy',
  'Fashion',
  'Electronics',
];


const SEARCH_PRODUCTS = [
  'Tomato',
  'Onion',
  'Potato',
  'Apple',
  'Banana',
  'Milk',
  'Bread',
  'Rice',
  'Shampoo',
  'Soap',
];


interface Category {
  id: string;
  name: string;
  icon: string;
}
interface ApiTransaction {
  transactionId: number;
  status?: string | null;
  transactionStatus?: string | null;
  paymentStatus?: string | null;
  transaction_status?: string | null;
  payment_status?: string | null;
  businessName?: string;
  merchantName?: string;
  totalPrice?: number;
  inTownPrice?: number;
  intownSavings?: number;
  payablePrice?: number;
  transactionDate: string;
}

interface ApiSummary {
  totalPrice?: number;
  intownPrice?: number;
  intownSavings?: number;
  totalPayablePrice?: number;
  transactionCount?: number;
}

const TransactionRow = ({
  transaction,
}: {
  transaction: ApiTransaction;
}) => (
  <View style={styles.transactionRow}>
    <View style={styles.transactionLeft}>
      <Text style={styles.transactionMerchant} numberOfLines={1}>
        {transaction.businessName || transaction.merchantName || 'Unknown'}
      </Text>
      <Text style={styles.transactionDate}>
        {formatTransactionDate(transaction.transactionDate)}
      </Text>
    </View>
    <View style={styles.transactionRight}>
      <View style={styles.transactionAmountBlock}>
        <Text style={styles.transactionAmountLabel}>Bill</Text>
        <Text style={styles.transactionAmountValue}>
          {(transaction.totalPrice ?? 0).toFixed(2)}
        </Text>
      </View>
      <View style={styles.transactionAmountBlock}>
        <Text style={styles.transactionAmountLabel}>Saved</Text>
        <Text style={styles.transactionAmountValue}>
          {(transaction.intownSavings ?? 0).toFixed(2)}
        </Text>
      </View>
      <View style={styles.transactionAmountBlock}>
        <Text style={styles.transactionAmountLabel}>Paid</Text>
        <Text style={styles.transactionAmountValue}>
          {(transaction.payablePrice ?? 0).toFixed(2)}
        </Text>
      </View>
    </View>
  </View>
);
const getCategoryImage = (category: any, index: number) => {
  if (category?.imageUrl) {
    return { uri: category.imageUrl };
  }
  return CATEGORY_IMAGE_LIST[index] ?? FALLBACK_CATEGORY_IMAGE;
};

const formatTransactionDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
};

export default function MemberDashboard() {
  const { width: viewportWidth } = useWindowDimensions();
  const isMobileLayout = viewportWidth < 600;
  const [categoryBackgroundFrame, setCategoryBackgroundFrame] = useState({ width: 0, height: 0 });
  const [headerBackgroundFrame, setHeaderBackgroundFrame] = useState({ width: 0, height: 0 });
  const [customerProfile, setCustomerProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const router = useRouter();
  const params = useLocalSearchParams<{
    userType?: string;
    customerId?: string;
  }>();
  const { user, logout, token } = useAuthStore();
  const [userType, setUserType] = useState<string>('Customer');

  // Location store
  const location = useLocationStore((state) => state.location);
  const isLocationLoading = useLocationStore((state) => state.isLoading);
  const loadLocationFromStorage = useLocationStore((state) => state.loadFromStorage);

  const [searchQuery, setSearchQuery] = useState('');
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<ApiTransaction[]>([]);
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  const [lifetimeTotals, setLifetimeTotals] = useState<ApiSummary | null>(null);
  const [periodTotals, setPeriodTotals] = useState<{
    today: ApiSummary | null;
    thisMonth: ApiSummary | null;
    thisYear: ApiSummary | null;
  }>({
    today: null,
    thisMonth: null,
    thisYear: null,
  });
  const [isTransactionsLoading, setIsTransactionsLoading] = useState(false);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletUnavailable, setWalletUnavailable] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setWalletBalance(null);
    setWalletUnavailable(false);
    const loadWalletBalance = async () => {
      try {
        if (!user?.phone) return;
        const wallet = await getWalletDetails(user.phone);
        if (active) setWalletBalance(wallet.balance);
      } catch { if (active) { setWalletBalance(null); setWalletUnavailable(true); } }
    };
    void loadWalletBalance();
    return () => { active = false; };
  }, [user?.phone]));
  const normalizeId = (value?: string | number | null) => {
    if (value == null) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? String(num) : null;
  };

  const [customerName, setCustomerName] = useState<string | null>(null);
  // Nearby shops (REAL API)
  const [nearbyShops, setNearbyShops] = useState<any[]>([]);
  const [isNearbyLoading, setIsNearbyLoading] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);


  const [showDropdown, setShowDropdown] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  // Location modal states
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [locationSearchResults, setLocationSearchResults] = useState<Array<{
    name: string;
    fullAddress: string;
    latitude: number;
    longitude: number;
  }>>([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);

  // photo state and uploading indicator
  const [uploading, setUploading] = useState(false);


  const placeholderItems = ['Tomato', 'Tea', 'Cricket Bat', 'Apple', 'Paracetamol', 'Milk', 'Bread', 'Rice'];
  const placeholderAnim = useRef(new Animated.Value(0)).current;
  const placeholderOpacity = placeholderAnim.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0, 1, 1, 0],
  });
  const placeholderTranslateY = placeholderAnim.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [16, 0, 0, -16],
  });

  useEffect(() => {
    let isMounted = true;
    const animatePlaceholder = () => {
      placeholderAnim.setValue(0);
      Animated.timing(placeholderAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished || !isMounted) return;
        setPlaceholderIndex((previous) => (previous + 1) % placeholderItems.length);
        animatePlaceholder();
      });
    };
    animatePlaceholder();
    return () => {
      isMounted = false;
      placeholderAnim.stopAnimation();
    };
  }, [placeholderAnim, placeholderItems.length]);

  const contentScrollRef = useRef<ScrollView | null>(null);
  const nearbyShopsListRef = useRef<FlatList<any> | null>(null);
  const nearbyShopsOffsetRef = useRef(0);
  const nearbyShopsMaxOffsetRef = useRef(0);
  const nearbyShopsViewportWidthRef = useRef(Dimensions.get('window').width);
  const nearbyManualScrollUntilRef = useRef(0);
  const CARD_WIDTH = 172;


  const dropdownAnim = useRef(new Animated.Value(0)).current;

  // ===== MEMBER CAROUSEL STATE =====
  const [carouselIndex, setCarouselIndex] = useState(0);
  const carouselRef = useRef<ScrollView | null>(null);
  const categoriesScrollRef = useRef<ScrollView | null>(null);
  const categoryCardEntries = useRef(new Map<string, { floatY: Animated.Value; pressScale: Animated.Value; entrance: Animated.Value }>()).current;
  // Mobile uses a compact 3 by 2 page. Other screen sizes keep the existing layout.
  const CATEGORY_PAGE_WIDTH = viewportWidth - 48;
  const CATEGORY_CARD_WIDTH = Math.floor((CATEGORY_PAGE_WIDTH - 12) / 3);
  const CATEGORY_CARD_GAP = 3;
  const getCategoryCardEntry = (id: string | number) => {
    const key = String(id);
    if (!categoryCardEntries.has(key)) categoryCardEntries.set(key, { floatY: new Animated.Value(0), pressScale: new Animated.Value(1), entrance: new Animated.Value(0) });
    return categoryCardEntries.get(key)!;
  };
  const animateCategoryInteraction = (entry: { floatY: Animated.Value; pressScale: Animated.Value }, active: boolean) => {
    entry.floatY.stopAnimation();
    entry.pressScale.stopAnimation();
    Animated.parallel([
      Animated.timing(entry.floatY, {
        toValue: active ? -6 : 0,
        duration: active ? 220 : 300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(entry.pressScale, {
        toValue: active ? 0.97 : 1,
        speed: active ? 24 : 20,
        bounciness: active ? 0 : 4,
        useNativeDriver: true,
      }),
    ]).start();
  };
  useEffect(() => {
    categories.forEach((category, index) => {
      const entry = getCategoryCardEntry(category.id);
      entry.entrance.setValue(0);
      Animated.timing(entry.entrance, {
        toValue: 1,
        delay: Math.min(index * 35, 420),
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [categories]);
  const nearbyRequestId = useRef(0);
  const nearbyLoaded = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    if (nearbyShops.length < 2) return;
    const cardWidth = Math.min(360, Math.max(280, viewportWidth * 0.31));
    const step = cardWidth + 14;
    const timer = setInterval(() => {
      if (Date.now() < nearbyManualScrollUntilRef.current) return;
      const maxOffset = nearbyShopsMaxOffsetRef.current;
      if (maxOffset <= 0) return;
      const currentOffset = nearbyShopsOffsetRef.current;
      const nextOffset = currentOffset + step >= maxOffset - 12 ? 0 : currentOffset + step;
      nearbyShopsOffsetRef.current = nextOffset;
      nearbyShopsListRef.current?.scrollToOffset({ offset: nextOffset, animated: true });
    }, 4500);
    return () => clearInterval(timer);
  }, [nearbyShops.length, viewportWidth]);

  useEffect(() => () => { nearbyRequestId.current += 1; }, []);
  // ================================


  useEffect(() => {
    loadCustomerProfile();
    loadCategories();
    loadUserType();

    requestLocationOnMount();
    // ===== MEMBER CAROUSEL AUTO SLIDE =====
    const timer = setInterval(() => {
      setCarouselIndex(prev => {
        const next = (prev + 1) % MEMBER_CAROUSEL_IMAGES.length;
        carouselRef.current?.scrollTo({ x: next * SLIDE_WIDTH, animated: true });
        return next;
      });
    }, 3500);

    return () => clearInterval(timer);
  }, []);
  const loadCustomerProfile = async () => {
    try {
      setProfileLoading(true);
      const resolvedCustomerId =
        customerId ??
        (await AsyncStorage.getItem('customer_id')) ??
        (user?.id != null ? String(user.id) : null);
      if (!resolvedCustomerId) return;
      const data = await getCustomerProfile(Number(resolvedCustomerId));
      setCustomerProfile(data);
    } catch (error) {
      console.error('Customer profile fetch failed:', error);
    } finally {
      setProfileLoading(false);
    }
  };


  //  Call nearby shops API when location is available
  useFocusEffect(useCallback(() => {
    if (isLocationLoading || location?.latitude == null || location?.longitude == null) return;
    const timer = setTimeout(() => { void loadNearbyShops(); }, 300);
    return () => { clearTimeout(timer); nearbyRequestId.current += 1; };
  }, [location?.latitude, location?.longitude, isLocationLoading]));

  const stopCategoriesAutoScroll = () => { };
  const categoryColumns = [];
  for (let i = 0; i < categories.length; i += 2) {
    categoryColumns.push(categories.slice(i, i + 2));
  }
  const categoryPages = [];
  for (let i = 0; i < categories.length; i += 6) {
    categoryPages.push(categories.slice(i, i + 6));
  }

  useEffect(() => {
    const loadCustomerMeta = async () => {
      try {
        // Try multiple sources for customer name
        let name = await AsyncStorage.getItem('customer_contact_name');
        if (!name) {
          name = await AsyncStorage.getItem('customer_name');
        }
        if (!name) {
          const userSearchResponse = await AsyncStorage.getItem('user_search_response');
          if (userSearchResponse) {
            try {
              const searchData = JSON.parse(userSearchResponse);
              name = searchData?.customer?.contactName || searchData?.customer?.name || null;
            } catch {
              // ignore parse errors
            }
          }
        }
        if (name) {
          setCustomerName(name);
          // Also save to standard key for consistency
          await AsyncStorage.setItem('customer_name', name);
        }


        if (params.customerId) {
          setCustomerId(params.customerId);
          await AsyncStorage.setItem('customer_id', params.customerId);
          return;
        }
        const storedCustomerId = await AsyncStorage.getItem('customer_id');
        if (storedCustomerId) {
          setCustomerId(storedCustomerId);
        }
      } catch (error) {
        console.error('Error loading customer id:', error);
      }
    };

    loadCustomerMeta();
  }, [params.customerId]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const refreshProfileImage = async () => {
        try {
          if (isActive) setProfileImage(null);
          const latest = await fetchProfileImage('customer', INTOWN_API_BASE);
          if (isActive) setProfileImage(latest);
        } catch (error) {
          console.error('Error refreshing profile image:', error);
        }
      };
      const applyPickedMapLocation = async () => {
        try {
          const stored = await AsyncStorage.getItem('location_picker_dashboard');
          if (!stored) return;
          const parsed = JSON.parse(stored);
          if (
            isActive &&
            parsed &&
            Number.isFinite(parsed.latitude) &&
            Number.isFinite(parsed.longitude)
          ) {
            await setManualLocation(parsed.latitude, parsed.longitude);
          }
          await AsyncStorage.removeItem('location_picker_dashboard');
        } catch (error) {
          console.error('Failed to apply picked map location:', error);
        }
      };
      refreshProfileImage();
      applyPickedMapLocation();
      return () => {
        isActive = false;
      };
    }, [])
  );

  useEffect(() => {
    const effectiveCustomerId =
      normalizeId(customerId) ?? normalizeId(user?.id ?? null);
    if (!effectiveCustomerId) return;

    const fetchTransactions = async () => {
      setIsTransactionsLoading(true);
      try {
        const res = await fetch(
          `${INTOWN_API_BASE}/transactions/customers/${effectiveCustomerId}`,
          {
            headers: token
              ? {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
              }
              : { Accept: 'application/json' },
          }
        );
        if (!res.ok) {
          throw new Error(`Transactions fetch failed: ${res.status}`);
        }
        const data = await res.json();
        const transactionData = Array.isArray(data?.transactions) ? data.transactions : [];
        const savingsTotals = getSavingsPeriodTotals(transactionData);
        setTransactions(transactionData);
        setLifetimeTotals(data?.lifetime ?? null);
        setPeriodTotals({
          today: { intownSavings: savingsTotals.today },
          thisMonth: { intownSavings: savingsTotals.thisMonth },
          thisYear: { intownSavings: savingsTotals.thisYear },
        });
      } catch (error) {
        console.error('Error loading transactions:', error);
        setTransactions([]);
        setLifetimeTotals(null);
        setPeriodTotals({ today: null, thisMonth: null, thisYear: null });
      } finally {
        setIsTransactionsLoading(false);
      }
    };

    fetchTransactions();
  }, [customerId, token, user?.id]);

  // Request location permission on mount
  const requestLocationOnMount = async () => {
    await loadLocationFromStorage();

    // Refresh the saved address from the device when the dashboard opens.
    try {
      const locationResult = await getUserLocationWithDetails();
      if (!locationResult) {
        Alert.alert(
          'Location Access',
          'Please enable location access to see nearby shops.',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Set Manually', onPress: () => setShowLocationModal(true) }
          ]
        );
      }
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  // Location search handler
  const locationSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleLocationSearch = (text: string) => {
    setLocationSearchQuery(text);
    if (locationSearchTimerRef.current) {
      clearTimeout(locationSearchTimerRef.current);
      locationSearchTimerRef.current = null;
    }
    if (text.length < 3) {
      setLocationSearchResults([]);
      setIsSearchingLocation(false);
      return;
    }
    setIsSearchingLocation(true);
    locationSearchTimerRef.current = setTimeout(async () => {
      try {
        const results = await searchLocations(text);
        setLocationSearchResults(results);
      } finally {
        setIsSearchingLocation(false);
      }
    }, 500);
  };

  // Select location from search results
  const handleSelectLocation = async (item: { latitude: number; longitude: number }) => {
    const result = await setManualLocation(item.latitude, item.longitude);
    if (result) {
      setShowLocationModal(false);
      setLocationSearchQuery('');
      setLocationSearchResults([]);
    }
  };

  // Use current location
  const handleUseCurrentLocation = async () => {
    const result = await getUserLocationWithDetails();
    if (result) {
      setShowLocationModal(false);
    } else {
      Alert.alert('Error', 'Could not get your current location.');
    }
  };

  // Get display location text
  const getLocationDisplayText = () => {
    if (isLocationLoading) return 'Getting location...';
    const area = location?.area && !isPlusCode(location.area) ? location.area : '';
    const city = location?.city && !isPlusCode(location.city) ? location.city : '';
    if (area && city && area !== city) return `${area}, ${city}`;
    if (area) return area;
    if (city) return city;
    return 'Set Location';
  };

  const getProfileImageSource = (value: string | null) => {
    if (!value) return undefined;
    if (
      value.startsWith('http') ||
      value.startsWith('file:') ||
      value.startsWith('content:') ||
      value.startsWith('data:')
    ) {
      return { uri: value };
    }
    return { uri: `data:image/jpeg;base64,${value}` };
  };

  const loadUserType = async () => {
    try {
      if (params.userType) {
        setUserType(formatUserType(params.userType));
      } else {
        const storedUserType = await AsyncStorage.getItem('user_type');
        if (storedUserType) {
          setUserType(formatUserType(storedUserType));
        }
      }
    } catch (error) {
      console.log('Error loading user type:', error);
    }
  };

  const formatUserType = (type: string): string => {
    const lower = type.toLowerCase();
    if (lower === 'new_user' || lower === 'new' || lower === 'user') return 'User';
    if (lower.includes('customer')) return 'Customer';
    if (lower.includes('merchant')) return 'Merchant';
    if (lower === 'dual') return 'Customer & Merchant';
    return 'Customer';
  };
  const loadCategories = async () => {
    try {
      const data = await getCategories(false);
      setCategories(data);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  //  Load nearby shops using real API
  const loadNearbyShops = async (forceRefresh = false) => {
    if (location?.latitude == null || location?.longitude == null) return;
    const key = String(location.latitude) + ',' + String(location.longitude);
    if (!forceRefresh && nearbyLoaded.current?.key === key && Date.now() - nearbyLoaded.current.at < 5 * 60 * 1000) return;
    const requestId = ++nearbyRequestId.current;
    try {
      setIsNearbyLoading(true);
      const response = await getAllNearbyShops(location.latitude, location.longitude);
      if (requestId !== nearbyRequestId.current) return;
      const list = Array.isArray(response) ? response : [];
      setNearbyShops(list);
      setIsNearbyLoading(false);
      await enrichShopsWithMerchantDetails(list, forceRefresh, (updated) => {
        if (requestId === nearbyRequestId.current) setNearbyShops(updated);
      });
      if (requestId === nearbyRequestId.current) nearbyLoaded.current = { key, at: Date.now() };
    } catch (error) {
      console.error('Failed to load nearby shops:', error);
      if (requestId === nearbyRequestId.current) setNearbyShops([]);
    } finally {
      if (requestId === nearbyRequestId.current) setIsNearbyLoading(false);
    }
  };

  /* ================= CATEGORY CLICK HANDLER ================= */

  const handleCategoryClick = (category: Category) => {
    const loc = useLocationStore.getState().location;
    router.push({
      pathname: '/member-shop-list',
      params: {
        categoryId: String(category.id),
        categoryName: category.name,
        source: 'member',
        lat: loc?.latitude ? String(loc.latitude) : '',
        lng: loc?.longitude ? String(loc.longitude) : '',
      },
    });
  };









  const todaySavedAmount = periodTotals.today?.intownSavings ?? 0;
  const monthSavedAmount = periodTotals.thisMonth?.intownSavings ?? 0;
  const yearSavedAmount = periodTotals.thisYear?.intownSavings ?? 0;

  const handleLogout = async () => {
    setShowDropdown(false);
    try {
      const keys = await AsyncStorage.getAllKeys();
      const preserve = new Set(['user_profile_image', 'merchant_profile_image']);
      const keysToRemove = keys.filter((key) => !preserve.has(key));
      if (keysToRemove.length > 0) {
        await AsyncStorage.multiRemove(keysToRemove);
      }
      await logout();
      await new Promise(resolve => setTimeout(resolve, 100));
      router.replace('/');
      setTimeout(() => {
        router.replace('/login');
      }, 500);
    } catch (error) {
      console.error('LOGOUT ERROR:', error);
      router.replace('/login');
    }
  };

  const handleSearch = () => {
    if (searchQuery.trim()) {
      const loc = useLocationStore.getState().location;
      router.push({ pathname: '/member-shop-list', params: { query: searchQuery, source: 'member', lat: loc?.latitude ? String(loc.latitude) : '', lng: loc?.longitude ? String(loc.longitude) : '' } });
    }
  };

  const openDropdown = () => {
    setShowDropdown(true);
    Animated.timing(dropdownAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  const closeDropdown = () => {
    Animated.timing(dropdownAnim, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start(() => setShowDropdown(false));
  };

  const toggleDropdown = () => {
    if (showDropdown) closeDropdown();
    else openDropdown();
  };

  const rawPlan = (user as any)?.membershipPlan;
  const currentPlan =
    rawPlan === 'IT Max' || rawPlan === 'IT Max Plus' ? rawPlan : 'IT Max';

  const memberId = (user as any)?.membershipId || 'ITM-9876-1234';
  const membershipValidTill =
    (user as any)?.membershipValidTill || '31 Dec 2025';

  // -------------- IMAGE PICKER HANDLERS ----------------
  const pickImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission required', 'Please grant photo library permissions to upload a photo.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        allowsEditing: true,
        aspect: [1, 1],
        base64: true,
      });

      // handle new expo result shape (assets)
      const asset = (result as any).assets?.[0];
      const pickedUri = asset?.uri ?? (result as any).uri ?? null;
      const pickedBase64 = asset?.base64 ?? null;

      // ✅ use .canceled (new API), not .cancelled
      if (!result.canceled && pickedUri) {
        await uploadPhotoToServer(pickedUri, pickedBase64);
      }
    } catch (err) {
      console.error('Image pick error', err);
    }
  };

  const fetchLatestCustomerImage = async (inTownId: string | number) => {
    const res = await fetch(`${INTOWN_API_BASE}/s3?customerId=${inTownId}`);
    if (!res.ok) {
      throw new Error(`Image fetch failed: ${res.status}`);
    }
    const data = await res.json();
    const images = Array.isArray(data?.s3ImageUrl) ? data.s3ImageUrl : [];
    if (!images.length) {
      throw new Error('No image URL returned from image fetch.');
    }
    const latestImage = pickPrimaryS3Url(images);
    if (!latestImage) throw new Error('No valid customer profile image returned.');
    await saveProfileImage('customer', latestImage);
    await AsyncStorage.setItem('customer_profile_images', JSON.stringify(images));
    setProfileImage(latestImage);
  };

  const buildImageFormData = async (uri: string, fileName: string) => {
    const formData = new FormData();
    if (Platform.OS === 'web') {
      const response = await fetch(uri);
      const blob = await response.blob();
      formData.append('file', blob, fileName);
    } else {
      formData.append(
        'file',
        {
          uri,
          name: fileName,
          type: 'image/jpeg',
        } as any
      );
    }
    return formData;
  };

  const uploadPhotoToServer = async (uri: string, base64?: string | null) => {
    setUploading(true);
    try {
      const inTownId =
        (await AsyncStorage.getItem('customer_id')) ??
        (user?.id ?? null);
      if (!inTownId) {
        throw new Error('Missing customer id for image upload.');
      }

      const uploadUrl = `${INTOWN_API_BASE}/s3/upload?userType=IN_CUSTOMER&inTownId=${inTownId}`;
      const fileName = `customer_${inTownId}_${Date.now()}.jpg`;
      const formData = await buildImageFormData(uri, fileName);

      const res = await fetch(uploadUrl, {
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
        throw new Error(typeof parsed === 'string' ? parsed : JSON.stringify(parsed));
      }
      const uploadedUrl = Array.isArray(parsed)
        ? parsed[parsed.length - 1]?.url
        : parsed?.url;
      const resolvedImage = uploadedUrl || uri;
      await AsyncStorage.setItem('user_profile_image', resolvedImage);
      setProfileImage(resolvedImage);
      // Do not override with GET s3 response; use upload response URL
    } catch (err) {
      console.error('Upload error', err);
      Alert.alert('Upload failed', 'Unable to update profile image. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // -----------------------------------------------------



  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={['#FFFCF8', '#FFF6EC', '#FFF9F4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
        <ScrollView ref={contentScrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>


          {/* HEADER */}
          <View
            style={styles.header}
            onLayout={({ nativeEvent }) => {
              const { width: frameWidth, height: frameHeight } = nativeEvent.layout;
              setHeaderBackgroundFrame((current) =>
                current.width === frameWidth && current.height === frameHeight
                  ? current
                  : { width: frameWidth, height: frameHeight },
              );
            }}
          >
            <Image
              source={require('../assets/topright.png')}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: headerBackgroundFrame.width,
                height: headerBackgroundFrame.height,
              }}
              resizeMode={isMobileLayout ? 'stretch' : 'cover'}
            />
          
            {/* LOCATION */}
            <TouchableOpacity
              style={styles.locationSection}
              onPress={() => setShowLocationModal(true)}
            >
              <View style={styles.locationIconBox}>
                <Image source={require('../assets/branding/icon.png')} style={{ width: 38, height: 38 }} resizeMode="contain" />
              </View>

              <View style={styles.locationCopy}>
                <View style={styles.locationLabelRow}>
                  <Text style={styles.locationLabel}>INtown</Text>
                  <Ionicons name="location" size={18} color="#E95B0B" />
                </View>
                <View style={styles.locationNameRow}>
                  <Text style={styles.locationName} numberOfLines={1}>
                    {location?.city && !isPlusCode(location.city) && location.city !== getLocationDisplayText()
                      ? `${getLocationDisplayText()}, ${location.city}`
                      : getLocationDisplayText()}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.headerIcons}>
              <NotificationBell iconSize={20} iconColor="#333" buttonStyle={styles.notificationIconBtn} />
              <TouchableOpacity
                style={styles.headerProfileButton}
                onPress={(e) => {
                  e.stopPropagation();
                  toggleDropdown();
                }}
                accessibilityRole="button"
                accessibilityLabel="Profile menu"
              >
                <View style={styles.headerIconBtn}>
                  {profileImage ? (
                    <Image source={{ uri: profileImage }} style={{ width: 36, height: 36, borderRadius: 18 }} resizeMode="contain" />
                  ) : (
                    <Ionicons name="person-outline" size={22} color="#FF8C00" />
                  )}
                </View>
              </TouchableOpacity>
            </View>

          </View>

          {/* Membership Banner */}
          {/* <View style={styles.membershipBanner}>
            <Ionicons name="ribbon-outline" size={18} color="#FF8C00" />
            <View style={{ marginLeft: 8 }}>
              <Text style={styles.membershipBannerTitle}>{currentPlan} Customer</Text>
              <Text style={styles.membershipBannerSubtitle}>
                Enjoy instant savings at partnered local shops.
              </Text>
            </View>
          </View> */}



          {/* SEARCH */}
          <TouchableWithoutFeedback onPress={() => setShowSuggestions(false)}>
            <View style={styles.searchContainer}>
              <LinearGradient
                colors={['#FFC857', '#F36B11']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.searchGradientBorder}
              >
              <View style={styles.searchBox}>
                <Ionicons name="search" size={17} color="#D88A55" style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholder=""
                  value={searchQuery}
                  onChangeText={(text) => {
                    setSearchQuery(text);

                    if (text.trim().length > 0) {
                      const combined = [...SEARCH_ITEMS, ...SEARCH_PRODUCTS];
                      const filtered = combined.filter(item =>
                        item.toLowerCase().includes(text.toLowerCase())
                      );

                      setSuggestions(filtered);
                      setShowSuggestions(true);
                    } else {
                      setShowSuggestions(false);
                    }
                  }}
                  onFocus={() => {
                    setIsSearchFocused(true);
                    router.push('/search');
                  }}
                  onBlur={() => setIsSearchFocused(false)}
                  onSubmitEditing={handleSearch}
                  placeholderTextColor="#9B8170"
                />
                {searchQuery.length === 0 && !isSearchFocused && (
                  <View pointerEvents="none" style={styles.animatedPlaceholder}>
                    <Text style={styles.animatedPlaceholderPrefix}>Search for </Text>
                    <Animated.Text
                      style={[
                        styles.animatedPlaceholderWord,
                        { opacity: placeholderOpacity, transform: [{ translateY: placeholderTranslateY }] },
                      ]}
                    >
                      {placeholderItems[placeholderIndex]}
                    </Animated.Text>
                  </View>
                )}
                {/* MIC / Voice search → opens dedicated search page */}
                <TouchableOpacity
                  style={styles.filterButton}
                  onPress={() => router.push({ pathname: '/search', params: { source: 'member', voice: '1' } })}
                  testID="member-dashboard-mic-btn"
                >
                  <Ionicons name="mic" size={16} color="#E96711" />
                </TouchableOpacity>
                <View style={styles.searchActionDivider} />
                <TouchableOpacity
                  style={styles.filterButton}
                  onPress={() => router.push('/search')}
                  accessibilityRole="button"
                  accessibilityLabel="Open search filters"
                  testID="member-dashboard-search-filter-btn"
                >
                  <Ionicons name="options-outline" size={17} color="#E96711" />
                </TouchableOpacity>
              </View>
              </LinearGradient>
              {showSuggestions && suggestions.length > 0 && (
                <View style={styles.suggestionBox}>
                  {suggestions.map((item, index) => (
                    <TouchableOpacity
                      key={`${item}-${index}`}
                      style={styles.suggestionItem}
                      onPress={() => {
                        setSearchQuery(item);
                        setShowSuggestions(false);

                        router.push({
                          pathname: '/member-shop-list',
                          params: { query: item, source: 'member', lat: useLocationStore.getState().location?.latitude ? String(useLocationStore.getState().location!.latitude) : '', lng: useLocationStore.getState().location?.longitude ? String(useLocationStore.getState().location!.longitude) : '' },
                        });
                      }}
                    >
                      <Ionicons name="search" size={16} color="#666" />
                      <Text style={styles.suggestionText}>{item}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </TouchableWithoutFeedback>

          <CustomerWalletCard balance={walletBalance} unavailable={walletUnavailable} today={todaySavedAmount} month={monthSavedAmount} year={yearSavedAmount} showSavings={false} showMemberBadge={false} balanceLabel="Available Balance" largeBalanceLabel showTapHint={false} showBrandText={false} onOpen={() => router.push('/wallet')} testID="member-dashboard-wallet-link" />

          {/* ===== MEMBER CAROUSEL ===== */}
          {/* <View style={styles.carouselWrapper}>
            <ScrollView
              ref={carouselRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              snapToInterval={SLIDE_WIDTH}
              decelerationRate="fast"
              onMomentumScrollEnd={(e) => {
                const index = Math.round(e.nativeEvent.contentOffset.x / SLIDE_WIDTH);
                setCarouselIndex(index);
              }}
            >
              {MEMBER_CAROUSEL_IMAGES.map((img, index) => (
                <View key={index} style={styles.carouselSlide}>
                  <Image source={img} style={styles.carouselImage} resizeMode="contain" />
                </View>
              ))}
            </ScrollView>
            <View style={styles.carouselDots}>
              {MEMBER_CAROUSEL_IMAGES.map((_, i) => (
                <View key={i} style={[styles.dot, carouselIndex === i && styles.dotActive]} />
              ))}
            </View>
          </View> */}
          {/* === END MEMBER CAROUSEL === */}

          <DealsStrip
            shops={nearbyShops}
            loading={isNearbyLoading}
            onPressShop={async (shop) => {
              trackOfferEvent(shop?.id, 'TAP', 'deals_strip');
              await setNavShop(shop);
              router.push({
                pathname: '/member-shop-details',
                params: { shopId: String(shop.id), categoryId: '', source: 'member' },
              });
            }}
          />

          {/* EXCLUSIVE OFFER BANNER */}
          {/* <View style={styles.offerBanner}>
  <View style={styles.offerTag}>
    <Text style={styles.offerTagText}>EXCLUSIVE OFFER</Text>
  </View>

  <Text style={styles.offerTitle}>Accountability by InTown</Text>

  <Text style={styles.offerSubtitle}>
    Unlock verified savings at 200+ local partners.
  </Text>
</View> */}
          {/* CATEGORIES */}
          <View style={[
            styles.dashboardSection,
            styles.categorySection,
            isMobileLayout && styles.mobileCategorySection,
          ]}
            onLayout={({ nativeEvent }) => {
              const { width: frameWidth, height: frameHeight } = nativeEvent.layout;
              setCategoryBackgroundFrame((current) =>
                current.width === frameWidth && current.height === frameHeight
                  ? current
                  : { width: frameWidth, height: frameHeight },
              );
            }}
          >
            <Image
              source={require('../assets/feature.png')}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: categoryBackgroundFrame.width,
                height: categoryBackgroundFrame.height,
              }}
              resizeMode="stretch"
            />

            <View style={[styles.sectionHeader, { marginTop: 0 }]}>
              <View style={styles.featureHeading}>
                <View style={styles.featureHeadingRow}>
                  <View style={styles.featureBadge}>
                    <Ionicons name="trophy" size={14} color="#FFF4CF" />
                  </View>
                  <Text accessibilityRole="header" style={styles.featureHeadingText}>FAVOURITE CATEGORIES</Text>
                </View>
                <View style={styles.featureHeadingRule}>
                  <View style={styles.featureWaveLines}>
                    {Platform.OS === 'web' ? createElement('svg', {
                      width: 170,
                      height: 12,
                      viewBox: '0 0 170 12',
                      fill: 'none',
                      'aria-hidden': true,
                    },
                    createElement('path', { d: 'M1 8 C24 9 34 3 59 4 C83 5 96 10 119 8 C139 6 151 2 169 3', stroke: '#D85C17', strokeWidth: 1.6 }),
                    createElement('path', { d: 'M5 10 C28 11 43 5 63 6 C86 7 99 11 121 9 C142 7 152 4 167 5', stroke: '#B9A989', strokeWidth: 0.8 }),
                    createElement('path', { d: 'M18 4 C39 6 50 10 74 9 C99 8 111 3 135 4 C148 5 158 7 168 8', stroke: '#C9C0B4', strokeWidth: 0.7 }),
                    createElement('path', { d: 'M34 11 C51 8 63 5 81 5 C100 5 110 9 130 10', stroke: '#E6C978', strokeWidth: 0.6 })) : <>
                      <View style={styles.featureWaveOrange} />
                      <View style={styles.featureWaveGold} />
                      <View style={styles.featureWaveGray} />
                    </>}
                  </View>
                  <Ionicons name="sparkles" size={11} color="#D5A63A" />
                </View>
              </View>
            </View>

            <ScrollView
              ref={categoriesScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={isMobileLayout ? CATEGORY_PAGE_WIDTH : undefined}
              decelerationRate="fast"
              style={{ flexGrow: 0, flexShrink: 0 }}
              contentContainerStyle={[
                styles.categoriesCarouselContent,
                isMobileLayout && styles.mobileCategoriesCarouselContent,
              ]}
              onScrollBeginDrag={stopCategoriesAutoScroll}
            >
              {isMobileLayout ? categoryPages.map((page, pageIndex) => (
                <View key={`page-${pageIndex}`} style={[styles.categoryPage, { width: CATEGORY_PAGE_WIDTH }]}>
                  {[page.slice(0, 3), page.slice(3, 6)].map((row, rowIndex) => (
                    <View key={`row-${rowIndex}`} style={styles.categoryRow}>
                      {row.map((category, columnIndex) => {
                        const index = pageIndex * 6 + rowIndex * 3 + columnIndex;
                        const cardEntry = getCategoryCardEntry(category.id);
                        return (
                          <Animated.View
                            key={category.id}
                            style={{
                              opacity: cardEntry.entrance,
                              transform: [
                                { translateY: cardEntry.entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
                                { translateY: cardEntry.floatY },
                                { scale: cardEntry.pressScale },
                              ],
                            }}
                          >
                            <Pressable
                              style={[styles.categoryCard, styles.mobileCategoryCard, { width: CATEGORY_CARD_WIDTH, marginRight: CATEGORY_CARD_GAP }]}
                              onPress={() => handleCategoryClick(category)}
                              onPressIn={() => animateCategoryInteraction(cardEntry, true)}
                              onPressOut={() => animateCategoryInteraction(cardEntry, false)}
                              onHoverIn={() => animateCategoryInteraction(cardEntry, true)}
                              onHoverOut={() => animateCategoryInteraction(cardEntry, false)}
                              accessibilityRole="button"
                            >
                              <View style={[styles.categoryImageContainer, styles.mobileCategoryImageContainer]}>
                                <Image source={getCategoryImage(category, index)} style={styles.categoryImage} resizeMode="contain" />
                              </View>
                              <Text style={[styles.categoryName, styles.mobileCategoryName]} numberOfLines={2}>{category.name}</Text>
                            </Pressable>
                          </Animated.View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )) : categoryColumns.map((column, columnIndex) => (
                <View key={`col-${columnIndex}`} style={styles.categoryColumn}>
                  {column.map((category, rowIndex) => {
                    const index = columnIndex * 2 + rowIndex;
                    const cardEntry = getCategoryCardEntry(category.id);
                    return (
                      <Animated.View
                        key={category.id}
                        style={{
                          opacity: cardEntry.entrance,
                          transform: [
                            { translateY: cardEntry.entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
                            { translateY: cardEntry.floatY },
                            { scale: cardEntry.pressScale },
                          ],
                        }}
                      >
                        <Pressable
                          style={styles.categoryCard}
                          onPress={() => handleCategoryClick(category)}
                          onPressIn={() => animateCategoryInteraction(cardEntry, true)}
                          onPressOut={() => animateCategoryInteraction(cardEntry, false)}
                          onHoverIn={() => animateCategoryInteraction(cardEntry, true)}
                          onHoverOut={() => animateCategoryInteraction(cardEntry, false)}
                          accessibilityRole="button"
                        >
                          <View style={styles.categoryImageContainer}>
                            <Image source={getCategoryImage(category, index)} style={styles.categoryImage} resizeMode="contain" />
                          </View>
                          <Text style={styles.categoryName} numberOfLines={2}>{category.name}</Text>
                        </Pressable>
                      </Animated.View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </View>

          {/* Quick Actions
          <View style={styles.quickActions}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <View style={styles.actionsGrid}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => router.push('/search')}
              >
                <Ionicons name="search" size={24} color="#FF8C00" />
                <Text style={styles.actionText}>Find Shops</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => router.push('/rewards')}
              >
                <Ionicons name="gift" size={24} color="#FF8C00" />
                <Text style={styles.actionText}>My Rewards</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  contentScrollRef.current?.scrollTo({ y: 0, animated: true });
                }}
              >
                <Ionicons name="card" size={24} color="#FF8C00" />
                <Text style={styles.actionText}>Payment</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  setShowSupportModal(true);
                }}
              >
                <Ionicons name="help-circle" size={24} color="#FF8C00" />
                <Text style={styles.actionText}>Support</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* MERCHANT SHOP LIST CAROUSEL */}
          {nearbyShops.length > 0 && (
            <View style={[styles.dashboardSection, styles.nearbyShopsSection]}>
              <Image
                source={require('../assets/shope.png')}
                style={[StyleSheet.absoluteFillObject, { width: '100%', height: '100%' }]}
                resizeMode="cover"
              />
              <View style={[styles.sectionHeader, { marginTop: 0 }]}>
                <View style={styles.nearbyShopsHeading}>
                  <View style={styles.nearbyShopsCrest}>
                    <Ionicons name="shield" size={27} color="#F0D290" />
                    <Ionicons name="star" size={11} color="#FFF8E8" style={styles.nearbyShopsCrestStar} />
                  </View>
                  <Text accessibilityRole="header" style={styles.nearbyShopsTitle}>INTOWN PRIVILEGE NEARBY SHOPS</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Scroll nearby shops left"
                    style={styles.nearbyScrollButton}
                    onPress={() => {
                      const offset = Math.max(0, nearbyShopsOffsetRef.current - 374);
                      nearbyShopsOffsetRef.current = offset;
                      nearbyShopsListRef.current?.scrollToOffset({ offset, animated: true });
                    }}
                  >
                    <Ionicons name="chevron-back" size={22} color="#FFF8EA" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Scroll nearby shops right"
                    style={styles.nearbyScrollButton}
                    onPress={() => {
                      const offset = Math.min(nearbyShopsMaxOffsetRef.current, nearbyShopsOffsetRef.current + 374);
                      nearbyShopsOffsetRef.current = offset;
                      nearbyShopsListRef.current?.scrollToOffset({ offset, animated: true });
                    }}
                  >
                    <Ionicons name="chevron-forward" size={22} color="#FFF8EA" />
                  </TouchableOpacity>
                </View>
              </View>

              <FlatList
                ref={nearbyShopsListRef}
                horizontal
                nestedScrollEnabled
                directionalLockEnabled
                scrollEnabled
                onScrollBeginDrag={() => {
                  nearbyManualScrollUntilRef.current = Date.now() + 5000;
                }}
                onScrollEndDrag={() => {
                  nearbyManualScrollUntilRef.current = Date.now() + 5000;
                }}
                onMomentumScrollBegin={() => {
                  nearbyManualScrollUntilRef.current = Date.now() + 5000;
                }}
                onLayout={(event) => {
                  nearbyShopsViewportWidthRef.current = event.nativeEvent.layout.width;
                }}
                data={sortSpecialOffersFirst(nearbyShops)}
                keyExtractor={(shop, index) => 'merchant-' + shop.id + '-' + index}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingRight: 16, gap: 14, paddingBottom: 12, alignItems: 'stretch' }}
                initialNumToRender={4}
                maxToRenderPerBatch={4}
                windowSize={5}
                onScroll={(event) => {
                  nearbyShopsOffsetRef.current = event.nativeEvent.contentOffset.x;
                }}
                scrollEventThrottle={32}
                onContentSizeChange={(width) => {
                  nearbyShopsMaxOffsetRef.current = Math.max(0, width - nearbyShopsViewportWidthRef.current);
                }}
                renderItem={({ item: shop, index }) => {
                  return (
                  <NearbyMerchantCard
                    shop={shop}
                    memberStyle
                    testID={`nearby-merchant-${shop.id}-${index}`}
                    onPress={async (s) => {
                      if (hasSpecialOffer(s)) trackOfferEvent(s.id, 'TAP', 'shop_list');
                      await setNavShop(s);
                      router.push({
                        pathname: '/member-shop-details',
                        params: { shopId: String(s.id), categoryId: '', source: 'member' },
                      });
                    }}
                  />
                  );
                }}
              />
            </View>
          )}

          {/* FOOTER */}
          <Footer dashboardType="member" />
        </ScrollView>

        {/* Support Modal */}
        <Modal
          visible={showSupportModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSupportModal(false)}
        >
          <View style={styles.supportModalOverlay}>
            <View style={styles.supportModalContent}>
              <Image
                source={BRAND_LOGO}
                style={styles.supportLogo}
                resizeMode="contain"
              />
              <Text style={styles.supportTitle}>INtown Customer Support</Text>
              <Text style={styles.supportText}>Phone: 9390932585</Text>
              <Text style={styles.supportText}>Email: support@intownlocal.com</Text>
              <TouchableOpacity
                style={styles.supportButton}
                onPress={() => setShowSupportModal(false)}
              >
                <Text style={styles.supportButtonText}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* All Transactions Modal */}
        <Modal
          visible={showAllTransactions}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAllTransactions(false)}
        >
          <View style={styles.transactionsModalOverlay}>
            <View style={styles.transactionsModalContent}>
              <View style={styles.transactionsModalHeader}>
                <Text style={styles.transactionsModalTitle}>All Transactions</Text>
                <TouchableOpacity
                  onPress={() => setShowAllTransactions(false)}
                  style={styles.modalCloseButton}
                >
                  <Ionicons name="close" size={22} color="#666" />
                </TouchableOpacity>
              </View>
              <ScrollView>
                {transactions.length > 0 ? (
                  transactions.map((transaction) => (
                    <TransactionRow
                      key={`all-${transaction.transactionId}`}
                      transaction={transaction}
                    />
                  ))
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="receipt-outline" size={48} color="#CCCCCC" />
                    <Text style={styles.emptyText}>No transactions yet</Text>
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* BACKDROP */}
        {showDropdown && (
          <TouchableWithoutFeedback onPress={closeDropdown}>
            <View style={styles.backdrop} />
          </TouchableWithoutFeedback>
        )}

        {/* MEMBER DROPDOWN PANEL */}
        {showDropdown && (
          <Animated.View
            style={[
              styles.userPanel,
              {
                opacity: dropdownAnim,
                transform: [
                  {
                    translateY: dropdownAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-8, 0],
                    }),
                  },
                ],
              },
            ]}
          >

            <View style={styles.userPanelHeader}>
              {profileImage ? (
                <Image
                  source={getProfileImageSource(profileImage) as any}
                  style={styles.panelAvatar}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.panelAvatarPlaceholder}>
                  <Ionicons name="person" size={22} color="#fff" />
                </View>
              )}


              <View style={{ marginLeft: 10 }}>
                <Text style={styles.userPanelName}>{customerName || user?.name || 'Member'}</Text>
                <Text style={styles.userPanelPhone}>{(user as any)?.phone ?? (user as any)?.email ?? ''}</Text>
                <Text style={styles.userPanelTag}>Plan: {currentPlan}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push({ pathname: '/account' as any, params: { from: 'member' } });
              }}
              accessibilityRole="link"
              accessibilityLabel="Edit profile"
              testID="member-menu-edit-profile-btn"
            >
              <Ionicons name="create-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>Edit Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push('/wallet');
              }}
              testID="member-menu-wallet-btn"
            >
              <Ionicons name="wallet-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>Wallet</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push({ pathname: '/account' as any, params: { from: 'member' } });

              }}
            >
              <Ionicons name="person-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>My Account</Text>
            </TouchableOpacity>

            {/* MY ORDERS */}
            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push('/my-orders' as any);
              }}
              testID="member-menu-my-orders-btn"
            >
              <Ionicons name="receipt-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>My Orders</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.userPanelItem} onPress={() => { closeDropdown(); router.push('/my-bookings'); }}>
              <Ionicons name="calendar-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>My Bookings</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push('/rewards');
              }}
            >
              <Ionicons name="gift-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>My Rewards</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push({ pathname: '/member-card', params: { from: 'customer' } });
              }}
            >
              <Ionicons name="card-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>Privilege Pass</Text>
            </TouchableOpacity>


            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={() => {
                closeDropdown();
                router.push('/register-merchant');
              }}
            >
              <Ionicons name="storefront-outline" size={22} color="#FF8C00" />
              <Text style={styles.userPanelText}>Become a Merchant</Text>
            </TouchableOpacity>








            <TouchableOpacity
              style={styles.userPanelItem}
              onPress={handleLogout}
            >
              <Ionicons name="log-out-outline" size={22} color="#FF0000" />
              <Text style={[styles.userPanelText, { color: '#FF0000' }]}>Logout</Text>
            </TouchableOpacity>
          </Animated.View>
        )}
      </LinearGradient>

      {/* Location Selection Modal */}
      <Modal
        visible={showLocationModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLocationModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.locationModalContainer}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.locationModalOverlay} />
          </TouchableWithoutFeedback>
          <View style={styles.locationModalContent}>
            <View style={styles.locationModalHeader}>
              <Text style={styles.locationModalTitle}>Select Location</Text>
              <TouchableOpacity onPress={() => setShowLocationModal(false)}>
                <Ionicons name="close" size={24} color="#FF8C00" />
              </TouchableOpacity>
            </View>

            {/* Search Input - At the top for visibility */}
            <View style={styles.locationSearchContainer}>
              <Ionicons name="search" size={20} color="#999" />
              <TextInput
                style={styles.locationSearchInput}
                placeholder="Search for area, street name..."
                placeholderTextColor="#999"
                value={locationSearchQuery}
                onChangeText={handleLocationSearch}
                returnKeyType="search"
              />
              {locationSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setLocationSearchQuery('')}>
                  <Ionicons name="close-circle" size={20} color="#999" />
                </TouchableOpacity>
              )}
            </View>

            {isSearchingLocation && (
              <ActivityIndicator size="small" color="#FF8C00" style={{ marginTop: 12 }} />
            )}

            {/* Search Results */}
            {locationSearchResults.length > 0 ? (
              <ScrollView
                style={styles.locationSearchResults}
                keyboardShouldPersistTaps="handled"
              >
                {locationSearchResults.map((item, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.locationSearchItem}
                    onPress={() => handleSelectLocation(item)}
                  >
                    <Ionicons name="location-outline" size={20} color="#666" />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={styles.locationSearchItemName}>{item.name}</Text>
                      <Text style={styles.locationSearchItemAddress} numberOfLines={2}>
                        {item.fullAddress}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.useCurrentLocationBtn}
                  onPress={handleUseCurrentLocation}
                  disabled={isLocationLoading}
                >
                  <Ionicons name="locate" size={20} color="#FF8C00" />
                  <Text style={styles.useCurrentLocationText}>
                    {isLocationLoading ? 'Getting location...' : 'Use Current Location'}
                  </Text>
                  {isLocationLoading && <ActivityIndicator size="small" color="#FF8C00" style={{ marginLeft: 8 }} />}
                </TouchableOpacity>

                {/* Choose on Map */}
                <TouchableOpacity
                  style={styles.chooseOnMapBtn}
                  onPress={() => {
                    setShowLocationModal(false);
                    router.push({ pathname: '/location-picker', params: { returnTo: '/member-dashboard' } });
                  }}
                  testID="member-dashboard-choose-on-map-btn"
                >
                  <Ionicons name="map" size={20} color="#FFFFFF" />
                  <Text style={styles.chooseOnMapBtnText}>Choose on Map</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  dashboardSection: { paddingHorizontal: 18, marginTop: 20 },
  nearbyScrollButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E87524',
    borderWidth: 1.5,
    borderColor: '#C65C16',
  },
  nearbyShopsHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  nearbyShopsCrest: { width: 30, height: 32, alignItems: 'center', justifyContent: 'center' },
  nearbyShopsCrestStar: { position: 'absolute', top: 10 },
  nearbyShopsTitle: { color: '#4A321D', fontFamily: 'serif', fontSize: 17, fontWeight: '800', letterSpacing: 0.15 },
  nearbyShopsSection: {
    marginHorizontal: 12,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
    borderWidth: 1,
    borderColor: '#EABF65',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#D9570D',
  },
  categorySection: {
    position: 'relative',
    marginHorizontal: 12,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 2,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFE5D0',
    backgroundColor: '#FFFAF5',
  },
  mobileCategorySection: {
    paddingBottom: 0,
  },
  container: { 
    flex: 1, 
    backgroundColor: '#FFFCF8',
  },

  header: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 18,
    minHeight: 72,
    overflow: 'hidden',
  },
  rightContainer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  locationTextContainer: {
    marginLeft: 8,
    flex: 1,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF8C00',
    flex: 1,
  },
  welcomeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  profileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 0,
  },
  profileIconButton: {
    borderWidth: 2,
    borderColor: '#FF8C00',
    padding: 4,
    borderRadius: 30,
    marginLeft: 10,
    width: 34,
    textAlign: 'center',
  },
  profileImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FF8C00',
    marginLeft: 10,
  },
  profileInfo: { alignItems: 'flex-end', marginRight: 8 },
  userName: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  userPhone: { fontSize: 10, color: '#666666', marginTop: 2 },

  membershipBanner: {
    marginHorizontal: 16,
    marginVertical: 8,
    backgroundColor: '#FFF3E0',
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  membershipBannerTitle: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  membershipBannerSubtitle: { fontSize: 11, color: '#555' },

  memberCard: {
    margin: 16,
    backgroundColor: '#1A237E',
    borderRadius: 16,
    padding: 16,
  },
  memberCardLeft: { flex: 1 },
  memberCardLabel: { fontSize: 11, color: '#C5CAE9' },
  memberCardValue: { fontSize: 14, fontWeight: '700', color: '#fff' },

  // avatar + upload
  row: { flexDirection: 'row', alignItems: 'center' },
  avatarWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: 'hidden',
    backgroundColor: '#283593',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4C53A1',
  },
  avatar: { width: '100%', height: '100%' },

  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF8C00',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  uploadBtnText: { color: '#fff', fontWeight: '600', marginLeft: 6 },

  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 1,
    paddingBottom: 8,
  },
  searchGradientBorder: {
    height: 36,
    padding: 2,
    borderRadius: 20,
    shadowColor: '#F36B12',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
    elevation: 2,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#FFF0D4',
    paddingHorizontal: 9,
  },
  searchIcon: { marginRight: 7 },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#1A1A1A',
    paddingVertical: 0,
  },
  animatedPlaceholder: {
    position: 'absolute',
    left: 33,
    right: 66,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  animatedPlaceholderPrefix: { color: '#9B8170', fontSize: 13 },
  animatedPlaceholderWord: { color: '#D85C17', fontSize: 13, fontWeight: '500' },
  filterButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  searchActionDivider: {
    width: 1,
    height: 17,
    backgroundColor: '#EBD4C2',
    marginHorizontal: 2,
  },
  section: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 0, color: '#1A1A1A' },

  categoriesAutoScrollContainer: {
    overflow: 'hidden',
  },
  categoriesAutoScrollContent: {
    flexDirection: 'row',
  },
  categoriesCarouselContent: {
    flexDirection: 'row',
    paddingBottom: 12,
    paddingRight: 12,
  },
  mobileCategoriesCarouselContent: {
    paddingBottom: 0,
    paddingRight: 0,
  },
  categoryPage: {
    paddingRight: 0,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  categoryColumn: {
    width: 132,
    marginRight: 12,
    gap: 12,
  },
  categoryCard: {
    width: 132,
    height: 142,
    marginBottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 4,
  },
  categoryImageContainer: {
    width: 108,
    height: 108,
    borderRadius: 54,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 250, 235, 0.82)',
    borderWidth: 3,
    borderColor: '#D5AE63',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#876127',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 5,
    elevation: 3,
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  categoryGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '50%',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  categoryName: {
    color: '#3B2A19',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 18,
    marginTop: 6,
    width: 128,
  },
  mobileCategoryCard: {
    height: 112,
  },
  mobileCategoryImageContainer: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  mobileCategoryName: {
    width: '100%',
    fontSize: 12,
    lineHeight: 15,
    marginTop: 5,
    height: 34,
  },

  summarySection: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 18,
    marginHorizontal: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF8C00',
    paddingVertical: 18,
    marginHorizontal: 6,
    borderRadius: 18,   // bigger rounded curve
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  summaryLabel: {
    ...FontStylesWithFallback.caption,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 6,
  },

  transactionsSection: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 20,
    padding: 20,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  rewardsSection: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 20,
    padding: 18,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  rewardsTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1A1A1A',
  },
  rewardsHeaderLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  rewardsMetricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rewardsMetricCard: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF8F1',
    paddingHorizontal: 6,
    paddingVertical: 12,
    borderRadius: 14,
  },
  rewardsMetricValue: {
    marginTop: 7,
    fontSize: 18,
    fontWeight: '700',
    color: '#28221C',
  },
  rewardsMetricLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '600',
    color: '#777777',
    textAlign: 'center',
  },
  rewardsHistoryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E9E2DA',
  },
  rewardsHistoryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#26211C',
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  featureHeading: { alignSelf: 'flex-start' },
  featureHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  featureBadge: {
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#A83B16',
    borderWidth: 1,
    borderColor: '#E4B64E',
  },
  featureHeadingText: {
    color: '#4A321D',
    fontFamily: 'serif',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  featureHeadingRule: { flexDirection: 'row', alignItems: 'center', marginLeft: 31, marginTop: -2, gap: 3 },
  featureWaveLines: { width: 170, height: 12, justifyContent: 'center', overflow: 'hidden' },
  featureWaveOrange: {
    position: 'absolute', left: 0, right: 0, top: 4, height: 5,
    borderTopWidth: 2, borderTopColor: '#D85C17', borderRadius: 60,
    transform: [{ rotate: '-1deg' }, { skewX: '-20deg' }],
  },
  featureWaveGold: {
    position: 'absolute', left: 7, right: 2, top: 2, height: 7,
    borderTopWidth: 1, borderTopColor: '#D5A63A', borderRadius: 60,
    transform: [{ rotate: '2deg' }, { skewX: '-18deg' }],
  },
  featureWaveGray: {
    position: 'absolute', left: 2, right: 10, top: 6, height: 5,
    borderTopWidth: 1, borderTopColor: 'rgba(120, 112, 100, 0.55)', borderRadius: 60,
    transform: [{ rotate: '-2deg' }, { skewX: '-16deg' }],
  },
  viewAll: {
    color: '#F15A24',
    fontWeight: '700',
    fontSize: 13,
  },
  viewAllText: {
    fontSize: 14,
    color: '#FF8C00',
    fontWeight: '600',
  },
  transactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  transactionLeft: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    flex: 1,
  },
  transactionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  creditIcon: {
    backgroundColor: '#E8F5E9',
  },
  debitIcon: {
    backgroundColor: '#FFEBEE',
  },
  transactionMerchant: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  transactionDate: {
    fontSize: 12,
    color: '#999999',
    marginTop: 2,
  },
  transactionRight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  transactionAmountBlock: {
    alignItems: 'flex-end',
    minWidth: 62,
  },
  transactionAmountLabel: {
    fontSize: 10,
    color: '#999999',
    textTransform: 'uppercase',
  },
  transactionAmountValue: {
    fontSize: 12,
    color: '#1A1A1A',
    fontWeight: '600',
    marginTop: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 15,
    color: '#9E9E9E',
    marginTop: 10,
  },
  quickActions: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 24,
    padding: 16,
    borderRadius: 12,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  actionButton: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 12,
  },
  actionText: {
    fontSize: 12,
    color: '#666666',
    marginTop: 6,
    textAlign: 'center',
  },

  autoScrollContainer: { overflow: 'hidden' },
  autoScrollContent: { flexDirection: 'row' },
  nearbyCarouselContent: {
    paddingRight: 12,
  },

  shopCard: {
    width: 150,
    marginRight: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  shopImagePlaceholder: {
    width: '100%',
    height: 90,
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopImageThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  shopCardName: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginTop: 8 },
  shopCardCategory: { fontSize: 12, color: '#777', marginTop: 2 },
  shopCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  ratingContainer: { flexDirection: 'row', alignItems: 'center' },
  ratingText: { fontSize: 12, marginLeft: 4 },
  distanceContainer: { flexDirection: 'row', alignItems: 'center' },
  distanceText: { fontSize: 12, marginLeft: 4 },

  // Merchant Carousel Card Styles
  merchantCard: {
    width: 220,
    backgroundColor: '#FFF',
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  merchantImageWrapper: {
    width: '100%',
    height: 130,
    position: 'relative',
  },
  merchantImage: {
    width: '100%',
    height: '100%',
  },
  merchantImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFF3E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  merchantCategoryBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(255,138,0,0.9)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  merchantCategoryText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  merchantCardContent: {
    padding: 10,
  },
  merchantName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 2,
  },
  merchantContact: {
    fontSize: 12,
    color: '#888',
    marginBottom: 4,
  },
  merchantInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  merchantInfoText: {
    fontSize: 11,
    color: '#888',
    flex: 1,
  },
  merchantOfferBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  merchantOfferText: {
    fontSize: 11,
    color: '#4CAF50',
    fontWeight: '600',
    flex: 1,
  },

  footer: {
    backgroundColor: '#1A1A1A',
    padding: 24,
    alignItems: 'center',
  },
  footerTagline: { fontSize: 18, color: '#FF8C00', fontWeight: '700', textAlign: 'center' },
  footerDescription: { color: '#ccc', fontSize: 14, textAlign: 'center', marginVertical: 16 },
  footerCopyright: { fontSize: 12, color: '#999' },

  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'transparent',
    zIndex: 999,
  },
  supportModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  supportModalContent: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  supportLogo: {
    width: '60%',
    height: 85,
    resizeMode: 'contain',
    marginBottom: 12,
  },
  supportTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 8,
    textAlign: 'center',
  },
  supportText: {
    fontSize: 14,
    color: '#555',
    marginBottom: 4,
    textAlign: 'center',
  },
  supportButton: {
    marginTop: 16,
    backgroundColor: '#FF8C00',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 10,
  },
  supportButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  transactionsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  transactionsModalContent: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    maxHeight: '80%',
  },
  transactionsModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  transactionsModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dashboardWalletLink: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 12,
    marginTop: 12, padding: 16, borderRadius: 16, borderWidth: 1,
    borderColor: '#FFC99F', backgroundColor: '#FFF',
  },
  dashboardWalletIcon: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFF5EB',
    alignItems: 'center', justifyContent: 'center',
  },
  dashboardWalletTitle: { color: '#061735', fontSize: 13, fontWeight: '500' },
  dashboardWalletBalance: { color: '#061735', fontSize: 16, fontWeight: '700', marginTop: 3 },
  dashboardWalletButton: { backgroundColor: '#FF720D', borderRadius: 24, paddingHorizontal: 15, paddingVertical: 9 },
  dashboardWalletButtonText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  userPanel: {
    position: 'absolute',
    top: 70,
    right: 16,
    width: 280,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 2000,
  },

  userPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  userPanelName: { fontSize: 14, fontWeight: '700' },
  userPanelPhone: { fontSize: 12, color: '#888', marginTop: 2 },
  userPanelTag: { fontSize: 12, color: '#FF8C00', marginTop: 2, fontWeight: '600' },

  userPanelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  userPanelText: { fontSize: 15, marginLeft: 12, color: '#333' },
  suggestionBox: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#eee',
    overflow: 'hidden',
    zIndex: 20,
  },
  suggestionItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f2f2f2',
  },
  suggestionText: {
    fontSize: 15,
    color: '#333',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#999',
    marginVertical: 8,
  },
  avatarButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
  },

  headerAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },

  headerAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
    backgroundColor: '#FF8C00',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },

  panelAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FF8C00',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ===== MEMBER CAROUSEL STYLES =====
  carouselWrapper: { marginTop: 12, marginBottom: 8 },
  carouselSlide: { width: SLIDE_WIDTH, alignItems: 'center' },
  carouselImage: {
    width: SLIDE_WIDTH - 32,
    maxHeight: 'fit-content' as any,
    minHeight: 140,
    borderRadius: 12,
    backgroundColor: '#eee',
  },
  carouselDots: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 8, backgroundColor: '#ddd', marginHorizontal: 4 },
  dotActive: { backgroundColor: '#FF8C00' },
  // ================================

  // Location Modal Styles
  locationModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationModalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  locationModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    width: '90%',
    maxWidth: 500,
    height: '75%',
    minHeight: 300,
  },
  locationModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  locationModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  useCurrentLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  useCurrentLocationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF8C00',
    marginLeft: 12,
  },
  chooseOnMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF8C00',
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    gap: 8,
  },
  chooseOnMapBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  currentLocationDisplay: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#E8F5E9',
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  currentLocationArea: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  currentLocationFull: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  locationDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  locationDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E0E0E0',
  },
  locationDividerText: {
    marginHorizontal: 16,
    fontSize: 12,
    color: '#999',
    fontWeight: '600',
  },
  locationSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  locationSearchInput: {
    flex: 1,
    fontSize: 16,
    marginLeft: 12,
    color: '#333',
    paddingVertical: 0,
  },
  locationSearchResults: {
    maxHeight: 250,
    marginTop: 8,
  },
  locationSearchItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  locationSearchItemName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  locationSearchItemAddress: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  normalText: {
    fontWeight: 'normal',
    color: '#666',
  },
  offerBanner: {
    backgroundColor: '#FF7A00',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 10,
    padding: 18,
    borderRadius: 18,
  },

  offerTag: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginBottom: 8,
  },

  offerTagText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },

  offerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },

  offerSubtitle: {
    color: '#fff',
    fontSize: 14,
    opacity: 0.95,
  },
  locationSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  locationCopy: { flex: 1, minWidth: 0 },

  locationIconBox: {
    flexShrink: 0,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  locationLabel: {
    fontSize: 18,
    lineHeight: 21,
    color: '#E95B0B',
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  locationLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  locationNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },

  locationName: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '600',
    color: '#5C4A3E',
  },
  locationCityText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 1,
  },

  headerIcons: {
    position: 'relative',
    zIndex: 5,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },

  headerIconBtn: {
    zIndex: 5,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "#FF8C00",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 0,
    backgroundColor: "#fff",
  },
  headerProfileButton: { alignItems: 'center', marginLeft: 10 },
  notificationIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },



});
