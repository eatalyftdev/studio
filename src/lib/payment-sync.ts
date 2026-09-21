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

const SERVICE_TYPE_MAP: Record<string, string> = {
  Ride: 'ride', ride: 'ride', Food: 'food', food: 'food',
  Parcel: 'parcel', parcel: 'parcel', Bus: 'ride',
  Wallet: 'topup', 'Top-Up': 'topup', topup: 'topup',
  subscription: 'subscription',
};

const MISSION_TABLE_MAP: Record<string, string> = {
  ride: 'rides', Ride: 'rides', food: 'food_orders', Food: 'food_orders',
  parcel: 'parcels', Parcel: 'parcels',
};

function normalizedStatus(status: string): string {
  return STATUS_MAP[status] ?? 'processing';
}

function basePaymentFields(params: {
  firebaseRef: string;
  reference?: string;
  userId?: string;
  serviceType?: string;
  serviceId?: string | null;
  amountXaf?: number;
  currency?: string;
  provider?: string;
  providerRef?: string | null;
  status: string;
  metadata?: Record<string, unknown>;
  completedAt?: string;
}) {
  const status = normalizedStatus(params.status);
  const amount = params.amountXaf ?? null;
  return {
    firebase_ref: params.firebaseRef,
    reference: params.reference ?? params.firebaseRef,
    user_id: params.userId ?? null,
    service_type: params.serviceType ? (SERVICE_TYPE_MAP[params.serviceType] ?? 'topup') : null,
    service_id: params.serviceId ?? null,
    amount_xaf: amount,
    amount,
    currency: 'XAF',
    // The EataPay payments table stores the gateway in `service`; it does not
    // expose a `provider` column. Keep the mirror payload aligned with the
    // live Supabase schema to avoid PostgREST schema-cache failures.
    service: params.provider ?? null,
    provider_ref: params.providerRef ?? null,
    status,
    metadata: params.metadata ?? {},
    ...(status === 'completed' ? { completed_at: params.completedAt ?? new Date().toISOString() } : {}),
    updated_at: new Date().toISOString(),
  };
}

async function upsertPayment(payload: Record<string, unknown>, reference: string): Promise<boolean> {
  try {
    const { error } = await (supabaseAdmin as any)
      .from('payments')
      .upsert(payload, { onConflict: 'firebase_ref' });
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
  serviceId?: string | null;
  amountXaf: number;
  currency?: string;
  provider?: string;
  providerRef?: string | null;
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
  serviceId?: string | null;
  amountXaf?: number;
  currency?: string;
  provider?: string;
  providerRef?: string | null;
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
