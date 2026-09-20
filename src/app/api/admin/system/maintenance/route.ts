/**
 * Maintenance mode (Phase 3) — `system/settings/maintenance` Firestore doc.
 *   GET  — { enabled, message, updatedAt }.
 *   POST — { enabled, message? } (audit-logged).
 * Auth: `settings` permission. (Enforcement stays in existing settings
 * readers — this route only owns the flag.)
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DOC = 'system/settings/maintenance';

export const GET = withAdminAuth(async () => {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const snap = await db.doc(DOC).get().catch(() => null);
  const d = snap?.exists ? snap.data()! : {};
  return NextResponse.json({ enabled: d.enabled === true, message: d.message ?? null, updatedAt: d.updatedAt ?? null });
}, 'settings');

const BodySchema = z.object({
  enabled: z.boolean(),
  message: z.string().max(500).optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.doc(DOC).set(
    { enabled: parsed.data.enabled, message: parsed.data.message ?? null, updatedBy: auth.uid, updatedAt: new Date() },
    { merge: true },
  );
  try {
    await db.collection('audit_logs').add({
      action: 'system:maintenance',
      actor_id: auth.uid,
      target_id: DOC,
      target_type: 'system',
      details: { enabled: parsed.data.enabled },
      created_at: new Date(),
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true, enabled: parsed.data.enabled });
}, 'settings');
