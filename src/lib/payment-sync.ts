/**
 * Payment sync mirror (Supabase) — removed.
 *
 * Supabase has been removed. Firestore is the authoritative payment state
 * store. All sync functions are no-ops: callers are not blocked.
 */

const STATUS_MAP: Record<string, string> = {
  pending: 'pending', PENDING: 'pending',
  processing: 'processing', PROCESSING: 'processing',
  success: 'completed', SUCCESS: 'completed', SUCCESSFUL: 'completed',
  completed: 'completed', COMPLETED: 'completed', PAID: 'completed',
  failed: 'failed', FAILED: 'failed', FAIL: 'failed', ERROR: 'failed',
  cancelled: 'failed', CANCELLED: 'failed', expired: 'failed', EXPIRED: 'failed',
  refunded: 'refunded', REFUNDED: 'refunded',
};

function normalizedStatus(status: string): string {
  return STATUS_MAP[status] ?? 'processing';
}

const SERVICE_TYPE_MAP: Record<string, string> = {
  BUS: 'bus', Bus: 'bus', bus: 'bus',
  HOTEL: 'hotel', Hotel: 'hotel', hotel: 'hotel',
  RENTAL: 'rental', Rental: 'rental', rental: 'rental',
  WALLET: 'topup', Wallet: 'topup', wallet: 'topup',
  'Top-Up': 'topup', topup: 'topup', TOPUP: 'topup',
  subscription: 'subscription',
};

const MISSION_TABLE_MAP: Record<string, string> = {
  ride: 'rides', Ride: 'rides',
  food: 'food_orders', Food: 'food_orders',
  parcel: 'parcels', Parcel: 'parcels',
};

function normalizedServiceType(serviceType?: string, serviceCode?: string | null): string | null {
  const key = serviceCode || serviceType;
  if (!key) return null;
  return SERVICE_TYPE_MAP[key] ?? SERVICE_TYPE_MAP[String(key).toUpperCase()] ?? 'topup';
}

export interface PendingSyncParams {
  firebaseRef: string;
  userId: string;
  serviceType: string;
  serviceCode?: string | null;
  serviceId?: string | null;
  amountXaf: number;
  currency?: string;
  provider?: string;
  providerRef?: string | null;
  gateway?: string;
  agencyId?: string | null;
  agencySlug?: string | null;
  branchId?: string | null;
  branchSlug?: string | null;
  initiatedAt?: string;
}

export async function syncPaymentPending(params: PendingSyncParams): Promise<void> {
  // No-op: Supabase mirror removed.
}

export interface FinalSyncParams {
  firebaseRef: string;
  reference?: string;
  userId?: string;
  serviceType?: string;
  serviceCode?: string | null;
  serviceId?: string | null;
  amountXaf?: number;
  currency?: string;
  provider?: string;
  providerRef?: string | null;
  gateway?: string;
  agencyId?: string | null;
  agencySlug?: string | null;
  branchId?: string | null;
  branchSlug?: string | null;
  status: string;
  metadata?: Record<string, unknown>;
  completedAt?: string;
}

export async function syncPaymentFinal(params: FinalSyncParams): Promise<void> {
  // No-op: Supabase mirror removed.
}
