import { format, formatDistanceToNow, isToday, isYesterday } from 'date-fns';

// ── Currency catalog ────────────────────────────────────────────────────────
// Central registry of supported currencies. decimalPlaces drives both the
// display formatter and the minor-unit ↔ major-unit conversion.
export const CURRENCY_CATALOG: Record<string, { code: string; symbol: string; decimalPlaces: number; name: string }> = {
  XAF: { code: 'XAF', symbol: 'FCFA', decimalPlaces: 0, name: 'Central African CFA Franc' },
  USD: { code: 'USD', symbol: '$', decimalPlaces: 2, name: 'US Dollar' },
  XOF: { code: 'XOF', symbol: 'CFA', decimalPlaces: 0, name: 'West African CFA Franc' },
  EUR: { code: 'EUR', symbol: '€', decimalPlaces: 2, name: 'Euro' },
  NGN: { code: 'NGN', symbol: '₦', decimalPlaces: 2, name: 'Nigerian Naira' },
  GBP: { code: 'GBP', symbol: '£', decimalPlaces: 2, name: 'British Pound' },
};

export function decimalsFor(code: string): number {
  return CURRENCY_CATALOG[code.toUpperCase()]?.decimalPlaces ?? 2;
}

export function symbolFor(code: string): string {
  return CURRENCY_CATALOG[code.toUpperCase()]?.symbol ?? code.toUpperCase();
}

// ── Formatting ──────────────────────────────────────────────────────────────
// Strict decimal rule: XAF/XOF = 0 dp, everything else = 2 dp.
export function formatCurrency(amount: number, currency = 'XAF'): string {
  const code = currency.toUpperCase();
  const dp = decimalsFor(code);
  const sym = symbolFor(code);
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
  return `${sign}${sym} ${formatted}`;
}

// Format a minor-unit amount (integer cents/francs) directly.
export function formatMinor(minor: number, currency = 'XAF'): string {
  const dp = decimalsFor(currency);
  const major = minor / 10 ** dp;
  return formatCurrency(major, currency);
}

// ── Markup pricing engine ───────────────────────────────────────────────────
// Display Price = (Provider Cost × (1 + Margin %)) + Fixed Fee
// All inputs and outputs are in minor units (integers) so there is no float
// drift. Margin is a fraction (e.g. 0.10 = 10%).
export interface MarkupInput {
  providerCostMinor: number;   // what the third-party provider charges us
  marginPct: number;           // fraction, e.g. 0.10
  fixedFeeMinor: number;       // flat convenience fee on top
}

export interface MarkupResult {
  displayPriceMinor: number;   // what the user pays
  providerCostMinor: number;
  marginMinor: number;         // (providerCost × marginPct), rounded
  fixedFeeMinor: number;
  grossProfitMinor: number;    // margin + fixed fee
}

export function computeMarkup(input: MarkupInput): MarkupResult {
  const { providerCostMinor, marginPct, fixedFeeMinor } = input;
  // Round at every step to keep minor-unit integers.
  const marginMinor = Math.max(0, Math.round(providerCostMinor * marginPct));
  const displayPriceMinor = Math.max(0, providerCostMinor + marginMinor + fixedFeeMinor);
  return {
    displayPriceMinor,
    providerCostMinor,
    marginMinor,
    fixedFeeMinor,
    grossProfitMinor: marginMinor + fixedFeeMinor,
  };
}

// ── Date / helpers (unchanged) ──────────────────────────────────────────────

export function formatDate(date: any): string {
  if (!date) return '';
  const d = date?.toDate ? date.toDate() : new Date(date);
  if (isToday(d)) return `Today ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `Yesterday ${format(d, 'HH:mm')}`;
  return format(d, 'MMM dd, HH:mm');
}

export function timeAgo(date: any): string {
  if (!date) return '';
  const d = date?.toDate ? date.toDate() : new Date(date);
  return formatDistanceToNow(d, { addSuffix: true });
}

export function getStatusColor(status: string): string {
  const map: Record<string, string> = {
    pending: '#F59E0B',
    searching: '#F59E0B',
    matched: '#3B82F6',
    accepted: '#3B82F6',
    driver_arrived: '#8B5CF6',
    in_progress: '#22C55E',
    preparing: '#F59E0B',
    ready: '#22C55E',
    out_for_delivery: '#3B82F6',
    assigned: '#F59E0B',
    picked_up: '#3B82F6',
    in_transit: '#8B5CF6',
    completed: '#22C55E',
    delivered: '#22C55E',
    cancelled: '#EF4444',
    failed: '#EF4444',
  };
  return map[status] || '#A1A1A1';
}

export function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pending',
    searching: 'Finding Driver',
    matched: 'Driver Found',
    accepted: 'Driver Accepted',
    driver_arrived: 'Driver Arrived',
    in_progress: 'In Progress',
    preparing: 'Preparing',
    ready: 'Ready',
    out_for_delivery: 'On the Way',
    completed: 'Completed',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    failed: 'Failed',
    assigned: 'Assigned',
    picked_up: 'Picked Up',
    in_transit: 'In Transit',
  };
  return map[status] || status;
}

export function calculateDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371;
  const dLat = deg2rad(lat2 - lat1);
  const dLng = deg2rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

export function estimateFare(distanceKm: number, serviceClass: string): number {
  const base: Record<string, { base: number; perKm: number }> = {
    'EataLyft Moto': { base: 200, perKm: 100 },
    'EataLyft': { base: 500, perKm: 200 },
    'EataLyft XL': { base: 800, perKm: 300 },
    'EataLyft Premium': { base: 1500, perKm: 500 },
  };
  const rate = base[serviceClass] || base['EataLyft'];
  return Math.round(rate.base + rate.perKm * distanceKm);
}

export function generateId(): string {
  return Math.random().toString(36).substr(2, 9).toUpperCase();
}

export function truncate(str: string, len = 30): string {
  return str.length > len ? str.substring(0, len) + '...' : str;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

export function maskPhone(phone: string): string {
  if (phone.length < 6) return phone;
  return phone.substring(0, 3) + '****' + phone.slice(-3);
}
