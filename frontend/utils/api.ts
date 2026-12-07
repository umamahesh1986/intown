import axios from "axios";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { isSpecialOfferImageName, isSpecialOfferImageUrl, specialOfferImageFileName } from "./specialOffer";
import { merchantRecord } from './merchantProfile';
import { referralNumber } from './referralRegistration';
import { intownApiBaseUrl } from './apiBaseUrl';

// ==========================================================================
// ==========================================================================
// API ENVIRONMENT RESOLUTION
//   • Local (`expo start`, `expo run:*`) and EAS `development` / `preview`
//     builds (EXPO_PUBLIC_ENV=dev) → DEV API (https://devapi.intownlocal.com).
//     `__DEV__` bundles never hit production.
//   • EAS `production` build (EXPO_PUBLIC_ENV=production, release bundle)
//     → PRODUCTION API (https://api.intownlocal.com).
//   • EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_OTP_API_BASE_URL may override the
//     host for non-production builds only (e.g. a local backend).
// ==========================================================================
const PROD_BASE = 'https://api.intownlocal.com';
const DEV_BASE = 'https://devapi.intownlocal.com';

const envName = (process.env.EXPO_PUBLIC_ENV || '').trim().toLowerCase();
const isDevBundle = typeof __DEV__ !== 'undefined' && __DEV__;
export const IS_PRODUCTION_API = !isDevBundle && (envName === 'production' || envName === 'prod');

const isProdHost = (url: string) => /(^|\/\/)api\.intownlocal\.com/i.test(url);

const nonProdOverride = (value?: string) => {
  const v = (value || '').trim();
  return v && !isProdHost(v) ? v.replace(/\/+$/, '') : '';
};

const resolvedBaseUrl = IS_PRODUCTION_API
  ? PROD_BASE
  : nonProdOverride(process.env.EXPO_PUBLIC_API_BASE_URL) || DEV_BASE;
const resolvedOtpBase = IS_PRODUCTION_API
  ? `${PROD_BASE}/IN`
  : nonProdOverride(process.env.EXPO_PUBLIC_OTP_API_BASE_URL) || `${DEV_BASE}/IN`;

const BASE_URL = resolvedBaseUrl;
export const INTOWN_API_BASE = intownApiBaseUrl(BASE_URL);
const INPOINTS_API_BASE_URL = IS_PRODUCTION_API
  ? PROD_BASE
  : nonProdOverride(process.env.EXPO_PUBLIC_INPOINTS_API_BASE_URL) || BASE_URL;
export const INPOINTS_API_BASE = intownApiBaseUrl(INPOINTS_API_BASE_URL);

const OTP_API_BASE = resolvedOtpBase;

// Log which environment we're hitting (helps confirm on-device the right
// URL is being used). Safe to strip in production if noisy.
try {
  // eslint-disable-next-line no-console
  console.log(`[intown-api] env=${IS_PRODUCTION_API ? 'PRODUCTION' : 'DEV'} (__DEV__=${String(isDevBundle)}, EXPO_PUBLIC_ENV=${envName || 'unset'}) base=${BASE_URL} otp=${OTP_API_BASE}`);
} catch {}

/* ===============================
   CUSTOM OTP APIs (No Firebase)
================================ */

export const sendOtpApi = async (mobileNumber: string) => {
  try {
    const response = await axios.post(`${OTP_API_BASE}/otp/`, {
      mobileNumber,
    }, { timeout: 15000 });
    return response.data;
  } catch (error: any) {
    if (error.response) {
      throw { message: error.response.data?.message || "Failed to send OTP" };
    } else if (error.request) {
      throw { message: "Network error. Please check your connection." };
    }
    throw { message: error.message || "Failed to send OTP" };
  }
};

export const verifyOtpApi = async (mobileNumber: string, otpCode: string) => {
  try {
    const response = await axios.post(`${OTP_API_BASE}/otp/verify`, {
      mobileNumber,
      otpCode,
    }, { timeout: 15000 });
    return response.data;
  } catch (error: any) {
    if (error.response) {
      const data = error.response.data;
      if (data?.success === false) {
        throw { message: data.message || "OTP verification failed. Invalid or expired OTP." };
      }
      throw { message: data?.message || "OTP verification failed" };
    } else if (error.request) {
      throw { message: "Network error. Please check your connection." };
    }
    throw { message: error.message || "OTP verification failed" };
  }
};


/* ===============================
   BASE URL RESOLUTION
================================ */

// Android emulator → 10.0.2.2
// iOS simulator / web → localhost
const LOCAL_BACKEND =
  Platform.OS === "android"
    ? "http://10.0.2.2:8001"
    : "http://localhost:8001";

export const BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL || LOCAL_BACKEND;

const EXTERNAL_API =
  "http://intownlocal.us-east-1.elasticbeanstalk.com/it";

/* ===============================
   AXIOS INSTANCES
================================ */

export const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  timeout: 10000, // 10 seconds
  headers: {
    "Content-Type": "application/json",
  },
});

