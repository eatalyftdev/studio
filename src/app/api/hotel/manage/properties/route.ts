/**
 * Manager properties (Phase 5): GET own list, POST create/update.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { authedUid, fail, limited, readJson, requireManager, saveProperty } from '@/lib/hotel-manage';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

    const snap = await db.collection('hotel_properties').where('manager_uid', '==', uid).orderBy('updated_at', 'desc').get();
    return NextResponse.json({ items: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const blocked = limited(request, '/api/hotel/manage/properties');
  if (blocked) return blocked;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const body = await readJson(request);
    if (!body.ok) return body.res;
    return await saveProperty(uid, body.body);
  } catch (err) {
    return fail(err);
  }
}
