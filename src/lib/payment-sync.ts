/**
 * Firestore is the authoritative payment state store. This module mirrors every
 * committed payment state to Supabase using stable keys so Supabase Realtime
 * clients see the same status without becoming a second business processor.
 */

import { supabaseAdmin } from '@/lib/supabase/admin';

const STATUS_MAP: Record<string, string> = {
  pending: 'pending', PENDING: 'pending',
  processing: 'processing', PROCESSING: 'processing',
  success: 'completed', SUCCESS: 'completed', SUCCESSFUL: 'completed',
  completed: 'completed', COMPLETED: 'completed', PAID: 'completed',
  failed: 'failed', FAILED: 'failed', FAIL: 'failed', ERROR: 'failed',
  cancelled: 'failed', CANCELLED: 'failed', expired: 'failed', EXPIRED: 'failed',
  refunded: 'refunded', REFUNDED: 'refunded',
};

/**
 * Canonical Supabase `service_type` per canonical reference code
 * (see payments/reference.ts). Kept lowercase to match the column CHECK.
 */
const SERVICE_TYPE_MAP: Record<string, string> = {
  RIDE: 'ride', Ride: 'ride', ride: 'ride',
  FOOD: 'food', Food: 'food', food: 'food',
  PARCEL: 'parcel', Parcel: 'parcel', parcel: 'parcel',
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

function normalizedStatus(status: string): string {
  return STATUS_MAP[status] ?? 'processing';
}

function normalizedServiceType(serviceType?: string, serviceCode?: string | null): string | null {
  const key = serviceCode || serviceType;
  if (!key) return null;
  return SERVICE_TYPE_MAP[key] ?? SERVICE_TYPE_MAP[String(key).toUpperCase()] ?? 'topup';
}


function basePaymentFields(params: {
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
}) {
  const status = normalizedStatus(params.status);
  const amount = params.amountXaf ?? null;
  const gateway = params.gateway ?? params.provider ?? null;
  return {
    firebase_ref: params.firebaseRef,
    reference: params.reference ?? params.firebaseRef,
    user_id: params.userId ?? null,
    service_type: normalizedServiceType(params.serviceType, params.serviceCode),
    service_id: params.serviceId ?? null,
    amount_xaf: amount,
    amount,
    currency: 'XAF',
    // `service` is the legacy gateway column; `gateway` is the new one added by
    // 20261001_notchpay_multiservice.sql. Both are written for compatibility.
    service: gateway,
    provider: gateway,
    gateway,
    notch_reference: params.providerRef ?? null,
    agency_id: params.agencyId ?? null,
    agency_slug: params.agencySlug ?? null,
    branch_id: params.branchId ?? null,
    branch_slug: params.branchSlug ?? null,
    provider_ref: params.providerRef ?? null,
    status,
    metadata: params.metadata ?? {},
    ...(status === 'completed' ? { completed_at: params.completedAt ?? new Date().toISOString() } : {}),
    updated_at: new Date().toISOString(),
  };
}

/** Columns guaranteed on the live table before the 20261001 migration. */
const LEGACY_PAYMENT_COLUMNS = [
  'firebase_ref', 'reference', 'user_id', 'service_type', 'service_id',
  'amount_xaf', 'amount', 'currency', 'service', 'provider_ref',
  'status', 'metadata', 'completed_at', 'updated_at',
] as const;

function pruneToLegacy(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of LEGACY_PAYMENT_COLUMNS) {
    if (key in payload) out[key] = payload[key];
  }
  return out;
}

/**
 * Upsert a payment mirror row. If the extended columns (gateway /
 * notch_reference / agency / branch) are not present yet — i.e. the
 * 20261001_notchpay_multiservice migration has not been applied — the write is
 * retried with the legacy column set so mirroring never breaks.
 */
async function upsertPayment(payload: Record<string, unknown>, reference: string): Promise<boolean> {
  const attempt = async (body: Record<string, unknown>) =>
    (supabaseAdmin as any)
      .from('payments')
      .upsert(body, { onConflict: 'firebase_ref' });

  try {
    let { error } = await attempt(payload);
    if (error && /column|schema cache/i.test(error.message ?? '')) {
      console.warn('[PaymentSync] Extended payment columns missing — retrying legacy payload:', reference);
      ({ error } = await attempt(pruneToLegacy(payload)));
    }
    if (error) {
      console.warn('[PaymentSync] Supabase mirror failed:', reference, error.message);
      return false;
    }
    console.log('[PaymentSync] Supabase mirror updated:', reference, payload.status);
    return true;
  } catch (err: any) {
    console.warn('[PaymentSync] Supabase mirror exception:', reference, err?.message ?? err);
    return false;
  }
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
  const payload = {
    ...basePaymentFields({ ...params, status: 'pending' }),
    initiated_at: params.initiatedAt ?? new Date().toISOString(),
  };
  await upsertPayment(payload, params.firebaseRef);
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
  const payload = basePaymentFields(params);
  const synced = await upsertPayment(payload, params.firebaseRef);
  if (!synced || normalizedStatus(params.status) !== 'completed' || !params.serviceId || !params.serviceType) return;

  const table = MISSION_TABLE_MAP[params.serviceType];
  if (!table) return;
  try {
    const { error } = await (supabaseAdmin as any)
      .from(table)
      .update({ payment_status: 'paid', payment_ref: params.firebaseRef })
      .eq('id', params.serviceId);
    if (error) console.warn(`[PaymentSync] Mission mirror failed: ${table}/${params.serviceId}`, error.message);
  } catch (err: any) {
    console.warn('[PaymentSync] Mission mirror exception:', err?.message ?? err);
  }
}
