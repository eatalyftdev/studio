/**
 * Manager properties (Phase 5): GET own list, POST create/update.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { authedUid, fail, limited, readJson, requireManager, saveProperty } from '@/lib/hotel-manage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const { data, error } = await supabaseAdmin.from('hotel_properties').select('*').eq('manager_uid', uid).order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: data ?? [] });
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
