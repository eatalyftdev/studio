/**
 * @eatalyft/types — shared domain contracts (mobile + future use).
 * Mirrors backend shapes. Money = INTEGER MINOR UNITS everywhere.
 */

export type IsoCurrency = string; // ISO 4217
export type CountryCode = string; // ISO alpha-2

export type KycStatus = 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

export interface FxRate {
  base: string;
  quote: string;
  rate: number;
  source: string;
  fetchedAt: string;
  isManualOverride: boolean;
}

export interface FxCurrency {
  code: string;
  name: string;
  symbol: string;
  icon: string;
  decimalPlaces: number;
  isSelectable: boolean;
}

export interface SignedFxQuote {
  quoteId: string;
  from: string;
  to: string;
  amountMinor: number;
  quotedMinor: number;
  rateUsed: number;
  marketRate: number;
  spreadPercent: number;
  fixedFeeMinor: number;
  expiresAt: string;
  signature: string;
}

export interface KycState {
  status: KycStatus;
  tier: number;
  attempts: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
  currentSession: {
    providerSessionId: string;
    providerStatus: string | null;
    tierTarget: number;
  } | null;
}

export interface WalletBalance {
  currencyCode: string;
  balanceMinor: number;
  totalCreditedMinor: number;
  totalDebitedMinor: number;
  isFrozen: boolean;
}

export type ListingStatus =
  | 'draft' | 'pending_review' | 'live' | 'paused' | 'rejected'
  | 'sold' | 'rented' | 'expired';

export type ListingKind = 'rent' | 'sale' | 'wanted' | 'hotel' | 'other';

export interface Listing {
  id: string;
  kind: ListingKind;
  status: ListingStatus;
  title: string;
  priceMinor: number;
  currency: string;
  countryCode: string;
  city: string;
  neighborhood?: string | null;
  lat?: number | null;
  lng?: number | null;
  coverUrl?: string | null;
  views?: number;
  saves?: number;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Country {
  code: string;
  name: string;
  isEnabled: boolean;
}

export interface City {
  id: string;
  countryCode: string;
  name: string;
  isEnabled: boolean;
  lat?: number | null;
  lng?: number | null;
}

export interface HotelSummary {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  stars: number;
  rating: number;
  reviewCount: number;
  coverUrl?: string | null;
  minPriceMinor?: number | null;
  currency?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface RoomType {
  id: string;
  propertyId: string;
  name: string;
  capacity: number;
  priceMinor: number;
  currency: string;
}

export interface Booking {
  id: string;
  propertyId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  totalMinor: number;
  currency: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  qrCode?: string | null;
}
