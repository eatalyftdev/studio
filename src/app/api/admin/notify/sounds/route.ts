/**
 * GET    /api/admin/notify/sounds — library (notifications:view).
 * POST   /api/admin/notify/sounds { name, dataBase64, contentType, durationSec? }
 *        — upload ≤500KB mp3/wav/ogg (notifications:manage).
 * DELETE /api/admin/notify/sounds?id= — remove (notifications:manage).
 * Sounds are referenced by routing rules (rule.sound) for Expo playback.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED = new Set(['audio/mpeg', 'audio/wav', 'audio/ogg']);
const MAX_BYTES = 500 * 1024;

const PostSchema = z.object({
  name: z.string().trim().min(1).max(60),
  dataBase64: z.string().min(100).max(MAX_BYTES * 1.4),
  contentType: z.string().min(1).max(40),
  durationSec: z.number().min(1).max(120).optional(),
});

export const GET = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const db = getAdminFirestore();
  const out: Array<Record<string, unknown>> = [];
  if (db) {
    const snap = await db.collection(NOTIFY_COLLECTIONS.SOUNDS).limit(100).get().catch(() => null);
    snap?.docs.forEach((d) => out.push({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  }
  return NextResponse.json({ sounds: out });
}, 'notifications:view');

export const POST = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PostSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  if (!ALLOWED.has(parsed.data.contentType)) {
    return NextResponse.json({ error: 'BAD_FORMAT', message: 'mp3, wav, or ogg only.' }, { status: 400 });
  }
  const buf = Buffer.from(parsed.data.dataBase64, 'base64');
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: 'TOO_LARGE', message: 'Max 500KB.' }, { status: 413 });

  const ext = parsed.data.contentType === 'audio/wav' ? 'wav' : parsed.data.contentType === 'audio/ogg' ? 'ogg' : 'mp3';
  const path = `${randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage.from('notification-sounds').upload(path, buf, {
    contentType: parsed.data.contentType,
    upsert: false,
  });
  if (error) return NextResponse.json({ error: 'UPLOAD_FAILED', message: error.message }, { status: 500 });
  const { data } = supabaseAdmin.storage.from('notification-sounds').getPublicUrl(path);

  const db = getAdminFirestore();
  const doc = {
    name: parsed.data.name,
    url: data.publicUrl,
    contentType: parsed.data.contentType,
    sizeBytes: buf.length,
    durationSec: parsed.data.durationSec ?? null,
    createdAt: new Date().toISOString(),
  };
  const ref = await db?.collection(NOTIFY_COLLECTIONS.SOUNDS).add({ ...doc });
  return NextResponse.json({ success: true, id: ref?.id ?? null, ...doc });
}, 'notifications:manage');

export const DELETE = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  await db?.collection(NOTIFY_COLLECTIONS.SOUNDS).doc(id).delete().catch(() => {});
  return NextResponse.json({ ok: true });
}, 'notifications:manage');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, POST, DELETE, OPTIONS' } });
}
