/**
 * Boxo order persistence — MariaDB is authoritative for all payable orders.
 * Amounts are stored in integer minor units (100 minor = 1 XAF).
 * The in-memory adapter remains available for deterministic unit tests.
 */
import type { RowDataPacket } from 'mysql2/promise';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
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
  /** Wholesale amount (whole XAF) recorded at settlement. */
  wholesaleAmount?: number | null;
  /** EataLyft markup amount (whole XAF) recorded at settlement. */
  markupAmount?: number | null;
  /** Customer total incl. fees (whole XAF) recorded at settlement. */
  customerTotalAmount?: number | null;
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
  /** Record wholesale/markup/customer-total amounts once an intent settles. */
  recordIntentSettlement?(
    id: string,
    amounts: { wholesaleAmount: number | null; markupAmount: number; customerTotalAmount: number },
  ): Promise<void>;
  getOrderPayment(id: string): Promise<BoxoOrderPaymentRecord | null>;
  /** Insert once; if the id already exists the identical record is returned. */
  createOrderPayment(record: BoxoOrderPaymentRecord): Promise<BoxoOrderPaymentRecord>;
  updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ): Promise<void>;
}

type IntentRow = RowDataPacket & {
  id: string; uid: string; kind: string; amount_minor: string | number;
  wholesale_amount_minor?: string | number | null;
  markup_amount_minor?: string | number | null;
  customer_total_amount_minor?: string | number | null;
  currency: string; miniapp_order_id: string; status: BoxoIntentStatus;
  metadata: string | Record<string, unknown> | null; created_at: Date | string; updated_at: Date | string;
};

type PaymentRow = RowDataPacket & {
  id: string; intent_id: string; app_id: string; client_id: string; hostapp_user_id: string;
  miniapp_order_id: string; amount_minor: string | number; customer_amount_minor: string | number;
  boxo_wholesale_amount_minor: string | number | null;
  pricing_snapshot: string | PriceSnapshot | null;
  original_order: string | BoxoOrderDetailsInput | null;
  currency: string; status: BoxoPaymentStatus; fail_reason: string | null;
  custom_attributes: string | Record<string, unknown> | null;
  created_at: Date | string; updated_at: Date | string;
};

function minorUnits(amount: number, label: string): number {
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`INVALID_${label.toUpperCase()}`);
  const value = Math.round(amount * 100);
  if (!Number.isSafeInteger(value)) throw new Error(`INVALID_${label.toUpperCase()}`);
  return value;
}

function fromMinor(value: string | number): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error('INVALID_STORED_MINOR_AMOUNT');
  return n / 100;
}

function jsonValue<T>(value: string | T | null | undefined, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value) as T; } catch { throw new Error('BOXO_STORED_JSON_CORRUPT'); }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapIntent(row: IntentRow): BoxoOrderIntentRecord {
  return {
    id: row.id, uid: row.uid, kind: row.kind, amount: fromMinor(row.amount_minor),
    wholesaleAmount: row.wholesale_amount_minor == null ? null : fromMinor(row.wholesale_amount_minor),
    markupAmount: row.markup_amount_minor == null ? null : fromMinor(row.markup_amount_minor),
    customerTotalAmount: row.customer_total_amount_minor == null ? null : fromMinor(row.customer_total_amount_minor),
    currency: row.currency, miniappOrderId: row.miniapp_order_id, status: row.status,
    metadata: jsonValue(row.metadata, {}), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
  };
}

function mapPayment(row: PaymentRow): BoxoOrderPaymentRecord {
  const wholesale = row.boxo_wholesale_amount_minor == null ? null : fromMinor(row.boxo_wholesale_amount_minor);
  return {
    id: row.id, intentId: row.intent_id, appId: row.app_id, clientId: row.client_id,
    hostappUserId: row.hostapp_user_id, miniappOrderId: row.miniapp_order_id,
    amount: fromMinor(row.amount_minor), customerAmount: fromMinor(row.customer_amount_minor),
    boxoWholesaleAmount: wholesale,
    pricingSnapshot: jsonValue(row.pricing_snapshot, undefined as unknown as PriceSnapshot | undefined),
    originalOrder: jsonValue(row.original_order, undefined as unknown as BoxoOrderDetailsInput | undefined),
    currency: row.currency, status: row.status, failReason: row.fail_reason,
    customAttributes: jsonValue(row.custom_attributes, {}), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
  };
}

