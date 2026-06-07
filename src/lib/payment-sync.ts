/**
 * @fileOverview Supabase Payment Sync — server-side only.
 *
 * Replaces the Firebase Cloud Function approach. Called directly from the
 * Next.js payment routes so no separate Cloud Function deployment is needed.
 *
 * Hooks:
 *  • /api/payments/initiate  → syncPaymentPending()   (status: pending)
 *  • /api/webhook/mesomb     → syncPaymentFinal()     (status: completed | failed)
 *  • /api/payments/status    → syncPaymentFinal()     (best-effort poll sync)
 *
 * Uses the Supabase service-role key so it bypasses RLS — safe because this
 * code only runs on the server inside authenticated/webhook routes.
 */

import { supabaseAdmin } from '@/lib/supabase/admin';

// ─── Internal type map ───────────────────────────────────────────────────────

const FIREBASE_TO_SUPABASE_STATUS: Record<string, string> = {
  pending:    'pending',
  PENDING:    'pending',
  processing: 'processing',
  PROCESSING: 'processing',
  success:    'completed',
  SUCCESS:    'completed',
  failed:     'failed',
  FAILED:     'failed',
};

const SERVICE_TYPE_MAP: Record<string, string> = {
  Ride:     'ride',
  ride:     'ride',
  Food:     'food',
  food:     'food',
  Parcel:   'parcel',
  parcel:   'parcel',
  Bus:      'ride',         // mapped to ride for service_type enum
  Wallet:   'topup',
  'Top-Up': 'topup',
  topup:    'topup',
  subscription: 'subscription',
};

// Tables in Supabase that mirror Firebase mission collections
const MISSION_TABLE_MAP: Record<string, string> = {
  ride:   'rides',
  Ride:   'rides',
  food:   'food_orders',
  Food:   'food_orders',
  parcel: 'parcels',
  Parcel: 'parcels',
};

// ─── Public API ──────────────────────────────────────────────────────────────

export interface PendingSyncParams {
  firebaseRef:  string;       // Firestore transaction / payment_request ID
  userId:       string;
  serviceType:  string;       // e.g. 'Ride', 'Food', 'Parcel', 'Wallet'
  serviceId?:   string | null; // Firestore mission doc ID (optional)
  amountXaf:    number;
  provider?:    string;       // 'MTN' | 'ORANGE'
  providerRef?: string | null;
  initiatedAt?: string;       // ISO timestamp
}

/**
 * Upserts a PENDING payment record into Supabase.
 * Call right after creating the Firestore transaction document.
 * Fire-and-forget — never throw; log errors only.
 */
export async function syncPaymentPending(params: PendingSyncParams): Promise<void> {
  try {
    const serviceType = SERVICE_TYPE_MAP[params.serviceType] ?? 'topup';

    const { error } = await (supabaseAdmin as any)
      .from('payments')
      .upsert(
        {
          firebase_ref:  params.firebaseRef,
          user_id:       params.userId,
          service_type:  serviceType,
          service_id:    params.serviceId ?? null,
          amount_xaf:    params.amountXaf,
          currency:      'XAF',
          provider:      params.provider ?? null,
          provider_ref:  params.providerRef ?? null,
          status:        'pending',
          metadata:      {},
          initiated_at:  params.initiatedAt ?? new Date().toISOString(),
        },
        { onConflict: 'firebase_ref' },
      );

    if (error) {
      console.warn('[PaymentSync] Failed to sync pending payment:', params.firebaseRef, error.message);
    } else {
      console.log('[PaymentSync] Pending synced:', params.firebaseRef);
    }
  } catch (err: any) {
    console.warn('[PaymentSync] Unexpected error (pending):', err?.message ?? err);
  }
}

export interface FinalSyncParams {
  firebaseRef:   string;
  userId?:       string;
  serviceType?:  string;
  serviceId?:    string | null;
  amountXaf?:    number;
  provider?:     string;
  providerRef?:  string | null;
  status:        string;        // raw Firebase status (success/failed/SUCCESSFUL/etc.)
  metadata?:     Record<string, unknown>;
  completedAt?:  string;
}

/**
 * Upserts the final payment status into Supabase and mirrors
 * payment_status: 'paid' to the related service row (ride / food_order / parcel).
 * Call after the MeSomb webhook or status-poll confirms the outcome.
 * Fire-and-forget — never throw; log errors only.
 */
export async function syncPaymentFinal(params: FinalSyncParams): Promise<void> {
  try {
    const supabaseStatus = FIREBASE_TO_SUPABASE_STATUS[params.status] ?? 'processing';
    const serviceType    = SERVICE_TYPE_MAP[params.serviceType ?? ''] ?? null;

    const upsertPayload: Record<string, unknown> = {
      firebase_ref: params.firebaseRef,
      status:       supabaseStatus,
      metadata:     params.metadata ?? {},
    };

    if (params.userId)      upsertPayload.user_id      = params.userId;
    if (params.amountXaf)   upsertPayload.amount_xaf   = params.amountXaf;
    if (params.provider)    upsertPayload.provider      = params.provider;
    if (params.providerRef) upsertPayload.provider_ref  = params.providerRef;
    if (serviceType)        upsertPayload.service_type  = serviceType;
    if (params.serviceId)   upsertPayload.service_id    = params.serviceId;

    if (supabaseStatus === 'completed') {
      upsertPayload.completed_at = params.completedAt ?? new Date().toISOString();
    }

    const { error } = await (supabaseAdmin as any)
      .from('payments')
      .upsert(upsertPayload, { onConflict: 'firebase_ref' });

    if (error) {
      console.warn('[PaymentSync] Failed to sync final payment:', params.firebaseRef, error.message);
      return;
    }

    console.log('[PaymentSync] Final synced:', params.firebaseRef, '→', supabaseStatus);

    // Mirror payment_status: 'paid' onto the related geo-service row
    if (supabaseStatus === 'completed' && params.serviceId && params.serviceType) {
      const table = MISSION_TABLE_MAP[params.serviceType];
      if (table) {
        const { error: missionErr } = await (supabaseAdmin as any)
          .from(table)
          .update({ payment_status: 'paid', payment_ref: params.firebaseRef })
          .eq('id', params.serviceId);

        if (missionErr) {
          console.warn(
            `[PaymentSync] Could not update ${table} payment_status:`,
            missionErr.message,
          );
        } else {
          console.log(`[PaymentSync] ${table} ${params.serviceId} → payment_status: paid`);
        }
      }
    }
  } catch (err: any) {
    console.warn('[PaymentSync] Unexpected error (final):', err?.message ?? err);
  }
}
