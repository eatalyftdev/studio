import { NextRequest, NextResponse } from 'next/server';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Privileged Refund API.
 * Securely handles terminal reversals via Admin SDK.
 */
export async function POST(request: NextRequest) {
  try {
    const { missionId, missionType, reason } = await request.json();

    if (!missionId || !missionType) {
      return NextResponse.json({ error: "Missing parameters." }, { status: 400 });
    }

    const result = await cancelMissionAndRefund({
        missionId,
        missionType,
        reason: reason || 'Administrative Reversal'
    });

    if (result.success) {
        return NextResponse.json({ success: true });
    } else {
        return NextResponse.json({ error: (result as { error?: string }).error }, { status: 500 });
    }

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
