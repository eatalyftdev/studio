import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CIRCUIT_FAILURE_THRESHOLD,
  CIRCUIT_OPEN_MS,
  CIRCUIT_WINDOW_MS,
  circuitStatus,
  classifyDispatchError,
  createCircuitState,
  recordFailure,
  recordSuccess,
  shouldAttempt,
} from '../src/lib/payments/circuit-breaker';
import {
  breakerFor,
  createMemoryRouterStore,
  initiateWithFallback,
  resetBreakers,
} from '../src/lib/payments/router';
import type { PaymentProvider } from '../src/lib/payments/types';

function mockProvider(
  name: string,
  behavior: {
    initiate?: (ref: string) => Promise<Record<string, unknown>>;
    check?: (ref: string) => Promise<Record<string, unknown>>;
    supports?: boolean;
    ready?: boolean;
  } = {}
): PaymentProvider & { calls: { initiate: string[]; check: string[] } } {
  const calls = { initiate: [] as string[], check: [] as string[] };
  return {
    calls,
    id: name,
    label: name,
    countries: ['CM'],
    ready: () => behavior.ready ?? true,
    supports: () => behavior.supports ?? true,
    initiate: async (input) => {
      calls.initiate.push(String(input.reference));
      if (!behavior.initiate) return { success: true, reference: input.reference, status: 'PENDING' as const };
      return behavior.initiate(String(input.reference)) as never;
    },
    check: async (reference: string) => {
      calls.check.push(reference);
      if (!behavior.check) return { success: false, error: 'CHECK_FAILED', reference };
      return behavior.check(reference) as never;
    },
  };
}

const BASE_INPUT = {
  phone: '+237600000000',
  amount: 5000,
  service: 'MTN',
  type: 'Wallet',
  userId: 'user_1',
  mode: 'asynchronous' as const,
};

// ── Circuit breaker ──────────────────────────────────────────────────────────

test('breaker opens after 3 failures in 2 minutes', () => {
  const s = createCircuitState();
  const t0 = 1_000_000;
  assert.equal(circuitStatus(s, t0), 'closed');
  assert.equal(shouldAttempt(s, t0), true);
  recordFailure(s, t0);
  recordFailure(s, t0 + 10_000);
  assert.equal(circuitStatus(s, t0 + 20_000), 'closed');
  recordFailure(s, t0 + 20_000);
  assert.equal(circuitStatus(s, t0 + 20_000), 'open');
  assert.equal(shouldAttempt(s, t0 + 20_000), false);
  assert.equal(CIRCUIT_FAILURE_THRESHOLD, 3);
  assert.equal(CIRCUIT_WINDOW_MS, 120_000);
  assert.equal(CIRCUIT_OPEN_MS, 300_000);
});

test('old failures slide out of the window (no false open)', () => {
  const s = createCircuitState();
  const t0 = 5_000_000;
  recordFailure(s, t0);
  recordFailure(s, t0 + 1_000);
  // Third failure arrives after the first two aged out of the 2-min window.
  recordFailure(s, t0 + CIRCUIT_WINDOW_MS + 5_000);
  assert.equal(circuitStatus(s, t0 + CIRCUIT_WINDOW_MS + 5_000), 'closed');
});

test('half-open probe success closes, probe failure re-opens', () => {
  const s = createCircuitState();
  const t0 = 9_000_000;
  recordFailure(s, t0);
  recordFailure(s, t0 + 1_000);
  recordFailure(s, t0 + 2_000);
  assert.equal(circuitStatus(s, t0 + 3_000), 'open');
  assert.equal(circuitStatus(s, t0 + CIRCUIT_OPEN_MS + 3_000), 'half_open');
  assert.equal(shouldAttempt(s, t0 + CIRCUIT_OPEN_MS + 3_000), true);
  recordSuccess(s);
  assert.equal(circuitStatus(s, t0 + CIRCUIT_OPEN_MS + 4_000), 'closed');

  recordFailure(s, t0 + 10_000_000);
  recordFailure(s, t0 + 10_000_001);
  recordFailure(s, t0 + 10_000_002);
  const reopenAt = t0 + 10_000_002 + CIRCUIT_OPEN_MS + 1;
  assert.equal(circuitStatus(s, reopenAt), 'half_open');
  recordFailure(s, reopenAt); // failed probe
  assert.equal(circuitStatus(s, reopenAt + 1), 'open');
  assert.equal(shouldAttempt(s, reopenAt + 1), false);
});