export const externalApi = axios.create({
  baseURL: EXTERNAL_API,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

/* ===============================
   HELPER: NETWORK ERROR CHECK
================================ */
const isNetworkError = (error: any) => {
  return (
    !error.response &&
    (error.message === "Network Error" ||
      error.code === "ECONNABORTED")
  );
};

/* ===============================
   AUTH APIs
================================ */

export const sendOTP = async (phone: string) => {
  try {
    const response = await api.post("/send-otp", { phone });
    return response.data;
  } catch (error: any) {
    console.warn("sendOTP API failed:", error.message);

    // ✅ Offline / backend-down fallback
    if (isNetworkError(error)) {
      return {
        success: true,
        message: "OTP sent successfully (offline mode)",
        otp: "1234",
      };
    }

    throw error;
  }
};

export const verifyOTP = async (phone: string, otp: string) => {
  try {
    const response = await api.post("/verify-otp", { phone, otp });
    return response.data;
  } catch (error: any) {
    console.warn("verifyOTP API failed:", error.message);

    // ✅ Offline fallback
    if (isNetworkError(error)) {
      if (otp === "1234") {
        return {
          success: true,
          message: "OTP verified successfully (offline mode)",
          user: {
            id: `user_${Date.now()}`,
            name: "Test User",
            phone,
            email: `${phone}@test.com`,
            userType: "user",
          },
          token: `token_${Date.now()}`,
        };
      }

      return {
        success: false,
        message: "Invalid OTP",
      };
    }

    throw error;
  }
};

/* ===============================
   SHOPS & MASTER DATA
================================ */

export const getShops = async (
  lat: number,
  lng: number,
  category?: string
) => {
  const params: any = { lat, lng };
  if (category) params.category = category;

  const response = await api.get("/shops", { params });
  return response.data;
};

export const getPlans = async () => {
  try {
    const response = await api.get("/plans");
    return response.data;
  } catch (error: any) {
    console.warn("getPlans API failed:", error.message);
    return [];
  }
};



/* ===============================
   CUSTOMER REGISTRATION API
================================ */

// INTOWN_API_BASE is defined at top of file

export const registerMember = async (memberData: any) => {
  try {
    
    // Prepare payload - ensure phone number is clean
    let cleanPhone = memberData.phoneNumber?.replace(/\D/g, "") || "";
    if (cleanPhone.startsWith("91") && cleanPhone.length > 10) {
      cleanPhone = cleanPhone.substring(2);
    }
    
    const payload = {
      contactName: memberData.contactName,
      ...(memberData.email?.trim() ? { email: memberData.email.trim() } : {}),
      phoneNumber: cleanPhone,
      pincode: memberData.pincode,
      address: memberData.address || '',
      latitude: memberData.location?.latitude,
      longitude: memberData.location?.longitude,
      images: memberData.images || [],
      referredBy: referralNumber(memberData.referredBy),
      isPrivileged: true,
      userType: "IN_CUSTOMER",
    };
    
    
    const response = await axios.post(`${INTOWN_API_BASE}/customer/`, payload, {
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
      },
    });
    
    return response.data;
  } catch (error: any) {
    
    // Return error details for proper handling
    if (error.response) {
      // Server responded with error status
      throw {
        message: error.response.data?.message || error.response.data?.error || "Registration failed",
        status: error.response.status,
        data: error.response.data,
      };
    } else if (error.request) {
      // Request made but no response
      throw {
        message: "Network error. Please check your connection and try again.",
        networkError: true,
      };
    } else {
      // Something else happened
      throw {
        message: error.message || "An unexpected error occurred",
      };
    }
  }
};

/* ===============================
   MERCHANT REGISTRATION API
================================ */

export const registerMerchant = async (merchantData: any) => {
  try {
    
    // Prepare payload - ensure phone number is clean
    let cleanPhone = merchantData.phoneNumber?.replace(/\D/g, "") || "";
    if (cleanPhone.startsWith("91") && cleanPhone.length > 10) {
      cleanPhone = cleanPhone.substring(2);
    }
    
    const payload = {
      businessName: merchantData.businessName,
      contactName: merchantData.contactName,
      businessCategory: merchantData.businessCategory,
      description: merchantData.description,
      fromYears: merchantData.fromYears,
      yearsInBusiness: merchantData.yearsInBusiness ?? merchantData.fromYears,
      branchesOfBusiness: merchantData.branchesOfBusiness,
      branches: merchantData.branches ?? merchantData.branchesOfBusiness,
      email: merchantData.email,
      phoneNumber: cleanPhone,
      pincode: merchantData.pincode,
      userType: 'IN_MERCHANT',
      platform: 'IOS',
      latitude: merchantData.location?.latitude ?? merchantData.latitude ?? null,
      longitude: merchantData.location?.longitude ?? merchantData.longitude ?? null,
      address: merchantData.address,
      referredBy: referralNumber(merchantData.referredBy ?? merchantData.introducedBy),
      subscriptionPlan: merchantData.subscriptionPlan,
      isPickupEnabled: merchantData.isPickupEnabled === true,
      isSlotBookingEnabled: merchantData.isSlotBookingEnabled === true,
      pickAtShopAvailable: merchantData.isPickupEnabled === true,
      slotBookingAvailable: merchantData.isSlotBookingEnabled === true,
      images: merchantData.images || [],
      shopImages: merchantData.shopImages || merchantData.images || [],
      categoryList: merchantData.categoryList || [],
      productIds: merchantData.productIds || [],
      productNames: merchantData.productNames || [],
      openAt: merchantData.openAt || '',
      closeAt: merchantData.closeAt || '',
      breakStartAt: merchantData.breakStartAt || '',
      breakEndAt: merchantData.breakEndAt || '',
      weekOff: Array.isArray(merchantData.weekOffList)
        ? merchantData.weekOffList
        : Array.isArray(merchantData.weekOff)
          ? merchantData.weekOff
          : typeof merchantData.weekOff === 'string' && merchantData.weekOff
            ? merchantData.weekOff.split(',').map((day: string) => day.trim()).filter((day: string) => day && day !== 'None')
            : [],
      weekOffText: merchantData.weekOffText ?? (typeof merchantData.weekOff === 'string' ? merchantData.weekOff : ''),
      openTime: merchantData.openTime ?? merchantData.openAt ?? '',
      closeTime: merchantData.closeTime ?? merchantData.closeAt ?? '',
      breakStart: merchantData.breakStart ?? merchantData.breakStartAt ?? '',
      breakEnd: merchantData.breakEnd ?? merchantData.breakEndAt ?? '',
      weekOffList: Array.isArray(merchantData.weekOff)
        ? merchantData.weekOff
        : typeof merchantData.weekOff === 'string' && merchantData.weekOff
          ? merchantData.weekOff.split(',').map((day: string) => day.trim()).filter(Boolean)
          : [],
      discountAmount: merchantData.discountAmount,
      bankAccountName: merchantData.bankAccountName ?? merchantData.bankDetails?.accountHolderName,
      bankAccountNumber: merchantData.bankAccountNumber ?? merchantData.bankDetails?.accountNumber,
      bankIfsc: merchantData.bankIfsc ?? merchantData.bankDetails?.ifscCode,
      bankDetails: merchantData.bankDetails,
      agreedToTerms: merchantData.agreedToTerms ?? merchantData.termsAccepted,
      termsAccepted: merchantData.termsAccepted ?? merchantData.agreedToTerms,
      termsAcceptedAt: merchantData.termsAcceptedAt,
      termsVersion: merchantData.termsVersion,
      privacyConsent: merchantData.privacyConsent,
      joiningFee: merchantData.joiningFee,
      joiningFeePaid: merchantData.joiningFeePaid,
      razorpayPaymentId: merchantData.razorpayPaymentId,
      razorpayOrderId: merchantData.razorpayOrderId,
      razorpaySignature: merchantData.razorpaySignature,
      specialOffers: merchantData.specialOffers || [],
    };
    
    
    const response = await axios.post(`${INTOWN_API_BASE}/merchants/register`, payload, {
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
      },
    });
    
    return response.data;
  } catch (error: any) {
    
    // Return error details for proper handling
    if (error.response) {
      // Server responded with error status
      throw {
        message: error.response.data?.message || error.response.data?.error || "Registration failed",
        status: error.response.status,
        data: error.response.data,
      };
    } else if (error.request) {
      // Request made but no response
      throw {
        message: "Network error. Please check your connection and try again.",
        networkError: true,
      };
    } else {
      // Something else happened
      throw {
        message: error.message || "An unexpected error occurred",
      };
    }
  }
};

