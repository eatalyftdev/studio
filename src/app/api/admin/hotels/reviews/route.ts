/**
 * Admin hotel reviews + disputes (Phase 5): moderate reviews, see disputes.
 * Auth: `content`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { listReviews, mutateReviews, parseBody } from '@/lib/admin-hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    return await listReviews(request, auth);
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
    return await mutateReviews(auth, parsed.body);
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}, 'content');
