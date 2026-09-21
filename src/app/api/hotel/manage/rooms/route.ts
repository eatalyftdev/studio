/**
 * Manager rooms + rate plans (Phase 5).
 *   GET  /api/hotel/manage/rooms?propertyId= → { rooms, ratePlans }
 *   POST /api/hotel/manage/rooms — create/update room
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { authedUid, fail, limited, ownProperty, readJson, requireManager, saveRoom } from '@/lib/hotel-manage';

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
    const [{ data: rooms }, { data: roomIds }] = await Promise.all([
      supabaseAdmin.from('hotel_room_types').select('*').eq('property_id', propertyId).order('created_at'),
      supabaseAdmin.from('hotel_room_types').select('id').eq('property_id', propertyId),
    ]);
    const ids = ((roomIds ?? []) as Array<{ id: string }>).map((r) => r.id);
    const { data: plans } = ids.length > 0
      ? await supabaseAdmin.from('hotel_rate_plans').select('*').in('room_type_id', ids).order('start_date')
      : { data: [] };
    return NextResponse.json({ rooms: rooms ?? [], ratePlans: plans ?? [] });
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
