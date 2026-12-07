export const validateDiscountAmount = (value: string | number): boolean => {
  const discount = Number(value);
  return Number.isInteger(discount) && discount >= 100 && discount <= 99999;
};

export const validateReferredBy = (value: string): boolean =>
  !value.trim() || /^\d{10}$/.test(value.trim());

export const validateEmail = (value: string): boolean =>
  !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const validatePincode = (value: string): boolean =>
  /^[1-9][0-9]{5}$/.test(value);

export const validatePhoneNumber = (value: string): boolean =>
  /^[6-9]\d{9}$/.test(value);

export const validateIfscCode = (value: string): boolean =>
  /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(value);

export const validateBankAccountNumbers = (
  accountNumber: string,
  confirmAccountNumber: string,
): boolean =>
  /^\d+$/.test(accountNumber) &&
  accountNumber.length > 0 &&
  accountNumber === confirmAccountNumber;
