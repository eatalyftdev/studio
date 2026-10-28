/**
 * @fileOverview Boxo adapter — ServiceOrder persistence.
 *
 * Firestore is the live system of record; collections:
 *   - `service_orders/{id}`      — the order state (CAS versioned)
 *   - `service_order_events/{id}` — append-only transition log
 *
 * Interface is separate from the Firestore impl so the state machine and
 * orchestration can be unit-tested with an in-memory fake.
 */
import type { ServiceOrder, ServiceOrderEvent } from './service-order';

export interface ServiceOrderStore {
  getOrder(id: string): Promise<ServiceOrder | null>;
  createOrder(order: ServiceOrder): Promise<ServiceOrder>;
  /** CAS update: only succeeds if the stored version matches `expectedVersion`. */
  updateOrderCAS(
    id: string,
    order: ServiceOrder,
    expectedVersion: number,
  ): Promise<ServiceOrder>;
  appendEvent(event: ServiceOrderEvent): Promise<void>;
  getEvents(orderId: string): Promise<ServiceOrderEvent[]>;
  linkPaymentOrder(orderId: string, paymentOrderId: string): Promise<void>;
}

const ORDERS = 'service_orders';
const EVENTS = 'service_order_events';

async function firestore() {
  const { getDb } = await import('@/ai/firebase');
  return getDb();
}

export class FirestoreServiceOrderStore implements ServiceOrderStore {
  async getOrder(id: string): Promise<ServiceOrder | null> {
    const db = await firestore();
    const snap = await db.collection(ORDERS).doc(id).get();
    return snap.exists ? (snap.data() as ServiceOrder) : null;
  }

  async createOrder(order: ServiceOrder): Promise<ServiceOrder> {
    const db = await firestore();
    await db.collection(ORDERS).doc(order.id).set(order, { merge: false });
    return order;
  }

  async updateOrderCAS(
    id: string,
    order: ServiceOrder,
    expectedVersion: number,
  ): Promise<ServiceOrder> {
    const db = await firestore();
    const ref = db.collection(ORDERS).doc(id);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error('ORDER_NOT_FOUND');
      const current = snap.data() as ServiceOrder;
      if (current.version !== expectedVersion) {
        throw new Error('VERSION_MISMATCH');
      }
      tx.set(ref, order, { merge: false });
      return order;
    });
  }

  async appendEvent(event: ServiceOrderEvent): Promise<void> {
    const db = await firestore();
    await db.collection(EVENTS).doc(event.id).set(event, { merge: false });
  }

  async getEvents(orderId: string): Promise<ServiceOrderEvent[]> {
    const db = await firestore();
    const snap = await db
      .collection(EVENTS)
      .where('orderId', '==', orderId)
      .orderBy('version', 'asc')
      .get();
    return snap.docs.map((d) => d.data() as ServiceOrderEvent);
  }

  async linkPaymentOrder(orderId: string, paymentOrderId: string): Promise<void> {
    const db = await firestore();
    await db.collection(ORDERS).doc(orderId).set(
      { paymentOrderId, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  }
}

export class MemoryServiceOrderStore implements ServiceOrderStore {
  private readonly orders = new Map<string, ServiceOrder>();
  private readonly events = new Map<string, ServiceOrderEvent[]>();

  async getOrder(id: string) {
    return this.orders.get(id) ?? null;
  }

  async createOrder(order: ServiceOrder) {
    if (this.orders.has(order.id)) throw new Error('ORDER_ALREADY_EXISTS');
    this.orders.set(order.id, { ...order });
    return order;
  }

  async updateOrderCAS(id, order, expectedVersion) {
    const current = this.orders.get(id);
    if (!current) throw new Error('ORDER_NOT_FOUND');
    if (current.version !== expectedVersion) throw new Error('VERSION_MISMATCH');
    this.orders.set(id, { ...order });
    return order;
  }

  async appendEvent(event) {
    const list = this.events.get(event.orderId) ?? [];
    list.push({ ...event });
    this.events.set(event.orderId, list);
  }

  async getEvents(orderId) {
    return (this.events.get(orderId) ?? []).slice();
  }

  async linkPaymentOrder(orderId, paymentOrderId) {
    const current = this.orders.get(orderId);
    if (current) {
      this.orders.set(orderId, { ...current, paymentOrderId, updatedAt: new Date().toISOString() });
    }
  }
}
