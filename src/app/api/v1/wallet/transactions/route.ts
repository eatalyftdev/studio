/**
 * GET /api/v1/wallet/transactions?user_id=…&limit=20
 * Phase 1 stub. Phase 2 will read wallets/{userId}/transactions sub-collection.
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub, jarvisBadRequest } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const url = new URL(req.url);
  const userId = url.searchParams.get('user_id') || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  return jarvisStub({
    intent: 'WALLET_TRANSACTIONS',
    received: { user_id: userId, limit: url.searchParams.get('limit') ?? 20 },
  });
}
