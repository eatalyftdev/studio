import type { UserRole } from '@/lib/auth/types';

export const TRANSFER_FEE_RATE = 0.03;
// Withdrawals are fee-free. Service commissions and platform fees are assessed
// at the originating service settlement, never again when earnings are withdrawn.
export const WITHDRAWAL_FEE_ENABLED = false;
export const WITHDRAWAL_FEE_RATE = 0;
export const WITHDRAWAL_MIN_FEE_MINOR = 0;


export const TRANSFER_MIN_MINOR = 100;
export const TRANSFER_MAX_MINOR = 1_000_000;
export const TRANSFER_DAILY_LIMIT_MINOR = 2_000_000;

export const WITHDRAWAL_MIN_MINOR = 1000;
export const WITHDRAWAL_MAX_MINOR = 500_000;
export const WITHDRAWAL_AUTO_APPROVE_MINOR = 50_000;

type WithdrawalRole = 'customer' | 'vendor' | 'agency' | 'handyman' | 'nanny' | 'merchant' | 'creator';

/** Per-role withdrawal limits (in minor units, i.e. cents/XAF units). */
export const WITHDRAWAL_ROLE_LIMITS: Record<WithdrawalRole, {
  minMinor: number;
  maxMinor: number;
  dailyMinor: number;
}> = {
  customer:     { minMinor: 500,    maxMinor: 50_000,    dailyMinor: 100_000 },
  vendor:       { minMinor: 1_000,  maxMinor: 200_000,   dailyMinor: 500_000 },
  agency:       { minMinor: 2_000,  maxMinor: 1_000_000, dailyMinor: 2_000_000 },
  handyman:     { minMinor: 500,    maxMinor: 100_000,   dailyMinor: 300_000 },
  nanny:        { minMinor: 500,    maxMinor: 150_000,   dailyMinor: 400_000 },
  merchant:     { minMinor: 1_000,  maxMinor: 300_000,   dailyMinor: 150_000 },
  creator:      { minMinor: 500,    maxMinor: 500_000,   dailyMinor: 1_000_000 },
};

/** Default withdrawal limits applied when no per-role config is found. */
export const DEFAULT_WITHDRAWAL_LIMITS = {
  minMinor: 500,          // XAF 500 minimum
  maxMinor: 500_000,      // XAF 500,000 maximum
  dailyMinor: 1_000_000,  // XAF 1,000,000 daily
};

/** Get withdrawal limits for a given role, falling back to defaults. */
export function getWithdrawalLimits(role: WithdrawalRole): {
  minMinor: number;
  maxMinor: number;
  dailyMinor: number;
} {
  return WITHDRAWAL_ROLE_LIMITS[role] || DEFAULT_WITHDRAWAL_LIMITS;
}

/** Transfer fee calculation. */
export function transferFee(amountMinor: number): number {
  return Math.round(amountMinor * TRANSFER_FEE_RATE);
}

/** Whether a withdrawal amount needs admin approval. */
export function needsAdminApproval(amountMinor: number): boolean {
  return amountMinor > WITHDRAWAL_AUTO_APPROVE_MINOR;
}

/** Withdrawals are free; this function remains for backward-compatible callers. */
export function withdrawalFee(amountMinor: number): number {
  // Do not charge a withdrawal fee. Commissions are deducted once at service
  // settlement and must not be charged again when a partner withdraws.
  void amountMinor;
  return 0;
}

/** Quote a withdrawal with role-independent default bounds and its own fee rule. */
export function quoteWithdrawal(amountMinor: number): {
  amount: number;
  fee: number;
  net: number;
} {
  const amount = Math.floor(Number(amountMinor));
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('INVALID_AMOUNT');
  if (amount < WITHDRAWAL_MIN_MINOR) throw new Error('Minimum withdrawal is ' + WITHDRAWAL_MIN_MINOR + ' XAF.');
  if (amount > WITHDRAWAL_MAX_MINOR) throw new Error('Maximum withdrawal is ' + WITHDRAWAL_MAX_MINOR + ' XAF.');
  const fee = withdrawalFee(amount);
  return { amount, fee, net: amount - fee };
}