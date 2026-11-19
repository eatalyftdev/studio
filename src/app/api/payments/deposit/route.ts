/**
 * EataLyft PayCore — Deposit (Collections) API
 * POST /api/payments/deposit
 * Per SPEC §2-#4: validate, fee calculation, gross-up, payment intent, Fapshi Collections.
 * Environment: EATALYFT_FEE_RATE=0.015, FAPSHI_COLLECTION_FEE_RATE=0.03
 */

import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { fapshiProvider } from '@/lib/payments/providers/fapshi-provider';
import { logServerError } from '@/lib/error-logger';
import { createPaymentIntent } from '@/lib/payments/ledger';
import { buildPaymentReference } from '@/lib/payments/reference';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface DepositRequest {
  amount: number;
  currency?: string;
  idempotencyKey?: string;
}

export async function POST(request: Request) {
  try {
    const body: DepositRequest = await request.json();
    const { amount, currency = 'XAF', idempotencyKey } = body;

    // 1. Authenticate user
    const user = await getUserFromContext();
    const userId = user?.uid || user?.id || '';

    if (!userId) {
      return NextResponse.json(
        { error: 'Authentication required', status: 'authentication_error' },
        { status: 401 }
      );
    }

    // 2. Validate input
    if (amount <= 0) {
      return NextResponse.json(
        { error: 'Invalid amount: must be greater than 0', status: 'validation_error' },
        { status: 400 }
      );
    }

    // 3. Load wallet
    const db = getDb();
    const walletRef = db.collection('wallets').doc(userId);
    const walletSnap = await walletRef.get();

    if (!walletSnap.exists) {
      return NextResponse.json(
        { error: 'Wallet not found: create wallet first', status: 'not_found' },
        { status: 404 }
      );
    }

    const wallet = walletSnap.data()!;
    const requestedAmount = Math.round(amount * 100);

    // 4. Fee calculation
    const eataLyftFeeRate = Number(process.env.EATALYFT_FEE_RATE || '0.015');
    const fapshiCollectionFeeRate = Number(process.env.FAPSHI_COLLECTION_FEE_RATE || '0.03');

    const eataLyftFee = Math.round(requestedAmount * eataLyftFeeRate);
    const grossAmount = Math.ceil((requestedAmount + eataLyftFee) / (1 - fapshiCollectionFeeRate));

    // 5. Generate EataLyft reference
    const reference = buildPaymentReference({ serviceType: 'deposit', uniqueId: `${userId}-${Date.now()}` });

    // 6. Create payment intent BEFORE calling Fapshi
    const paymentIntent = await createPaymentIntent({
      userId,
      reference,
      amount_minor: requestedAmount,
      gross_amount_minor: grossAmount,
      currency,
      status: 'pending',
      metadata: {
        service: 'deposit',
        role: wallet.role || 'customer',
        requestedAmount,
        eataLyftFee,
        grossAmount,
        idempotencyKey,
      },
    });

    // 7. Call Fapshi Collections (Direct Pay primary, Initiate Pay fallback)
    const fapshiResult = await fapshiProvider.initiate({
      userId,
      service: 'deposit',
      type: 'deposit',
      amount: requestedAmount / 100,
      currency,
      phone: wallet.phone_number,
      customer: {
        firstName: wallet.firstName,
        lastName: wallet.lastName,
        email: wallet.email,
      },
      reference,
    });

    // 8. Save provider transaction ID
    await paymentIntent.ref.update({
      providerTransactionId: fapshiResult.providerTransactionId || fapshiResult.reference,
      status: 'processing',
      updatedAt: new Date(),
    });

    const totalToPay = Math.round(grossAmount / 100);

    return NextResponse.json(
      {
        status: 'pending',
        reference,
        providerTransactionId: paymentIntent.providerTransactionId,
        grossAmount: grossAmount / 100,
        eataLyftFee: Math.round(eataLyftFee / 100),
        totalToPay,
        walletCredit: requestedAmount / 100,
        currency,
        totalPaid: totalToPay,
        message: 'Deposit initiated - complete payment via Fapshi Collections',
      },
      { status: 201 }
    );
  } catch (error) {
    logServerError({ title: 'deposit handling', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal deposit error', status: 'failed' },
      { status: 500 }
    );
  }
}

async function getUserFromContext(): Promise<{ uid: string; id: string } | null> {
  // Use the server-side authentication context from Firebase
  // This retrieves the authenticated user from the Firebase session
  try {
    const { getAuth } = await import('firebase/auth');
    const auth = getAuth();
    const user = auth.currentUser;
    if (user) {
      return { uid: user.uid, id: user.uid };
    }
    return null;
  } catch {
    return null;
  }
}