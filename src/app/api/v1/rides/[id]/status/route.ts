/**
 * GET /api/v1/rides/{id}/status  —  Jarvis intent: RIDE_STATUS
 * Phase 1 stub.
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const { id } = await ctx.params;
  return jarvisStub({
    intent: 'RIDE_STATUS',
    received: { ride_id: id, user_id: a.userId },
  });
}
