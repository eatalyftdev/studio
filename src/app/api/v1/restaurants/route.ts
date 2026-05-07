/**
 * GET /api/v1/restaurants?q=…&city=…  —  Jarvis intent: LIST_RESTAURANTS
 * Phase 1 stub.
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const url = new URL(req.url);
  return jarvisStub({
    intent: 'LIST_RESTAURANTS',
    received: { q: url.searchParams.get('q'), city: url.searchParams.get('city') },
  });
}
