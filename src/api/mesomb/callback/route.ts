import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// This is a mirror of the main app/api route to ensure compatibility with different callback URL configs
export const dynamic = 'force-dynamic';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount)
  });
}

const db = getFirestore();

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { status, amount, trxID } = data;

    if (!trxID || !status) return new Response(null, { status: 200 });

    const lockRef = db.collection('system_locks').doc(`mesomb_${trxID}`);
    const lockSnap = await lockRef.get();
    if (lockSnap.exists) return new Response(null, { status: 200 });

    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) return new Response(null, { status: 200 });

    const transactionDoc = transactionQuery.docs[0];
    const { userId } = transactionDoc.data();

    await db.runTransaction(async (t) => {
        t.set(lockRef, { processedAt: FieldValue.serverTimestamp() });
        t.update(transactionDoc.ref, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            mesombStatus: status 
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            t.set(walletRef, { 
                balance: FieldValue.increment(amount),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            t.set(db.collection('mesomb_events').doc(trxID), {
                status: 'verified',
                autoProcessed: true,
                processedAt: FieldValue.serverTimestamp()
            }, { merge: true });
        }
    });

    return new Response(null, { status: 200 });
  } catch (error) {
    return new Response(null, { status: 200 });
  }
}