/* ===============================
   PAYMENT (MOCK)
================================ */

export const processPayment = async (paymentData: any) => {
  console.log("Processing payment (mock):", paymentData);

  return {
    success: true,
    transactionId: `TXN${Date.now()}`,
    message: "Payment successful",
    savings: paymentData.amount * 0.1,
  };
};

/* ===============================
   USER SEARCH API (After OTP Verification)
================================ */

export interface UserSearchResponse {
  userType?: string;
  user?: any;
  customer?: any;
  merchant?: any;
  [key: string]: any;
}

export const searchUserByPhoneAtBase = async (
  phoneNumber: string,
  apiBase: string,
): Promise<UserSearchResponse> => {
  const cleanPhone = phoneNumber.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  if (cleanPhone.length !== 10) {
    throw new Error("A valid 10-digit phone number is required for customer lookup.");
  }

  const response = await axios.get(`${apiBase}/search/${cleanPhone}`, {
    timeout: 30000,
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
  });
  return response.data;
};

export const resolveInPointsCustomerId = async (phoneNumber: string): Promise<string> => {
  const normalizedPhone = phoneNumber.replace(/\D/g, '').slice(-10);
  if (normalizedPhone.length !== 10) {
    throw new Error('A valid signed-in customer phone number is not available.');
  }

  const customerResponse = await searchUserByPhoneAtBase(normalizedPhone, INPOINTS_API_BASE);
  const customerId = customerResponse?.customer?.id;
  const numericId = Number(customerId);
  if (customerId == null || !Number.isSafeInteger(numericId) || numericId <= 0) {
    throw new Error('The INCoins customer lookup did not return a valid customer ID.');
  }

  return String(numericId);
};

