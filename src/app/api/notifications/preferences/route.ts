/**
 * GET /api/notifications/preferences — own prefs (merged over defaults)
 * PUT /api/notifications/preferences — replace own prefs (validated keys only)
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { DEFAULT_PREFS, mergePrefs } from '@/lib/notify/prefs';
import { handleCors, withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PutSchema = z.object({
  categories: z.record(z.string(), z.boolean()).optional(),
  channels: z.record(z.string(), z.boolean()).optional(),
  quiet: z.object({
    enabled: z.boolean(),
    start: z.string().regex(/^\d{1,2}:\d{2}$/),
    end: z.string().regex(/^\d{1,2}:\d{2}$/),
  }).optional(),
  urgentBypass: z.boolean().optional(),
  locale: z.enum(['en', 'fr']).optional(),
});

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const snap = await db.collection(NOTIFY_COLLECTIONS.PREFS).doc(decoded.uid).get();
  return NextResponse.json({ prefs: mergePrefs(snap.exists ? (snap.data() as Partial<typeof DEFAULT_PREFS>) : null) });
});

export const PUT = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PutSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const merged = mergePrefs(parsed.data);
  await db.collection(NOTIFY_COLLECTIONS.PREFS).doc(decoded.uid).set(
    { ...merged, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return NextResponse.json({ ok: true, prefs: merged });
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, PUT, OPTIONS' } });
}
