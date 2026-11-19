import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyNotchSignature, parseNotchEvent, mapNotchStatus, resolveTrxID, isNotchConfigured } from "../src/lib/notchpay-service";
import { notchpayProvider } from "../src/lib/payments/providers/notchpay";
import {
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
 * ── Gateway routing: Fapshi primary → Notch Pay drain → MeSomb fallback →
 * INIT_FAILED. Env is read at call time, so each case mutates env inside
 * try/finally.
 */
type EnvKey =
  | 'FAPSHI_COLLECT_API_USER'
  | 'FAPSHI_COLLECT_API_KEY'
  | 'FAPSHI_PAYOUT_API_USER'
  | 'FAPSHI_PAYOUT_API_KEY'
  | 'FAPSHI_WEBHOOK_SECRET'
  | 'NOTCHPAY_PUBLIC_KEY'
  | 'NOTCHPAY_WEBHOOK_HASH'
  | 'MESOMB_APPLICATION_KEY'
  | 'MESOMB_ACCESS_KEY'
  | 'MESOMB_SECRET_KEY';

function clearEnv(): Record<string, string | undefined> {
  const saved: Record<string, string | undefined> = {};
  for (const k of [
    'FAPSHI_COLLECT_API_USER', 'FAPSHI_COLLECT_API_KEY',
    'FAPSHI_PAYOUT_API_USER', 'FAPSHI_PAYOUT_API_KEY',
    'FAPSHI_WEBHOOK_SECRET',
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

function enableFapshi(): void {
  process.env.FAPSHI_COLLECT_API_USER = 'fapshi_collect_user';
  process.env.FAPSHI_COLLECT_API_KEY = 'fapshi_collect_key';
  process.env.FAPSHI_PAYOUT_API_USER = 'fapshi_payout_user';
  process.env.FAPSHI_PAYOUT_API_KEY = 'fapshi_payout_key';
  process.env.FAPSHI_WEBHOOK_SECRET = 'fapshi_wh_secret';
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

test("routing: Fapshi configured → MTN/ORANGE route to fapshi (CARD/WALLET → INIT_FAILED)", () => {
  const saved = clearEnv();
  try {
    enableFapshi();
    for (const s of ["MTN", "ORANGE", "MOBILE", "mtn", "orange"]) {
      const r = resolveGatewayForMethod(s);
      assert.ok(r, s);
      assert.equal(r.gateway, "fapshi", s);
      assert.equal(r.fapshiActive, true, s);
      assert.equal(r.drain, false, s);
      assert.equal(r.fallback, false, s);
      assert.equal(r.provider.id, "fapshi", s);
    }
    // Fapshi has no card payments — CARD/WALLET are known channels (Notch drain
    // supports them) but with only Fapshi configured they cannot be serviced.
    for (const s of ["CARD", "WALLET"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503,
        s
      );
    }
    assert.equal(hasActiveGateway(), true);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: Fapshi unconfigured + Notch configured → drain (MTN/ORANGE/CARD/WALLET)", () => {
  const saved = clearEnv();
  try {
    enableNotch();
    for (const s of ["MTN", "ORANGE", "CARD", "WALLET", "MOBILE", "mtn", "card"]) {
      const r = resolveGatewayForMethod(s);
      assert.ok(r, s);
      assert.equal(r.gateway, "notchpay", s);
      assert.equal(r.fapshiActive, false, s);
      assert.equal(r.drain, true, s);
      assert.equal(r.provider.id, "notchpay", s);
    }
    assert.equal(hasActiveGateway(), true);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: Fapshi + Notch both configured → Fapshi wins (Notch is read-only drain)", () => {
  const saved = clearEnv();
  try {
    enableFapshi();
    enableNotch();
    const r = resolveGatewayForMethod("MTN");
    assert.equal(r?.gateway, "fapshi");
    assert.equal(r?.fapshiActive, true);
    assert.equal(r?.drain, false);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: Fapshi + Notch unconfigured + MeSomb configured → graceful fallback (MTN/ORANGE)", () => {
  const saved = clearEnv();
  try {
    enableMeSomb();
    for (const s of ["MTN", "ORANGE", "mtn", "orange"]) {
      const r = resolveGatewayForMethod(s);
      assert.ok(r, s);
      assert.equal(r.gateway, "mesomb", s);
      assert.equal(r.fallback, true, s);
      assert.equal(r.fapshiActive, false, s);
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
    // CARD/WALLET are known channels (Notch drain supports them) but with only
    // MeSomb configured they cannot be serviced → structured INIT_FAILED.
    for (const s of ["CARD", "WALLET"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503,
        s
      );
    }
    // STARLINK is not a known channel → null, not a gateway error.
    assert.equal(resolveGatewayForMethod("STARLINK"), null);
  } finally {
    restoreEnv(saved);
  }
});

test("routing: neither gateway configured → structured INIT_FAILED (HTTP 503)", () => {
  const saved = clearEnv();
  try {
    assert.equal(hasActiveGateway(), false);
    // MTN/ORANGE are known channels (Fapshi/Notch/MeSomb all support them) but
    // no gateway is configured → structured INIT_FAILED.
    for (const s of ["MTN", "ORANGE"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503
          && /no active payment gateway/i.test(err.message),
        s
      );
    }
    // CARD/WALLET are known channels (Notch drain supports them) but no gateway
    // is configured → also structured INIT_FAILED.
    for (const s of ["CARD", "WALLET"]) {
      assert.throws(
        () => resolveGatewayForMethod(s),
        (err: any) => err instanceof NoActiveGatewayError
          && err.code === 'INIT_FAILED'
          && err.status === 503,
        s
      );
    }
    // STARLINK is not a known channel → null, not a gateway error.
    assert.equal(resolveGatewayForMethod("STARLINK"), null);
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
