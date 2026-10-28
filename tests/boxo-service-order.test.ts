import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createServiceOrder,
  getServiceOrder,
  initiateServiceOrderPayment,
  confirmServiceOrderPayment,
  refundServiceOrder,
  transitionOrder,
  canTransition,
  isTerminal,
  isPayable,
  isFulfilled,
  ServiceOrderError,
  MemoryServiceOrderStore,
} from '../src/lib/boxo';
import type { ServiceOrderInput } from '../src/lib/boxo';

const UID = 'user_audit_1';
const NOW = '2026-10-22T00:00:00.000Z';

function input(overrides: Partial<ServiceOrderInput> = {}): ServiceOrderInput {
  return {
    serviceType: 'handyman',
    amountMinor: 5000,
    currency: 'XAF',
    externalReference: 'mini_ord_1',
    ...overrides,
  };
}

async function freshStore() {
  return new MemoryServiceOrderStore();
}

// ── State machine ────────────────────────────────────────────────────────

test('created can advance to pending_payment, expired or cancelled', () => {
  assert.ok(canTransition('created', 'pending_payment'));
  assert.ok(canTransition('created', 'expired'));
  assert.ok(canTransition('created', 'cancelled'));
  assert.equal(canTransition('created', 'paid'), false);
  assert.equal(canTransition('created', 'fulfilled'), false);
});

test('pending_payment can advance to paid, failed, expired or cancelled', () => {
  assert.ok(canTransition('pending_payment', 'paid'));
  assert.ok(canTransition('pending_payment', 'failed'));
  assert.ok(canTransition('pending_payment', 'expired'));
  assert.ok(canTransition('pending_payment', 'cancelled'));
});

test('paid can advance to fulfilling, refunded or cancelled', () => {
  assert.ok(canTransition('paid', 'fulfilling'));
  assert.ok(canTransition('paid', 'refunded'));
  assert.ok(canTransition('paid', 'cancelled'));
});

test('fulfilling can advance to fulfilled or failed', () => {
  assert.ok(canTransition('fulfilling', 'fulfilled'));
  assert.ok(canTransition('fulfilling', 'failed'));
});

test('terminal states allow no transitions', () => {
  for (const s of ['fulfilled', 'failed', 'refunded', 'expired', 'cancelled']) {
    assert.equal(canTransition(s, 'paid'), false);
    assert.equal(canTransition(s, 'fulfilled'), false);
    assert.equal(isTerminal(s), true);
  }
});

test('isPayable only true for pending_payment', () => {
  assert.equal(isPayable('pending_payment'), true);
  assert.equal(isPayable('created'), false);
  assert.equal(isPayable('paid'), false);
  assert.equal(isPayable('failed'), false);
});

test('transitionOrder increments version and sets timestamps', () => {
  const order = {
    id: 'ord_1', uid: UID, serviceType: 'handyman', amountMinor: 5000,
    currency: 'XAF', status: 'created' as const, version: 1,
    externalReference: null, items: [], metadata: {},
    createdAt: NOW, updatedAt: NOW,
  } as any;
  const advanced = transitionOrder(order, 'pending_payment');
  assert.equal(advanced.version, 2);
  assert.equal(advanced.status, 'pending_payment');
  assert.notEqual(advanced.updatedAt, NOW);
});

test('transitionOrder rejects invalid transitions', () => {
  const order = {
    id: 'ord_1', uid: UID, serviceType: 'handyman', amountMinor: 5000,
    currency: 'XAF', status: 'created' as const, version: 1,
    externalReference: null, items: [], metadata: {},
    createdAt: NOW, updatedAt: NOW,
  } as any;
  assert.throws(() => transitionOrder(order, 'paid'), ServiceOrderError);
  assert.throws(() => transitionOrder(order, 'fulfilled'), ServiceOrderError);
});

// ── Service ──────────────────────────────────────────────────────────────

test('createServiceOrder advances created → pending_payment', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);
  assert.equal(order.status, 'pending_payment');
  assert.equal(order.version, 2);
  assert.equal(order.uid, UID);
  assert.equal(order.amountMinor, 5000);
  assert.equal(order.currency, 'XAF');

  const stored = await store.getOrder(order.id);
  assert.equal(stored?.status, 'pending_payment');
});

