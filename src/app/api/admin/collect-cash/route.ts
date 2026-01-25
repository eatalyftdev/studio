import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// This line is crucial for Next.js build
export const dynamic = 'force-dynamic';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount)
  });
}

const db = getFirestore();

export async function POST(request: NextRequest) {
  try {
    // In a real app, you would add authentication to ensure only admins can call this.
    // For example, checking a custom claim on the authenticated user.
    const { type, id, collectedBy } = await request.json();

    if (!type || !id || !collectedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields: type, id, collectedBy.' }, { status: 400 });
    }

    if (type !== 'ride' && type !== 'parcel') {
      return NextResponse.json({ success: false, message: 'Invalid type. Must be "ride" or "parcel".' }, { status: 400 });
    }

    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    await db.runTransaction(async (t) => {
        const docSnap = await t.get(docRef);
        if (!docSnap.exists) {
            throw new Error(`${type} not found.`);
        }
        
        const data = docSnap.data();
        if (!data) {
             throw new Error(`Data missing for ${type} ${id}.`);
        }
        
        // Update the payment status on the original document
        t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

        // Create a transaction record
        const transactionRef = db.collection('transactions').doc(); // Create a new doc in the global transactions collection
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
    });

    return NextResponse.json({ success: true, message: `Cash payment for ${type} ${id} has been recorded.` });

  } catch (error: any) {
    console.error('Error collecting cash payment:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