export const searchUserByPhone = async (phoneNumber: string): Promise<UserSearchResponse> => {
  try {
    // Clean phone number - remove +91 or 91 prefix if present
    let cleanPhone = phoneNumber.replace(/\D/g, "");
    if (cleanPhone.startsWith("91") && cleanPhone.length > 10) {
      cleanPhone = cleanPhone.substring(2);
    }
    
    const apiUrl = `${INTOWN_API_BASE}/search/${cleanPhone}`;
    console.log("=== SEARCH USER API CALL ===");
    console.log("Phone (cleaned):", cleanPhone);
    console.log("API URL:", apiUrl);
    console.log("Platform:", Platform.OS);
    
    const data = await searchUserByPhoneAtBase(phoneNumber, INTOWN_API_BASE);
    
    console.log("=== API SUCCESS ===");
    console.log("User search response:", JSON.stringify(data, null, 2));
    return data;
  } catch (error: any) {
    console.error("=== API ERROR ===");
    console.error("Error name:", error.name);
    console.error("Error message:", error.message);
    console.error("Error code:", error.code);
    
    // Detailed error logging for debugging mobile network issues
    if (error.response) {
      // Server responded with error status
      console.error("Response status:", error.response.status);
      console.error("Response data:", JSON.stringify(error.response.data, null, 2));
    } else if (error.request) {
      // Request was made but no response received (Network Error)
      console.error("No response received - Network Error");
      console.error("Request URL:", error.config?.url);
      console.error("Request timeout:", error.config?.timeout);
      console.error("This may be due to:");
      console.error("  1. No internet connection on device");
      console.error("  2. Server unreachable from device network");
      console.error("  3. SSL/TLS certificate issues");
      console.error("  4. CORS issues (web only)");
    } else {
      console.error("Error setting up request:", error.message);
    }
    
    // Return empty response on error - user will be treated as new user
    return {
      userType: 'new_user',
      user: null,
      customer: null,
      merchant: null,
    };
  }
};

/* ===============================
   DETERMINE USER ROLE & DASHBOARD
   Based on userType from API response:
   - "new_user" or empty → /user-dashboard
   - "in_Customer" → /member-dashboard
   - "in_Merchant" → /merchant-dashboard
   - Both customer & merchant → /dual-dashboard
================================ */

export type UserRole = 'user' | 'customer' | 'merchant' | 'dual' | 'new';

export interface RoleInfo {
  role: UserRole;
  dashboard: string;
  userType: string;
  userData: UserSearchResponse;
}

export const determineUserRole = (response: UserSearchResponse): RoleInfo => {
  const userType = response.userType || '';
  
  console.log("Determining role from userType:", userType);
  console.log("Full response:", JSON.stringify(response, null, 2));
  
  // Check userType field first
  if (userType) {
    const lowerUserType = userType.toLowerCase();
    
    // Check for merchant
    if (lowerUserType === 'in_merchant' || lowerUserType.includes('merchant')) {
      // Check if also customer (dual role)
      if (response.customer && Object.keys(response.customer).length > 0) {
        return {
          role: 'dual',
          dashboard: '/dual-dashboard',
          userType: userType,
          userData: response,
        };
      }
      return {
        role: 'merchant',
        dashboard: '/merchant-dashboard',
        userType: userType,
        userData: response,
      };
    }
    
    // Check for customer
    if (lowerUserType === 'in_customer' || lowerUserType.includes('customer')) {
      // Check if also merchant (dual role)
      if (response.merchant && Object.keys(response.merchant).length > 0) {
        return {
          role: 'dual',
          dashboard: '/dual-dashboard',
          userType: userType,
          userData: response,
        };
      }
      return {
        role: 'customer',
        dashboard: '/member-dashboard',
        userType: userType,
        userData: response,
      };
    }
    
    // New user or unknown type
    if (lowerUserType === 'new_user' || lowerUserType === 'new' || lowerUserType === 'user') {
      return {
        role: 'new',
        dashboard: '/user-dashboard',
        userType: userType,
        userData: response,
      };
    }
  }
  
  // Fallback: Check object presence
  const hasCustomer = response.customer && Object.keys(response.customer).length > 0;
  const hasMerchant = response.merchant && Object.keys(response.merchant).length > 0;
  
  if (hasCustomer && hasMerchant) {
    return {
      role: 'dual',
      dashboard: '/dual-dashboard',
      userType: 'dual',
      userData: response,
    };
  }
  
  if (hasMerchant) {
    return {
      role: 'merchant',
      dashboard: '/merchant-dashboard',
      userType: 'in_Merchant',
      userData: response,
    };
  }
  
  if (hasCustomer) {
    return {
      role: 'customer',
      dashboard: '/member-dashboard',
      userType: 'in_Customer',
      userData: response,
    };
  }
  
  // Default: New user
  return {
    role: 'new',
    dashboard: '/user-dashboard',
    userType: 'new_user',
    userData: response,
  };
};

/* ===============================
   MEMBER SEARCH  API
================================ */

// 🔍 SEARCH PRODUCTS / CATEGORIES (REAL API)
export const searchByProductNames = async (
  productName: string,
  latitude: number,
  longitude: number
) => {
  const url =
    `${INTOWN_API_BASE}/search/by-product-names` +
    `?productNames=${encodeURIComponent(productName)}` +
    `&customerLatitude=${latitude}` +
    `&customerLongitude=${longitude}`;

  console.log('[API] searchByProductNames:', url);

  const response = await axios.get(url, { timeout: 30000 });
  console.log('[API] searchByProductNames result:', Array.isArray(response.data) ? `${response.data.length} items` : typeof response.data);
  return response.data;
};





/* ===============================
   MERCHANT CATEGORY  API
================================ */

export const getCategories = async (forRegistration: boolean = false) => {
  try {
    const response = await fetch(`${INTOWN_API_BASE}/categories/?forRegistration=${forRegistration}`);
    if (!response.ok) {
      console.warn('getCategories: API returned status', response.status);
      return [];
    }
    const data = await response.json();
    console.log('getCategories: loaded', Array.isArray(data) ? data.length : 0, 'categories (forRegistration=' + forRegistration + ')');
    return data;
  } catch (error: any) {
    console.warn('getCategories failed:', error.message);
    return [];
  }
};


