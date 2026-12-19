
import { INTOWN_API_BASE } from './api';

export type DiscountSlabCode = 'SLAB_1' | 'SLAB_2' | 'SLAB_3' | 'SLAB_4';

export interface MerchantDiscountSlab {
  id: number;
  merchantId: number;
  slabCode: DiscountSlabCode;
  minAmount: number;
  maxAmount: number | null;
  discountPercent: number;
  isActive: boolean;
}

export interface CustomerCashWallet {
  customerId: number;
  upiId: string | null;
  availableBalance: number;
  lockedBalance: number;
  totalBalance: number;
  lastUpdated: string | null;
}

export interface CashWalletLedgerEntry {
  id: number;
  billPaymentId: number | null;
  withdrawalId: number | null;
  entryType: string;
  amount: number;
  availableBefore: number;
  availableAfter: number;
  lockedBefore: number;
  lockedAfter: number;
  description: string;
  created: string | null;
}

export interface DirectBillPaymentRequest {
  customerId: number;
  merchantId: number;
  totalBillAmount: number;
  walletAmountToUse: number;
}

export type InitiateDirectBillPaymentRequest =
  DirectBillPaymentRequest & {
    idempotencyKey: string;
  };

export interface DirectBillPaymentPreview {
  totalBillAmount: number;
  walletAmountUsed: number;
  upiAmountToPay: number;
  merchantSlabCode?: string;
  merchantDiscountPercent?: number;
  merchantDiscountAmount: number;
  merchantPayableAmount: number;
  cashbackSlabCode?: string;
  cashbackDiscountPercent?: number;
  upiDiscountBaseAmount?: number;
  customerTier?: string;
  customerSplitPercent?: number;
  intownSplitPercent?: number;
  customerCashbackAmount: number;
  intownCommissionAmount: number;
}

export type DirectBillPaymentStatus =
  | 'INITIATED'
  | 'PENDING_BANK_CONFIRMATION'
  | 'PAID'
  | 'FAILED'
  | 'EXPIRED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export interface DirectBillPayment extends DirectBillPaymentPreview {
  id: number;
  paymentReference: string;
  customerId: number;
  merchantId: number;
  upiAmountPaid: number;
  paymentStatus: DirectBillPaymentStatus;
  settlementStatus?: string;
  settlementBatchId?: number | null;
  bankUpiTxnId?: string | null;
  bankUtrNumber?: string | null;
  upiIntentUrl: string | null;
  upiExpiresAt: string | null;
  failureReason: string | null;
  message: string | null;
  paidAt?: string | null;
  created?: string | null;
}

export interface CustomerWithdrawal {
  id: number;
  withdrawalReference: string;
  customerId: number;
  upiId: string;
  amount: number;
  status: 'INITIATED' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REVERSED';
  bankUtrNumber?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  created: string;
}

async function commissionRequest<T>(
  path: string,
  token: string,
  method = 'GET',
  body?: unknown,
  apiSection = 'commission',
): Promise<T> {
  const url = `${INTOWN_API_BASE}/${apiSection}/${path}`;

  console.log('[COMMISSION API] Request:', {
    url,
    method,
    body,
  });

  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const responseText = await response.text();

  console.log('[COMMISSION API] Response:', {
    url,
    status: response.status,
    statusText: response.statusText,
    body: responseText,
  });

  if (!response.ok) {
    let errorMessage = responseText;

    try {
      const errorData = JSON.parse(responseText);
      errorMessage =
        errorData?.message ||
        errorData?.error ||
        responseText;
    } catch {
      // Response is not JSON.
    }

    throw new Error(
      `Commission API failed (${response.status}): ${
        errorMessage || response.statusText
      }`,
    );
  }

  if (response.status === 204 || !responseText.trim()) {
    throw new Error(
      `Commission API returned empty response (${response.status}): ${url}`,
    );
  }

  try {
    return JSON.parse(responseText) as T;
  } catch {
    throw new Error(
      `Invalid JSON response from Commission API: ${url}`,
    );
  }
}

