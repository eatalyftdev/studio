/**
 * POST /api/v1/wallet/pay  —  Jarvis intent: WALLET_PAY
 * Phase 1 stub. Phase 2 will route through /api/wallet/transfer with a
 * server-side debit on behalf of the user.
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
    intent: 'WALLET_PAY',
    received: {
      user_id: userId,
      amount_xaf: body?.amount_xaf,
      to: body?.to,
      reason: body?.reason,
    },
  });
}
