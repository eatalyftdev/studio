/**
 * POST /api/v1/admin/refund  —  Jarvis intent: ADMIN_REFUND
 * Phase 1 stub. Phase 2 will proxy /api/admin/refund with the admin context.
 * @security Bearer JARVIS_SERVICE_KEY  (admin role enforced)
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub, jarvisBadRequest } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  if (a.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'admin role required' }, { status: 403 });
  }
  let body: any; try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }
  return jarvisStub({
    intent: 'ADMIN_REFUND',
    received: {
      user_id: body?.user_id,
      reference: body?.reference,
      amount_xaf: body?.amount_xaf,
      reason: body?.reason,
    },
  });
}