export function previewDirectBillPayment(
  request: DirectBillPaymentRequest,
  token: string,
) {
  return commissionRequest<DirectBillPaymentPreview>(
    'bill-payments/preview',
    token,
    'POST',
    request,
  );
}

export function initiateDirectBillPayment(
  request: InitiateDirectBillPaymentRequest,
  token: string,
) {
  return commissionRequest<DirectBillPayment>(
    'bill-payments/initiate',
    token,
    'POST',
    request,
  );
}

export function getDirectBillPaymentStatus(
  paymentReference: string,
  token: string,
) {
  return commissionRequest<DirectBillPayment>(
    `bill-payments/${encodeURIComponent(paymentReference)}`,
    token,
  );
}

export function getCustomerDirectBillPayments(
  customerId: string | number,
  token: string,
) {
  return commissionRequest<DirectBillPayment[]>(
    `bill-payments/customers/${encodeURIComponent(String(customerId))}`,
    token,
  );
}

export function getMerchantDiscountSlabs(
  merchantId: string | number,
  token: string,
) {
  return commissionRequest<MerchantDiscountSlab[]>(
    `merchants/${encodeURIComponent(String(merchantId))}/slabs`,
    token,
    'GET',
    undefined,
    'wallet',
  );
}

export function updateMerchantDiscountSlabs(
  merchantId: string | number,
  slabs: Pick<MerchantDiscountSlab, 'slabCode' | 'discountPercent'>[],
  token: string,
) {
  if (
    slabs.length < 1 ||
    slabs.length > 4 ||
    new Set(slabs.map(slab => slab.slabCode)).size !== slabs.length ||
    slabs.some(
      slab =>
        !Number.isFinite(slab.discountPercent) ||
        !/^\d+(\.\d{1,2})?$/.test(String(slab.discountPercent)) ||
        slab.discountPercent < 1 ||
        slab.discountPercent > 50,
    )
    || [...slabs].sort((a, b) => Number(a.slabCode.slice(-1)) - Number(b.slabCode.slice(-1)))
      .some((slab, index, sorted) => index > 0 && slab.discountPercent < sorted[index - 1].discountPercent)
  ) {
    throw new Error(
      'Provide one to four unique discount slabs from 1% to 50%, in non-decreasing order.',
    );
  }

  return commissionRequest<MerchantDiscountSlab[]>(
    `merchants/${encodeURIComponent(String(merchantId))}/slabs`,
    token,
    'PUT',
    { slabs },
    'wallet',
  );
}

export function getCustomerCashWallet(
  customerId: string | number,
  token: string,
) {
  return commissionRequest<CustomerCashWallet>(
    `cash-wallet/customers/${encodeURIComponent(String(customerId))}`,
    token,
  );
}

export function getCustomerCashWalletLedger(
  customerId: string | number,
  token: string,
) {
  return commissionRequest<CashWalletLedgerEntry[]>(
    `cash-wallet/customers/${encodeURIComponent(String(customerId))}/ledger`,
    token,
  );
}

export function getCustomerCashWalletWithdrawals(
  customerId: string | number,
  token: string,
) {
  return commissionRequest<CustomerWithdrawal[]>(
    `cash-wallet/customers/${encodeURIComponent(String(customerId))}/withdrawals`,
    token,
  );
}

export function updateCustomerWalletUpi(
  customerId: string | number,
  upiId: string,
  token: string,
) {
  return commissionRequest<CustomerCashWallet>(
    `cash-wallet/customers/${encodeURIComponent(String(customerId))}/upi`,
    token,
    'PUT',
    { upiId },
  );
}

export function withdrawCustomerCashback(
  customerId: string | number,
  amount: number,
  upiId: string | undefined,
  token: string,
) {
  return commissionRequest<{
    withdrawalReference: string;
    amount: number;
    status: string;
    upiId: string;
  }>(
    `cash-wallet/customers/${encodeURIComponent(String(customerId))}/withdraw`,
    token,
    'POST',
    { amount, ...(upiId ? { upiId } : {}) },
  );
}
