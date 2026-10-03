import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyNotchSignature, parseNotchEvent, mapNotchStatus, resolveTrxID, isNotchConfigured } from "../src/lib/notchpay-service";
import { notchpayProvider } from "../src/lib/payments/providers/notchpay";
import {
  resolveProviderForService,
  resolveGatewayForMethod,
  hasActiveGateway,
  NoActiveGatewayError,
} from "../src/lib/payments/providers/registry";

const KEY = "hash_test_123";
const sign = (b: string, k = KEY) => crypto.createHmac("sha256", k).update(b).digest("hex");

test("valid signature passes", () => {
  const body = JSON.stringify({ id: "evt_1", type: "payment.complete", data: { reference: "EATALYFT-FOOD-1" } });
  assert.equal(verifyNotchSignature(body, sign(body), KEY), true);
});
test("tampered body, wrong key, missing/short header all fail (no throw)", () => {
  const body = '{"a":1}';
  assert.equal(verifyNotchSignature(body + " ", sign(body), KEY), false);
  assert.equal(verifyNotchSignature(body, sign(body, "other"), KEY), false);
  assert.equal(verifyNotchSignature(body, null, KEY), false);
  assert.equal(verifyNotchSignature(body, "abc", KEY), false);
  assert.equal(verifyNotchSignature("", sign(""), KEY), false);
});
test("status mapping — unknown never becomes success", () => {
  assert.equal(mapNotchStatus("complete"), "success");
  for (const s of ["failed", "canceled", "expired"]) assert.equal(mapNotchStatus(s), "failed");
  for (const s of ["pending", "processing", "weird", undefined, ""]) assert.equal(mapNotchStatus(s as any), "processing");
});
test("trxID resolves from reference OR trxref OR metadata", () => {
  assert.equal(resolveTrxID({ reference: "EATALYFT-RIDE-9" }), "EATALYFT-RIDE-9");
  assert.equal(resolveTrxID({ reference: "trx.abc", trxref: "EATALYFT-BUS-2" }), "EATALYFT-BUS-2");
  assert.equal(resolveTrxID({ reference: "trx.abc", metadata: { trxID: "EATALYFT-HOTEL-3" } }), "EATALYFT-HOTEL-3");
  assert.equal(resolveTrxID({ reference: "trx.abc" }), null);
});
test("parseNotchEvent: terminal event type wins over stale data.status", () => {
  const raw = JSON.stringify({ id: "evt_9", type: "payment.complete", data: { reference: "trx.abc", trxref: "EATALYFT-WALLET-u1-1", status: "processing", amount: 5000, currency: "XAF" } });
  const e = parseNotchEvent(raw)!;
  assert.equal(e.status, "success");
  assert.equal(e.trxID, "EATALYFT-WALLET-u1-1");
  assert.equal(e.notchReference, "trx.abc");
  assert.equal(e.kind, "payment");
  assert.equal(e.amount, 5000);
});
test("parseNotchEvent: accepts `event` key, rejects garbage", () => {
  assert.equal(parseNotchEvent(JSON.stringify({ event: "payment.failed", data: {} }))!.status, "failed");
  assert.equal(parseNotchEvent("not json"), null);
  assert.equal(parseNotchEvent("{}"), null);
});
/**
 * ── Gateway routing: Notch Pay primary → MeSomb fallback → INIT_FAILED ─────
 * Env is read at call time, so each case mutates env inside try/finally.
 */
type EnvKey =
  | 'NOTCHPAY_PUBLIC_KEY'
  | 'NOTCHPAY_WEBHOOK_HASH'
  | 'MESOMB_APPLICATION_KEY'
  | 'MESOMB_ACCESS_KEY'
  | 'MESOMB_SECRET_KEY';

