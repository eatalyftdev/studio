/**
 * Notch Pay — in-system service (replaces mesomb-service.ts + mesomb-client.ts).
 * Plain fetch, no SDK. Server-side only (keys must never reach client bundles).
 *
 * Auth (per Notch Pay docs):
 *   Authorization: <public key>        — all calls
 *   X-Grant:       <private key>       — transfers (payouts) + webhook mgmt
 * Transfers also require the caller's egress IP to be whitelisted in the
 * Notch Pay dashboard (Settings > Developer > IPs).
 */
import crypto from "node:crypto";

const API_BASE = process.env.NOTCHPAY_API_BASE || "https://api.notchpay.co";

export type InternalStatus = "success" | "failed" | "processing";

export interface NotchPayInitInput {
  trxID: string; // EATALYFT-* — sent as `reference`
  amount: number; // integer minor units (XAF = 0 decimals)
  currency?: string; // default XAF
  email?: string;
  phone?: string; // E.164, e.g. +237670000000
  name?: string;
  description?: string;
  callbackUrl?: string;
  metadata?: Record<string, unknown>;
  lockedChannel?: string; // optional: force a channel on the hosted page
}

export interface NotchPayTransaction {
  id?: string;
  reference?: string; // Notch's own ref (trx.xxx) in some payloads
  trxref?: string; // merchant ref (our EATALYFT-*) in some payloads
  amount?: number;
  currency?: string;
  status?: string;
  metadata?: Record<string, unknown>;
  [k: string]: unknown;
}

function publicKey(): string {
  const k = process.env.NOTCHPAY_PUBLIC_KEY;
  if (!k) throw new Error("MISSING_ENV: NOTCHPAY_PUBLIC_KEY");
  return k;
}
function privateKey(): string {
  const k = process.env.NOTCHPAY_PRIVATE_KEY;
  if (!k) throw new Error("MISSING_ENV: NOTCHPAY_PRIVATE_KEY");
  return k;
}

async function call<T = any>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  opts: { grant?: boolean; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const headers: Record<string, string> = {
    Authorization: publicKey(),
    Accept: "application/json",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.grant) headers["X-Grant"] = privateKey();

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 20_000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(t);
  }
}

/** Docs show both `transaction` and `payment` envelopes — accept either. */
export function pickTransaction(payload: any): NotchPayTransaction {
  return (payload?.transaction ?? payload?.payment ?? payload?.data ?? payload ?? {}) as NotchPayTransaction;
}

/**
 * Status mapping (webhook + status checks). Notch statuses:
 * pending | processing | complete | failed | canceled | expired
 * Anything unknown stays `processing` — never credit on an unknown value.
 */
export function mapNotchStatus(raw: unknown): InternalStatus {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "complete" || s === "completed" || s === "success" || s === "successful") return "success";
  if (["failed", "canceled", "cancelled", "expired", "rejected"].includes(s)) return "failed";
  return "processing";
}

/**
 * Step 1 — create the payment. Returns the hosted checkout URL
 * (cards, mobile money, wallets all selectable there).
 */
export async function initializePayment(input: NotchPayInitInput) {
  const payload: Record<string, unknown> = {
    amount: input.amount,
    currency: input.currency || "XAF",
    reference: input.trxID,
    description: input.description,
    callback: input.callbackUrl,
    customer: {
      name: input.name,
      email: input.email,
      phone: input.phone,
    },
    metadata: { ...(input.metadata || {}), trxID: input.trxID },
  };
  if (input.lockedChannel) payload.locked_channel = input.lockedChannel;

  const r = await call("POST", "/payments", payload);
  const tx = pickTransaction(r.data);
  return {
    ok: r.ok && !!(r.data as any)?.authorization_url,
    httpStatus: r.status,
    authorizationUrl: (r.data as any)?.authorization_url as string | undefined,
    notchReference: tx.reference, // store on transactions/{trxID}.notchReference
    transaction: tx,
    raw: r.data,
  };
}

/**
 * Step 2 (native mobile money, no redirect) — pushes the prompt to the handset.
 * channel: cm.mtn | cm.orange | cm.mobile (MTN/Orange auto)
 */
export async function chargeMobileMoney(notchReference: string, channel: string, phone: string, clientIp?: string) {
  const r = await call("POST", `/payments/${encodeURIComponent(notchReference)}`, {
    channel,
    data: { phone },
    ...(clientIp ? { client_ip: clientIp } : {}),
  });
  const tx = pickTransaction(r.data);
  return { ok: r.ok, httpStatus: r.status, status: mapNotchStatus(tx.status), transaction: tx, raw: r.data };
}

/** Verification — the source of truth before any credit. */
export async function retrievePayment(reference: string) {
  const r = await call("GET", `/payments/${encodeURIComponent(reference)}`);
  const tx = pickTransaction(r.data);
  return { ok: r.ok, httpStatus: r.status, status: mapNotchStatus(tx.status), transaction: tx, raw: r.data };
}

