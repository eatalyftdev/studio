import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/ai/firebase';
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
        return NextResponse.json({ error: result.error }, { status: 500 });
    }

  } catch (error: any) {
    console.error("Admin: Refund Node Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
