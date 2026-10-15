import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/promotions/track — impression/click counters (Item 3).
 * Authenticated + rate limited (in-memory store: works with Redis down).
 * - Unknown ids are ignored (no doc = no write).
 * - Impressions dedupe per user × item × day (create-if-absent marker;
 *   duplicate → no counter write).
 * - Aggregate counters only (FieldValue.increment) — no personal data.
 */
const BodySchema = z.object({
  id: z.string().min(1).max(128),
  kind: z.enum(['promo', 'ad']),
  event: z.enum(['impression', 'click']),
});

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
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
    const ref = db.collection(col).doc(parsed.data.id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ ok: true, ignored: true });
    if (parsed.data.event === 'impression') {
      // Per-user/item/day dedupe: first create wins, duplicates skip the write.
      const marker = db.collection('promo_track_dedupes').doc(`${decoded.uid}_${parsed.data.id}_${dayKey()}`);
      try {
        await marker.create({ at: FieldValue.serverTimestamp() });
      } catch {
        return NextResponse.json({ ok: true, duplicate: true });
      }
    }
    const field = parsed.data.event === 'impression' ? 'impressions' : 'clicks';
    await ref.set({ [field]: FieldValue.increment(1) }, { merge: true });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'TRACK_FAILED' }, { status: 500 });
  }
}, { rateLimitConfig: { max: 60, windowMs: 60_000 } });
