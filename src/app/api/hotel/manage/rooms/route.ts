/**
 * Manager rooms + rate plans (Phase 5).
 *   GET  /api/hotel/manage/rooms?propertyId= → { rooms, ratePlans }
 *   POST /api/hotel/manage/rooms — create/update room
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { authedUid, fail, limited, ownProperty, readJson, requireManager, saveRoom } from '@/lib/hotel-manage';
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
    const propertyId = request.nextUrl.searchParams.get('propertyId') || '';
    if (!propertyId || !(await ownProperty(uid, propertyId))) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

    const [roomsSnap, ratePlansSnap] = await Promise.all([
      db.collection('hotel_room_types').where('property_id', '==', propertyId).orderBy('created_at', 'asc').get(),
      db.collection('hotel_rate_plans').where('property_id', '==', propertyId).orderBy('start_date', 'asc').get(),
    ]);
    const rooms = roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const ratePlans = ratePlansSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ rooms, ratePlans });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const blocked = limited(request, '/api/hotel/manage/rooms');
  if (blocked) return blocked;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const body = await readJson(request);
    if (!body.ok) return body.res;
    return await saveRoom(uid, body.body);
  } catch (err) {
    return fail(err);
  }
}