/* ===============================
   MERCHANT CATEGORY-PRODUCT  API
================================ */

// Normalized product returned by all product APIs.
// Handles both the flat legacy shape ([{id, name, s3ImageUrl?}]) AND the
// grouped shape returned by /IN/products/ (keys: LooseByWeight_KG_Grams,
// LooseByVolume_ML_Liters, Packaged_PiecePack — each with unit_options + products[]).
export interface NormalizedProduct {
  id: number;
  name: string;
  s3ImageUrl?: string | null;
  groupType?: string;
  unitOptions?: string[];
}

/**
 * Flattens any product API response into a flat array of NormalizedProduct.
 * - Grouped dict → walks all top-level groups whose values have `products[]`.
 * - Flat array → returned as-is (with fields preserved).
 * - `data`-wrapped payload → unwrapped first.
 * "custom (...)" unit_options are stripped so the caller only sees fixed units.
 */
export const flattenGroupedProducts = (raw: any): NormalizedProduct[] => {
  if (!raw) return [];
  const payload = raw?.data && !Array.isArray(raw) && (raw?.data?.products || Array.isArray(raw?.data))
    ? raw.data
    : raw;

  const stripCustomUnits = (units: string[] | undefined) =>
    Array.isArray(units) ? units.filter((u) => !/^custom/i.test(String(u).trim())) : [];

  // Case 0: NEW merchant-scoped shape — { categories: [{ products: [{productId, productName, catalogGroup, unitOptions, ...}] }] }
  if (payload && typeof payload === 'object' && Array.isArray((payload as any).categories)) {
    const out: NormalizedProduct[] = [];
    (payload as any).categories.forEach((cat: any) => {
      if (!cat || !Array.isArray(cat.products)) return;
      cat.products.forEach((p: any) => {
        if (!p) return;
        const id = p.productId ?? p.id;
        const name = p.productName ?? p.name;
        if (id === undefined || name === undefined) return;
        out.push({
          id: Number(id),
          name: String(name),
          s3ImageUrl: p.s3ImageUrl ?? null,
          groupType: p.catalogGroup ?? p.groupType,
          unitOptions: stripCustomUnits(p.unitOptions),
        });
      });
    });
    return out;
  }

  // Case 1: flat array
  if (Array.isArray(payload)) {
    return payload
      .filter((p: any) => p && typeof p === 'object' && (p.id !== undefined) && (p.name !== undefined))
      .map((p: any) => ({
        id: Number(p.id),
        name: String(p.name),
        s3ImageUrl: p.s3ImageUrl ?? null,
        groupType: p.groupType,
        unitOptions: Array.isArray(p.unitOptions) ? p.unitOptions : undefined,
      }));
  }

  // Case 2: legacy grouped dict
  if (typeof payload === 'object') {
    const out: NormalizedProduct[] = [];
    Object.keys(payload).forEach((key) => {
      const group = payload[key];
      if (!group || typeof group !== 'object' || !Array.isArray(group.products)) return;
      const rawUnits: string[] = Array.isArray(group.unit_options) ? group.unit_options : [];
      const unitOptions = stripCustomUnits(rawUnits);
      (group.products as any[]).forEach((p: any) => {
        if (p && (p.id !== undefined) && (p.name !== undefined)) {
          out.push({
            id: Number(p.id),
            name: String(p.name),
            s3ImageUrl: p.s3ImageUrl ?? null,
            groupType: key,
            unitOptions,
          });
        }
      });
    });
    return out;
  }

  return [];
};

export const getProductsByCategory = async (categoryId: number): Promise<NormalizedProduct[]> => {
  const response = await fetch(
    `${INTOWN_API_BASE}/products/by-category/${categoryId}`
  );

  if (!response.ok) {
    throw new Error('Failed to fetch products');
  }

  const raw = await response.json();
  return flattenGroupedProducts(raw);
};

// Fetch products for the Order modal.
// merchantId is sent as a URL query param; backend returns only that merchant's selected products.
export const getAllProducts = async (
  params?: { merchantId?: number | string | null },
): Promise<NormalizedProduct[]> => {
  const merchantIdQs =
    params?.merchantId !== undefined && params?.merchantId !== null && params.merchantId !== ''
      ? `?merchantId=${encodeURIComponent(String(params.merchantId))}`
      : '';
  const url = `${INTOWN_API_BASE}/products/all-products-grouping${merchantIdQs}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Failed to fetch products (${response.status})`);
  const raw = await response.json();
  return flattenGroupedProducts(raw);
};

/* ===============================
   PICKUP ORDERS  API
================================ */

export interface PickupOrderItem {
  id?: number;
  productName: string;
  quantity: string;
}

export type PickupOrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PICKUP_READY'
  | 'COMPLETED'
  | 'ENDED'
  | string;

export interface PickupOrder {
  pendingINcoins?: number | string | null;
  pointsEarned?: number | string | null;
  inCoins?: number | string | null;
  transaction?: { pointsEarned?: number | string | null } | null;
  pickup_id: string;
  customerId: number;
  merchantId: number;
  customerName?: string;
  merchantName?: string;
  status: PickupOrderStatus;
  endReason?: string | null;
  respondBy?: string | null;
  acceptedAt?: string | null;
  packedAt?: string | null;
  customerReceivedAt?: string | null;
  merchantDeliveredAt?: string | null;
  completedAt?: string | null;
  endedAt?: string | null;
  items: PickupOrderItem[];
  orderType?: 'PICKUP' | 'DELIVERY' | string;
  createdAt?: string;
}