export async function cancelPayment(reference: string) {
  const r = await call("DELETE", `/payments/${encodeURIComponent(reference)}`);
  return { ok: r.ok, httpStatus: r.status, raw: r.data };
}

/**
 * Payout (replaces MeSomb makeDeposit). Needs X-Grant + whitelisted egress IP.
 * On Vercel serverless the egress IP is not stable — run this from a static-IP
 * host (see NOTCHPAY-MIGRATION.md §Payouts).
 */
export async function sendTransfer(input: {
  trxID: string;
  amount: number;
  currency?: string;
  channel: string; // cm.mtn | cm.orange
  name: string;
  phone: string;
  description?: string;
}) {
  const r = await call(
    "POST",
    "/transfers",
    {
      amount: input.amount,
      currency: input.currency || "XAF",
      channel: input.channel,
      reference: input.trxID,
      description: input.description,
      beneficiary_data: { name: input.name, phone: input.phone },
    },
    { grant: true }
  );
  const tr = (r.data as any)?.transfer ?? {};
  return { ok: r.ok, httpStatus: r.status, status: mapNotchStatus(tr.status), transfer: tr, raw: r.data };
}

export async function retrieveTransfer(idOrReference: string) {
  const r = await call("GET", `/transfers/${encodeURIComponent(idOrReference)}`, undefined, { grant: true });
  const tr = (r.data as any)?.transfer ?? {};
  return { ok: r.ok, httpStatus: r.status, status: mapNotchStatus(tr.status), transfer: tr, raw: r.data };
}

/* ───────────── webhook helpers (pure — unit-testable) ───────────── */

/**
 * HMAC-SHA256 hex of the RAW body with the webhook hash key, header
 * `x-notch-signature`. No timestamp is signed, so there is NO replay
 * protection from the signature alone → callers must dedupe by event id and
 * re-verify via retrievePayment() before crediting.
 */
export function verifyNotchSignature(rawBody: string, signatureHeader: string | null | undefined, hashKey: string): boolean {
  if (!rawBody || !signatureHeader || !hashKey) return false;
  const expected = crypto.createHmac("sha256", hashKey).update(rawBody, "utf8").digest("hex");
  const got = signatureHeader.trim().toLowerCase();
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(got, "utf8");
  if (a.length !== b.length) return false; // timingSafeEqual throws on length mismatch
  return crypto.timingSafeEqual(a, b);
}

export interface ParsedNotchEvent {
  eventId: string | null;
  type: string; // payment.complete | payment.failed | transfer.complete ...
  kind: "payment" | "transfer" | "other";
  status: InternalStatus;
  trxID: string | null; // our EATALYFT-* reference, resolved defensively
  notchReference: string | null;
  amount: number | null;
  currency: string | null;
  data: NotchPayTransaction;
}

const OUR_PREFIX = "EATALYFT-";

/** The docs show `reference` and `trxref` swapping roles; pick whichever carries our prefix. */
export function resolveTrxID(d: NotchPayTransaction): string | null {
  const meta: any = d.metadata || {};
  const candidates = [d.trxref, d.reference, meta.trxID, (d as any).merchant_reference];
  for (const c of candidates) if (typeof c === "string" && c.startsWith(OUR_PREFIX)) return c;
  return null;
}

export function parseNotchEvent(rawBody: string): ParsedNotchEvent | null {
  let ev: any;
  try {
    ev = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const type = String(ev?.type ?? ev?.event ?? "");
  if (!type) return null;
  const data = (ev?.data ?? {}) as NotchPayTransaction;
  const kind = type.startsWith("payment.") ? "payment" : type.startsWith("transfer.") ? "transfer" : "other";
  // Event type is authoritative when it names a terminal state; else fall back to data.status.
  const status =
    type.endsWith(".complete") ? "success"
    : /\.(failed|canceled|expired)$/.test(type) ? "failed"
    : mapNotchStatus(data.status);
  const notchRef = typeof data.reference === "string" && !data.reference.startsWith(OUR_PREFIX) ? data.reference : null;
  return {
    eventId: typeof ev?.id === "string" ? ev.id : null,
    type,
    kind,
    status,
    trxID: resolveTrxID(data),
    notchReference: notchRef,
    amount: typeof data.amount === "number" ? data.amount : null,
    currency: typeof data.currency === "string" ? data.currency : null,
    data,
  };
}

export function isNotchConfigured(): boolean {
  const pub = (process.env.NOTCHPAY_PUBLIC_KEY || "").trim();
  const hash = (process.env.NOTCHPAY_WEBHOOK_HASH || "").trim();
  if (!pub || !hash) return false;
  const lower = pub.toLowerCase();
  if (lower.startsWith("your-") || lower.startsWith("replace-") || lower.startsWith("xxx")) return false;
  return true;
}
