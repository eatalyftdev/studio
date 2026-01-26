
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
    
    // Anti-replay check
    const mesombRef = db.collection('mesomb_refs').doc(trxID);
    const mesombRefSnap = await mesombRef.get();
    if (mesombRefSnap.exists) {
        console.warn(`Attempted replay of MeSomb transaction: ${trxID}`);
        return new Response(null, { status: 200 }); // Acknowledge but do nothing
    }

    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) {
        console.error(`Transaction with trxID: ${trxID} not found.`);
        return new Response(null, { status: 200 }); // Acknowledge to stop MeSomb retries
    }
    
    const transactionDoc = transactionQuery.docs[0];
    const { userId } = transactionDoc.data();
    
    await db.runTransaction(async (t) => {
        // 1. Claim the MeSomb transaction ID to prevent replay
        t.set(mesombRef, { serviceRef: trxID, uid: userId, amount, used: true, createdAt: FieldValue.serverTimestamp() });

        // 2. Update the original transaction status
        t.update(transactionDoc.ref, { status: status === 'SUCCESS' ? 'completed' : 'failed', mesombStatus: status });

        // 3. If successful, create a system action to credit the wallet
        if (status === 'SUCCESS') {
            const actionRef = db.collection('system_actions').doc();
            t.set(actionRef, {
                id: actionRef.id,
                type: 'WALLET_CREDIT',
                refId: trxID,
                targetUid: userId,
                amount: amount,
                signerUid: 'mesomb_webhook_system', // System signer
                signedAt: FieldValue.serverTimestamp(),
                status: 'approved'
            });
            // This system_action will then be processed by an admin or another secure process
            // to actually update the wallet balance, ensuring a two-step verification.
        }
    });
    
    // Acknowledge receipt to MeSomb
    return new Response(null, { status: 200 });

  } catch (error: any) {
    console.error('Error processing MeSomb callback:', error);
    // Return 200 to prevent MeSomb from retrying on internal server errors.
    return new Response(null, { status: 200 });
  }
}
