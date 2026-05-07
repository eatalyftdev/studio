/**
 * POST /api/v1/orders/{id}/cancel  —  Jarvis intent: ORDER_CANCEL
 * Phase 1 stub.
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub, jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  let body: any = {}; try { body = await req.json(); } catch {}
  const userId = body?.user_id || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  const q = await consumeJarvisQuota(userId);
  if (!q.success) return jarvisBadRequest(`Rate limit exceeded; retry in ${q.retryAfter}s`);
  const { id } = await ctx.params;
  return jarvisStub({ intent: 'ORDER_CANCEL', received: { order_id: id, user_id: userId, reason: body?.reason } });
}
