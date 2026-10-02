/**
 * EataLyft Wallet — fee + limit math (pure, unit-tested).
 *
 * Transfer fee: 3% rounded to the minor unit (matches the live transfer
 * route + the wallet_transfer() SQL function — change all three together).
 * Withdrawal fee: 2% (min 100 XAF). Limits are admin-configurable via
 * app_settings; these constants are the code defaults the SQL function uses
 * when a knob is absent.
 */
export const TRANSFER_FEE_RATE = 0.03;
export const WITHDRAWAL_FEE_RATE = 0.02;
export const WITHDRAWAL_MIN_FEE_MINOR = 100;

export const TRANSFER_MIN_MINOR = 100;
export const TRANSFER_MAX_MINOR = 1_000_000;
export const TRANSFER_DAILY_LIMIT_MINOR = 2_000_000;

export const WITHDRAWAL_MIN_MINOR = 1000;
export const WITHDRAWAL_MAX_MINOR = 500_000;
export const WITHDRAWAL_AUTO_APPROVE_MINOR = 50_000;

export function transferFee(amountMinor: number): number {
  return Math.round(amountMinor * TRANSFER_FEE_RATE);
}

export function withdrawalFee(amountMinor: number): number {
  return Math.max(WITHDRAWAL_MIN_FEE_MINOR, Math.round(amountMinor * WITHDRAWAL_FEE_RATE));
}

export interface WithdrawalQuote {
  amount: number;
  fee: number;
  net: number;
}

/** Validate + quote a withdrawal request. Throws code-carrying errors. */
export function quoteWithdrawal(amountMinor: number): WithdrawalQuote {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw Object.assign(new Error('INVALID_AMOUNT'), { status: 400 });
  }
  if (amountMinor < WITHDRAWAL_MIN_MINOR) {
    throw Object.assign(
      new Error(`Minimum withdrawal is ${WITHDRAWAL_MIN_MINOR} XAF.`),
      { status: 422, code: 'BELOW_MIN' }
    );
  }
  if (amountMinor > WITHDRAWAL_MAX_MINOR) {
    throw Object.assign(
      new Error(`Maximum withdrawal is ${WITHDRAWAL_MAX_MINOR} XAF.`),
      { status: 422, code: 'OVER_MAX' }
    );
  }
  const fee = withdrawalFee(amountMinor);
  return { amount: amountMinor, fee, net: amountMinor - fee };
}

export function needsAdminApproval(amountMinor: number): boolean {
  return amountMinor > WITHDRAWAL_AUTO_APPROVE_MINOR;
}
