/**
 * @fileOverview EataLyft — Scalable Auth & User Type Definitions
 *
 * Strictly separated user models, one per Firestore collection.
 * NO single merged "users" table — each role lives in its own collection.
 */

// ─── Role Enum ────────────────────────────────────────────────────────────────

export type UserRole =
  | 'rider' | 'customer'
  | 'driver' | 'delivery_agent'
  | 'handyman' | 'nanny'
  | 'vendor' | 'merchant'
  | 'agency' | 'agency_manager' | 'sub_agent' | 'station_agent'
  | 'creator' | 'partner' | 'realtor' | 'hotel_manager'
  | 'dispatcher' | 'accountant'
  | 'admin' | 'super_admin';

// ─── Token Expiry (seconds) ───────────────────────────────────────────────────

export const ACCESS_TTL: Record<UserRole, number> = {
  rider: 60 * 60 * 24 * 7, customer: 60 * 60 * 24 * 7,
  driver: 60 * 60 * 24 * 5, delivery_agent: 60 * 60 * 24 * 5,
  handyman: 60 * 60 * 24 * 5, nanny: 60 * 60 * 24 * 5,
  vendor: 60 * 60 * 24 * 5, merchant: 60 * 60 * 24 * 5,
  agency: 60 * 60 * 24 * 5, agency_manager: 60 * 60 * 24 * 5,
  sub_agent: 60 * 60 * 24 * 5, station_agent: 60 * 60 * 24 * 5,
  creator: 60 * 60 * 24 * 7, partner: 60 * 60 * 24 * 5,
  realtor: 60 * 60 * 24 * 5, hotel_manager: 60 * 60 * 24 * 5,
  dispatcher: 60 * 60 * 24 * 5, accountant: 60 * 60 * 24 * 5,
  admin: 60 * 60 * 24 * 7, super_admin: 60 * 60 * 24 * 7,
};

export const REFRESH_TTL = 60 * 60 * 24 * 30; // 30 days — all roles

// ─── Base User Fields ─────────────────────────────────────────────────────────

interface BaseUser {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: FirebaseFirestore.Timestamp | Date | null;
  lastLoginAt: FirebaseFirestore.Timestamp | Date | null;
  status: 'active' | 'suspended';
}

// ─── Rider ────────────────────────────────────────────────────────────────────

export interface Rider extends BaseUser {
  profileImage?: string;
  paymentHistoryIds?: string[];
}

export interface RiderCreate {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

// ─── Driver ───────────────────────────────────────────────────────────────────

export interface Driver extends BaseUser {
  vehicleDetails?: {
    make: string;
    model: string;
    plate: string;
    color: string;
    year?: number;
  };
  licenseNumber?: string;
  onlineStatus: boolean;
}

export interface DriverCreate {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  vehicleDetails?: Driver['vehicleDetails'];
  licenseNumber?: string;
}

// ─── Delivery Agent ───────────────────────────────────────────────────────────

export interface DeliveryAgent extends BaseUser {
  vehicleType: 'bike' | 'car' | 'foot';
  availabilityStatus: boolean;
}

export interface DeliveryAgentCreate {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  vehicleType: DeliveryAgent['vehicleType'];
}

// ─── Handyman ─────────────────────────────────────────────────────────────────

export interface Handyman extends BaseUser {
  skills: string[];
  availabilityStatus: boolean;
}

export interface HandymanCreate {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  skills: string[];
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export interface Admin extends BaseUser {
  roleLevel: 'super_admin' | 'admin' | 'moderator';
  permissions?: string[];
  roleId?: string;
}

export interface AdminCreate {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roleLevel?: Admin['roleLevel'];
}

// ─── Wallet ───────────────────────────────────────────────────────────────────

/** ISO 4217 code. XAF is the platform base currency; others are display/allowed currencies. */
export type CurrencyCode = string;

export interface Wallet {
  walletId: string;
  uid: string;
  role: UserRole;
  balance: number;
  currency: CurrencyCode;
  lastUpdated: FirebaseFirestore.Timestamp | Date | null;
}

/**
 * Per-currency balance doc — mirror of Supabase `wallet_balances`.
 * Stored under `wallets/{uid}/balances/{currencyCode}`. Balances are in
 * INTEGER MINOR UNITS (1 XAF = 1 minor, 1 USD = 100 minor).
 */
export interface WalletBalance {
  currencyCode: CurrencyCode;
  balanceMinor: number;
  totalCreditedMinor: number;
  totalDebitedMinor: number;
  isFrozen: boolean;
  lastUpdated: FirebaseFirestore.Timestamp | Date | null;
}

// ─── Session (Firestore) ──────────────────────────────────────────────────────

export interface SessionDoc {
  sessionId: string;
  uid: string;
  role: UserRole;
  refreshToken: string;
  expiresAt: number; // Unix epoch seconds
  createdAt: FirebaseFirestore.Timestamp | Date | null;
  deviceInfo?: string;
  ipAddress?: string;
  revoked?: boolean;
}

// ─── User Index (fast login lookup) ──────────────────────────────────────────

export interface UserIndexDoc {
  uid: string;
  role: UserRole;
  email: string;
  phone?: string;
}

// ─── JWT Token Payloads ───────────────────────────────────────────────────────

export interface AccessTokenPayload {
  uid: string;
  role: UserRole;
  sessionId: string;
  issuedAt: number;
  type: 'access';
}

export interface RefreshTokenPayload {
  uid: string;
  role: UserRole;
  sessionId: string;
  issuedAt: number;
  type: 'refresh';
}

// ─── Auth Response ────────────────────────────────────────────────────────────

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  role: UserRole;
  uid: string;
}

// ─── Signup Payload (union) ───────────────────────────────────────────────────

export type SignupPayload =
  | ({ role: 'rider' } & RiderCreate)
  | ({ role: 'driver' } & DriverCreate)
  | ({ role: 'delivery_agent' } & DeliveryAgentCreate)
  | ({ role: 'handyman' } & HandymanCreate)
  | ({ role: 'admin' } & AdminCreate);
