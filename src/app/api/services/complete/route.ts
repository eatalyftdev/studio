import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Finalization Node (Agent Authority).
 * Handles manifest termination and partner financial settlement via Admin SDK.
 * Now includes atomic customer wallet deduction if not previously settled.
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    
    if (!token) {
        return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing protocol credentials.' }, { status: 401 });
    }

    const decodedToken = await auth.verifyIdToken(token);
    const agentId = decodedToken.uid;

    const { serviceId, type } = await request.json();

    if (!serviceId || !type) {
      return NextResponse.json({ error: "Missing completion parameters." }, { status: 400 });
    }

    const collectionMap: Record<string, string> = {
        food: 'food_orders',
        parcel: 'parcels'
    };

    const serviceRef = db.collection(collectionMap[type] || 'missions').doc(serviceId);
    const agentRef = db.collection('agents').doc(agentId);
    const agentWalletRef = db.collection('wallets').doc(agentId);

    const result = await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(serviceRef);
        if (!sSnap.exists) throw new Error("Manifest node not found.");
        
        const sData = sSnap.data()!;
        if (sData.agentId !== agentId) {
            throw new Error("Authorization Violation: Manifest agent mismatch.");
        }

        const amount = Number(sData.price || sData.totalAmount || 0);

        // 1. ATOMIC CUSTOMER SETTLEMENT (If not paid)
        if (sData.paymentStatus !== 'paid' && sData.paymentMethod === 'wallet') {
            const customerWalletRef = db.collection('wallets').doc(sData.userId);
            const customerWalletSnap = await tx.get(customerWalletRef);
            const balance = customerWalletSnap.data()?.balance || 0;

            if (balance < amount) {
                // If wallet is empty, we cannot complete via this API yet.
                return { 
                    success: false, 
                    error: 'PAYMENT_REQUIRED', 
                    message: 'Insufficient user wallet balance.', 
                    outstanding: amount 
                };
            }

            // Deduct from customer
            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-amount), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(sData.userId), { 
                'wallet.balance': FieldValue.increment(-amount) 
            });
            tx.update(serviceRef, { paymentStatus: 'paid' });
        }

        // 2. PARTNER YIELD CALCULATION (80% to Agent)
        const netYield = Math.floor(amount * 0.8);

        // 3. Mark Manifest as Delivered
        tx.update(serviceRef, {
            status: 'delivered',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            agentYield: netYield
        });

        // 4. Credit Agent Wallet Ledger
        tx.set(agentWalletRef, { 
            balance: FieldValue.increment(netYield),
            updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });

        // 5. Release Agent Grid Node
        tx.update(agentRef, {
            availability: 'available',
            currentJobId: null,
            updatedAt: FieldValue.serverTimestamp()
        });

        // 6. Record Transaction Ledger Entry
        const transactionRef = db.collection('transactions').doc();
        const txData = {
            id: transactionRef.id,
            userId: agentId,
            amount: netYield,
            type: 'credit',
            status: 'completed',
            serviceType: 'Logistics Yield',
            details: `Mission Success: #${serviceId.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp(),
            relatedId: serviceId
        };
        tx.set(transactionRef, txData);
        
        const userTxRef = db.collection('users').doc(agentId).collection('transactions').doc(transactionRef.id);
        tx.set(userTxRef, txData);

        return { success: true, yield: netYield };
    });

    if (result.error === 'PAYMENT_REQUIRED') {
        return NextResponse.json(result, { status: 402 });
    }

    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Agent Complete Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
