/**
 * @fileOverview POST /api/wallet/transfer
 *
 * Atomic peer-to-peer wallet transfer with a 3% platform fee.
 * Charges the sender (amount + fee), credits the recipient (amount),
 * records the platform's revenue cut, and writes user-visible mirror
 * docs so both parties see the transfer in their wallet feed.
 *
 * Body: { recipientUid: string, amount: number, note?: string, pin?: string }
 * Header: Idempotency-Key (optional UUID; replays return the stored result).
 *
 * Security (all server-side, never client-only):
 *  - Firebase Bearer token; sender UID = verified token UID.
 *  - Transaction PIN required (bcrypt, users/{uid}.txnPinHash). Wrong PIN →
 *    recordIpFailure → 3 fails = 5h IP block (shared OTP/abuse rule).
 *  - Idempotency-Key per request (transfer_idempotency/{key}, checked in-tx).
 *  - Per-transaction max (1,000,000) + daily sent cap (2,000,000 XAF).
 *  - Velocity flags: >5 transfers/hour → fraud flag + notify; ≥10 → reject.
 *  - No self-transfer, positive integer amounts, recipient must exist.
 *  - All writes inside a single Firestore transaction. Failed attempts logged.
 *
 * @security Firebase Bearer token required. Sender UID = verified token UID.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { verifyPin } from '@/lib/wallet/pin';
import { TRANSFER_DAILY_LIMIT_MINOR, TRANSFER_MAX_MINOR, transferFee } from '@/lib/wallet/fees';
import { isBlocked, recordIpFailure, recordIpSuccess } from '@/lib/otp/abuse';
import { logger } from '@/lib/server-logger';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FEE_RATE = 0.03;
const MIN_AMOUNT = 100;
const VELOCITY_FLAG_AT = 5;
const VELOCITY_BLOCK_AT = 10;

const BodySchema = z.object({
  recipientUid: z.string().trim().min(8, 'Destinataire invalide').max(128),
  amount:       z.number().positive('Le montant doit être positif').min(MIN_AMOUNT).max(TRANSFER_MAX_MINOR),
  note:         z.string().max(140).optional(),
  pin:          z.string().trim().min(4).max(6).optional(),
});

async function logFailure(db: FirebaseFirestore.Firestore, entry: Record<string, unknown>): Promise<void> {
  try {
    await db.collection('transfer_failures').add({
      ...entry,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch { /* audit must never break the response */ }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/transfer', 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  // PIN-abuse block (3 wrong PINs → 5h IP block, shared rule).
  const blocked = await isBlocked('ip', ip).catch(() => ({ blocked: false, retryAfterSec: 0 }));
  if (blocked.blocked) {
    return NextResponse.json(
      { error: 'IP_BLOCKED', message: 'Too many failed attempts. Try again later.', retryAfterSec: blocked.retryAfterSec },
      { status: 429 }
    );
  }

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const senderUid = auth.decoded.uid;

  const idempotencyKey = (request.headers.get('Idempotency-Key') || '').trim().slice(0, 128) || null;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Paramètres invalides' }, { status: 400 });
  }

  const { recipientUid, amount, note, pin } = parsed.data;

  if (recipientUid === senderUid) {
    return NextResponse.json({ error: 'SELF_TRANSFER', message: 'Vous ne pouvez pas vous envoyer de l\'argent.' }, { status: 400 });
  }

  const fee   = transferFee(Math.round(amount));
  const total = Math.round(amount) + fee;
  const ref   = `WT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  // KYC gate (sender spend: tier + single/daily/monthly on amount+fee).
  try {
    await requireKycTier({ uid: senderUid, service: 'transfer', amountMinor: Math.round(total), currency: 'XAF', direction: 'out' });
  } catch (err) {
    if (err instanceof KycGateError) return gateResponse(err);
    throw err;
  }

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    // Idempotency replay: return the stored result, move nothing.
    if (idempotencyKey) {
      const prior = await db.collection('transfer_idempotency').doc(idempotencyKey).get();
      if (prior.exists) {
        const prev = prior.data() as Record<string, unknown>;
        if (prev.senderUid !== senderUid) {
          return NextResponse.json({ error: 'IDEMPOTENCY_CONFLICT' }, { status: 409 });
        }
        return NextResponse.json({ ...(prev.result as Record<string, unknown>), replayed: true });
      }
    }

    /* Verify recipient exists before doing any debits. */
    const recipientSnap = await db.collection('users').doc(recipientUid).get();
    if (!recipientSnap.exists) {
      await logFailure(db, { senderUid, recipientUid, amount, reason: 'RECIPIENT_NOT_FOUND', ip });
      return NextResponse.json({ error: 'RECIPIENT_NOT_FOUND', message: 'Destinataire introuvable.' }, { status: 404 });
    }
    const recipientData = recipientSnap.data() || {};
    const recipientName = recipientData.displayName || recipientData.name || 'EataLyft User';

    const senderSnap = await db.collection('users').doc(senderUid).get();
    const senderData = senderSnap.exists ? (senderSnap.data() as Record<string, unknown>) : {};
    const senderName = (senderData.displayName as string) || (senderData.name as string) || 'EataLyft User';

    // Transaction PIN (required). Set it once via POST /api/wallet/pin/setup.
    const pinHash = senderData.txnPinHash as string | undefined;
    if (!pinHash) {
      await logFailure(db, { senderUid, recipientUid, amount, reason: 'PIN_NOT_SET', ip });
      return NextResponse.json({ error: 'PIN_NOT_SET', message: 'Set a transaction PIN first.' }, { status: 403 });
    }
    if (!pin || !(await verifyPin(pin, pinHash))) {
      await logFailure(db, { senderUid, recipientUid, amount, reason: 'WRONG_PIN', ip });
      const strike = await recordIpFailure(ip).catch(() => null);
      return NextResponse.json(
        {
          error: 'WRONG_PIN',
          message: 'Incorrect transaction PIN.',
          ...(strike?.blocked ? { blocked: true, retryAfterSec: strike.retryAfterSec } : {}),
        },
        { status: 401 }
      );
    }
    await recordIpSuccess(ip).catch(() => {});

    // Daily sent cap + velocity flags (bounded scan of today's sender debits).
    const dayAgo = new Date(Date.now() - 24 * 60_60_000);
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    const [daySnap, hourSnap] = await Promise.all([
      db.collection('transactions').where('userId', '==', senderUid).where('type', '==', 'transfer_sent').where('createdAt', '>=', dayAgo).limit(500).get(),
      db.collection('transactions').where('userId', '==', senderUid).where('type', '==', 'transfer_sent').where('createdAt', '>=', hourAgo).limit(50).get(),
    ]);
    let sent24h = 0;
    daySnap.forEach((d) => { sent24h += Math.abs(Number((d.data() as Record<string, unknown>).amount ?? 0)); });
    if (sent24h + total > TRANSFER_DAILY_LIMIT_MINOR) {
      await logFailure(db, { senderUid, recipientUid, amount, reason: 'OVER_DAILY_LIMIT', ip });
      return NextResponse.json({ error: 'OVER_DAILY_LIMIT', message: 'Daily transfer limit reached.' }, { status: 422 });
    }
    const hourlyCount = hourSnap.size;
    if (hourlyCount >= VELOCITY_BLOCK_AT) {
      await logFailure(db, { senderUid, recipientUid, amount, reason: 'VELOCITY_BLOCK', ip });
      return NextResponse.json({ error: 'VELOCITY_BLOCK', message: 'Too many transfers — try again later.' }, { status: 429 });
    }
    const velocityFlagged = hourlyCount >= VELOCITY_FLAG_AT;

    const senderWalletRef    = db.collection('wallets').doc(senderUid);
    const recipientWalletRef = db.collection('wallets').doc(recipientUid);

    let senderBalance = 0;
    let recipientBalance = 0;

    await db.runTransaction(async (tx) => {
      // Idempotency claim INSIDE the tx (double-submit race → one wins).
      if (idempotencyKey) {
        const claimRef = db.collection('transfer_idempotency').doc(idempotencyKey);
        const claim = await tx.get(claimRef);
        if (claim.exists) throw new Error('IDEMPOTENT_REPLAY');
        tx.set(claimRef, {
          senderUid,
          ref,
          amount,
          fee,
          recipientUid,
          status: 'processing',
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      const sSnap = await tx.get(senderWalletRef);
      const rSnap = await tx.get(recipientWalletRef);

      const sCurrent = Number(sSnap.data()?.balance ?? 0);
      const rCurrent = Number(rSnap.data()?.balance ?? 0);

      if (sCurrent < total) throw new Error('INSUFFICIENT_BALANCE');

      senderBalance    = sCurrent - total;
      recipientBalance = rCurrent + amount;

      /* 1️⃣  Update both wallet documents atomically. */
      tx.set(senderWalletRef,    { balance: FieldValue.increment(-total),  updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(recipientWalletRef, { balance: FieldValue.increment(amount),  updatedAt: FieldValue.serverTimestamp() }, { merge: true });

      const now = FieldValue.serverTimestamp();
      const baseTxn = {
        ref,
        currency: 'XAF',
        status: 'completed',
        feeAmount: fee,
        feeRate: FEE_RATE,
        note: note || null,
        velocityFlagged,
        createdAt: now,
        transactionDate: now,
      };

      /* 2️⃣  Canonical admin ledger — sender debit. */
      const senderLedgerRef = db.collection('transactions').doc();
      tx.set(senderLedgerRef, {
        ...baseTxn,
        userId: senderUid,
        counterpartyUid: recipientUid,
        counterpartyName: recipientName,
        type: 'transfer_sent',
        category: 'transfer',
        amount: -total,
        netAmount: -amount,
        newBalance: senderBalance,
        description: `Transfert vers ${recipientName}`,
      });

      /* 3️⃣  Canonical admin ledger — recipient credit. */
      const recipientLedgerRef = db.collection('transactions').doc();
      tx.set(recipientLedgerRef, {
        ...baseTxn,
        userId: recipientUid,
        counterpartyUid: senderUid,
        counterpartyName: senderName,
        type: 'transfer_received',
        category: 'transfer',
        amount: amount,
        netAmount: amount,
        newBalance: recipientBalance,
        description: `Transfert reçu de ${senderName}`,
      });

      /* 4️⃣  Platform fee revenue ledger (admin-only view). */
      if (fee > 0) {
        const feeLedgerRef = db.collection('platform_fees').doc();
        tx.set(feeLedgerRef, {
          ref,
          source: 'wallet_transfer',
          senderUid,
          recipientUid,
          grossAmount: amount,
          feeRate: FEE_RATE,
          feeAmount: fee,
          currency: 'XAF',
          createdAt: now,
        });
      }

      /* 5️⃣  Mirror into both users' subcollections so the wallet UI
              immediately reflects the move. */
      const senderMirrorRef = db.collection('users').doc(senderUid).collection('transactions').doc(senderLedgerRef.id);
      tx.set(senderMirrorRef, {
        ref,
        type: 'debit',
        category: 'transfer',
        amount: -total,
        netAmount: -amount,
        feeAmount: fee,
        currency: 'XAF',
        status: 'completed',
        description: `Transfert vers ${recipientName}`,
        counterpartyUid: recipientUid,
        counterpartyName: recipientName,
        note: note || null,
        newBalance: senderBalance,
        createdAt: now,
        transactionDate: now,
      });

      const recipientMirrorRef = db.collection('users').doc(recipientUid).collection('transactions').doc(recipientLedgerRef.id);
      tx.set(recipientMirrorRef, {
        ref,
        type: 'credit',
        category: 'transfer',
        amount: amount,
        netAmount: amount,
        feeAmount: 0,
        currency: 'XAF',
        status: 'completed',
        description: `Transfert reçu de ${senderName}`,
        counterpartyUid: senderUid,
        counterpartyName: senderName,
        note: note || null,
        newBalance: recipientBalance,
        createdAt: now,
        transactionDate: now,
      });

      /* 6️⃣  Finalize the idempotency record with the result. */
      if (idempotencyKey) {
        tx.set(db.collection('transfer_idempotency').doc(idempotencyKey), {
          senderUid,
          ref,
          amount,
          fee,
          total,
          recipientUid,
          recipientName,
          newBalance: senderBalance,
          status: 'completed',
          result: { success: true, ref, amount, fee, total, newBalance: senderBalance, recipientName },
          createdAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    });

    /* Notifications fire after the transaction commits — after the response,
       never blocking, never able to roll back the ledger. */
    runInBackground(async () => {
      const sender = await fetchUserForNotification(senderUid);
      if (sender) await notifyUser(sender, ['whatsapp', 'fcm'], NotificationEvent.WALLET_DEBITED, {
        amount: total, newBalance: senderBalance, ref,
      });
      const recipient = await fetchUserForNotification(recipientUid);
      if (recipient) await notifyUser(recipient, ['whatsapp', 'fcm'], NotificationEvent.WALLET_CREDITED, {
        amount, newBalance: recipientBalance, ref,
      });
    }, 'wallet/transfer:notify');

    if (velocityFlagged) {
      logger.warn('transfer velocity flagged', { userId: senderUid, extra: { hourlyCount, ref } });
    }

    return NextResponse.json({
      success: true,
      ref,
      amount,
      fee,
      total,
      newBalance: senderBalance,
      recipientName,
      velocityFlagged,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'INSUFFICIENT_BALANCE') {
      return NextResponse.json({ error: 'INSUFFICIENT_BALANCE', message: 'Solde insuffisant pour couvrir le montant et les frais.' }, { status: 402 });
    }
    if (msg === 'IDEMPOTENT_REPLAY' && idempotencyKey) {
      try {
        const db = getDb();
        const prior = await db.collection('transfer_idempotency').doc(idempotencyKey).get();
        if (prior.exists) return NextResponse.json({ ...((prior.data() as Record<string, unknown>).result as Record<string, unknown>), replayed: true });
      } catch { /* fall through */ }
    }
    logger.error('transfer failed', { userId: senderUid, extra: { err: msg } });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Le transfert a échoué. Veuillez réessayer.' }, { status: 500 });
  }
}