test('createServiceOrder is idempotent by externalReference', async () => {
  const store = await freshStore();
  const order1 = await createServiceOrder({ store }, input(), UID);
  const order2 = await createServiceOrder({ store }, input(), UID);
  assert.equal(order1.id, order2.id, 'same externalReference → same order id');
});

test('different externalReference → different order', async () => {
  const store = await freshStore();
  const order1 = await createServiceOrder({ store }, input(), UID);
  const order2 = await createServiceOrder({ store }, input({ externalReference: 'mini_ord_2' }), UID);
  assert.notEqual(order1.id, order2.id);
});

test('getServiceOrder returns null for missing order', async () => {
  const store = await freshStore();
  const order = await getServiceOrder(store, 'ord_missing');
  assert.equal(order, null);
});

test('confirmServiceOrderPayment: paid → fulfilling → fulfilled (success)', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);
  assert.equal(order.status, 'pending_payment');

  const confirmed = await confirmServiceOrderPayment({ store }, order.id, 'trx_1', 'paid');
  assert.equal(confirmed.status, 'fulfilled');
  assert.equal(confirmed.version, order.version + 3); // paid→fulfilling→fulfilled = 3 transitions
});

test('confirmServiceOrderPayment: failed → failed (failure)', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);

  const confirmed = await confirmServiceOrderPayment({ store }, order.id, 'trx_2', 'failed', 'insufficient funds');
  assert.equal(confirmed.status, 'failed');
  assert.equal(confirmed.failReason, 'insufficient funds');
});

test('confirmServiceOrderPayment is idempotent for duplicate paid webhooks', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);

  const first = await confirmServiceOrderPayment({ store }, order.id, 'trx_3', 'paid');
  assert.equal(first.status, 'fulfilled');

  const second = await confirmServiceOrderPayment({ store }, order.id, 'trx_3', 'paid');
  assert.equal(second.status, 'fulfilled');
  assert.equal(second.version, first.version, 'duplicate webhook does not change version');
});

test('confirmServiceOrderPayment ignores out-of-order webhooks after terminal', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);

  await confirmServiceOrderPayment({ store }, order.id, 'trx_4', 'paid');
  const after = await confirmServiceOrderPayment({ store }, order.id, 'trx_5', 'failed');
  assert.equal(after.status, 'fulfilled', 'terminal state is not overwritten by late failed webhook');
});

test('confirmServiceOrderPayment rejects unknown order', async () => {
  const store = await freshStore();
  await assert.rejects(
    () => confirmServiceOrderPayment({ store }, 'ord_missing', 'trx_6', 'paid'),
    (err: { code?: string }) => err.code === 'ORDER_NOT_FOUND',
  );
});

test('refundServiceOrder: paid → refunded', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);
  // Manually advance to paid (without auto-fulfilment) to test the refund path.
  const paid = transitionOrder(order, 'paid');
  await store.updateOrderCAS(order.id, paid, order.version);

  const refunded = await refundServiceOrder({ store }, order.id, UID);
  assert.equal(refunded.status, 'refunded');
});

test('refundServiceOrder rejects non-paid orders', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID); // pending_payment

  await assert.rejects(
    () => refundServiceOrder({ store }, order.id, UID),
    (err: { code?: string }) => err.code === 'ORDER_NOT_PAID',
  );
});

test('refundServiceOrder enforces ownership', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);
  await confirmServiceOrderPayment({ store }, order.id, 'trx_8', 'paid');

  await assert.rejects(
    () => refundServiceOrder({ store }, order.id, 'user_other'),
    (err: { code?: string }) => err.code === 'FORBIDDEN',
  );
});

test('initiateServiceOrderPayment rejects non-payable orders', async () => {
  const store = await freshStore();
  const order = await createServiceOrder({ store }, input(), UID);
  await confirmServiceOrderPayment({ store }, order.id, 'trx_9', 'paid'); // now fulfilled

  await assert.rejects(
    () => initiateServiceOrderPayment({ store }, order.id, UID, 'WALLET'),
    (err: { code?: string }) => err.code === 'ORDER_NOT_PAYABLE',
  );
});
