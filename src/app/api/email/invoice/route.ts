
import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { getDb } from '@/ai/firebase';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Invoice Dispatch.
 * Triggered upon mission completion to provide financial transparency.
 */
export async function POST(request: NextRequest) {
  try {
    const { missionId, missionType, email } = await request.json();

    if (!missionId || !missionType || !email) {
      return NextResponse.json({ error: "Missing parameters." }, { status: 400 });
    }

    const db = getDb();
    const collectionMap: Record<string, string> = {
        'Ride': 'rides',
        'Parcel': 'parcels',
        'Food': 'food_orders'
    };

    const missionSnap = await db.collection(collectionMap[missionType]).doc(missionId).get();
    if (!missionSnap.exists) throw new Error("Manifest not found.");
    
    const data = missionSnap.data()!;
    const amount = Number(data.fare || data.price || data.totalAmount || 0);
    const date = data.completedAt?.toDate?.() || new Date();

    const result = await sendEmail({
      to: email,
      subject: `EataLyft Invoice: ${missionType} #${missionId.substring(0,8).toUpperCase()} 🧾`,
      html: templates.invoice({
          type: missionType,
          id: missionId,
          amount,
          date: date.toLocaleDateString(),
          route: data.dropoffAddress || data.dropoffLocation
      }),
      templateName: 'invoice',
      metadata: { missionId, missionType }
    });

    return NextResponse.json(result);

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
