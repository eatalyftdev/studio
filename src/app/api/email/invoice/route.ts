import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { missionId, missionType, email } = await request.json();

    if (!missionId || !missionType || !email) {
      return NextResponse.json({ error: 'Missing parameters.' }, { status: 400 });
    }

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });
    }

    const tableMap: Record<string, string> = {
      Ride:    'rides',
      Parcel:  'parcel_bookings',
      Food:    'food_orders',
    };

    const table = tableMap[missionType];
    if (!table) {
      return NextResponse.json({ error: `Unknown mission type: ${missionType}` }, { status: 400 });
    }

    const snap = await db.collection(table).doc(missionId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Mission not found.' }, { status: 404 });
    }
    const data = snap.data();

    const totalAmount = Number(data?.total_amount || data?.fare || data?.price || 0);
    const tax         = Number(data?.tax_amount   || data?.taxAmount  || 0);
    const fees        = Number(data?.delivery_fee || data?.deliveryFee || 0);
    const date        = data?.completed_at ? new Date(data.completed_at) : new Date();

    const result = await sendEmail({
      to:           email,
      subject:      `EataLyft Invoice: ${missionType} #${missionId.substring(0, 8).toUpperCase()} 🧾`,
      html:         templates.invoice({
        type:   missionType,
        id:     missionId,
        amount: totalAmount,
        tax,
        fees,
        date:   date.toLocaleDateString(),
        route:  data?.dropoff_address || data?.dropoff_location || data?.address || '',
      }),
      templateName: 'invoice',
      metadata:     { missionId, missionType },
    });

    return NextResponse.json(result);

  } catch (error) {
    logger.error('[Invoice] Failed to send invoice email', {
      route: '/api/email/invoice',
      extra: { error: (error as Error).message },
    });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }, { status: 500 });
  }
}
