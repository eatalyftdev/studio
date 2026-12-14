import assert from 'node:assert/strict';
import test from 'node:test';
import {
  boxoClient,
  confirmOrderPayment,
  createOrderIntent,
  createOrderPayment,
  intentDocId,
  getOrderPaymentStatus,
  MemoryBoxoOrderStore,
  parseBoxoAuthorization,
  timingSafeEqualString,
  verifyBoxoPlatformAuth,
  WalletSettlement,
  BoxoAuthError,
  BOXO_NOT_CONFIGURED,
} from '../src/lib/boxo';
import type {
  BoxoCompleteOrderRequest,
  BoxoCompleteOrderResponse,
  BoxoOrderIntentInput,
  BoxoOrderIntentRecord,
  BoxoOrderPaymentRecord,
  BoxoSettlement,
  BoxoSettlementResult,
} from '../src/lib/boxo';

const CLIENT_ID = 'host_test123';
const SECRET = 'secret_test_abc';
const APP_ID = 'app_test456';
const UID = 'user_firebase_1';

process.env.BOXO_PLATFORM_URL = 'https://boxo.sandbox.test';
process.env.BOXO_CLIENT_ID = CLIENT_ID;
process.env.BOXO_CLIENT_SECRET = SECRET;
process.env.BOXO_MINIAPP_APP_IDS = JSON.stringify({ esim: APP_ID });

