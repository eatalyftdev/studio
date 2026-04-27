/**
 * POST /api/v1/orders  —  Jarvis intent: ORDER_FOOD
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
    intent: 'ORDER_FOOD',
    received: {
      user_id: userId,
      restaurant_id: body?.restaurant_id,
      itemCount: Array.isArray(body?.items) ? body.items.length : 0,
      delivery_address: body?.delivery_address,
      payment_method: body?.payment_method ?? 'wallet',
    },
  });
}
