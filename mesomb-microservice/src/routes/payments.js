import express from 'express';
import { collect, deposit } from '../services/mesombService.js';
import { db, admin } from '../config/firebase.js';

const router = express.Router();

/**
 * POST /api/payments/collect
 * Initiates a Mobile Money collection.
 */
router.post('/collect', async (req, res) => {
  const { phone, amount, service, type, userId, mode } = req.body;

  // Step 6: Validate Payload Structure
  if (!phone || !amount || !service) {
    return res.status(400).json({ error: "Invalid payment payload: phone, amount, and service are required." });
  }

  try {
    const result = await collect({ phone, amount, service, type, userId, mode });

    // Optional: Log to Firebase if available
    if (db && result.success) {
      await db.collection('transactions').doc(result.transactionId || result.reference).set({
          userId,
          amount,
          type: type || 'payment',
          status: 'success',
          gateway: 'mesomb',
          gatewayRef: result.transactionId || result.reference,
          createdAt: admin.firestore.Timestamp.now(),
          metadata: { phone, service, mode }
      });
    }

    // Step 10: RETURN CLEAN RESPONSE
    return res.json({
        success: result.success,
        transactionId: result.transactionId,
        reference: result.reference,
        status: result.status,
        message: result.message || "Payment initiated",
        simulated: false
    });

  } catch (error) {
    // Step 9: ADD FULL ERROR LOGGING
    console.error("MeSomb Error:", {
        status: res.statusCode,
        body: error.message
    });

    return res.status(500).json({ 
        success: false, 
        error: "Internal failure", 
        message: error.message 
    });
  }
});

/**
 * POST /api/payments/deposit
 * Initiates a Payout.
 */
router.post('/deposit', async (req, res) => {
    const { phone, amount, service, userId } = req.body;

    if (!phone || !amount || !service) {
        return res.status(400).json({ error: "Missing required payout parameters." });
    }

    try {
        const result = await deposit({ phone, amount, service });
        
        if (db && result.success) {
            await db.collection('transactions').add({
                userId,
                amount,
                type: 'payout',
                status: 'success',
                gateway: 'mesomb',
                gatewayRef: result.transactionId || result.reference,
                createdAt: admin.firestore.Timestamp.now(),
            });
        }

        return res.json({
            success: result.success,
            transactionId: result.transactionId,
            message: result.message || "Deposit initiated"
        });
    } catch (error) {
        console.error("Deposit Error:", error.message);
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/payments/status
 */
router.get('/status', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

export default router;
