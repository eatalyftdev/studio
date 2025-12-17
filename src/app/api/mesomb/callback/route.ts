
import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// This line is crucial for Next.js build
export const dynamic = 'force-dynamic';

// Initialize Firebase Admin SDK
// This will automatically use the credentials provided by the App Hosting environment.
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

    const { pk, status, type, amount, trxID } = data;

    if (!trxID || !status) {
      return NextResponse.json({ success: false, message: 'Missing required fields in callback.' }, { status: 400 });
    }

    // Find the original transaction in Firestore using the trxID
    // Since transactions are in a subcollection, we must query all transaction collections.
    const querySnapshot = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();

    if (querySnapshot.empty) {
      console.error(`Transaction with trxID: ${trxID} not found.`);
      // Return a success response to MeSomb to prevent retries, even if we can't find the transaction.
      return new Response(null, { status: 200 });
    }

    const transactionDoc = querySnapshot.docs[0];
    const transactionData = transactionDoc.data();
    const { userId } = transactionData;

    // --- Update Transaction Status ---
    const transactionRef = transactionDoc.ref;
    
    // Use a Firestore transaction to ensure atomicity
    await db.runTransaction(async (t) => {
        const userRef = db.collection('users').doc(userId);
        
        // 1. Update the transaction status
        if (status === 'SUCCESS') {
            t.update(transactionRef, { status: 'completed' });
            
            // 2. Update the user's wallet balance
            // Note: FieldValue.increment() is atomic
            t.update(userRef, { 
                'wallet.balance': FieldValue.increment(amount),
                'wallet.updatedAt': FieldValue.serverTimestamp()
            });

             console.log(`Successfully credited ₣${amount} to user ${userId}.`);

        } else {
             // If status is FAILED, CANCELED, etc.
            t.update(transactionRef, { status: 'failed', mesombStatus: status });
            console.log(`Transaction ${trxID} for user ${userId} failed with status: ${status}.`);
        }
    });

    // Respond to MeSomb that we've received the callback
    // MeSomb expects an empty body with a 200 status code to stop retrying.
    return new Response(null, { status: 200 });

  } catch (error: any) {
    console.error('Error processing MeSomb callback:', error);
    // Even in case of an internal error, we should respond with 200 to prevent MeSomb retries
    // unless we have a specific strategy for handling retries.
    return new Response(null, { status: 200 });
  }
}
