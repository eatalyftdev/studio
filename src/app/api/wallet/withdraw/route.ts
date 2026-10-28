import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';
import { WITHDRAWAL_FEE_ENABLED, WITHDRAWAL_FEE_RATE } from '@/lib/wallet/fees';
import { getWalletBalanceFromLedger } from '@/lib/payments/ledger';
import { fapshiProvider } from '@/lib/payments/providers/fapshi-provider.impl';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function withdrawalError(operation: string, code: string, context: Record<string, unknown> = {}): never {
  const enriched = { operation, errorCode: code, timestamp: new Date().toISOString(), ...context };
  console.error('[Payments Withdrawal] ' + operation + ' error:', enriched);
  throw new Error(JSON.stringify({ operation, errorCode: code, ...context }));
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { amount, phone_number, use_registered, metadata } = body;

    // STEP 1: Authenticate user
    const userId = metadata?.userId;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthenticated', status: 'unauthenticated' }, { status: 401 });
    }

    // STEP 2: Identify wallet
    const db = getDb();
    const walletSnap = await db.collection('wallets').doc(userId).get();
    if (!walletSnap.exists) {
      return NextResponse.json({ error: 'Wallet not found', status: 'not_found' }, { status: 404 });
    }
    const wallet = walletSnap.data()!;
    const role = wallet.role || 'customer';

    // STEP 3: Validate amount
    const requestedAmount = Math.round(Number(amount) || 0);
    if (requestedAmount <= 0) {
      return NextResponse.json({ error: 'Invalid amount', status: 'validation_error' }, { status: 400 });
    }

    // STEP 4: Determine phone number
    let destinationPhone = phone_number;
    if (use_registered && wallet.phone_number) {
      destinationPhone = wallet.phone_number;
    } else if (!destinationPhone) {
      return NextResponse.json({ error: 'Phone number required', status: 'validation_error' }, { status: 400 });
    }

    // STEP 5: Calculate fee
    const withdrawalFeeEnabled = WITHDRAWAL_FEE_ENABLED;
    const withdrawalFeeRate = Number(WITHDRAWAL_FEE_RATE || '0');
    let withdrawalFee = 0;
    if (withdrawalFeeEnabled) {
      withdrawalFee = Math.round(requestedAmount * withdrawalFeeRate);
    }

    // STEP 6: Check balance
    const availableBalance = await getWalletBalanceFromLedger(userId);
    const totalDebit = requestedAmount + withdrawalFee;
    if (availableBalance < totalDebit) {
      return NextResponse.json({ error: 'Insufficient balance', status: 'insufficient_funds' }, { status: 400 });
    }

    // STEP 7: Generate reference
    const eatalyftReference = `EL-WDR-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Math.random().toString(36).substring(2,6).toUpperCase()}`;

    // STEP 8: Create payout record
    const payoutRef = await db.collection('payouts').add({
      public_id: crypto.randomUUID(),
      user_id: userId,
      wallet_id: userId,
      role,
      amount_minor: requestedAmount,
      withdrawal_fee_minor: withdrawalFee,
      total_debit_minor: totalDebit,
      currency: wallet.currency || 'XAF',
      destination_phone: destinationPhone,
      provider: 'fapshi',
      provider_service: 'disbursements',
      eatalyft_reference: eatalyftReference,
      status: 'CREATED',
      provider_response: {},
      metadata: { requestedAmount, withdrawalFee, availableBalance, role },
      created_at: new Date(),
      updated_at: new Date(),
    });

    const payout = payoutRef;

    // STEP 9: Reserve funds in ledger
    await db.collection('wallet_ledger').add({
      wallet_id: userId,
      transaction_type: 'debit',
      amount_minor: requestedAmount,
      before_balance_minor: availableBalance,
      after_balance_minor: availableBalance - requestedAmount,
      currency: wallet.currency || 'XAF',
      reference: `WDR-${eatalyftReference}`,
      payment_intent_id: '', // will update later
      metadata: { withdrawalReference: eatalyftReference, role, totalDebit, withdrawalFee },
      created_at: new Date(),
    });

    // Update payout status and call Fapshi Disbursement API
    await db.collection('payouts').doc(payout.id).update({
      provider_transaction_id: '', // will update after API call
      external_reference: eatalyftReference,
      status: 'PROCESSING',
      processing_at: new Date(),
      updated_at: new Date(),
    });

    // Call Fapshi Disbursement API
    const payoutResult = await fapshiProvider.create_payout({
      userId,
      service: role,
      vendorId: userId,
      vendorName: wallet.role || 'customer',
      amount: requestedAmount,
      currency: wallet.currency || 'XAF',
      phone: destinationPhone,
      reference: eatalyftReference,
      metadata: { userId, service: role, payoutId: payout.id, withdrawalReference: eatalyftReference, destination: destinationPhone },
    });

    if (!payoutResult.success) {
      // Release reservation and update status
      await db.collection('payouts').doc(payout.id).update({
        status: 'FAILED',
        failure_reason: payoutResult.message || 'Payout failed',
        failed_at: new Date(),
        updated_at: new Date(),
      });
      // Credit back funds
      await db.collection('wallet_ledger').add({
        wallet_id: userId,
        transaction_type: 'credit',
        amount_minor: requestedAmount,
        before_balance_minor: availableBalance - requestedAmount,
        after_balance_minor: availableBalance,
        currency: wallet.currency || 'XAF',
        reference: `WDR-RELEASE-${eatalyftReference}`,
        payment_intent_id: '',
        metadata: { withdrawalReference: eatalyftReference, role, reason: payoutResult.message || 'Payout failed' },
      });
      return NextResponse.json({ success: false, error: payoutResult.message, status: 'failed' }, { status: 400 });
    }

    // Update payout with provider transaction
    await db.collection('payouts').doc(payout.id).update({
      provider_transaction_id: payoutResult.providerTransactionId,
      status: 'PROCESSING',
      processing_at: new Date(),
      updated_at: new Date(),
    });

    // STEP 10: Return response
    return NextResponse.json({
      success: true,
      payout: { reference: eatalyftReference, amount: requestedAmount, fee: withdrawalFee, total_debit: totalDebit, currency: wallet.currency || 'XAF', destination: destinationPhone, status: 'PROCESSING', provider_transaction_id: payoutResult.providerTransactionId },
      message: 'Withdrawal initiated - payout processing'
    }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal error', status: 'failed' }, { status: 500 });
  }
}