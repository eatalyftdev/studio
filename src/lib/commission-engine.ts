/**
 * @fileOverview EataLyft — Centralized Commission Engine
 *
 * Single source of truth for all commission calculations across the platform.
 * Rates can be configured in the admin panel and are stored in:
 *   Firestore → system/settings/commissions/rates
 *
 * Default rates mirror the existing hardcoded values so behaviour is
 * unchanged before an admin configures them explicitly.
 */

export type ServiceType = 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny' | 'bus' | 'hotel';

export interface CommissionRate {
  service: ServiceType;
  label: string;
  percentage: number;
  fixedFee: number;
  active: boolean;
  description: string;
}

export interface CommissionResult {
  service: ServiceType;
  grossAmount: number;
  commissionAmount: number;
  partnerPayout: number;
  platformFee: number;
  percentage: number;
  fixedFee: number;
}

/** Default commission rates — mirroring existing hardcoded splits */
export const DEFAULT_COMMISSION_RATES: Record<ServiceType, CommissionRate> = {
  ride: {
    service: 'ride',
    label: 'Ride-Hailing',
    percentage: 25,
    fixedFee: 0,
    active: true,
    description: 'Commission on completed ride fares. Pilot receives 75%.',
  },
  food: {
    service: 'food',
    label: 'Food Delivery (Delivery Fee)',
    percentage: 25,
    fixedFee: 0,
    active: true,
    description: 'Commission on delivery fee only. Vendor receives 100% of food subtotal.',
  },
  parcel: {
    service: 'parcel',
    label: 'Parcel Delivery',
    percentage: 25,
    fixedFee: 0,
    active: true,
    description: 'Commission on parcel delivery fee. Agent receives 75%.',
  },
  handyman: {
    service: 'handyman',
    label: 'FixHub (Handyman)',
    percentage: 5,
    fixedFee: 0,
    active: true,
    description: 'Commission on handyman service fee. Technician receives 95%.',
  },
  nanny: {
    service: 'nanny',
    label: 'LyftCare (Nanny)',
    percentage: 5,
    fixedFee: 0,
    active: true,
    description: 'Commission on caregiver service fee. Caregiver receives 95%.',
  },
  bus: {
    service: 'bus',
    label: 'Inter-City Bus',
    percentage: 0,
    fixedFee: 0,
    active: false,
    description: 'Bus agencies receive 100% of ticket revenue.',
  },
  hotel: {
    service: 'hotel',
    label: 'Hotel Bookings',
    percentage: 0,
    fixedFee: 0,
    active: false,
    description: 'Hotels receive 100% of booking revenue.',
  },
};

/**
 * Calculate the commission and partner payout for a given service and amount.
 * Uses the provided rate (from Firestore or defaults).
 */
export function calculateCommission(
  service: ServiceType,
  grossAmount: number,
  rate?: Partial<CommissionRate>
): CommissionResult {
  const defaults = DEFAULT_COMMISSION_RATES[service];
  const percentage  = rate?.percentage  ?? defaults.percentage;
  const fixedFee    = rate?.fixedFee    ?? defaults.fixedFee;
  const active      = rate?.active      ?? defaults.active;

  const commissionAmount = active
    ? Math.round((grossAmount * percentage) / 100) + fixedFee
    : 0;
  const partnerPayout = grossAmount - commissionAmount;
  const platformFee   = commissionAmount;

  return {
    service,
    grossAmount,
    commissionAmount,
    partnerPayout,
    platformFee,
    percentage,
    fixedFee,
  };
}

/**
 * Calculate the partner's share given the platform commission percentage.
 * Convenience wrapper used in order-completion flows.
 *
 * @example
 *   const { partnerPayout } = calculatePartnerYield('ride', 5000);
 *   // → { partnerPayout: 3750, commissionAmount: 1250, ... }
 */
export function calculatePartnerYield(
  service: ServiceType,
  grossAmount: number,
  rates?: Partial<Record<ServiceType, Partial<CommissionRate>>>
): CommissionResult {
  return calculateCommission(service, grossAmount, rates?.[service]);
}

/**
 * Format commission for display (e.g. "25% + 0 XAF fixed").
 */
export function formatCommissionRate(rate: CommissionRate): string {
  const parts: string[] = [`${rate.percentage}%`];
  if (rate.fixedFee > 0) parts.push(`${rate.fixedFee.toLocaleString()} XAF fixed`);
  return parts.join(' + ');
}
