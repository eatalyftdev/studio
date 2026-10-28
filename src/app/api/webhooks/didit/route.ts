import crypto from "node:crypto";
import { getRedis } from "@/lib/redis/client";
import { supabaseAdmin } from "@/lib/supabase/admin";

// ── Canonicalisation Helpers ──

// Whole-number floats (1.0) -> integers (1), recursively. Matches Didit's server canonicalisation.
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

// Recursive lexicographic key sort (array order preserved).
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

// ── Idempotency Store ──

const memoryProcessedEvents = new Set<string>();

async function alreadyProcessed(eventId: string): Promise<boolean> {
  if (!eventId) return false;
  if (memoryProcessedEvents.has(eventId)) return true;

  try {
    const redis = getRedis();
    if (redis) {
      const exists = await redis.exists(`didit:event:${eventId}`);
      if (exists) return true;
    }
  } catch {
    // Redis offline: fallback to Supabase
  }

  try {
    const { data } = await supabaseAdmin
      .from("kyc_webhook_events")
      .select("event_id")
      .eq("event_id", eventId)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

async function markProcessed(eventId: string): Promise<void> {
  if (!eventId) return;
  memoryProcessedEvents.add(eventId);
  if (memoryProcessedEvents.size > 5000) {
    const firstKey = memoryProcessedEvents.values().next().value;
    if (firstKey) memoryProcessedEvents.delete(firstKey);
  }

  try {
    const redis = getRedis();
    if (redis) {
      await redis.set(`didit:event:${eventId}`, "1", "EX", 86400 * 7);
    }
  } catch {
    // Ignore cache failure
  }

  try {
    await supabaseAdmin
      .from("kyc_webhook_events")
      .upsert(
        { event_id: eventId, signature_valid: true, processed_at: new Date().toISOString() },
        { onConflict: "event_id", ignoreDuplicates: true }
      );
  } catch {
    // Ignore store failure
  }
}

// ── State Updaters ──

async function syncFirestoreUser(uid: string, kycStatus: string, details?: Record<string, unknown>): Promise<void> {
  try {
    const { getAdminFirestore } = await import("@/lib/firebase-admin");
    const db = getAdminFirestore();
    if (!db || !uid) return;
    await db.collection("users").doc(uid).set(
      { kycStatus, kycUpdatedAt: new Date(), ...details },
      { merge: true }
    );
  } catch {
    // Mirror is best effort
  }
}

async function setUserVerified(vendorData: string, decision: unknown): Promise<void> {
  if (!vendorData) return;
  try {
    await supabaseAdmin
      .from("kyc_profiles")
      .update({
        status: "VERIFIED",
        verified_at: new Date().toISOString(),
        rejected_reason_code: null,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", vendorData);

    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "VERIFIED" })
      .eq("firebase_uid", vendorData);

    await syncFirestoreUser(vendorData, "approved", { decision });
  } catch (err) {
    console.error("[didit-webhook] setUserVerified failed", err);
  }
}

async function setUserDeclined(vendorData: string, decision: unknown): Promise<void> {
  if (!vendorData) return;
  try {
    await supabaseAdmin
      .from("kyc_profiles")
      .update({
        status: "REJECTED",
        rejected_reason_code: "PROVIDER_DECLINED",
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", vendorData);

    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "REJECTED" })
      .eq("firebase_uid", vendorData);

    await syncFirestoreUser(vendorData, "rejected", {
      rejectionReason: "PROVIDER_DECLINED",
      decision,
    });
  } catch (err) {
    console.error("[didit-webhook] setUserDeclined failed", err);
  }
}

async function setUserPendingReview(vendorData: string): Promise<void> {
  if (!vendorData) return;
  try {
    await supabaseAdmin
      .from("kyc_profiles")
      .update({
        status: "IN_REVIEW",
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", vendorData);

    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "IN_REVIEW" })
      .eq("firebase_uid", vendorData);

    await syncFirestoreUser(vendorData, "in_review");
  } catch (err) {
    console.error("[didit-webhook] setUserPendingReview failed", err);
  }
}

async function reopenNodes(vendorData: string, nodes: unknown): Promise<void> {
  if (!vendorData) return;
  try {
    await supabaseAdmin
      .from("kyc_profiles")
      .update({
        status: "PENDING",
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", vendorData);

    await syncFirestoreUser(vendorData, "pending", { resubmitNodes: nodes });
  } catch (err) {
    console.error("[didit-webhook] reopenNodes failed", err);
  }
}

async function markReverificationNeeded(vendorData: string): Promise<void> {
  if (!vendorData) return;
  try {
    await supabaseAdmin
      .from("kyc_profiles")
      .update({
        status: "EXPIRED",
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", vendorData);

    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "EXPIRED" })
      .eq("firebase_uid", vendorData);

    await syncFirestoreUser(vendorData, "unverified", { reverificationNeeded: true });
  } catch (err) {
    console.error("[didit-webhook] markReverificationNeeded failed", err);
  }
}

async function setSessionStatus(vendorData: string, status: string): Promise<void> {
  if (!vendorData) return;
  try {
    if (status === "In Progress" || status === "Awaiting User") {
      await syncFirestoreUser(vendorData, "pending", { sessionStatus: status });
    } else if (status === "Abandoned" || status === "Expired") {
      await syncFirestoreUser(vendorData, "unverified", { sessionStatus: status });
    }
  } catch {
    // Best-effort status sync
  }
}

// ── Webhook Handler ──

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-signature-v2") ?? "";

  // 1. Canonicalise (shortenFloats -> sortKeys -> JSON.stringify with unescaped Unicode, the JS default).
  let parsed: Record<string, any>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const canonical = JSON.stringify(sortKeys(shortenFloats(parsed)));

  // 2. Constant-time HMAC-SHA256 compare against X-Signature-V2.
  const webhookSecret = process.env.DIDIT_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return new Response("webhook secret not configured", { status: 500 });
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(canonical, "utf8")
    .digest("hex");

  if (
    sig.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  ) {
    return new Response("bad sig", { status: 401 });
  }

  // 3. Freshness — check the SIGNED `parsed.timestamp` field, never the unsigned
  //    `X-Timestamp` header: the header is excluded from the HMAC, so a caller can
  //    replay a captured (body, signature) pair with a freshened header and pass.
  const ts = Number(parsed.timestamp);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) {
    return new Response("stale", { status: 401 });
  }

  // 4. Idempotency — dedupe on event_id (unique per delivery attempt). Use an atomic,
  //    durable store (a DB unique constraint or `SET NX` in Redis) so two concurrent
  //    retries can't both pass the check.
  if (parsed.event_id && (await alreadyProcessed(parsed.event_id))) {
    return new Response("ok");
  }
  if (parsed.event_id) {
    await markProcessed(parsed.event_id);
  }

  // 5. Apply the decision. Status strings are case-sensitive literals.
  switch (parsed.status) {
    case "Approved":
      await setUserVerified(parsed.vendor_data, parsed.decision);
      break;
    case "Declined":
      await setUserDeclined(parsed.vendor_data, parsed.decision);
      break;
    case "In Review":
      await setUserPendingReview(parsed.vendor_data);
      break;
    case "Resubmitted":
      await reopenNodes(parsed.vendor_data, parsed.resubmit_info?.nodes_to_resubmit);
      break;
    case "Kyc Expired":
      await markReverificationNeeded(parsed.vendor_data);
      break;
    case "In Progress":
    case "Awaiting User":
    case "Abandoned":
    case "Expired":
    case "Not Started":
      await setSessionStatus(parsed.vendor_data, parsed.status);
      break;
    default:
      break;
  }

  // 6. Return 2xx within 5 seconds. Push heavy work to a queue if needed.
  return new Response("ok");
}
