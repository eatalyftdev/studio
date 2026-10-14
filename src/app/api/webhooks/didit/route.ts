/**
 * POST /api/webhooks/didit — Didit status webhook (PUBLIC).
 *
 * Security, in order:
 *   1. IP allow/block screen (admin `ip_blocklist`, best-effort) + rate limit.
 *   2. RAW body via req.text() (never .json() first) → HMAC verify
 *      (V2 canonical → raw bytes → Simple), timing-safe, both env secrets.
 *   3. Timestamp freshness (5 min), env match, event-type allowlist.
 *   4. Idempotent event insert (event_id unique) BEFORE processing.
 *   5. Session matched via OUR stored record (vendor_data is cross-check).
 *   6. Transition guards (no silent VERIFIED downgrade) + confirm-before-grant
 *      re-fetch on weak-evidence VERIFIED.
 * Always 200 after a valid signature (even for no-ops) — only auth failures
 * and malformed envelopes get 4xx, so Didit never retries settled events.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { applyWebhookEvent } from '@/lib/kyc/service';
import { kycLogError, kycLogWarn } from '@/lib/kyc/log';
import '@/lib/kyc/notify'; // side effect: wires status-change pushes

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function ipToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const v = Number(p);
    if (!Number.isInteger(v) || v < 0 || v > 255) return null;
    n = (n << 8) + v;
  }
  return n >>> 0;
}

function cidrContains(cidr: string, ip: string): boolean {
  const [range, bitsRaw] = cidr.split('/');
  const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
  const r = ipToInt(range);
  const a = ipToInt(ip);
  if (r === null || a === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (r & mask) === (a & mask);
}

async function isBlockedIp(ip: string): Promise<boolean> {
  try {
    const db = getAdminFirestore();
    if (!db) return false;
    const snap = await db.collection('ip_blocklist').limit(500).get();
    // Most-recent match wins: order by updatedAt desc, first match decides.
    const ordered = snap.docs
      .map((d) => d.data())
      .filter((v) => {
        const value = String(v.value ?? '');
        if (!value) return false;
        if (v.is_active === false || v.status === 'disabled') return false;
        return cidrContains(value.includes('/') ? value : `${value}/32`, ip);
      })
      .sort((a, b) => new Date(b.updatedAt?.toDate?.() ?? 0).getTime() - new Date(a.updatedAt?.toDate?.() ?? 0).getTime());
    if (ordered.length === 0) return false;
    return ordered[0].action === 'block';
  } catch {
    return false; // fail open on store outage (rate limit still applies)
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  if (await isBlockedIp(ip)) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }
  const { allowed, resetAt } = serverRateLimit(ip, '/api/webhooks/didit', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  // RAW body — never parsed before signature verification.
  const rawBody = await request.text();
  if (!rawBody) return NextResponse.json({ error: 'EMPTY_BODY' }, { status: 400 });
  const headers: Record<string, string | null> = {
    'x-signature-v2': request.headers.get('x-signature-v2'),
    'x-signature': request.headers.get('x-signature'),
    'x-signature-simple': request.headers.get('x-signature-simple'),
    'x-timestamp': request.headers.get('x-timestamp'),
  };

  let outcome;
  try {
    outcome = await applyWebhookEvent(rawBody, headers);
  } catch (err) {
    // Unexpected throw (unknown processing state): 500 so Didit retries.
    // The idempotent event insert dedupes the redelivery safely.
    const referenceId = kycLogError({ route: '/api/webhooks/didit', step: 'applyWebhookEvent', errorClass: (err as Error)?.constructor?.name ?? 'Error' });
    return NextResponse.json({ ok: false, referenceId }, { status: 500 });
  }
  if (outcome.note && outcome.note !== 'IGNORED_TYPE') {
    kycLogWarn('/api/webhooks/didit', 'applyWebhookEvent', { note: outcome.note, duplicate: outcome.duplicate ?? false });
  }
  return NextResponse.json(
    { ok: outcome.http === 200, duplicate: outcome.duplicate ?? false, note: outcome.note ?? null },
    { status: outcome.http },
  );
}