// ── Error classification ─────────────────────────────────────────────────────

test('dispatch errors classify into config / definite / unknown', () => {
  assert.equal(classifyDispatchError('INVALID_PHONE'), 'config');
  assert.equal(classifyDispatchError('UNSUPPORTED_SERVICE'), 'config');
  assert.equal(classifyDispatchError('KYC_TIER_REQUIRED'), 'config');
  assert.equal(classifyDispatchError('FAILED'), 'definite');
  assert.equal(classifyDispatchError('INSUFFICIENT_FUNDS'), 'definite');
  assert.equal(classifyDispatchError('TIMEOUT'), 'unknown');
  assert.equal(classifyDispatchError('NETWORK_ERROR'), 'unknown');
  assert.equal(classifyDispatchError('HTTP_503'), 'unknown');
  assert.equal(classifyDispatchError('GATEWAY_ERROR'), 'unknown');
  assert.equal(classifyDispatchError(null), 'unknown');
});

// ── Router: no double charge ─────────────────────────────────────────────────

test('definite primary failure falls back under the SAME internal reference', async () => {
  resetBreakers();
  const notch = mockProvider('notchpay', {
    initiate: async (ref) => ({ success: false, error: 'FAILED', reference: ref }),
  });
  const mesomb = mockProvider('mesomb', {
    initiate: async (ref) => ({ success: true, providerRef: 'mesomb-tx-1', reference: ref, status: 'PENDING' }),
  });
  const store = createMemoryRouterStore([
    { name: 'notchpay', enabled: true, priority: 1 },
    { name: 'mesomb', enabled: true, priority: 2 },
  ]);
  const ref = 'EATALYFT-WALLET-TEST-001';

  const out = await initiateWithFallback({
    method: 'MTN',
    type: 'Wallet',
    reference: ref,
    amount: 5000,
    buildInput: () => ({ ...BASE_INPUT, reference: ref }),
    adapters: { notchpay: notch, mesomb: mesomb },
    store,
  });

  assert.equal(out.provider, 'mesomb');
  assert.equal(out.fallbackFrom, 'notchpay');
  assert.ok(out.fallbackReason);
  // BOTH tries used the same internal reference — one payment, never two.
  assert.deepEqual(notch.calls.initiate, [ref]);
  assert.deepEqual(mesomb.calls.initiate, [ref]);
  const recorded = store.attempts.filter((a) => a.internalReference === ref);
  assert.equal(recorded.length, 2);
  assert.equal(recorded[1]!.fallbackFrom, 'notchpay');
});

test('unknown outcome (timeout) is verified first: verified success never retries', async () => {
  resetBreakers();
  const notch = mockProvider('notchpay', {
    initiate: async () => {
      await new Promise((_, reject) => setTimeout(() => reject(new Error('hang')), 50_000));
      return { success: false, reference: 'x' };
    },
    check: async (ref) => ({ success: true, providerRef: 'notch-tx-9', reference: ref, status: 'SUCCESS' }),
  });
  const mesomb = mockProvider('mesomb', {
    initiate: async (ref) => ({ success: true, reference: ref, status: 'PENDING' }),
  });
  const store = createMemoryRouterStore([
    { name: 'notchpay', enabled: true, priority: 1 },
    { name: 'mesomb', enabled: true, priority: 2 },
  ]);

  const out = await initiateWithFallback({
    method: 'MTN',
    type: 'Wallet',
    reference: 'EATALYFT-WALLET-TEST-002',
    amount: 2500,
    buildInput: () => ({ ...BASE_INPUT, reference: 'EATALYFT-WALLET-TEST-002' }),
    adapters: { notchpay: notch, mesomb: mesomb },
    store,
    timeoutMs: 50,
    verifyTimeoutMs: 2000,
  });

  assert.equal(out.provider, 'notchpay');
  assert.deepEqual(mesomb.calls.initiate, []); // second charge NEVER attempted
  assert.ok(notch.calls.check.length >= 1); // verified with the first provider
  assert.equal(out.attempts[out.attempts.length - 1]!.outcome, 'verified_success');
});

