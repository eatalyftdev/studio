/**
 * Admin realtor management (Phase 4).
 *   GET  /api/admin/realtors?status=&limit — realtors docs + live counts.
 *   POST /api/admin/realtors/status { uid, status: active|suspended }.
 * Auth: `users` permission. All mutations audited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Query } from 'firebase-admin/firestore';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const status = request.nextUrl.searchParams.get('status') || '';
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  let q = db.collection('realtors').orderBy('createdAt', 'desc').limit(limit) as Query;
  if (status) q = db.collection('realtors').where('status', '==', status).limit(limit) as unknown as Query;
  const snap = await q.get().catch(() => null);
  const docs = (snap?.docs ?? []).map((d) => ({ uid: d.id, ...(d.data() as Record<string, unknown>) }));
  // Live-listing counts per realtor (bounded).
  const counts = new Map<string, number>();
  try {
    const { data } = await supabaseAdmin.from('listings').select('owner_uid').eq('status', 'live').in('owner_uid', docs.map((d) => d.uid)).limit(2000);
    for (const r of ((data ?? []) as Array<{ owner_uid: string }>)) counts.set(r.owner_uid, (counts.get(r.owner_uid) ?? 0) + 1);
  } catch {
    // best-effort
  }
  const items = docs.map((d) => {
    const { ...rest } = d;
    return { ...rest, liveCount: counts.get(d.uid) ?? 0 };
  });
  try {
    await db.collection('audit_logs').add({
      action: 'realtors:view', actor_id: auth.uid, target_id: null, target_type: 'realtors',
      details: { status, count: items.length }, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ items });
}, 'users');

const StatusSchema = z.object({
  uid: z.string().min(1).max(128),
  status: z.enum(['active', 'suspended']),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = StatusSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.collection('realtors').doc(parsed.data.uid).set({ status: parsed.data.status, updatedAt: new Date().toISOString() }, { merge: true });
  try {
    await db.collection('audit_logs').add({
      action: 'realtors:status', actor_id: auth.uid, target_id: parsed.data.uid, target_type: 'realtor',
      details: { status: parsed.data.status }, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
  return NextResponse.json({ success: true });
}, 'users');
