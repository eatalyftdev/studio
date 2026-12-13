import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { initiateMavianceDeposit, normalizeCameroonPhone, detectOperatorFromPhone } from '@/lib/payments/maviance';
import { postLedgerTransaction } from '@/lib/payments/mariadb-ledger';
import crypto from 'crypto';

/**
 * POST /api/payments/maviance/deposit
 * Initiate Smobilpay Cash-In collection (Deposit).
 * Body: { phone, amountMinor, operator, country?, callbackUrl?, reference?, metadata? }
 */
export async function POST(request: NextRequest) {
  try {
    // Authenticate caller
    const authResult = await verifyToken(request);
    if ('error' in authResult) {
      return authResult.error;
    }
    const uid = authResult.decoded.uid;
    
    const body = await request.json();
    
    // Validate required fields
    if (!body.phone || !body.amountMinor || !body.operator) {
      return NextResponse.json(
        { error: 'Missing required fields: phone, amountMinor, operator', code: 'INVALID_REQUEST' },
        { status: 400 }
      );
    }
    
    const country = (body.country as 'CM') || 'CM';
    const operator = body.operator as 'MTN' | 'ORANGE' | 'MOOV';
    const amountMinor = Math.floor(Number(body.amountMinor));
    const phone = String(body.phone).trim();
    const callbackUrl = body.callbackUrl || `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/maviance/callback`;
    const reference = body.reference || `EAT-DEP-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const metadata = body.metadata || {};
    
    // Validate amount
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      return NextResponse.json(
        { error: 'Invalid amount', code: 'INVALID_AMOUNT' },
        { status: 400 }
      );
    }
    
    // Validate and normalize phone
    let normalizedPhone: string;
    try {
      normalizedPhone = normalizeCameroonPhone(phone);
    } catch (error) {
      return NextResponse.json(
        { error: `Invalid phone number: ${(error as Error).message}`, code: 'INVALID_PHONE' },
        { status: 400 }
      );
    }
    
    // Auto-detect operator if not provided or validate
    const detectedOperator = detectOperatorFromPhone(phone);
    if (detectedOperator && detectedOperator !== body.operator) {
      console.warn(`Operator mismatch: provided ${body.operator}, detected ${detectedOperator}`);
    }
    
    // Initiate deposit
    const result = await initiateMavianceDeposit(
      phone,
      amountMinor,
      body.operator as 'MTN' | 'ORANGE' | 'MOOV',
      'CM',
      `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/maviance/callback`,
      `EAT-DEP-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      { userId: uid, ...(body.metadata || {}) }
    );
    
    // Record pending ledger entry
    const idempotencyKey = crypto.randomUUID();
    try {
      await postLedgerTransaction({
        idempotencyKey,
        transactionType: 'maviance_deposit',
        serviceVertical: 'mobile_money',
        reference: result.ptn,
        currency: 'XAF',
        grossAmountMinor: amountMinor,
        feeAmountMinor: Math.round(amountMinor * 0.015),
        netAmountMinor: amountMinor - Math.round(amountMinor * 0.015),
        metadata: {
          transactionId: result.transactionId,
          ptn: result.ptn,
          phone: phone.replace(/\D/g, '').replace(/^\+237/, '').replace(/^0/, ''),
          operator: body.operator,
          country: 'CM',
          direction: 'deposit',
        },
        legs: [
          {
            accountId: 0, // Will be resolved by the ledger using user's wallet
            direction: 'credit',
            amountMinor,
            entryType: 'maviance_deposit',
            reference: result.ptn,
            metadata: { ptn: result.ptn, operator: body.operator, country: 'CM' },
          },
        ],
      });
    } catch (ledgerError) {
      console.warn('[maviance/deposit] Ledger entry failed (non-blocking):', ledgerError);
    }
    
    return NextResponse.json({
      transactionId: result.transactionId,
      ptn: result.ptn,
      status: result.status,
      redirectUrl: result.redirectUrl,
      statusUrl: result.statusUrl,
      amountMinor,
      operator: body.operator,
      country: 'CM',
    });
  } catch (error) {
    console.error('[maviance/deposit] Error:', error);
    return NextResponse.json(
      { error: 'Failed to initiate deposit', code: 'DEPOSIT_FAILED' },
      { status: 500 }
    );
  }
}