import { NextRequest, NextResponse } from 'next/server';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
import { requireAdmin } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const { uid } = authResult;

  try {
    const { missionId, missionType, reason } = await request.json();

    if (!missionId || !missionType) {
      return NextResponse.json({ error: 'Missing parameters.' }, { status: 400 });
    }

    const result = await cancelMissionAndRefund({
      missionId,
      missionType,
      reason: reason || 'Administrative Reversal',
    });

    if (result.success) {
      logger.info('[Refund] Mission refunded', { route: '/api/admin/refund', userId: uid, extra: { missionId, missionType } });
      return NextResponse.json({ success: true });
    }

    logger.warn('[Refund] Refund failed', { route: '/api/admin/refund', userId: uid, extra: { missionId, error: (result as any).error } });
    return NextResponse.json({ error: (result as { error?: string }).error }, { status: 500 });
  } catch (error) {
    logger.error('[Refund] Unexpected error', { route: '/api/admin/refund', userId: uid, extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
