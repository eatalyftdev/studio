/**
 * Firebase → Supabase Payment Sync
 *
 * Deploy this as a Firebase Cloud Function.
 * It listens for any write to the `payments/{paymentId}` Firestore collection
 * and upserts the record into the Supabase `payments` table via the service role.
 *
 * Required Firebase Functions environment variables:
 *   SUPABASE_URL              = https://mwrqparialiqdfgxiave.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY = <service-role key — bypasses RLS>
 */

import * as functions from 'firebase-functions';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export const syncPaymentToSupabase = functions.firestore
  .document('payments/{paymentId}')
  .onWrite(async (change, context) => {
    const paymentId = context.params.paymentId;
    const data = change.after.exists ? change.after.data() : null;

    if (!data) return;

    const { error } = await supabase
      .from('payments')
      .upsert(
        {
          firebase_ref:  paymentId,
          user_id:       data.userId ?? null,
          service_type:  data.serviceType,
          service_id:    data.serviceId ?? null,
          amount_xaf:    data.amount,
          provider:      data.provider ?? null,
          provider_ref:  data.providerRef ?? null,
          status:        data.status,
          metadata:      data.metadata ?? {},
          initiated_at:  data.initiatedAt?.toDate()?.toISOString() ?? null,
          completed_at:  data.completedAt?.toDate()?.toISOString() ?? null,
        },
        { onConflict: 'firebase_ref' },
      );

    if (error) {
      console.error('[PaymentSync] Supabase upsert error:', error);
      throw new Error(error.message);
    }

    // Mirror payment_status back to the relevant service row
    if (data.status === 'completed' && data.serviceId) {
      const tableMap: Record<string, string> = {
        ride:   'rides',
        food:   'food_orders',
        parcel: 'parcels',
      };
      const table = tableMap[data.serviceType as string];

      if (table) {
        await supabase
          .from(table)
          .update({ payment_status: 'paid', payment_ref: paymentId })
          .eq('id', data.serviceId);
      }
    }

    console.log(`[PaymentSync] Payment ${paymentId} synced to Supabase`);
  });