export class MariaDbBoxoOrderStore implements BoxoOrderStore {
  async getIntent(id: string): Promise<BoxoOrderIntentRecord | null> {
    const rows = await dbQuery<IntentRow[]>(
      'SELECT * FROM boxo_order_intents WHERE id=? LIMIT 1', [id],
    );
    return rows[0] ? mapIntent(rows[0]) : null;
  }

  async createIntent(record: BoxoOrderIntentRecord): Promise<void> {
    await dbExecute(
      `INSERT IGNORE INTO boxo_order_intents
       (id,uid,kind,amount_minor,currency,miniapp_order_id,status,metadata,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [record.id,record.uid,record.kind,minorUnits(record.amount,'boxo_intent_amount'),
       record.currency,record.miniappOrderId,record.status,JSON.stringify(record.metadata),
       new Date(record.createdAt),new Date(record.updatedAt)],
    );
    const existing = await this.getIntent(record.id);
    if (!existing) throw new Error('BOXO_INTENT_INSERT_FAILED');
    if (existing.uid !== record.uid || existing.amount !== record.amount ||
        existing.currency !== record.currency || existing.miniappOrderId !== record.miniappOrderId ||
        existing.kind !== record.kind) {
      throw new Error('BOXO_ORDER_INTENT_CONFLICT');
    }
  }

  async markIntentConsumed(id: string): Promise<void> {
    await dbExecute(
      `UPDATE boxo_order_intents
          SET status='consumed',consumed_at=UTC_TIMESTAMP(3),updated_at=UTC_TIMESTAMP(3)
        WHERE id=? AND status='pending'`,
      [id],
    );
    const current = await this.getIntent(id);
    if (!current) throw new Error('BOXO_INTENT_NOT_FOUND');
    if (current.status !== 'consumed') throw new Error('BOXO_INTENT_NOT_CONSUMABLE');
  }

  async recordIntentSettlement(
    id: string,
    amounts: { wholesaleAmount: number | null; markupAmount: number; customerTotalAmount: number },
  ): Promise<void> {
    await dbExecute(
      `UPDATE boxo_order_intents
          SET wholesale_amount_minor=?, markup_amount_minor=?, customer_total_amount_minor=?, updated_at=UTC_TIMESTAMP(3)
        WHERE id=?`,
      [
        amounts.wholesaleAmount == null ? null : minorUnits(amounts.wholesaleAmount, 'boxo_wholesale_amount'),
        minorUnits(amounts.markupAmount, 'boxo_markup_amount'),
        minorUnits(amounts.customerTotalAmount, 'boxo_customer_total'),
        id,
      ],
    );
  }

  async getOrderPayment(id: string): Promise<BoxoOrderPaymentRecord | null> {
    const rows = await dbQuery<PaymentRow[]>(
      'SELECT * FROM boxo_order_payments WHERE id=? LIMIT 1', [id],
    );
    return rows[0] ? mapPayment(rows[0]) : null;
  }

  async createOrderPayment(record: BoxoOrderPaymentRecord): Promise<BoxoOrderPaymentRecord> {
    if (!record.miniappOrderId) throw new Error('BOXO_MINIAPP_ORDER_ID_REQUIRED');
    await dbExecute(
      `INSERT IGNORE INTO boxo_order_payments
       (id,intent_id,app_id,client_id,hostapp_user_id,miniapp_order_id,
        amount_minor,customer_amount_minor,boxo_wholesale_amount_minor,
        pricing_snapshot,original_order,currency,status,fail_reason,custom_attributes,
        created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        record.id,record.intentId,record.appId,record.clientId,record.hostappUserId,record.miniappOrderId,
        minorUnits(record.amount,'boxo_order_amount'),
        minorUnits(record.customerAmount ?? record.amount,'boxo_customer_amount'),
        record.boxoWholesaleAmount == null ? null : minorUnits(record.boxoWholesaleAmount,'boxo_wholesale_amount'),
        record.pricingSnapshot ? JSON.stringify(record.pricingSnapshot) : null,
        record.originalOrder ? JSON.stringify(record.originalOrder) : null,
        record.currency,record.status,record.failReason,
        JSON.stringify(record.customAttributes),new Date(record.createdAt),new Date(record.updatedAt),
      ],
    );
    const existing = await this.getOrderPayment(record.id);
    if (!existing) throw new Error('BOXO_ORDER_PAYMENT_INSERT_FAILED');
    if (existing.intentId !== record.intentId || existing.hostappUserId !== record.hostappUserId ||
        existing.appId !== record.appId || existing.clientId !== record.clientId ||
        existing.miniappOrderId !== record.miniappOrderId || existing.amount !== record.amount) {
      throw new Error('BOXO_ORDER_PAYMENT_IDEMPOTENCY_CONFLICT');
    }
    return existing;
  }

