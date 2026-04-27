/**
 * GET /api/v1/admin/health  —  Jarvis intent: ADMIN_HEALTH
 * Phase 1 stub. Phase 2 will aggregate the per-service /api/health/* endpoints.
 * @security Bearer JARVIS_SERVICE_KEY  (admin role enforced)
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  if (a.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'admin role required' }, { status: 403 });
  }
  return jarvisStub({
    intent: 'ADMIN_HEALTH',
    todo: 'Phase 2: aggregate /api/health/{rides,food,parcel,wallet} into a single status doc.',
  });
}
