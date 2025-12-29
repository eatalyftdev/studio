
import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

// This line is crucial for Next.js build
export const dynamic = 'force-dynamic';

if (!admin.apps.length) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY as string);
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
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

    // Since transactions might be in different places, we have to check.
    // Let's prioritize the global transactions collection first.
    const globalTransactionQuery = await db.collection('transactions').where('id', '==', trxID).limit(1).get();
    
    if (!globalTransactionQuery.empty) {
        const transactionDoc = globalTransactionQuery.docs[0];
        const { userId } = transactionDoc.data();
        await handleTransactionUpdate(transactionDoc.ref, userId, status, amount);
    } else {
        // Fallback to searching within user subcollections if needed
        const userTransactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
        if (userTransactionQuery.empty) {
            console.error(`Transaction with trxID: ${trxID} not found in any collection.`);
            return new Response(null, { status: 200 }); // Acknowledge MeSomb even if we can't find the tx
        }
        
        const transactionDoc = userTransactionQuery.docs[0];
        const { userId } = transactionDoc.data(); // Assuming subcollection transactions have userId
        await handleTransactionUpdate(transactionDoc.ref, userId, status, amount);
    }
    
    // Always return a 200 OK to MeSomb to prevent retries.
    return new Response(null, { status: 200 });

  } catch (error: any) {
    console.error('Error processing MeSomb callback:', error);
    // Even on internal error, we send 200 to MeSomb to prevent it from resending the same callback.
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
                // If wallet doesn't exist (edge case), create it.
                // Role can be determined by checking other collections if needed.
                t.set(walletRef, {
                    uid: userId,
                    role: 'user', // Default role if unknown
                    balance: amount,
                    currency: 'XAF',
                    status: 'active',
                    createdAt: FieldValue.serverTimestamp(),
                    updatedAt: FieldValue.serverTimestamp()
                });
            }
            console.log(`Successfully credited ₣${amount} to user ${userId}'s wallet.`);
        } else {
            console.log(`Transaction for user ${userId} failed with status: ${status}.`);
        }
    });
}
