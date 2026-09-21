/**
 * Admin hotel properties (Phase 5): list + live/pause/reject.
 * Auth: `content`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { listProperties, mutateProperties, parseBody } from '@/lib/admin-hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    return await listProperties(request, auth);
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = parseBody(raw);
  if (!parsed.ok) return parsed.res;
  try {
    return await mutateProperties(auth, parsed.body);
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');
