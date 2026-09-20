/**
 * @fileOverview POST /api/wallet/transfer
 *
 * Atomic peer-to-peer EataPay transfer with a 3% platform fee.
 * Charges the sender (amount + fee), credits the recipient (amount),
 * records the platform's revenue cut, and writes user-visible mirror
 * docs so both parties see the transfer in their wallet feed.
 *
 * Body: { recipientUid: string, amount: number, note?: string }
 *
 * @security Firebase Bearer token required. Sender UID = verified token UID.
 *           Recipient must exist. Self-transfers are rejected.
 *           All writes happen inside a single Firestore transaction so
 *           the ledger can never end up in a partial state.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FEE_RATE = 0.03;
const MIN_AMOUNT = 100;
const MAX_AMOUNT = 1_000_000;

const BodySchema = z.object({
  recipientUid: z.string().trim().min(8, 'Destinataire invalide').max(128),
  amount:       z.number().positive('Le montant doit être positif').min(MIN_AMOUNT).max(MAX_AMOUNT),
  note:         z.string().max(140).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/transfer', 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const senderUid = auth.decoded.uid;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Paramètres invalides' }, { status: 400 });
  }

  const { recipientUid, amount, note } = parsed.data;

  if (recipientUid === senderUid) {
    return NextResponse.json({ error: 'SELF_TRANSFER', message: 'Vous ne pouvez pas vous envoyer de l\'argent.' }, { status: 400 });
  }

  const fee   = Math.round(amount * FEE_RATE);
  const total = amount + fee;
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

    /* Verify recipient exists before doing any debits. */
    const recipientSnap = await db.collection('users').doc(recipientUid).get();
    if (!recipientSnap.exists) {
      return NextResponse.json({ error: 'RECIPIENT_NOT_FOUND', message: 'Destinataire introuvable.' }, { status: 404 });
    }
    const recipientData = recipientSnap.data() || {};
    const recipientName = recipientData.displayName || recipientData.name || 'EataLyft User';

    const senderSnap = await db.collection('users').doc(senderUid).get();
    const senderName = senderSnap.exists
      ? (senderSnap.data()?.displayName || senderSnap.data()?.name || 'EataLyft User')
      : 'EataLyft User';

    const senderWalletRef    = db.collection('wallets').doc(senderUid);
    const recipientWalletRef = db.collection('wallets').doc(recipientUid);

    let senderBalance = 0;
    let recipientBalance = 0;

    await db.runTransaction(async (tx) => {
      const sSnap = await tx.get(senderWalletRef);
      const rSnap = await tx.get(recipientWalletRef);

      const sCurrent = sSnap.data()?.balance ?? 0;
      const rCurrent = rSnap.data()?.balance ?? 0;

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

      /* 5️⃣  Mirror into both users' subcollections so the EataPay UI
              ("users/{uid}/transactions") immediately reflects the move. */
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
    });

    /* Notifications fire after the transaction commits — never blocking,
       never able to roll back the ledger. */
    fetchUserForNotification(senderUid).then(u => {
      if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.WALLET_DEBITED, {
        amount: total, newBalance: senderBalance, ref,
      }).catch(() => {});
    }).catch(() => {});

    fetchUserForNotification(recipientUid).then(u => {
      if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.WALLET_CREDITED, {
        amount, newBalance: recipientBalance, ref,
      }).catch(() => {});
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      ref,
      amount,
      fee,
      total,
      newBalance: senderBalance,
      recipientName,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'INSUFFICIENT_BALANCE') {
      return NextResponse.json({ error: 'INSUFFICIENT_BALANCE', message: 'Solde insuffisant pour couvrir le montant et les frais.' }, { status: 402 });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Le transfert a échoué. Veuillez réessayer.' }, { status: 500 });
  }
}
