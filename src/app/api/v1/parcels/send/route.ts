/**
 * POST /api/v1/parcels/send  —  Jarvis intent: SEND_PARCEL
 * Phase 1 stub.
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub, jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  let body: any; try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }
  const userId = body?.user_id || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  const q = await consumeJarvisQuota(userId);
  if (!q.success) return jarvisBadRequest(`Rate limit exceeded; retry in ${q.retryAfter}s`);
  return jarvisStub({
    intent: 'SEND_PARCEL',
    received: {
      user_id: userId,
      sender_address: body?.sender_address,
      receiver_address: body?.receiver_address,
      receiver_phone: body?.receiver_phone,
      weight_kg: body?.weight_kg,
      description: body?.description,
    },
  });
}
