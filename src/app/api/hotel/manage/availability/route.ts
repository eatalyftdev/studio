/**
 * POST /api/hotel/manage/availability — bulk night edits (Phase 5).
 * Reuses the shared handler in src/lib/hotel-manage.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { authedUid, fail, limited, readJson, requireManager, saveAvailability } from '@/lib/hotel-manage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const blocked = limited(request, '/api/hotel/manage/availability');
  if (blocked) return blocked;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const body = await readJson(request);
    if (!body.ok) return body.res;
    return await saveAvailability(uid, body.body);
  } catch (err) {
    return fail(err);
  }
}