export const getCustomerPickupOrders = async (
  customerId: number | string,
  status?: PickupOrderStatus,
): Promise<PickupOrder[]> => {
  const qs = status ? `?status=${encodeURIComponent(String(status).toUpperCase())}` : '';
  const res = await fetch(`${INTOWN_API_BASE}/customers/${customerId}/pickup-orders${qs}`);
  if (!res.ok) throw new Error(`Failed to fetch customer orders (${res.status})`);
  const data = await res.json();
  return Array.isArray(data) ? data : Array.isArray((data as any)?.data) ? (data as any).data : [];
};

export const getMerchantPickupOrders = async (
  merchantId: number | string,
  status?: PickupOrderStatus,
): Promise<PickupOrder[]> => {
  const qs = status ? `?status=${encodeURIComponent(String(status).toUpperCase())}` : '';
  const res = await fetch(`${INTOWN_API_BASE}/merchants/${merchantId}/pickup-orders${qs}`);
  if (!res.ok) throw new Error(`Failed to fetch merchant orders (${res.status})`);
  const data = await res.json();
  return Array.isArray(data) ? data : Array.isArray((data as any)?.data) ? (data as any).data : [];
};

export const getMerchantPickupOrderById = async (
  merchantId: number | string,
  pickupId: string,
): Promise<PickupOrder | null> => {
  const res = await fetch(
    `${INTOWN_API_BASE}/merchants/${merchantId}/pickup-orders/${encodeURIComponent(pickupId)}`
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Failed to fetch order details (${res.status})`);
  }
  return res.json();
};

// Merchant action verbs accepted by PUT /IN/merchants/{m}/pickup-orders/{p}
export type PickupOrderAction = 'ACCEPT' | 'REJECT' | 'PICKUP_READY';

// Perform a merchant action on an order (ACCEPT / REJECT / PICKUP_READY).
// Endpoint: PUT /IN/merchants/{merchantId}/pickup-orders/{pickup_id}
// Body: { action: "ACCEPT" | "REJECT" | "PICKUP_READY" }
export const performMerchantOrderAction = async (
  merchantId: number | string,
  pickupId: string,
  action: PickupOrderAction,
): Promise<PickupOrder | { ok: boolean; message?: string }> => {
  const res = await fetch(
    `${INTOWN_API_BASE}/merchants/${merchantId}/pickup-orders/${encodeURIComponent(pickupId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: '*/*' },
      body: JSON.stringify({ action }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data && (data.message || data.error)) || `Action failed (${res.status})`);
  }
  return data;
};

// Mark a PACKED / PICKUP_READY order as delivered (completes if customer already confirmed receipt).
// Endpoint: PUT /IN/merchants/{merchantId}/pickup-orders/{pickup_id}/confirmation  (no body)
export const confirmMerchantOrderDelivery = async (
  merchantId: number | string,
  pickupId: string,
): Promise<PickupOrder | { ok: boolean; message?: string }> => {
  const res = await fetch(
    `${INTOWN_API_BASE}/merchants/${merchantId}/pickup-orders/${encodeURIComponent(pickupId)}/confirmation`,
    { method: 'PUT', headers: { Accept: '*/*' } }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data && (data.message || data.error)) || `Confirmation failed (${res.status})`);
  }
  return data;
};

// Customer confirms they received / picked up the order.
// Endpoint: PUT /IN/customers/{customerId}/pickup-orders/{pickup_id}/confirmation  (no body)
// Valid only when the order is PACKED / PICKUP_READY. Completes the order if the merchant has
// already confirmed delivery.
export const confirmCustomerOrderReceived = async (
  customerId: number | string,
  pickupId: string,
): Promise<PickupOrder | { ok: boolean; message?: string }> => {
  const res = await fetch(
    `${INTOWN_API_BASE}/customers/${customerId}/pickup-orders/${encodeURIComponent(pickupId)}/confirmation`,
    { method: 'PUT', headers: { Accept: '*/*' } }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data && (data.message || data.error)) || `Confirmation failed (${res.status})`);
  }
  return data;
};

// Legacy alias — accepts a target status and routes to the right endpoint/action.
// Kept for backward compatibility with earlier code.
export const updateMerchantOrderStatus = async (
  merchantId: number | string,
  pickupId: string,
  status: PickupOrderStatus,
) => {
  const s = String(status).toUpperCase();
  if (s === 'ACCEPTED') return performMerchantOrderAction(merchantId, pickupId, 'ACCEPT');
  if (s === 'PICKUP_READY' || s === 'PACKED') return performMerchantOrderAction(merchantId, pickupId, 'PICKUP_READY');
  if (s === 'REJECTED') return performMerchantOrderAction(merchantId, pickupId, 'REJECT');
  if (s === 'COMPLETED') return confirmMerchantOrderDelivery(merchantId, pickupId);
  throw new Error(`Unsupported merchant status transition: ${status}`);
};
export const getCustomerProfile = async (customerId: number) => {
  const res = await fetch(
    `${INTOWN_API_BASE}/customer/${customerId}/profile`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Add Authorization header if backend requires it
        // Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error('Failed to fetch customer profile');
  }

  return res.json();
};

