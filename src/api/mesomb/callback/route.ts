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
    const data = await request.json();
    console.log('Received MeSomb callback:', data);

    const { status, amount, trxID } = data;

    if (!trxID || !status) {
      return NextResponse.json({ success: false, message: 'Missing required fields in callback.' }, { status: 400 });
    }

    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) {
        const globalTransactionQuery = await db.collection('transactions').where('id', '==', trxID).limit(1).get();
        if (globalTransactionQuery.empty) {
            console.error(`Transaction with trxID: ${trxID} not found.`);
            return new Response(null, { status: 200 });
        }
        
        const transactionDoc = globalTransactionQuery.docs[0];
        const { uid } = transactionDoc.data();
        await handleTransactionUpdate(transactionDoc.ref, uid, status, amount);
        
    } else {
        const transactionDoc = transactionQuery.docs[0];
        const { userId } = transactionDoc.data(); // Assuming subcollection transactions have userId
        await handleTransactionUpdate(transactionDoc.ref, userId, status, amount);
    }
    
    return new Response(null, { status: 200 });

  } catch (error: any) {
    console.error('Error processing MeSomb callback:', error);
    return new Response(null, { status: 200 });
  }
}

async function handleTransactionUpdate(transactionRef: admin.firestore.DocumentReference, userId: string, status: string, amount: number) {
    await db.runTransaction(async (t) => {
        // Path to the new unified wallet document
        const walletRef = db.collection('wallets').doc(userId);
        
        t.update(transactionRef, { status: status === 'SUCCESS' ? 'completed' : 'failed', mesombStatus: status });

        if (status === 'SUCCESS') {
            const walletDoc = await t.get(walletRef);
            if (walletDoc.exists) {
                t.update(walletRef, { 
                    balance: FieldValue.increment(amount),
                    updatedAt: FieldValue.serverTimestamp()
                });
            } else {
                // If wallet doesn't exist, create it. Adjust role as needed.
                t.set(walletRef, {
                    uid: userId,
                    role: 'user', // Default role
                    balance: amount,
                    currency: 'XAF',
                    status: 'active',
                    updatedAt: FieldValue.serverTimestamp()
                });
            }
            console.log(`Successfully credited ₣${amount} to user ${userId}'s wallet.`);
        } else {
            console.log(`Transaction for user ${userId} failed with status: ${status}.`);
        }
    });
}
