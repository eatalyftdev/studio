import express from 'express';
import { db, admin } from '../config/firebase.js';

const router = express.Router();

/**
 * MeSomb Webhook Handler
 * Receives payment status updates (e.g. success, failed, expired)
 */
router.post('/mesomb', async (req, res) => {
  const { 
    type, 
    status, 
    pk: reference, 
    transactionId, 
    amount, 
    message,
    customer: { endpoint: phoneNumber } = {}
  } = req.body;

  console.log(`[Webhook] Received MeSomb event: type=${type} status=${status} ref=${reference}`);

  const txRef = reference || transactionId;
  const isSuccess = status === 'SUCCESS' || status === 'SUCCESSFUL';

  try {
    if (db && txRef) {
      const txDocRef = db.collection('transactions').doc(txRef);
      const docSnap = await txDocRef.get();

      if (docSnap.exists) {
        const txData = docSnap.data();
        const userId = txData.userId;

        await txDocRef.update({
          status: isSuccess ? 'success' : 'failed',
          message: message || (isSuccess ? 'Payment completed' : 'Payment failed'),
          updatedAt: admin.firestore.Timestamp.now(),
        });

        // Auto-update wallet balance on success if it was a TOPUP
        if (isSuccess && (txData.type === 'credit' || txData.type === 'TOPUP')) {
          const walletRef = db.collection('wallets').doc(userId);
          await walletRef.set({
              balance: admin.firestore.FieldValue.increment(amount),
              updatedAt: admin.firestore.Timestamp.now()
          }, { merge: true });
          console.log(`[Webhook] Wallet credited for user=${userId} amount=${amount}`);
        }
      } else {
        console.warn(`[Webhook] Transaction record not found for ref=${txRef}`);
      }
    }

    res.status(200).send("Webhook received");

  } catch (error) {
    console.error("[Webhook Error]:", error.message);
    res.status(500).send("Internal processing error");
  }
});

export default router;