const basic = (id = CLIENT_ID, secret = SECRET) =>
  `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;

function intentInput(overrides: Partial<BoxoOrderIntentInput> = {}): BoxoOrderIntentInput {
  return { kind: 'wallet', amount: 5000, currency: 'XAF', miniappOrderId: 'mini_1', ...overrides };
}

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    app_id: APP_ID,
    order: {
      amount: '5000.00',
      currency: 'XAF',
      miniapp_order_id: 'mini_1',
      hostapp_user_id: UID,
      items: [{ product_name: 'eSIM', quantity: 1, price: '5000.00' }],
      custom_attributes: { original_attribute: 'kept' },
      ...overrides,
    },
  };
}

class FakeSettlement implements BoxoSettlement {
  calls: Array<{ payment: BoxoOrderPaymentRecord; intent: BoxoOrderIntentRecord }> = [];
  constructor(private readonly result: BoxoSettlementResult) {}
  async settle(payment: BoxoOrderPaymentRecord, intent: BoxoOrderIntentRecord) {
    this.calls.push({ payment, intent });
    return this.result;
  }
}

class FakeCompleter {
  calls: BoxoCompleteOrderRequest[] = [];
  fail = false;
  async completeOrder(body: BoxoCompleteOrderRequest): Promise<BoxoCompleteOrderResponse> {
    this.calls.push(body);
    if (this.fail) throw new Error('platform down');
    return { code: 'SUCCESS' };
  }
}

// ── Auth ───────────────────────────────────────────────────────────────────

test('parses Basic and Token authorization headers', () => {
  assert.deepEqual(parseBoxoAuthorization(basic()), { scheme: 'basic', clientId: CLIENT_ID, secret: SECRET });
  const token = `Token ${Buffer.from(`${CLIENT_ID}:${SECRET}`).toString('base64')}`;
  assert.deepEqual(parseBoxoAuthorization(token), { scheme: 'token', clientId: CLIENT_ID, secret: SECRET });
});

test('rejects malformed authorization headers', () => {
  for (const bad of [null, '', 'Basic', 'Basic ', 'Bearer abc', 'Basic !!!notbase64', 'Basic ' + Buffer.from('nocolon').toString('base64')]) {
    assert.equal(parseBoxoAuthorization(bad as string | null), null, `expected null for ${String(bad)}`);
  }
});

test('verifies matching credentials and surfaces X-User-ID', () => {
  const caller = verifyBoxoPlatformAuth(basic(), ' user_from_header ');
  assert.equal(caller.clientId, CLIENT_ID);
  assert.equal(caller.userId, 'user_from_header');
});

test('rejects a wrong secret and a wrong client id', () => {
  assert.throws(() => verifyBoxoPlatformAuth(basic(CLIENT_ID, 'wrong')), BoxoAuthError);
  assert.throws(() => verifyBoxoPlatformAuth(basic('host_other', SECRET)), BoxoAuthError);
  assert.throws(() => verifyBoxoPlatformAuth(null), BoxoAuthError);
});

test('constant-time compare handles equal, unequal and length-mismatched inputs', () => {
  assert.equal(timingSafeEqualString('abc', 'abc'), true);
  assert.equal(timingSafeEqualString('abc', 'abd'), false);
  assert.equal(timingSafeEqualString('abc', 'abcd'), false);
  assert.equal(timingSafeEqualString('', ''), true);
});

test('fails closed with 503 when Boxo env is missing', () => {
  const saved = { ...process.env };
  delete process.env.BOXO_CLIENT_SECRET;
  try {
    assert.throws(() => verifyBoxoPlatformAuth(basic()), (e) => e === BOXO_NOT_CONFIGURED);
  } finally {
    process.env.BOXO_CLIENT_SECRET = saved.BOXO_CLIENT_SECRET;
  }
});

// ── Intent ─────────────────────────────────────────────────────────────────

test('creates a trusted intent and is idempotent for the same order id', async () => {
  const store = new MemoryBoxoOrderStore();
  const first = await createOrderIntent(store, intentInput(), UID);
  const second = await createOrderIntent(store, intentInput({ amount: 9999 }), UID);
  assert.equal(first.amount, 5000);
  assert.equal(second.amount, 5000, 're-submitting must not change the trusted amount');
});

test('intent ids are scoped to the authenticated user', async () => {
  const store = new MemoryBoxoOrderStore();
  const first = await createOrderIntent(store, intentInput(), UID);
  const second = await createOrderIntent(store, intentInput(), 'someone_else');
  assert.notEqual(first.id, second.id);
  assert.equal(first.uid, UID);
  assert.equal(second.uid, 'someone_else');
});

// ── Boxo → host: create order payment ──────────────────────────────────────

test('creates an order payment re-deriving the trusted amount', async () => {
  const store = new MemoryBoxoOrderStore();
  await createOrderIntent(store, intentInput({ metadata: { sku: 'ESIM-1' } }), UID);
  const res = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });

  assert.equal(res.httpStatus, 200);
  assert.ok(res.body.order_payment_id);
  assert.equal(res.body.error_code, undefined);
  assert.equal(res.body.custom_attributes?.sku, 'ESIM-1');

  const stored = await store.getOrderPayment(res.body.order_payment_id!);
  assert.equal(stored?.status, 'in_process');
  assert.equal(stored?.amount, 5000, 'original Boxo amount remains unchanged');
  assert.equal(stored?.customerAmount, 5200, 'customer pays original amount plus 4% EataLyft fees');
  assert.equal(stored?.pricingSnapshot?.serviceMarkupAmount, 100);
  assert.equal(stored?.pricingSnapshot?.platformFeeAmount, 100);
  assert.equal(stored?.pricingSnapshot?.totalFeeAmount, 200);
  assert.equal(stored?.currency, 'XAF');
  assert.equal(stored?.hostappUserId, UID);
  assert.equal(stored?.customAttributes.original_attribute, 'kept');
  assert.equal(stored?.customAttributes.eatalyft_pricing, undefined, 'EataLyft pricing must not mutate Boxo custom attributes');
  assert.equal(stored?.originalOrder?.amount, '5000.00');
});

test('create order payment is idempotent for the same order', async () => {
  const store = new MemoryBoxoOrderStore();
  await createOrderIntent(store, intentInput(), UID);
  const a = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });
  const b = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });
  assert.equal(a.body.order_payment_id, b.body.order_payment_id);
});

test('rejects a Boxo user header that conflicts with hostapp_user_id', async () => {
  const result = await createOrderPayment(
    { store: new MemoryBoxoOrderStore() },
    createBody() as never,
    { clientId: CLIENT_ID, userId: 'another_user' },
  );
  assert.equal(result.body.error_code, 'USER_MISMATCH');
});

test('rejects unregistered miniapp ids and fractional XAF amounts', async () => {
  const store = new MemoryBoxoOrderStore();
  const unknownApp = await createOrderPayment(
    { store },
    { ...createBody(), app_id: 'unregistered_app' } as never,
    { clientId: CLIENT_ID },
  );
  assert.equal(unknownApp.body.error_code, 'INVALID_APP');

  const fractional = await createOrderPayment(
    { store },
    createBody({ amount: '5000.50' }) as never,
    { clientId: CLIENT_ID },
  );
  assert.equal(fractional.body.error_code, 'INVALID_ORDER_DATA');
});

test('accepts validated direct Boxo orders and rejects trusted-intent price tampering', async () => {
  const store = new MemoryBoxoOrderStore();
  const missing = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });
  // Boxo may create an order payment directly from its miniapp checkout.
  // Without a pre-created intent, the host still validates XAF and amount bounds.
  assert.ok(missing.body.order_payment_id);
  assert.equal(missing.body.error_code, undefined);
  const implicitIntent = await store.getIntent(intentDocId('mini_1', UID));
  assert.equal(implicitIntent?.uid, UID);
  assert.equal(implicitIntent?.amount, 5000);
  assert.equal(implicitIntent?.status, 'pending');

  const intentStore = new MemoryBoxoOrderStore();
  await createOrderIntent(intentStore, intentInput(), UID);
  const tampered = await createOrderPayment(
    { store: intentStore },
    createBody({ amount: '1.00' }) as never,
    { clientId: CLIENT_ID },
  );
  assert.equal(tampered.body.error_code, 'AMOUNT_MISMATCH');
  assert.equal((tampered as { order_payment_id?: string }).order_payment_id, undefined);
});

test('rejects currency mismatch, user mismatch and missing order id', async () => {
  const store = new MemoryBoxoOrderStore();
  await createOrderIntent(store, intentInput(), UID);

  const currency = await createOrderPayment({ store }, createBody({ currency: 'USD' }) as never, { clientId: CLIENT_ID });
  assert.equal(currency.body.error_code, 'AMOUNT_MISMATCH');

  const otherUser = await createOrderPayment({ store }, createBody({ hostapp_user_id: 'someone_else' }) as never, { clientId: CLIENT_ID });
  assert.equal(otherUser.body.error_code, 'USER_MISMATCH');

  const noOrder = await createOrderPayment({ store }, { app_id: APP_ID, order: { amount: '5000', currency: 'XAF' } } as never, { clientId: CLIENT_ID });
  assert.equal(noOrder.body.error_code, 'INVALID_ORDER_DATA');
});

// ── Boxo → host: status ────────────────────────────────────────────────────

test('reports payment status and hides unknown orders', async () => {
  const store = new MemoryBoxoOrderStore();
  await createOrderIntent(store, intentInput(), UID);
  const created = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });
  const id = created.body.order_payment_id!;

  const found = await getOrderPaymentStatus(store, { app_id: APP_ID, client_id: CLIENT_ID, order_payment_id: id });
  assert.equal(found.payment_status, 'in_process');
  assert.equal(found.order_payment_id, id);

  const wrongApp = await getOrderPaymentStatus(store, { app_id: 'app_other', client_id: CLIENT_ID, order_payment_id: id });
  assert.equal(wrongApp.error_code, 'ORDER_NOT_FOUND');

  const missing = await getOrderPaymentStatus(store, { app_id: APP_ID, client_id: CLIENT_ID, order_payment_id: 'boxo_nope' });
  assert.equal(missing.error_code, 'ORDER_NOT_FOUND');
});

// ── Host user → confirm/settle ─────────────────────────────────────────────

async function setupPayment(store: MemoryBoxoOrderStore, settlement: BoxoSettlement, completer: FakeCompleter) {
  await createOrderIntent(store, intentInput(), UID);
  const created = await createOrderPayment({ store }, createBody() as never, { clientId: CLIENT_ID });
  const id = created.body.order_payment_id!;
  return { id, deps: { store, settlement, boxo: completer } };
}

test('confirms payment: settles wallet, consumes intent, notifies Boxo once', async () => {
  const store = new MemoryBoxoOrderStore();
  const settlement = new FakeSettlement({ status: 'paid' });
  const completer = new FakeCompleter();
  const { id, deps } = await setupPayment(store, settlement, completer);

  const result = await confirmOrderPayment(deps, id, UID, { status: 'paid' });
  assert.equal(result.status, 'paid');
  assert.equal(settlement.calls.length, 1);

  const payment = await store.getOrderPayment(id);
  assert.equal(payment?.status, 'paid');
  const intent = await store.getIntent(settlement.calls[0].intent.id);
  assert.equal(intent?.status, 'consumed');
  assert.equal(completer.calls.length, 1);
  assert.equal(completer.calls[0].payment_status, 'paid');
});

test('a failed settlement marks the payment failed and still notifies Boxo', async () => {
  const store = new MemoryBoxoOrderStore();
  const settlement = new FakeSettlement({ status: 'failed', failReason: 'INSUFFICIENT_FUNDS' });
  const completer = new FakeCompleter();
  const { id, deps } = await setupPayment(store, settlement, completer);

  const result = await confirmOrderPayment(deps, id, UID, { status: 'paid' });
  assert.equal(result.status, 'failed');
  assert.equal((await store.getOrderPayment(id))?.failReason, 'INSUFFICIENT_FUNDS');
  assert.equal(completer.calls[0].payment_fail_reason, 'INSUFFICIENT_FUNDS');
});

test('confirm is idempotent and never double-settles', async () => {
  const store = new MemoryBoxoOrderStore();
  const settlement = new FakeSettlement({ status: 'paid' });
  const completer = new FakeCompleter();
  const { id, deps } = await setupPayment(store, settlement, completer);

  await confirmOrderPayment(deps, id, UID, { status: 'paid' });
  const second = await confirmOrderPayment(deps, id, UID, { status: 'paid' });

  assert.equal(second.status, 'paid');
  assert.equal(settlement.calls.length, 1, 'wallet must be debited only once');
});

test('confirm enforces ownership and rejects unknown payments', async () => {
  const store = new MemoryBoxoOrderStore();
  const settlement = new FakeSettlement({ status: 'paid' });
  const completer = new FakeCompleter();
  const { id, deps } = await setupPayment(store, settlement, completer);

  await assert.rejects(() => confirmOrderPayment(deps, id, 'not_owner', { status: 'paid' }), (e: { code?: string }) => e.code === 'FORBIDDEN');
  await assert.rejects(() => confirmOrderPayment(deps, 'boxo_missing', UID, { status: 'paid' }), (e: { code?: string }) => e.code === 'ORDER_NOT_FOUND');
  assert.equal(settlement.calls.length, 0);
});

test('a failing Boxo callback does not fail the confirmation', async () => {
  const store = new MemoryBoxoOrderStore();
  const settlement = new FakeSettlement({ status: 'paid' });
  const completer = new FakeCompleter();
  completer.fail = true;
  const { id, deps } = await setupPayment(store, settlement, completer);

  const result = await confirmOrderPayment(deps, id, UID, { status: 'paid' });
  assert.equal(result.status, 'paid');
});

// ── WalletSettlement guards (no Firestore touched) ─────────────────────────

const paymentRecord = (over: Partial<BoxoOrderPaymentRecord> = {}): BoxoOrderPaymentRecord => ({
  id: 'boxo_p1', intentId: 'i1', appId: APP_ID, clientId: CLIENT_ID, hostappUserId: UID,
  miniappOrderId: 'mini_1', amount: 5000, currency: 'XAF', status: 'in_process',
  failReason: null, customAttributes: {}, createdAt: '', updatedAt: '', ...over,
});
const intentRecord = (over: Partial<BoxoOrderIntentRecord> = {}): BoxoOrderIntentRecord => ({
  id: 'i1', uid: UID, kind: 'wallet', amount: 5000, currency: 'XAF', miniappOrderId: 'mini_1',
  status: 'pending', metadata: {}, createdAt: '', updatedAt: '', ...over,
});

test('WalletSettlement fails closed for unsupported kind/currency/amount', async () => {
  const s = new WalletSettlement();
  assert.equal((await s.settle(paymentRecord(), intentRecord({ kind: 'unknown' }))).failReason, 'SERVICE_SETTLEMENT_UNAVAILABLE');
  assert.equal((await s.settle(paymentRecord(), intentRecord({ currency: 'USD' }))).failReason, 'CURRENCY_UNSUPPORTED');
  assert.equal((await s.settle(paymentRecord({ amount: 12.5 }), intentRecord())).failReason, 'INVALID_AMOUNT');
});

test('WalletSettlement treats a zero-amount order as paid without a debit', async () => {
  const s = new WalletSettlement();
  const result = await s.settle(paymentRecord({ amount: 0 }), intentRecord({ amount: 0 }));
  assert.equal(result.status, 'paid');
});

// ── Outbound client ────────────────────────────────────────────────────────

test('completeOrder posts to the platform with Basic auth and the right body', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ code: 'SUCCESS' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;

  try {
    const body: BoxoCompleteOrderRequest = {
      app_id: APP_ID, client_id: CLIENT_ID, order_payment_id: 'boxo_p1',
      payment_status: 'paid', payment_fail_reason: null,
    };
    const res = await boxoClient().completeOrder(body);

    assert.equal(res.code, 'SUCCESS');
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith('/api/v1/orders/complete-order/'));
    const headers = calls[0].init.headers as Record<string, string>;
    assert.equal(headers.Authorization, basic());
    assert.deepEqual(JSON.parse(calls[0].init.body as string), body);
  } finally {
    globalThis.fetch = original;
  }
});
