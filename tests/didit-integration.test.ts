import assert from "node:assert/strict";
import test from "node:test";
import crypto from "node:crypto";
import { POST as verifyPost } from "../src/app/api/verify/route";
import { POST as webhookPost } from "../src/app/api/webhooks/didit/route";
import { NextRequest } from "next/server";

// ── Canonicalisation Helpers to Test ──
function shortenFloats(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(shortenFloats);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, shortenFloats(x)]),
    );
  }
  if (typeof v === "number" && !Number.isInteger(v) && v % 1 === 0) return Math.trunc(v);
  return v;
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.keys(v as object)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = sortKeys((v as Record<string, unknown>)[k]);
        return acc;
      }, {});
  }
  return v;
}

const TEST_SECRET = "K1WYpID47A8XOPzOgUehNXcc33RgSbwBXCKaXVNA870";

test("shortenFloats converts whole number floats to integers recursively", () => {
  const input = { a: 1.0, b: [2.0, 3.5], c: { d: 4.0 } };
  const output = shortenFloats(input);
  assert.deepEqual(output, { a: 1, b: [2, 3.5], c: { d: 4 } });
});

test("sortKeys orders keys recursively while preserving array order", () => {
  const input = { z: 1, a: { y: 2, b: 3 }, arr: [3, 2, 1] };
  const sorted = sortKeys(input);
  assert.equal(JSON.stringify(sorted), JSON.stringify({ a: { b: 3, y: 2 }, arr: [3, 2, 1], z: 1 }));
});

test("webhook rejects invalid X-Signature-V2 with 401", async () => {
  process.env.DIDIT_WEBHOOK_SECRET = TEST_SECRET;
  const payload = {
    event_id: "test-event-1",
    timestamp: Math.floor(Date.now() / 1000),
    status: "Approved",
    vendor_data: "usr-123",
  };
  const req = new Request("http://localhost:5000/api/webhooks/didit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-signature-v2": "bad_signature_00000000000000000000000000000000000000000000000000000000",
    },
    body: JSON.stringify(payload),
  });

  const res = await webhookPost(req);
  assert.equal(res.status, 401);
  const text = await res.text();
  assert.equal(text, "bad sig");
});

test("webhook rejects stale timestamp with 401", async () => {
  process.env.DIDIT_WEBHOOK_SECRET = TEST_SECRET;
  const payload = {
    event_id: "test-event-stale",
    timestamp: Math.floor(Date.now() / 1000) - 400, // 400s ago (> 300s)
    status: "Approved",
    vendor_data: "usr-123",
  };
  const canonical = JSON.stringify(sortKeys(shortenFloats(payload)));
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(canonical, "utf8").digest("hex");

  const req = new Request("http://localhost:5000/api/webhooks/didit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-signature-v2": sig,
    },
    body: JSON.stringify(payload),
  });

  const res = await webhookPost(req);
  assert.equal(res.status, 401);
  const text = await res.text();
  assert.equal(text, "stale");
});

test("webhook accepts valid signature and fresh timestamp", async () => {
  process.env.DIDIT_WEBHOOK_SECRET = TEST_SECRET;
  const payload = {
    event_id: "test-event-valid-" + Date.now(),
    timestamp: Math.floor(Date.now() / 1000),
    status: "Approved",
    vendor_data: "usr-123",
    decision: { id_verifications: [] },
  };
  const canonical = JSON.stringify(sortKeys(shortenFloats(payload)));
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(canonical, "utf8").digest("hex");

  const req = new Request("http://localhost:5000/api/webhooks/didit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-signature-v2": sig,
    },
    body: JSON.stringify(payload),
  });

  const res = await webhookPost(req);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text, "ok");
});

test("webhook is idempotent on event_id", async () => {
  process.env.DIDIT_WEBHOOK_SECRET = TEST_SECRET;
  const eventId = "idempotent-event-" + Date.now();
  const payload = {
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    status: "Approved",
    vendor_data: "usr-123",
  };
  const canonical = JSON.stringify(sortKeys(shortenFloats(payload)));
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(canonical, "utf8").digest("hex");

  const createReq = () =>
    new Request("http://localhost:5000/api/webhooks/didit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-signature-v2": sig,
      },
      body: JSON.stringify(payload),
    });

  const res1 = await webhookPost(createReq());
  assert.equal(res1.status, 200);

  const res2 = await webhookPost(createReq());
  assert.equal(res2.status, 200);
});

test("verify route returns 503 if DIDIT_API_KEY is missing", async () => {
  const origKey = process.env.DIDIT_API_KEY;
  delete process.env.DIDIT_API_KEY;

  const req = new NextRequest("http://localhost:5000/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  const res = await verifyPost(req);
  assert.equal(res.status, 503);
  const json = await res.json();
  assert.equal(json.error, "session_create_failed");

  process.env.DIDIT_API_KEY = origKey;
});