function clearEnv(): Record<string, string | undefined> {
  const saved: Record<string, string | undefined> = {};
  for (const k of [
    'NOTCHPAY_PUBLIC_KEY', 'NOTCHPAY_WEBHOOK_HASH',
    'MESOMB_APPLICATION_KEY', 'MESOMB_ACCESS_KEY', 'MESOMB_SECRET_KEY',
  ] as EnvKey[]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  return saved;
}

function restoreEnv(saved: Record<string, string | undefined>): void {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

function enableNotch(): void {
  process.env.NOTCHPAY_PUBLIC_KEY = 'pk_live_eatahyft_test';
  process.env.NOTCHPAY_WEBHOOK_HASH = 'hash_live_eatahyft_test';
}

function enableMeSomb(): void {
  process.env.MESOMB_APPLICATION_KEY = 'mesomb-app-key-live';
  process.env.MESOMB_ACCESS_KEY = 'mesomb-access-live';
  process.env.MESOMB_SECRET_KEY = 'mesomb-secret-live';
}

test("routing: Notch configured → MTN/ORANGE/CARD/WALLET all route to notchpay", () => {
  const saved = clearEnv();
  try {
    enableNotch();
    for (const s of ["MTN", "ORANGE", "CARD", "WALLET", "MOBILE", "mtn", "card"]) {
      const r = resolveGatewayForMethod(s);
      assert.ok(r, s);
      assert.equal(r.gateway, "notchpay", s);
      assert.equal(r.notchActive, true, s);
      assert.equal(r.fallback, false, s);
      assert.equal(r.provider.id, "notchpay", s);
    }
    // Legacy helper agrees.
    assert.equal(resolveProviderForService("MTN")?.id, "notchpay");
    assert.equal(hasActiveGateway(), true);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: Notch unconfigured + MeSomb configured → graceful fallback (MTN/ORANGE)", () => {
  const saved = clearEnv();
  try {
    enableMeSomb();
    for (const s of ["MTN", "ORANGE", "mtn", "orange"]) {
      const r = resolveGatewayForMethod(s);
      assert.ok(r, s);
      assert.equal(r.gateway, "mesomb", s);
      assert.equal(r.fallback, true, s);
      assert.equal(r.notchActive, false, s);
      assert.equal(r.provider.id, "mesomb", s);
    }
    assert.equal(hasActiveGateway(), true);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: MeSomb fallback cannot service CARD/WALLET → structured INIT_FAILED", () => {
  const saved = clearEnv();
  try {
    enableMeSomb();
    for (const s of ["CARD", "WALLET"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503,
        s
      );
    }
    // Unknown channel is rejected as unsupported (null), not as a gateway error.
    assert.equal(resolveGatewayForMethod("STARLINK"), null);
    assert.equal(resolveProviderForService("STARLINK"), undefined);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: neither gateway configured → structured INIT_FAILED (HTTP 503)", () => {
  const saved = clearEnv();
  try {
    assert.equal(hasActiveGateway(), false);
    for (const s of ["MTN", "ORANGE", "CARD", "WALLET"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503
          && /no active payment gateway/i.test(err.message),
        s
      );
    }
    assert.equal(resolveProviderForService("MTN"), undefined);
  } finally {
    restoreEnv(saved);
  }
});

test("Notch Pay wins when BOTH gateways are configured (MeSomb stays as fallback)", () => {
  const saved = clearEnv();
  try {
    enableNotch();
    enableMeSomb();
    const r = resolveGatewayForMethod("MTN");
    assert.equal(r?.gateway, "notchpay");
    assert.equal(r?.fallback, false);
  } finally {
    restoreEnv(saved);
  }
});

test("adapter supports() and verifyWebhook fail-closed", () => {
  assert.equal(notchpayProvider.supports({ service: "MTN", type: "Wallet" } as never), true);
  assert.equal(notchpayProvider.supports({ service: "CARD", type: "Wallet" } as never), true);
  const saved = process.env.NOTCHPAY_WEBHOOK_HASH;
  delete process.env.NOTCHPAY_WEBHOOK_HASH;
  try {
    const r = notchpayProvider.verifyWebhook!('{"a":1}', new Headers({ "x-notch-signature": "abc" }));
    assert.equal(r.ok, false);
  } finally {
    if (saved !== undefined) process.env.NOTCHPAY_WEBHOOK_HASH = saved;
  }
});
test("isNotchConfigured is false for placeholders", () => {
  const savedPub = process.env.NOTCHPAY_PUBLIC_KEY;
  const savedHash = process.env.NOTCHPAY_WEBHOOK_HASH;
  process.env.NOTCHPAY_PUBLIC_KEY = "your-notchpay-public-key";
  process.env.NOTCHPAY_WEBHOOK_HASH = "your-notchpay-webhook-hash";
  try {
    assert.equal(isNotchConfigured(), false);
  } finally {
    if (savedPub !== undefined) process.env.NOTCHPAY_PUBLIC_KEY = savedPub; else delete process.env.NOTCHPAY_PUBLIC_KEY;
    if (savedHash !== undefined) process.env.NOTCHPAY_WEBHOOK_HASH = savedHash; else delete process.env.NOTCHPAY_WEBHOOK_HASH;
  }
});
