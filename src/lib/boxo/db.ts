/** Boxo webhook event ledger for idempotency and replay protection.
 * Wraps the Supabase `public.boxo_webhook_events` table.
 * deliberately minimal - only what the webhook receiver needs.
 */

import { createClient } from '@supabase/supabase-js';

// Initialize Supabase admin client (server-side only)
const supa = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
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
    })
    .select()
    .single();

  if (error) {
    console.error('[boxo/db] failed to create webhook event', error);
    throw error;
  }
  return data;
}

/* ── Re-exported namespace for webhook route imports ───────────────────── */
export const boxoWebhookEvents = {
  getByEventId,
  create,
};