/**
 * POST /api/v1/rides/request  —  Jarvis intent: BOOK_RIDE
 * Phase 1 stub. The real booking pipeline already exists at
 * `/api/rides/request` with Firebase auth — Phase 2 will pivot this into
 * a server-to-server proxy that mints a synthetic UID for the X-User-Id.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub, jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;

  let body: any;
  try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }

  const userId = body?.user_id || ctx.userId;
  if (!userId) return jarvisBadRequest('user_id required');

  const quota = await consumeJarvisQuota(userId);
  if (!quota.success) return jarvisBadRequest(`Rate limit exceeded; retry in ${quota.retryAfter}s`);

  return jarvisStub({
    intent: 'BOOK_RIDE',
    received: {
      user_id: userId,
      origin: body?.origin,
      destination: body?.destination,
      ride_type: body?.ride_type ?? 'standard',
    },
    todo: 'Wire to internal /api/rides/request once Jarvis-mode auth bypass is in place.',
  });
}