/* Extract image URL(s) from API response. Supports:
   - string: single URL
   - string[]: array of URLs
   - object[]: array of { s3ImageUrl: string, ... } */
// Shop gallery URLs (excludes the special-offer banner, which is shown in the offer sections instead).
export const extractImageUrls = (raw: unknown): string[] => {
  if (raw == null) return [];
  if (typeof raw === 'string') return raw && !isSpecialOfferImageUrl(raw) ? [raw] : [];
  if (Array.isArray(raw)) {
    return raw
      .map((item: unknown) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 's3ImageUrl' in item) {
          const o = item as { s3ImageUrl?: unknown; fileName?: string };
          if (isSpecialOfferImageName(o.fileName)) return null;
          const url = o.s3ImageUrl;
          return typeof url === 'string' ? url : null;
        }
        return null;
      })
      .filter((u): u is string => typeof u === 'string' && !isSpecialOfferImageUrl(u));
  }
  return [];
};

// Uploads the special-offer banner through the merchant S3 upload API (same one used at registration).
// Fixed file name → re-uploading replaces the previous banner. Returns the public image URL.
export const uploadSpecialOfferImage = async (merchantId: string | number, uri: string): Promise<string> => {
  const fileName = specialOfferImageFileName(merchantId);
  const formData = new FormData();
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    formData.append("file", blob, fileName);
  } else {
    formData.append("file", { uri, name: fileName, type: "image/jpeg" } as any);
  }
  const res = await fetch(`${INTOWN_API_BASE}/s3/upload?userType=IN_MERCHANT&inTownId=${merchantId}`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  const raw = await res.text();
  let parsed: any = raw;
  try { parsed = raw ? JSON.parse(raw) : raw; } catch {}
  if (!res.ok) throw new Error(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  const url: string | undefined = first?.url || first?.s3ImageUrl;
  if (!url) throw new Error("Upload succeeded but no image URL was returned");
  return url;
};


const merchantImageCache = new Map<string, string | null>();
const merchantImageListCache = new Map<string, string[]>();
const MERCHANT_IMAGE_CACHE_KEY = "merchant_image_cache";
const MERCHANT_IMAGE_LIST_CACHE_KEY = "merchant_image_list_cache";

const loadMerchantImageCache = async () => {
  try {
    const raw = await AsyncStorage.getItem(MERCHANT_IMAGE_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      Object.entries(parsed).forEach(([key, value]) => {
        if (!merchantImageCache.has(key)) {
          merchantImageCache.set(key, typeof value === "string" ? value : null);
        }
      });
    }
  } catch {
    // ignore cache load errors
  }
};

const loadMerchantImageListCache = async () => {
  try {
    const raw = await AsyncStorage.getItem(MERCHANT_IMAGE_LIST_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      Object.entries(parsed).forEach(([key, value]) => {
        if (!merchantImageListCache.has(key) && Array.isArray(value)) {
          merchantImageListCache.set(
            key,
            value.filter((item) => typeof item === "string")
          );
        }
      });
    }
  } catch {
    // ignore cache load errors
  }
};

const persistMerchantImageCache = async () => {
  try {
    const obj: Record<string, string | null> = {};
    merchantImageCache.forEach((value, key) => {
      obj[key] = value ?? null;
    });
    await AsyncStorage.setItem(MERCHANT_IMAGE_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore cache save errors
  }
};

const persistMerchantImageListCache = async () => {
  try {
    const obj: Record<string, string[]> = {};
    merchantImageListCache.forEach((value, key) => {
      obj[key] = value ?? [];
    });
    await AsyncStorage.setItem(
      MERCHANT_IMAGE_LIST_CACHE_KEY,
      JSON.stringify(obj)
    );
  } catch {
    // ignore cache save errors
  }
};

// The nearby-search API omits specialOffers / specialOfferEndDate / s3ImageUrl; GET /IN/merchant/{id} has them.
const merchantDetailsCache = new Map<string, { at: number; data: any | null }>();
const MERCHANT_DETAILS_TTL_MS = 5 * 60 * 1000;

export const invalidateMerchantDetails = (shopId: string | number) => { merchantDetailsCache.delete(String(shopId)); };

export const getMerchantDetailsById = async (shopId?: string | number | null, forceRefresh = false): Promise<any | null> => {
  if (shopId == null) return null;
  const key = String(shopId);
  const hit = merchantDetailsCache.get(key);
  if (!forceRefresh && hit && Date.now() - hit.at < MERCHANT_DETAILS_TTL_MS) return hit.data;
  try {
    const res = await fetch(`${INTOWN_API_BASE}/merchant/${encodeURIComponent(key)}`);
    const data = res.ok ? await res.json() : null;
    const valid = merchantRecord(data);
    if (valid) merchantDetailsCache.set(key, { at: Date.now(), data: valid });
    return valid;
  } catch {
    return null;
  }
};

// Merges offer fields + gallery (and a first `image`) from /IN/merchant/{id} into each nearby shop.
export const enrichShopsWithMerchantDetails = async (shops: any[], forceRefresh = false): Promise<any[]> => {
  const list = Array.isArray(shops) ? shops : [];
  const out: any[] = new Array(list.length);
  const BATCH = 6;
  for (let i = 0; i < list.length; i += BATCH) {
    await Promise.all(
      list.slice(i, i + BATCH).map(async (shop: any, j: number) => {
        const shopId = shop?.id ?? shop?.merchantId ?? shop?.merchant_id;
        const details = await getMerchantDetailsById(shopId, forceRefresh);
        const gallery = details?.s3ImageUrl ?? shop?.s3ImageUrl;
        const urls = extractImageUrls(gallery);
        out[i + j] = {
          ...shop,
          ...details,
          id: shopId,
          specialOffers: details && 'specialOffers' in details ? details.specialOffers : shop?.specialOffers ?? null,
          specialOfferEndDate: details && 'specialOfferEndDate' in details ? details.specialOfferEndDate : shop?.specialOfferEndDate ?? null,
          s3ImageUrl: gallery ?? null,
          image: urls[0] ?? shop?.image ?? null,
        };
      }),
    );
  }
  return out;
};

export const getMerchantImageByShopId = async (
  shopId?: string | number | null
): Promise<string | null> => {
  if (shopId == null) return null;
  const key = String(shopId);
  if (merchantImageCache.has(key)) {
    return merchantImageCache.get(key) ?? null;
  }
  await loadMerchantImageCache();
  if (merchantImageCache.has(key)) {
    return merchantImageCache.get(key) ?? null;
  }
  try {
    const res = await fetch(`${INTOWN_API_BASE}/customer/${key}`);
    if (!res.ok) {
      merchantImageCache.set(key, null);
      await persistMerchantImageCache();
      return null;
    }
    const data = await res.json();
    const urls = extractImageUrls(data?.s3ImageUrl);
    const firstImage = urls[0] ?? null;
    merchantImageCache.set(key, firstImage);
    await persistMerchantImageCache();
    return firstImage;
  } catch {
    merchantImageCache.set(key, null);
    await persistMerchantImageCache();
    return null;
  }
};

export const getMerchantImagesByShopId = async (
  shopId?: string | number | null
): Promise<string[]> => {
  if (shopId == null) return [];
  const key = String(shopId);
  if (merchantImageListCache.has(key)) {
    return merchantImageListCache.get(key) ?? [];
  }
  await loadMerchantImageListCache();
  if (merchantImageListCache.has(key)) {
    return merchantImageListCache.get(key) ?? [];
  }
  try {
    const res = await fetch(`${INTOWN_API_BASE}/customer/${key}`);
    if (!res.ok) {
      merchantImageListCache.set(key, []);
      await persistMerchantImageListCache();
      return [];
    }
    const data = await res.json();
    const images = extractImageUrls(data?.s3ImageUrl);
    merchantImageListCache.set(key, images);
    if (images.length > 0) {
      merchantImageCache.set(key, images[0]);
      await persistMerchantImageCache();
    }
    await persistMerchantImageListCache();
    return images;
  } catch {
    merchantImageListCache.set(key, []);
    await persistMerchantImageListCache();
    return [];
  }
};



export const searchProducts = async (text: string) => {
  // Catalogue-wide suggestions: GET /IN/products/ (flat list of {id, name, s3ImageUrl}).
  // all-products-grouping requires a merchantId and 400s without one.
  const res = await fetch(`${INTOWN_API_BASE}/products/`);

  if (!res.ok) {
    throw new Error('Products API failed');
  }

  const raw = await res.json();
  const flat = flattenGroupedProducts(raw);
  const q = (text || '').toLowerCase();
  if (!q) return flat;
  return flat.filter((item) =>
    (item.name || '').toLowerCase().includes(q)
  );
};

/* ===============================
   Near-by-shops   API
================================ */

export const getNearbyShops = async (
  latitude: number,
  longitude: number,
  categoryId?: number | string
) => {
  let url = `${INTOWN_API_BASE}/search/by-product-names?categoryId=${categoryId}&customerLatitude=${latitude}&customerLongitude=${longitude}`;

  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn('[API] getNearbyShops failed:', res.status, 'for coords:', latitude, longitude);
      return [];
    }
    return res.json();
  } catch (e) {
    console.warn('[API] getNearbyShops error:', e);
    return [];
  }
};