test('unknown outcome with failed verify falls back to the next provider', async () => {
  resetBreakers();
  const notch = mockProvider('notchpay', {
    initiate: async (ref) => ({ success: false, error: 'TIMEOUT', reference: ref }),
    check: async (ref) => ({ success: false, error: 'CHECK_FAILED', reference: ref, status: 'FAILED' }),
  });
  const mesomb = mockProvider('mesomb', {
    initiate: async (ref) => ({ success: true, providerRef: 'm-2', reference: ref, status: 'PENDING' }),
  });
  const store = createMemoryRouterStore([
    { name: 'notchpay', enabled: true, priority: 1 },
    { name: 'mesomb', enabled: true, priority: 2 },
  ]);
  const ref = 'EATALYFT-WALLET-TEST-003';

  const out = await initiateWithFallback({
    method: 'ORANGE',
    type: 'Wallet',
    reference: ref,
    amount: 1000,
    buildInput: () => ({ ...BASE_INPUT, service: 'ORANGE', reference: ref }),
    adapters: { notchpay: notch, mesomb: mesomb },
    store,
    timeoutMs: 2000,
    verifyTimeoutMs: 2000,
  });

  assert.equal(out.provider, 'mesomb');
  assert.equal(out.fallbackFrom, 'notchpay');
  assert.deepEqual(mesomb.calls.initiate, [ref]);
});

test('open circuit skips the primary with reason circuit_open', async () => {
  resetBreakers();
  const s = breakerFor('notchpay');
  const t0 = Date.now();
  recordFailure(s, t0);
  recordFailure(s, t0 + 1);
  recordFailure(s, t0 + 2);
  assert.equal(circuitStatus(s, Date.now()), 'open');

  const notch = mockProvider('notchpay', {
    initiate: async (ref) => ({ success: true, reference: ref, status: 'PENDING' }),
  });
  const mesomb = mockProvider('mesomb', {
    initiate: async (ref) => ({ success: true, reference: ref, status: 'PENDING' }),
  });
  const store = createMemoryRouterStore([
    { name: 'notchpay', enabled: true, priority: 1 },
    { name: 'mesomb', enabled: true, priority: 2 },
  ]);
  const ref = 'EATALYFT-WALLET-TEST-004';

  const out = await initiateWithFallback({
    method: 'MTN',
    type: 'Wallet',
    reference: ref,
    amount: 1000,
    buildInput: () => ({ ...BASE_INPUT, reference: ref }),
    adapters: { notchpay: notch, mesomb: mesomb },
    store,
  });

  assert.equal(out.provider, 'mesomb');
  assert.deepEqual(notch.calls.initiate, []); // never touched while open
  assert.equal(out.attempts[0]!.outcome, 'skipped');
  assert.equal(out.attempts[0]!.reason, 'circuit_open');
  resetBreakers();
});

test('missing keys skips the provider without tripping its breaker', async () => {
  resetBreakers();
  const notch = mockProvider('notchpay', { ready: false });
  const mesomb = mockProvider('mesomb', {
    initiate: async (ref) => ({ success: true, reference: ref, status: 'PENDING' }),
  });
  const store = createMemoryRouterStore([
    { name: 'notchpay', enabled: true, priority: 1 },
    { name: 'mesomb', enabled: true, priority: 2 },
  ]);
  const ref = 'EATALYFT-WALLET-TEST-005';

  const out = await initiateWithFallback({
    method: 'MTN',
    type: 'Wallet',
    reference: ref,
    amount: 1000,
    buildInput: () => ({ ...BASE_INPUT, reference: ref }),
    adapters: { notchpay: notch, mesomb: mesomb },
    store,
  });

  assert.equal(out.provider, 'mesomb');
  assert.equal(out.attempts[0]!.reason, 'missing_keys');
  assert.equal(circuitStatus(breakerFor('notchpay'), Date.now()), 'closed');
  resetBreakers();
});
