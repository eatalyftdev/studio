import { getAdminClient } from '@/lib/supabase/admin';

// ── Types ────────────────────────────────────────────────────────────────────

export type DeliveryStatus = 'PENDING' | 'SENT' | 'FAILED' | 'DEAD_LETTER';

export interface EmailDeliveryRecord {
  id: string;
  event_type: string;
  recipient: string;
  template: string;
  provider: string;
  provider_message_id?: string | null;
  idempotency_key?: string | null;
  status: DeliveryStatus;
  attempts: number;
  last_error?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  sent_at?: string | null;
  updated_at: string;
}

export type IdempotencyDecision = 'fresh' | 'sent' | 'in_flight';

const IN_FLIGHT_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes lock

// In-memory fallback for local unit tests or when Supabase table isn't reachable
const memoryStore = new Map<string, EmailDeliveryRecord>();

// ── Store Operations ─────────────────────────────────────────────────────────

/**
 * Checks whether an idempotency key has already been processed or is currently in flight.
 */
export async function checkIdempotency(key: string): Promise<{
  decision: IdempotencyDecision;
  record?: EmailDeliveryRecord;
}> {
  if (!key) return { decision: 'fresh' };

  try {
    const admin = getAdminClient();
    if (admin) {
      const { data, error } = await admin
        .from('email_deliveries')
        .select('*')
        .eq('idempotency_key', key)
        .maybeSingle();

      if (!error && data) {
        const record = data as EmailDeliveryRecord;
        if (record.status === 'SENT') {
          return { decision: 'sent', record };
        }
        if (record.status === 'PENDING') {
          const updatedAt = new Date(record.updated_at).getTime();
          if (Date.now() - updatedAt < IN_FLIGHT_TIMEOUT_MS) {
            return { decision: 'in_flight', record };
          }
        }
        return { decision: 'fresh', record };
      }
    }
  } catch {
    // Fall back to memoryStore
  }

  const mem = memoryStore.get(key);
  if (mem) {
    if (mem.status === 'SENT') return { decision: 'sent', record: mem };
    if (mem.status === 'PENDING') {
      const updatedAt = new Date(mem.updated_at).getTime();
      if (Date.now() - updatedAt < IN_FLIGHT_TIMEOUT_MS) {
        return { decision: 'in_flight', record: mem };
      }
    }
  }

  return { decision: 'fresh' };
}

/**
 * Creates or claims an in-flight pending delivery record.
 */
export async function recordPendingDelivery(entry: {
  eventType: string;
  recipient: string;
  template: string;
  provider: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}): Promise<string | null> {
  const now = new Date().toISOString();
  let deliveryId: string | null = null;

  try {
    const admin = getAdminClient();
    if (admin) {
      if (entry.idempotencyKey) {
        const { data, error } = await admin
          .from('email_deliveries')
          .upsert(
            {
              event_type: entry.eventType,
              recipient: entry.recipient,
              template: entry.template,
              provider: entry.provider,
              idempotency_key: entry.idempotencyKey,
              status: 'PENDING',
              metadata: entry.metadata || {},
              updated_at: now,
            },
            { onConflict: 'idempotency_key' }
          )
          .select('id')
          .single();

        if (!error && data) {
          deliveryId = data.id;
        }
      } else {
        const { data, error } = await admin
          .from('email_deliveries')
          .insert({
            event_type: entry.eventType,
            recipient: entry.recipient,
            template: entry.template,
            provider: entry.provider,
            status: 'PENDING',
            metadata: entry.metadata || {},
            created_at: now,
            updated_at: now,
          })
          .select('id')
          .single();

        if (!error && data) {
          deliveryId = data.id;
        }
      }
    }
  } catch {
    // best-effort
  }

  if (entry.idempotencyKey) {
    const existing = memoryStore.get(entry.idempotencyKey);
    memoryStore.set(entry.idempotencyKey, {
      id: deliveryId || existing?.id || `mem_${Date.now()}`,
      event_type: entry.eventType,
      recipient: entry.recipient,
      template: entry.template,
      provider: entry.provider,
      idempotency_key: entry.idempotencyKey,
      status: 'PENDING',
      attempts: (existing?.attempts || 0) + 1,
      metadata: entry.metadata || {},
      created_at: existing?.created_at || now,
      updated_at: now,
    });
  }

  return deliveryId;
}

/**
 * Marks an email delivery as successfully sent.
 */
export async function markDeliverySent(
  idempotencyKey?: string,
  providerMessageId?: string,
  provider = 'unknown'
): Promise<void> {
  const now = new Date().toISOString();

  try {
    const admin = getAdminClient();
    if (admin && idempotencyKey) {
      await admin
        .from('email_deliveries')
        .update({
          status: 'SENT',
          provider,
          provider_message_id: providerMessageId || null,
          sent_at: now,
          updated_at: now,
        })
        .eq('idempotency_key', idempotencyKey);
    }
  } catch {
    // best-effort
  }

  if (idempotencyKey && memoryStore.has(idempotencyKey)) {
    const mem = memoryStore.get(idempotencyKey)!;
    mem.status = 'SENT';
    mem.provider = provider;
    mem.provider_message_id = providerMessageId;
    mem.sent_at = now;
    mem.updated_at = now;
  }
}

/**
 * Marks an email delivery as failed or dead-letter.
 */
export async function markDeliveryFailed(
  idempotencyKey: string | undefined,
  errorMsg: string,
  isDeadLetter = false
): Promise<void> {
  const now = new Date().toISOString();
  const status: DeliveryStatus = isDeadLetter ? 'DEAD_LETTER' : 'FAILED';

  try {
    const admin = getAdminClient();
    if (admin && idempotencyKey) {
      await admin
        .from('email_deliveries')
        .update({
          status,
          last_error: errorMsg,
          updated_at: now,
        })
        .eq('idempotency_key', idempotencyKey);
    }
  } catch {
    // best-effort
  }

  if (idempotencyKey && memoryStore.has(idempotencyKey)) {
    const mem = memoryStore.get(idempotencyKey)!;
    mem.status = status;
    mem.last_error = errorMsg;
    mem.updated_at = now;
  }
}

/**
 * For testing purposes: clears the in-memory fallback store.
 */
export function clearMemoryDeliveryStore(): void {
  memoryStore.clear();
}
