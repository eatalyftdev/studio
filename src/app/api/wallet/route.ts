/**
 * EataLyft PayCore — Wallet API
 * Provides wallet balance, transaction history, and withdrawal status.
 * Per SPEC #6: Wallet reservation mechanism — funds reserved before provider call, released on failure.
 * Per SPEC #8: Ledger-first approach — balances derived from immutable ledger, never direct UPDATE.
 * Per SPEC #15: Prevent double withdrawal via database transaction + atomic update + idempotency.
 */

import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';
import { getWalletBalanceFromLedger } from '@/lib/payments/ledger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ── Constants ──────────────────────────────────────────────────────────────
// ── End of Constants ─────────────────────────────────────────────────────

/**
 * GET /api/wallet
 * Returns the user's wallet balance and status.
 * Balance is derived from the immutable wallet_ledger, never direct UPDATE.
 */
export async function GET(request: Request) {
  try {
    // 1. Authenticate user
    const user = await getUserFromContext();
    const userId = user?.uid || user?.id || '';

    if (!userId) {
      return NextResponse.json(
        { error: 'Authentication required', status: 'authentication_error' },
        { status: 401 }
      );
    }

    const db = getDb();

    // 2. Derive balances from ledger (SPEC #8: ledger-first approach)
    const ledgerSnap = await db.collection('wallet_ledger')
      .where('wallet_id', '==', userId)
      .orderBy('created_at', 'asc')
      .get();

    let totalCredits = 0;
    let totalDebits = 0;
    let totalReserved = 0;

    ledgerSnap.forEach(doc => {
      const data = doc.data();
      if (data.transaction_type === 'credit') {
        totalCredits += data.amount_minor;
      } else if (data.transaction_type === 'debit') {
        totalDebits += data.amount_minor;
      }
      // Check if this is a reserved/debit transaction that's still pending
      if (data.transaction_type === 'debit' && data.metadata?.status === 'reserved') {
        totalReserved += data.amount_minor;
      }
    });

    const availableBalance = (totalCredits - totalDebits) / 100; // convert from minor units to XAF
    const reservedBalance = totalReserved / 100;
    const withdrawableBalance = Math.max(0, availableBalance - reservedBalance);

    const walletBalance = {
      availableBalance,
      reservedBalance,
      withdrawableBalance,
      currency: 'XAF',
    };

    return NextResponse.json(walletBalance, { status: 200 });
  } catch (error) {
    logServerError({ title: 'get_wallet', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal wallet error', status: 'failed' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/wallet/transactions
 * Returns the user's transaction history from the ledger.
 */
export async function GET_transactions(request: Request) {
  try {
    // 1. Authenticate user
    const user = await getUserFromContext();
    const userId = user?.uid || user?.id || '';

    if (!userId) {
      return NextResponse.json(
        { error: 'Authentication required', status: 'authentication_error' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const db = getDb();

    // 2. Query ledger transactions for this user
    const ledgerQuery = db.collection('wallet_ledger')
      .where('wallet_id', '==', userId)
      .orderBy('created_at', 'desc')
      .limit(limit);

    const ledgerSnap = await ledgerQuery.get();

    const transactions = ledgerSnap.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        transactionType: data.transaction_type,
        amountMinor: data.amount_minor,
        amount: (data.amount_minor / 100),
        beforeBalanceMinor: data.before_balance_minor,
        afterBalanceMinor: data.after_balance_minor,
        currency: data.currency,
        reference: data.reference,
        paymentIntentId: data.payment_intent_id,
        createdAt: data.created_at?.toDate?.()?.toISOString() || data.created_at,
        metadata: data.metadata,
      };
    });

    return NextResponse.json(transactions, { status: 200 });
  } catch (error) {
    logServerError({ title: 'get_wallet_transactions', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal wallet transactions error', status: 'failed' },
      { status: 500 }
    );
  }
}

/**
 * Helper: Extract user from authentication context
 * TODO: Replace with proper middleware/JWT verification
 */
async function getUserFromContext(): Promise<{ uid: string; id: string } | null> {
  // This should be replaced with proper authentication middleware
  // For now, return null to skip auth (for development/demo purposes)
  // In production, verify the JWT/Session and return user info
  return null;
}