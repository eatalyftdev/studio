import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Invoice Dispatch.
 * Triggered upon mission completion to provide financial transparency.
 * Reflects subtotal, tax, and delivery surcharges.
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
    const totalAmount = Number(data.totalAmount || data.fare || data.price || 0);
    const tax = Number(data.taxAmount || 0);
    const fees = Number(data.deliveryFee || 0);
    const date = data.completedAt?.toDate?.() || new Date();

    const result = await sendEmail({
      to: email,
      subject: `EataLyft Invoice: ${missionType} #${missionId.substring(0,8).toUpperCase()} 🧾`,
      html: templates.invoice({
          type: missionType,
          id: missionId,
          amount: totalAmount,
          tax: tax,
          fees: fees,
          date: date.toLocaleDateString(),
          route: data.dropoffAddress || data.dropoffLocation || data.address
      }),
      templateName: 'invoice',
      metadata: { missionId, missionType }
    });

    return NextResponse.json(result);

  } catch (error) {
    logger.error('[Invoice] Failed to send invoice email', { route: '/api/email/invoice', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
