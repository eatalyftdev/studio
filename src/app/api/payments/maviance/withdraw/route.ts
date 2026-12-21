import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { initiateMavianceWithdrawal, normalizeCameroonPhone } from '@/lib/payments/maviance';
import { processMavianceWithdrawal } from '@/lib/firestore-ledger';
import crypto from 'crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { verifySafePinHash, SAFE_PIN_LOCKOUT_MS } from '@/lib/security/safe-pin';

/**
 * POST /api/payments/maviance/withdraw
 * Initiate Smobilpay Cash-Out (Withdrawal).
 * Requires Safe PIN verification.
 * Body: { phone, amountMinor, operator, country?, callbackUrl?, reference?, metadata?, pin }
 */
export async function POST(request: NextRequest) {
  try {
    // Authenticate caller
    const authResult = await verifyToken(request);
    if ('error' in authResult) {
      return authResult.error;
    }
    const uid = authResult.decoded.uid;

    // KYC gate
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists || userDoc.data()?.kycStatus !== 'verified') {
      return NextResponse.json({ error: 'KYC verification required', code: 'KYC_REQUIRED' }, { status: 403 });
    }
    
    const body = await request.json();
    
    // Validate required fields
    if (!body.phone || !body.amountMinor || !body.operator || !body.pin) {
      return NextResponse.json(
        { error: 'Missing required fields: phone, amountMinor, operator, pin', code: 'INVALID_REQUEST' },
        { status: 400 }
      );
    }
    
    const country = (body.country as 'CM') || 'CM';
    const operator = body.operator as 'MTN' | 'ORANGE' | 'MOOV';
    const amountMinor = Math.floor(Number(body.amountMinor));
    const phone = String(body.phone).trim();
    const pin = String(body.pin).trim();
    const callbackUrl = body.callbackUrl || `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/maviance/callback`;
    const reference = body.reference || `EAT-WD-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const metadata = body.metadata || {};
    
    // Validate amount
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      return NextResponse.json(
        { error: 'Invalid amount', code: 'INVALID_AMOUNT' },
        { status: 400 }
      );
    }
    
    // Validate PIN (4-6 digits)
    if (!/^\d{4,6}$/.test(pin)) {
      return NextResponse.json(
        { error: 'Invalid PIN format', code: 'INVALID_PIN' },
        { status: 400 }
      );
    }
    
    // Verify Safe PIN against stored hash
    const pinValid = await verifySafePin(uid, pin);
    if (!pinValid) {
      return NextResponse.json(
        { error: 'Invalid PIN', code: 'INVALID_PIN' },
        { status: 401 }
      );
    }
    
    // Validate and normalize phone
    let normalizedPhone: string;
    try {
      normalizedPhone = normalizeCameroonPhone(body.phone);
    } catch (error) {
      return NextResponse.json(
        { error: `Invalid phone number: ${(error as Error).message}`, code: 'INVALID_PHONE' },
        { status: 400 }
      );
    }
    
    // Initiate withdrawal
    const result = await initiateMavianceWithdrawal(
      phone,
      amountMinor,
      body.operator as 'MTN' | 'ORANGE' | 'MOOV',
      'CM',
      `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/maviance/callback`,
      `EAT-WD-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      { userId: uid, ...(body.metadata || {}) }
    );
    
    // Record pending ledger entry (debit) using Firestore
    const idempotencyKey = crypto.randomUUID();
    try {
      await processMavianceWithdrawal(
        uid,
        amountMinor,
        Math.round(amountMinor * 0.015),
        amountMinor - Math.round(amountMinor * 0.015),
        result.ptn,
        body.operator,
        body.operator
      );
    } catch (ledgerError) {
      console.warn('[maviance/withdraw] Ledger entry failed (non-blocking):', ledgerError);
    }
    
    // Create notification for user
    const { createNotification } = await import('@/lib/firestore-ledger');
    await createNotification(uid, {
      uid,
      type: 'success',
      title: 'Withdrawal Initiated',
      message: `Your withdrawal of ${(amountMinor / 100).toLocaleString()} XAF via ${body.operator} has been initiated.`,
      category: 'withdrawal',
      actionUrl: '/wallet',
      actionLabel: 'View Wallet',
      metadata: { ptn: result.ptn, amountMinor, operator: body.operator },
    });
    
    return NextResponse.json({
      transactionId: result.transactionId,
      ptn: result.ptn,
      status: result.status,
      amountMinor,
      operator: body.operator,
      country: 'CM',
    });
  } catch (error) {
    console.error('[maviance/withdraw] Error:', error);
    return NextResponse.json(
      { error: 'Failed to initiate withdrawal', code: 'WITHDRAWAL_FAILED' },
      { status: 500 }
    );
  }
}

// Safe PIN verification is server-side only. The stored verifier is one-way;
// plaintext PINs are never persisted or returned to the client.
async function verifySafePin(userId: string, pin: string): Promise<boolean> {
  const db = getAdminFirestore();
  if (!db) return false;
  const ref = db.doc(`users/${userId}/security/credentials`);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const data = snap.data() || {};
    if (Number(data.lockoutUntil || 0) > now) return false;
    const valid = verifySafePinHash(pin, String(data.pinSalt || ''), String(data.pinHash || ''));
    if (!valid) {
      const attempts = Number(data.failedAttempts || 0) + 1;
      tx.set(ref, {
        failedAttempts: attempts >= 3 ? 0 : attempts,
        lockoutUntil: attempts >= 3 ? now + SAFE_PIN_LOCKOUT_MS : 0,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return false;
    }
    tx.set(ref, { failedAttempts: 0, lockoutUntil: 0, lastVerifiedAt: new Date().toISOString() }, { merge: true });
    return true;
  });
}
