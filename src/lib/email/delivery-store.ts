import { getAdminFirestore } from '@/lib/firebase-admin';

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

// In-memory fallback for local unit tests or when Firestore isn't reachable
const memoryStore = new Map<string, EmailDeliveryRecord>();

// ── Store Operations ─────────────────────────────────────────────────────────

const COLLECTION = 'email_deliveries';

async function dbRef() {
  const db = getAdminFirestore();
  return db ? db.collection(COLLECTION) : null;
}

/**
 * Checks whether an idempotency key has already been processed or is currently in flight.
 */
export async function checkIdempotency(key: string): Promise<{
  decision: IdempotencyDecision;
  record?: EmailDeliveryRecord;
}> {
  if (!key) return { decision: 'fresh' };

  try {
    const col = await dbRef();
    if (col) {
      const doc = await col.doc(key).get();
      if (doc.exists) {
        const record = doc.data() as EmailDeliveryRecord;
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
    const col = await dbRef();
    if (col) {
      const docId = entry.idempotencyKey || `dlv_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      await col.doc(docId).set({
        event_type: entry.eventType,
        recipient: entry.recipient,
        template: entry.template,
        provider: entry.provider,
        idempotency_key: entry.idempotencyKey ?? null,
        status: 'PENDING',
        metadata: entry.metadata || {},
        created_at: now,
        updated_at: now,
      }, { merge: true });
      deliveryId = docId;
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
    const col = await dbRef();
    if (col && idempotencyKey) {
      await col.doc(idempotencyKey).update({
        status: 'SENT',
        provider,
        provider_message_id: providerMessageId || null,
        sent_at: now,
        updated_at: now,
      });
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
    const col = await dbRef();
    if (col && idempotencyKey) {
      await col.doc(idempotencyKey).update({
        status,
        last_error: errorMsg,
        updated_at: now,
      });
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
