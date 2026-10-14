import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/promotions/track — impression/click counters for promos + ads.
 * sendBeacon-compatible (same-origin cookies carry auth, no custom headers
 * needed). Stores counts only — no personal data, no user ids.
 */
const BodySchema = z.object({
  id: z.string().min(1).max(128),
  kind: z.enum(['promo', 'ad']),
  event: z.enum(['impression', 'click']),
});

export const POST = withAuth(async (request: NextRequest) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  try {
    const col = parsed.data.kind === 'promo' ? 'promo_codes' : 'promo_ads';
    const field = parsed.data.event === 'impression' ? 'impressions' : 'clicks';
    await db.collection(col).doc(parsed.data.id).set(
      { [field]: FieldValue.increment(1) },
      { merge: true },
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'TRACK_FAILED' }, { status: 500 });
  }
}, { rateLimitConfig: { max: 60, windowMs: 60_000 } });
