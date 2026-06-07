/**
 * @fileOverview Client-side payment validation.
 *
 * All validation runs locally in the browser — BEFORE any API call is made.
 * This prevents wasted network requests and gives users instant, specific
 * feedback on what's wrong with their input.
 *
 * Rules are intentionally written in plain, friendly English — no technical
 * jargon, error codes, or server-side language is surfaced here.
 */

// ─── Phone number validation ──────────────────────────────────────────────────

/**
 * Validate a Cameroon mobile number.
 * Accepts: 9 digits starting with 6  (e.g. 677000000)
 *          or 12 digits starting with 2376 (e.g. 237677000000)
 * Both MTN and Orange numbers are accepted.
 */
export function validateCameroonPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9  && digits.startsWith('6')) return true;
  if (digits.length === 12 && digits.startsWith('2376')) return true;
  return false;
}

/** Format error message for an invalid phone field. */
export const PHONE_ERROR =
  'Enter a valid mobile number starting with 6 (e.g. 677 000 000).';

// ─── Amount validation ────────────────────────────────────────────────────────

export function validateAmount(amount: number, min = 1): boolean {
  return Number.isFinite(amount) && amount >= min;
}

// ─── Field error map type ─────────────────────────────────────────────────────

export type FieldErrors = Record<string, string>;

// ─── Checkout form validation ─────────────────────────────────────────────────

export interface CheckoutValidationInput {
  paymentMethod:  'wallet' | 'momo' | 'cash';
  momoNumber:     string;
  finalPayable:   number;
  walletBalance:  number;
  netPayable:     number;
  serviceType:    string;
  /** Bus only */
  passengerName?:  string;
  passengerPhone?: string;
}

export interface ValidationResult {
  valid:  boolean;
  errors: FieldErrors;
  /** A single top-level message the user should see (plain English) */
  summary?: string;
}

export function validateCheckoutForm(input: CheckoutValidationInput): ValidationResult {
  const errors: FieldErrors = {};

  // Amount must be > 0
  if (!validateAmount(input.finalPayable)) {
    return {
      valid: false,
      errors,
      summary: 'The total amount must be greater than zero before you can pay.',
    };
  }

  // Wallet: must have enough balance
  if (input.paymentMethod === 'wallet') {
    if (input.walletBalance < input.netPayable) {
      return {
        valid: false,
        errors,
        summary: `Your EataPay balance (₣${input.walletBalance.toLocaleString()}) is too low. ` +
                 `Top up your wallet or choose Mobile Money instead.`,
      };
    }
  }

  // MoMo: phone number must be valid
  if (input.paymentMethod === 'momo') {
    if (!input.momoNumber.trim()) {
      errors.momoNumber = 'Enter your mobile money phone number.';
    } else if (!validateCameroonPhone(input.momoNumber)) {
      errors.momoNumber = PHONE_ERROR;
    }
  }

  // Bus: passenger details required
  if (input.serviceType === 'Bus') {
    if (!input.passengerName?.trim()) {
      errors.passengerName = 'Passenger full name is required.';
    } else if (input.passengerName.trim().split(/\s+/).length < 2) {
      errors.passengerName = 'Please enter the passenger\'s first and last name.';
    }
    if (!input.passengerPhone?.trim()) {
      errors.passengerPhone = 'Passenger phone number is required.';
    } else if (!validateCameroonPhone(input.passengerPhone)) {
      errors.passengerPhone = PHONE_ERROR;
    }
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors };
}

// ─── Settle form validation ───────────────────────────────────────────────────

export interface SettleValidationInput {
  momoNumber: string;
  amount:     number;
}

export function validateSettleForm(input: SettleValidationInput): ValidationResult {
  const errors: FieldErrors = {};

  if (!validateAmount(input.amount)) {
    return {
      valid: false,
      errors,
      summary: 'This payment has an invalid amount. Please contact support.',
    };
  }

  if (!input.momoNumber.trim()) {
    errors.momoNumber = 'Enter your mobile money phone number.';
  } else if (!validateCameroonPhone(input.momoNumber)) {
    errors.momoNumber = PHONE_ERROR;
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors };
}

// ─── Wallet top-up validation ─────────────────────────────────────────────────

export interface TopupValidationInput {
  amount:         number;
  phoneNumber:    string;
  method:         'MTN' | 'ORANGE' | 'CARD';
  min?:           number;
  max?:           number;
}

export function validateTopupForm(input: TopupValidationInput): ValidationResult {
  const errors: FieldErrors = {};
  const min = input.min ?? 100;
  const max = input.max ?? 1_000_000;

  if (!validateAmount(input.amount, min)) {
    errors.amount = `Minimum top-up amount is ₣${min.toLocaleString()}.`;
  } else if (input.amount > max) {
    errors.amount = `Maximum top-up per transaction is ₣${max.toLocaleString()}.`;
  }

  if (input.method !== 'CARD') {
    if (!input.phoneNumber.trim()) {
      errors.phoneNumber = 'Enter your mobile money phone number.';
    } else if (!validateCameroonPhone(input.phoneNumber)) {
      errors.phoneNumber = PHONE_ERROR;
    }
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors };
}

// ─── Error code → plain message mapper ───────────────────────────────────────
// Maps raw server error codes to user-friendly strings. Used after API calls
// as a safety net for errors that slipped past client validation.

const SERVER_ERROR_MAP: Record<string, string> = {
  INVALID_PHONE:      'The phone number is not valid. Please check and try again.',
  INSUFFICIENT_FUNDS: 'Your mobile money account doesn\'t have enough balance. Please top up and retry.',
  USER_CANCELLED:     'The payment was cancelled. You can try again.',
  TIMEOUT:            'The payment session timed out. Please try again.',
  NETWORK_ERROR:      'Connection problem. Check your internet and try again.',
  MICROSERVICE_ERROR: 'The payment service is temporarily unavailable. Please try again in a moment.',
  AUTH_ERROR:         'Your session has expired. Please sign in and try again.',
  DUPLICATE_PAYMENT:  'This payment was already completed.',
  GATEWAY_BLOCKED:    'The payment service is temporarily unavailable. Please try again in a moment.',
  INTERNAL_ERROR:     'Something went wrong on our end. Please try again.',
  FORBIDDEN:          'You don\'t have permission to make this payment.',
};

export function mapServerError(code: string | undefined, fallback?: string): string {
  if (!code) return fallback ?? 'Something went wrong. Please try again.';
  return SERVER_ERROR_MAP[code] ?? fallback ?? 'Something went wrong. Please try again.';
}