/**
 * Fetch ALL nearby shops in a SINGLE request (no categoryId filter).
 * Endpoint: GET /IN/search/by-product-names?customerLatitude=&customerLongitude=
 */
export const getAllNearbyShops = async (
  latitude: number,
  longitude: number,
) => {
  const url = `${INTOWN_API_BASE}/search/by-product-names?customerLatitude=${latitude}&customerLongitude=${longitude}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn('[API] getAllNearbyShops failed:', res.status, 'for coords:', latitude, longitude);
      return [];
    }
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (e) {
    console.warn('[API] getAllNearbyShops error:', e);
    return [];
  }
};


// ================= Member-dashboard CATEGORY → NEARBY SHOPS API =================

export const getNearbyShopsByCategory = async (
  categoryId: number,
  latitude: number,
  longitude: number
) => {
  const url = `${INTOWN_API_BASE}/search/by-product-names?categoryId=${categoryId}&customerLatitude=${latitude}&customerLongitude=${longitude}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch nearby shops by category');
  }

  return response.json();
};



/* ===============================
   Near-by-shops   API
================================ */
export const assignCategoryToMerchant = async (
  merchantId: number | string,
  categoryId: number
) => {
  const response = await fetch(
    `${INTOWN_API_BASE}/merchant/assign-to-merchant`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        merchantId,
        categoryId,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || 'Assign category failed');
  }

  return data;
};



