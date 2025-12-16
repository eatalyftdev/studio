
import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

// Initialize Firebase Admin SDK
// Make sure to set up your service account credentials in your environment variables
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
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
    const querySnapshot = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();

    if (querySnapshot.empty) {
      console.error(`Transaction with trxID: ${trxID} not found.`);
      // Return a success response to MeSomb to prevent retries, even if we can't find the transaction.
      return NextResponse.json({ success: true, message: 'Transaction not found, but acknowledged.' });
    }

    const transactionDoc = querySnapshot.docs[0];
    const transactionData = transactionDoc.data();
    const { userId } = transactionData;

    // --- Update Transaction Status ---
    const transactionRef = transactionDoc.ref;
    
    if (status === 'SUCCESS') {
      // Use a Firestore transaction to ensure atomicity
      await db.runTransaction(async (t) => {
        const userRef = db.collection('users').doc(userId);
        const userDoc = await t.get(userRef);

        if (!userDoc.exists) {
          throw new Error(`User with ID: ${userId} not found.`);
        }
        
        // 1. Update the transaction status
        t.update(transactionRef, { status: 'completed' });
        
        // 2. Update the user's wallet balance
        // Note: FieldValue.increment() is atomic
        t.update(userRef, { 
          'wallet.balance': FieldValue.increment(amount),
          'wallet.updatedAt': FieldValue.serverTimestamp()
        });
      });
      
      console.log(`Successfully credited ₣${amount} to user ${userId}.`);

    } else {
      // If status is FAILED, CANCELED, etc.
      await transactionRef.update({ status: 'failed', mesombStatus: status });
      console.log(`Transaction ${trxID} for user ${userId} failed with status: ${status}.`);
    }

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
