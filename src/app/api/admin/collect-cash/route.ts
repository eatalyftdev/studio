import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

// Consolidate Admin SDK usage to prevent "app already exists" errors on Vercel
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { type, id, collectedBy } = await request.json();

    if (!type || !id || !collectedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields: type, id, collectedBy.' }, { status: 400 });
    }

    if (type !== 'ride' && type !== 'parcel') {
      return NextResponse.json({ success: false, message: 'Invalid type. Must be "ride" or "parcel".' }, { status: 400 });
    }

    const db = getDb();
    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    // Fetch Dynamic Commission Split
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const yieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const yieldRate = yieldPercent / 100;

    await db.runTransaction(async (t) => {
        const docSnap = await t.get(docRef);
        if (!docSnap.exists) {
            throw new Error(`${type} not found.`);
        }
        
        const data = docSnap.data();
        if (!data) {
             throw new Error(`Data missing for ${type} ${id}.`);
        }
        
        // 1. Update the payment status on the original document
        t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

        // 2. Create a global transaction record for audit
        const transactionRef = db.collection('transactions').doc();
        const transactionData = {
            id: transactionRef.id,
            userId: data.userId,
            [`${type}Id`]: id, // rideId or parcelId
            amount: data.fare || data.price,
            method: 'cash',
            status: 'completed',
            type: 'payment',
            transactionDate: FieldValue.serverTimestamp(),
            metadata: {
                reason: `Cash payment collected by admin: ${collectedBy}`,
            }
        };
        t.set(transactionRef, transactionData);
        
        // 3. Create a payout record for the driver/agent
        const partnerId = data.driverId || data.agentId;
        if(partnerId) {
            const payoutRef = db.collection('payouts').doc();
            const grossAmount = data.fare || data.price;
            
            // Apply Dynamic yield for Agents (Parcels) and 80% for Pilots (Rides)
            const rate = data.agentId ? yieldRate : 0.8;
            const netAmount = Math.floor(grossAmount * rate);
            const commission = grossAmount - netAmount;

            t.set(payoutRef, {
                id: payoutRef.id,
                partnerId: partnerId,
                [`${type}Id`]: id,
                grossAmount: grossAmount,
                commission: commission,
                netAmount: netAmount,
                status: 'pending',
                createdAt: FieldValue.serverTimestamp(),
                processedAt: null,
                mesombRef: null,
                yieldRateApplied: data.agentId ? yieldPercent : 80
            });
        }
    });

    return NextResponse.json({ success: true, message: `Cash payment for ${type} ${id} has been recorded.` });

  } catch (error: any) {
    console.error('Error collecting cash payment:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}