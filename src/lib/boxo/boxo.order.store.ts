/**
 * @fileOverview Boxo adapter — persistence for order intents and payments.
 *
 * Firestore is the live money/data store for EataLyft, so Boxo order state
 * lives there too (collections `boxo_order_intents`, `boxo_order_payments`).
 * The interface is kept separate from the Firestore implementation so the
 * order service can be unit-tested with an in-memory fake.
 *
 * Document ids are caller-supplied hashes (never raw miniapp ids) so a hostile
 * `miniapp_order_id` can never write outside the collection or contain `/`.
 */
import type { BoxoPaymentStatus } from './boxo.types';
import type { PriceSnapshot } from '@/lib/pricing/service-pricing';
import type { BoxoOrderDetailsInput } from './boxo.schemas';

export type BoxoIntentStatus = 'pending' | 'consumed' | 'cancelled';

export interface BoxoOrderIntentRecord {
  id: string;
  uid: string;
  kind: string;
  amount: number;
  currency: string;
  miniappOrderId: string;
  status: BoxoIntentStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface BoxoOrderPaymentRecord {
  id: string;
  intentId: string;
  appId: string;
  clientId: string;
  hostappUserId: string;
  miniappOrderId: string | null;
  /** Original amount supplied by Boxo; never overwrite this source value. */
  amount: number;
  /** Amount collected from the EataLyft customer, including EataLyft fees. */
  customerAmount?: number;
  /** Immutable EataLyft fee calculation captured when this order was created. */
  pricingSnapshot?: PriceSnapshot;
  /** Boxo wholesale amount when supplied by the documented order payload. */
  boxoWholesaleAmount?: number | null;
  /** Original Boxo order payload snapshot; never mutate before reconciliation. */
  originalOrder?: BoxoOrderDetailsInput;
  currency: string;
  status: BoxoPaymentStatus;
  failReason: string | null;
  customAttributes: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface BoxoOrderStore {
  getIntent(id: string): Promise<BoxoOrderIntentRecord | null>;
  createIntent(record: BoxoOrderIntentRecord): Promise<void>;
  markIntentConsumed(id: string): Promise<void>;
  getOrderPayment(id: string): Promise<BoxoOrderPaymentRecord | null>;
  /** Insert once; if the id already exists the existing record is returned. */
  createOrderPayment(record: BoxoOrderPaymentRecord): Promise<BoxoOrderPaymentRecord>;
  updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ): Promise<void>;
}

const INTENTS = 'boxo_order_intents';
const PAYMENTS = 'boxo_order_payments';

async function firestore() {
  const { getDb } = await import('@/ai/firebase');
  return getDb();
}

export class FirestoreBoxoOrderStore implements BoxoOrderStore {
  async getIntent(id: string): Promise<BoxoOrderIntentRecord | null> {
    const db = await firestore();
    const snap = await db.collection(INTENTS).doc(id).get();
    return snap.exists ? (snap.data() as BoxoOrderIntentRecord) : null;
  }

  async createIntent(record: BoxoOrderIntentRecord): Promise<void> {
    const db = await firestore();
    await db.collection(INTENTS).doc(record.id).set(record, { merge: false });
  }

  async markIntentConsumed(id: string): Promise<void> {
    const db = await firestore();
    await db
      .collection(INTENTS)
      .doc(id)
      .set({ status: 'consumed', updatedAt: new Date().toISOString() }, { merge: true });
  }

  async getOrderPayment(id: string): Promise<BoxoOrderPaymentRecord | null> {
    const db = await firestore();
    const snap = await db.collection(PAYMENTS).doc(id).get();
    return snap.exists ? (snap.data() as BoxoOrderPaymentRecord) : null;
  }

  async createOrderPayment(record: BoxoOrderPaymentRecord): Promise<BoxoOrderPaymentRecord> {
    const db = await firestore();
    const ref = db.collection(PAYMENTS).doc(record.id);
    try {
      await ref.create(record);
      return record;
    } catch (err) {
      const code = (err as { code?: number | string }).code;
      if (code === 6 || code === 'already-exists' || code === 'ALREADY_EXISTS') {
        const existing = await ref.get();
        if (existing.exists) return existing.data() as BoxoOrderPaymentRecord;
      }
      throw err;
    }
  }

  async updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ): Promise<void> {
    const db = await firestore();
    await db
      .collection(PAYMENTS)
      .doc(id)
      .set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true });
  }
}

/** In-memory store for unit tests and local dry-runs. */
export class MemoryBoxoOrderStore implements BoxoOrderStore {
  private readonly intents = new Map<string, BoxoOrderIntentRecord>();
  private readonly payments = new Map<string, BoxoOrderPaymentRecord>();

  async getIntent(id: string) {
    return this.intents.get(id) ?? null;
  }

  async createIntent(record: BoxoOrderIntentRecord) {
    this.intents.set(record.id, record);
  }

  async markIntentConsumed(id: string) {
    const current = this.intents.get(id);
    if (current) this.intents.set(id, { ...current, status: 'consumed', updatedAt: new Date().toISOString() });
  }

  async getOrderPayment(id: string) {
    return this.payments.get(id) ?? null;
  }

  async createOrderPayment(record: BoxoOrderPaymentRecord) {
    const existing = this.payments.get(record.id);
    if (existing) return existing;
    this.payments.set(record.id, record);
    return record;
  }

  async updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ) {
    const current = this.payments.get(id);
    if (!current) return;
    this.payments.set(id, { ...current, ...patch, updatedAt: new Date().toISOString() });
  }
}