  async updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ): Promise<void> {
    const sets: string[] = [];
    const values: unknown[] = [];
    if (patch.status !== undefined) { sets.push('status=?'); values.push(patch.status); }
    if (patch.failReason !== undefined) { sets.push('fail_reason=?'); values.push(patch.failReason); }
    if (patch.customAttributes !== undefined) { sets.push('custom_attributes=?'); values.push(JSON.stringify(patch.customAttributes)); }
    if (!sets.length) return;
    sets.push('updated_at=UTC_TIMESTAMP(3)');
    values.push(id);
    await dbExecute(
      `UPDATE boxo_order_payments SET ${sets.join(',')} WHERE id=? AND status='in_process'`,
      values as unknown[],
    );
    const current = await this.getOrderPayment(id);
    if (!current) throw new Error('BOXO_ORDER_PAYMENT_NOT_FOUND');
  }
}

/** In-memory store for unit tests and local dry-runs. */
export class MemoryBoxoOrderStore implements BoxoOrderStore {
  private readonly intents = new Map<string, BoxoOrderIntentRecord>();
  private readonly payments = new Map<string, BoxoOrderPaymentRecord>();

  async getIntent(id: string) { return this.intents.get(id) ?? null; }

  async createIntent(record: BoxoOrderIntentRecord) {
    const existing = this.intents.get(record.id);
    if (existing && (existing.uid !== record.uid || existing.amount !== record.amount ||
      existing.currency !== record.currency || existing.miniappOrderId !== record.miniappOrderId)) {
      throw new Error('BOXO_ORDER_INTENT_CONFLICT');
    }
    if (!existing) this.intents.set(record.id, record);
  }

  async markIntentConsumed(id: string) {
    const current = this.intents.get(id);
    if (current) this.intents.set(id, { ...current, status: 'consumed', updatedAt: new Date().toISOString() });
  }

  async recordIntentSettlement(
    id: string,
    amounts: { wholesaleAmount: number | null; markupAmount: number; customerTotalAmount: number },
  ) {
    const current = this.intents.get(id);
    if (current) {
      this.intents.set(id, {
        ...current,
        wholesaleAmount: amounts.wholesaleAmount,
        markupAmount: amounts.markupAmount,
        customerTotalAmount: amounts.customerTotalAmount,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  async getOrderPayment(id: string) { return this.payments.get(id) ?? null; }

  async createOrderPayment(record: BoxoOrderPaymentRecord) {
    const existing = this.payments.get(record.id);
    if (existing) {
      if (existing.intentId !== record.intentId || existing.hostappUserId !== record.hostappUserId ||
          existing.amount !== record.amount) throw new Error('BOXO_ORDER_PAYMENT_IDEMPOTENCY_CONFLICT');
      return existing;
    }
    this.payments.set(record.id, record);
    return record;
  }

  async updateOrderPayment(
    id: string,
    patch: Partial<Pick<BoxoOrderPaymentRecord, 'status' | 'failReason' | 'customAttributes'>>,
  ) {
    const current = this.payments.get(id);
    if (!current || current.status !== 'in_process') return;
    this.payments.set(id, { ...current, ...patch, updatedAt: new Date().toISOString() });
  }
}
