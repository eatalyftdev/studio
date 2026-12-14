import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { initiateMavianceDeposit, normalizeCameroonPhone, detectOperatorFromPhone } from '@/lib/payments/maviance';
import { processMavianceDeposit } from '@/lib/firestore-ledger';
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
    
    // Record pending ledger entry using Firestore
    const idempotencyKey = crypto.randomUUID();
    try {
      await processMavianceDeposit(uid, {
        ptn: result.ptn,
        transactionId: result.transactionId,
        uid,
        direction: 'deposit',
        operator: body.operator,
        country: 'CM',
        amountMinor,
        feeMinor: Math.round(amountMinor * 0.015),
        netAmountMinor: amountMinor - Math.round(amountMinor * 0.015),
        status: result.status,
        phone: phone.replace(/\D/g, '').replace(/^\+237/, '').replace(/^0/, ''),
        operatorName: body.operator,
        operatorCode: body.operator,
        countryCode: 'CM',
        phoneDigits: phone.replace(/\D/g, '').replace(/^\+237/, '').replace(/^0/, ''),
        statusHistory: [{
          status: result.status,
          timestamp: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
          source: 'api',
        }],
        smobilpayResponse: result,
        createdAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
        updatedAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
      });
    } catch (ledgerError) {
      console.warn('[maviance/deposit] Ledger entry failed (non-blocking):', ledgerError);
    }
    
    // Create notification for user
    const { createNotification } = await import('@/lib/firestore-ledger');
    await createNotification(uid, {
      uid,
      type: 'success',
      title: 'Deposit Initiated',
      message: `Your deposit of ${(amountMinor / 100).toLocaleString()} XAF via ${body.operator} has been initiated.`,
      category: 'payment',
      actionUrl: '/wallet',
      actionLabel: 'View Wallet',
      metadata: { ptn: result.ptn, amountMinor, operator: body.operator },
    });
    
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