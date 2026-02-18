import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Finalization Node (Agent Authority).
 * Handles manifest termination and partner financial settlement via Admin SDK.
 * Implements the Transparency Protocol: Records full mission fare to both Admin and Partner ledgers.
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

    // Fetch Dynamic Commission Split
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const yieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const yieldRate = yieldPercent / 100;

    const result = await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(serviceRef);
        if (!sSnap.exists) throw new Error("Manifest node not found.");
        
        const sData = sSnap.data()!;
        if (sData.agentId !== agentId) {
            throw new Error("Authorization Violation: Manifest agent mismatch.");
        }

        const totalFare = Number(sData.price || sData.totalAmount || 0);

        // 1. ATOMIC CUSTOMER SETTLEMENT (If not paid)
        if (sData.paymentStatus !== 'paid' && sData.paymentMethod === 'wallet') {
            const customerWalletRef = db.collection('wallets').doc(sData.userId);
            const customerWalletSnap = await tx.get(customerWalletRef);
            const balance = customerWalletSnap.data()?.balance || 0;

            if (balance < totalFare) {
                return { 
                    success: false, 
                    error: 'PAYMENT_REQUIRED', 
                    message: 'Insufficient user wallet balance.', 
                    outstanding: totalFare 
                };
            }

            // Deduct from customer
            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-totalFare), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(sData.userId), { 
                'wallet.balance': FieldValue.increment(-totalFare) 
            });
            tx.update(serviceRef, { paymentStatus: 'paid' });
        }

        // 2. PARTNER YIELD CALCULATION (Dynamic Rate)
        let agentYield = 0;
        let vendorYield = 0;

        if (type === 'food') {
            // Food Logic: Vendor gets Menu Price, Agent gets Yield% of (Total - Menu)
            const menuSubtotal = sData.items?.reduce((acc: number, item: any) => acc + (item.price * (item.quantity || 1)), 0) || 0;
            const deliveryPortion = totalFare - menuSubtotal;
            
            vendorYield = menuSubtotal;
            agentYield = Math.floor(deliveryPortion * yieldRate);

            // Credit Vendor Wallet
            if (sData.vendorId) {
                const vendorWalletRef = db.collection('wallets').doc(sData.vendorId);
                tx.set(vendorWalletRef, { 
                    balance: FieldValue.increment(vendorYield),
                    updatedAt: FieldValue.serverTimestamp()
                }, { merge: true });
            }
        } else {
            // Parcel Logic: Agent gets Yield% of total price
            agentYield = Math.floor(totalFare * yieldRate);
        }

        // 3. Mark Manifest as Delivered with Full Transparency
        tx.update(serviceRef, {
            status: 'delivered',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            totalFare: totalFare,
            agentYield: agentYield,
            vendorYield: vendorYield,
            yieldRateApplied: yieldPercent
        });

        // 4. Credit Agent Wallet Ledger (Net)
        tx.set(agentWalletRef, { 
            balance: FieldValue.increment(agentYield), 
            updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });

        // 5. Release Agent Grid Node
        tx.update(agentRef, {
            availability: 'available',
            currentJobId: null,
            updatedAt: FieldValue.serverTimestamp()
        });

        // 6. Record Transaction Ledger Entry (TRANSPARENCY PROTOCOL)
        const transactionRef = db.collection('transactions').doc();
        const txData = {
            id: transactionRef.id,
            userId: sData.userId,
            agentId: agentId,
            vendorId: sData.vendorId || null,
            amount: totalFare,
            agentYield,
            vendorYield,
            type: 'credit',
            status: 'completed',
            serviceType: type.toUpperCase(),
            details: `${type.toUpperCase()} Mission: #${serviceId.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp(),
            relatedId: serviceId
        };
        tx.set(transactionRef, txData);
        
        // Agent's Personal Ledger
        const agentTxRef = db.collection('users').doc(agentId).collection('transactions').doc(transactionRef.id);
        tx.set(agentTxRef, {
            ...txData,
            details: `Mission Yield: #${serviceId.substring(0,6)}`,
            amount: agentYield,
            missionValue: totalFare
        });

        // Vendor's Personal Ledger (if applicable)
        if (sData.vendorId) {
            const vendorTxRef = db.collection('users').doc(sData.vendorId).collection('transactions').doc(transactionRef.id);
            tx.set(vendorTxRef, {
                ...txData,
                details: `Menu Settlement: #${serviceId.substring(0,6)}`,
                amount: vendorYield,
                missionValue: totalFare
            });
        }

        return { success: true, agentYield, vendorYield, totalFare };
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