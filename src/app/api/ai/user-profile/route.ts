/**
 * GET /api/ai/user-profile?phone=237XXXXXXXXX  —  Jarvis intent: USER_PROFILE
 *
 * PHASE 1 STUB. Auth live; profile lookup returns 501.
 *
 * @security Bearer EATALYFT_API_KEY
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireJarvisKey } from '@/lib/jarvis-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = requireJarvisKey(req);
  if (!auth.ok) return auth.response;

  const phone = new URL(req.url).searchParams.get('phone')?.trim() || '';
  if (!phone) {
    return NextResponse.json({ success: false, error: 'phone query param is required' }, { status: 400 });
  }

  return NextResponse.json(
    {
      success: false,
      stub: true,
      intent: 'USER_PROFILE',
      message: 'Endpoint accepted. Profile lookup not yet implemented (Phase 1 stub).',
      received: { phone },
    },
    { status: 501 },
  );
}
