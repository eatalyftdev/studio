import assert from 'node:assert/strict';
import test from 'node:test';
import {
  registerAdapter,
  getAdapter,
  listAdapters,
  resolveCategoryIntent,
} from '../src/lib/boxo/adapters';
import type { MiniappAdapter } from '../src/lib/boxo/adapters';
import { MemoryBoxoOrderStore } from '../src/lib/boxo/boxo.order.store';
import type { BoxoOrderIntentInput } from '../src/lib/boxo/boxo.schemas';

// ── Mock adapter for interface contract tests ──────────────────────────────

let callCount = 0;
const mockAdapter: MiniappAdapter = {
  category: 'mock',
  label: 'Mock Category',
  async resolveIntent(_store, input, uid) {
    callCount++;
    if (uid !== 'user_ok') {
      return { ok: false, reason: 'User mismatch', code: 'USER_MISMATCH' };
    }
    return {
      ok: true,
      intent: {
        id: 'intent_mock_1',
        uid,
        kind: input.kind,
        amount: input.amount,
        currency: input.currency,
        miniappOrderId: input.miniappOrderId,
        status: 'pending',
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  },
  async confirmPayment(_store, payment, providerRef) {
    callCount++;
    return { state: 'fulfilled' };
  },
  async failPayment(_store, payment, reason) {
    callCount++;
    return 'failed';
  },
  async fulfilPayment(_store, payment, _details) {
    callCount++;
    return 'fulfilled';
  },
  mapProviderEvent(eventType) {
    switch (eventType) {
      case 'order.completed':
        return 'fulfilled';
      case 'order.failed':
        return 'failed';
      case 'order.expired':
        return 'expired';
      default:
        return null;
    }
  },
};

test('registerAdapter + getAdapter round-trip', () => {
  registerAdapter(mockAdapter);
  assert.equal(getAdapter('mock'), mockAdapter);
  assert.ok(listAdapters().includes('mock'));
});

test('resolveCategoryIntent delegates to adapter', async () => {
  const store = new MemoryBoxoOrderStore();
  const input: BoxoOrderIntentInput = {
    kind: 'wallet',
    amount: 1000,
    currency: 'XAF',
    miniappOrderId: 'mini_mock_1',
  };
  const res = await resolveCategoryIntent('mock', store, input, 'user_ok');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.intent.uid, 'user_ok');
    assert.equal(res.intent.amount, 1000);
  }
  assert.equal(callCount, 1);
});

test('resolveCategoryIntent rejects user mismatch', async () => {
  const store = new MemoryBoxoOrderStore();
  const input: BoxoOrderIntentInput = {
    kind: 'wallet',
    amount: 1000,
    currency: 'XAF',
    miniappOrderId: 'mini_mock_2',
  };
  const res = await resolveCategoryIntent('mock', store, input, 'user_bad');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'USER_MISMATCH');
  }
});

test('mapProviderEvent returns null for unknown events', () => {
  assert.equal(mockAdapter.mapProviderEvent('order.unknown'), null);
  assert.equal(mockAdapter.mapProviderEvent('sim.activated'), null);
});

test('mapProviderEvent maps known events', () => {
  assert.equal(mockAdapter.mapProviderEvent('order.completed'), 'fulfilled');
  assert.equal(mockAdapter.mapProviderEvent('order.failed'), 'failed');
  assert.equal(mockAdapter.mapProviderEvent('order.expired'), 'expired');
});

test('registerAdapter rejects duplicate category', () => {
  assert.throws(
    () => registerAdapter({ ...mockAdapter, category: 'mock' }),
    /duplicate adapter for category 'mock'/,
  );
});