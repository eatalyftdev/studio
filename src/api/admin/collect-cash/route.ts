
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

// Mirror of the main route to ensure consistency and prevent Vercel initialization errors
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { type, id, collectedBy } = await request.json();

    if (!type || !id || !collectedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    const db = getDb();
    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    await db.runTransaction(async (t) => {
        const docSnap = await t.get(docRef);
        if (!docSnap.exists) throw new Error(`${type} not found.`);
        const data = docSnap.data()!;
        
        t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

        const transactionRef = db.collection('transactions').doc();
        t.set(transactionRef, {
            id: transactionRef.id,
            userId: data.userId,
            [`${type}Id`]: id,
            amount: data.fare || data.price,
            method: 'cash',
            status: 'completed',
            type: 'payment',
            transactionDate: FieldValue.serverTimestamp(),
            metadata: { reason: `Cash payment collected by admin: ${collectedBy}` }
        });
        
        const partnerId = data.driverId || data.agentId;
        if(partnerId) {
            const payoutRef = db.collection('payouts').doc();
            const gross = data.fare || data.price;
            const commission = gross * 0.2;
            t.set(payoutRef, {
                id: payoutRef.id,
                partnerId: partnerId,
                [`${type}Id`]: id,
                grossAmount: gross,
                commission: commission,
                netAmount: gross - commission,
                status: 'pending',
                createdAt: FieldValue.serverTimestamp()
            });
        }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
