/**
 * Admin hotel payouts (Phase 5): list + mark paid + commission %.
 * Money moves → `payouts` permission on every call here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { listPayouts, mutatePayouts, parseBody, payoutsAllowed } from '@/lib/admin-hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function gated(auth: AuthContext): NextResponse | null {
  if (!payoutsAllowed(auth)) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Missing permission: payouts' }, { status: 403 });
  }
  return null;
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const denied = gated(auth);
  if (denied) return denied;
  try {
    return await listPayouts(request, auth);
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const denied = gated(auth);
  if (denied) return denied;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = parseBody(raw);
  if (!parsed.ok) return parsed.res;
  try {
    return await mutatePayouts(auth, parsed.body);
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');
