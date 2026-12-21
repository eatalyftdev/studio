import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyToken, handleCors } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { p2pTransfer } from '@/lib/firestore-ledger';
import { verifySafePinHash, SAFE_PIN_LOCKOUT_MS } from '@/lib/security/safe-pin';
import { transferFee } from '@/lib/wallet/fees';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  recipientWalletId: z.string().trim().min(8).max(40),
  amountMinor: z.number().int().positive().max(100_000_000),
  pin: z.string().regex(/^\d{4,6}$/),
  note: z.string().trim().max(140).optional(),
  idempotencyKey: z.string().min(12).max(128),
});

export async function POST(request: NextRequest) {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const uid = auth.decoded.uid;

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const input = parsed.data;

  const directory = await db.collection('wallet_directory').doc(input.recipientWalletId.toUpperCase()).get();
  if (!directory.exists) return NextResponse.json({ error: 'RECIPIENT_NOT_FOUND' }, { status: 404 });
  const recipientUid = String(directory.data()?.uid || '');
  if (!recipientUid || recipientUid === decoded.uid) {
    return NextResponse.json({ error: 'INVALID_RECIPIENT' }, { status: 400 });
  }

  const pinRef = db.doc(`users/${decoded.uid}/security/credentials`);
  const now = Date.now();
  const pinResult = await db.runTransaction(async (tx) => {
    const snap = await tx.get(pinRef);
    if (!snap.exists) return { valid: false, status: 403, error: 'PIN_NOT_CONFIGURED' };
    const data = snap.data() || {};
    const lockoutUntil = Number(data.lockoutUntil || 0);
    if (lockoutUntil > now) {
      return { valid: false, status: 429, error: 'PIN_LOCKED', retryAfterSeconds: Math.ceil((lockoutUntil - now) / 1000) };
    }
    const valid = verifySafePinHash(input.pin, String(data.pinSalt || ''), String(data.pinHash || ''));
    if (!valid) {
      const attempts = Number(data.failedAttempts || 0) + 1;
      const lockedUntil = attempts >= 3 ? now + SAFE_PIN_LOCKOUT_MS : 0;
      tx.set(pinRef, {
        failedAttempts: attempts >= 3 ? 0 : attempts,
        lockoutUntil: lockedUntil,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      return { valid: false, status: 401, error: 'INVALID_PIN', ...(lockedUntil ? { retryAfterSeconds: SAFE_PIN_LOCKOUT_MS / 1000 } : {}) };
    }
    tx.set(pinRef, { failedAttempts: 0, lockoutUntil: 0, lastVerifiedAt: new Date().toISOString() }, { merge: true });
    return { valid: true as const };
  });

  if (!pinResult.valid) return NextResponse.json(pinResult, { status: pinResult.status });

  try {
    const result = await p2pTransfer(
      decoded.uid,
      recipientUid,
      input.amountMinor,
      transferFee(input.amountMinor),
      input.note || '',
      `${uid}:${input.idempotencyKey}`,
    );
    return NextResponse.json({
      success: true,
      status: 'completed',
      reference: result.fromTxn.reference,
      transactionId: result.fromTxn.id,
      recipientTransactionId: result.toTxn.id,
      amountMinor: input.amountMinor,
      feeMinor: transferFee(input.amountMinor),
      currency: 'XAF',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'TRANSFER_FAILED';
    const status = message === 'INSUFFICIENT_FUNDS' ? 422
      : message.includes('WALLET') ? 409
      : 400;
    return NextResponse.json({ error: message, code: message }, { status });
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
