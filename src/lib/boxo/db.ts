/** Boxo webhook event ledger for idempotency, replay protection, and
 *  dead-letter tracking. Wraps the Supabase `public.boxo_webhook_events` table.
 *  Deliberately minimal - only what the webhook receiver needs.
 *
 *  Status machine (per event row):
 *    received    - we accepted the webhook and inserted the row (pre-processing)
 *    processing  - we are actively dispatching side effects
 *    processed   - all side effects completed successfully
 *    failed      - a side effect threw; the row is dead-lettered for retry
 *    dead        - unrecoverable; requires manual intervention
 */

import { createClient } from '@supabase/supabase-js';

// Initialize Supabase admin client (server-side only)
const supa = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/** Get a webhook event by event_id (for replay protection/idempotency check). */
export async function getByEventId(eventId: string) {
  const { data, error } = await supa
    .from('boxo_webhook_events')
    .select('*')
    .eq('event_id', eventId)
    .single();

  if (error || !data) return null;
  return data;
}

/** Create a new webhook event record (records receipt for idempotency). */
export async function create(event: {
  event_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  received_at: Date;
}) {
  const { data, error } = await supa
    .from('boxo_webhook_events')
    .insert({
      event_id: event.event_id,
      event_type: event.event_type,
      payload: event.payload,
      received_at: event.received_at.toISOString(),
      status: 'received',
    })
    .select()
    .single();

  if (error) {
    console.error('[boxo/db] failed to create webhook event', error);
    throw error;
  }
  return data;
}

/** Transition an event row through the status machine. */
export async function updateStatus(
  eventId: string,
  status: 'received' | 'processing' | 'processed' | 'failed' | 'dead',
  errorMessage?: string,
): Promise<void> {
  const update: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (errorMessage !== undefined) update.error_message = errorMessage;

  const { error } = await supa
    .from('boxo_webhook_events')
    .update(update)
    .eq('event_id', eventId);

  if (error) {
    console.error('[boxo/db] failed to update webhook event status', { eventId, status, error });
    throw error;
  }
}

/** Fetch failed events for a retry sweep (status = 'failed', ordered oldest first). */
export async function listFailed(limit: number = 50) {
  const { data, error } = await supa
    .from('boxo_webhook_events')
    .select('*')
    .eq('status', 'failed')
    .order('updated_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('[boxo/db] failed to list failed webhook events', error);
    return [];
  }
  return data || [];
}

/** Mark an event as dead (unrecoverable, needs manual intervention). */
export async function markDead(eventId: string, reason: string): Promise<void> {
  await updateStatus(eventId, 'dead', reason);
}

/* ── Re-exported namespace for webhook route imports ───────────────────── */
export const boxoWebhookEvents = {
  getByEventId,
  create,
  updateStatus,
  listFailed,
  markDead,
};