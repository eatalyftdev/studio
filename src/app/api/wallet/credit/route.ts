/**
 * @fileOverview POST /api/wallet/credit
 *
 * Credits a user's EataPay wallet and fires WALLET_CREDITED notifications.
 *
 * Body: { amount: number, ref?: string, description?: string }
 *
 * @security Firebase Bearer token required. userId comes from verified token.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  amount:      z.number().positive('Le montant doit être positif'),
  ref:         z.string().max(128).optional(),
  description: z.string().max(256).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/credit', 20, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const userId = auth.decoded.uid;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Paramètres invalides' }, { status: 400 });
  }

  const { amount, ref = `WC-${Date.now()}`, description } = parsed.data;

  // KYC gate (inbound top-up: tier + single-max; no spend burn).
  try {
    await requireKycTier({ uid: userId, service: 'wallet', amountMinor: Math.round(amount), currency: 'XAF', direction: 'in' });
  } catch (err) {
    if (err instanceof KycGateError) return gateResponse(err);
    throw err;
  }

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const walletRef = db.collection('wallets').doc(userId);
    let newBalance = 0;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(walletRef);
      const current = snap.data()?.balance ?? 0;
      newBalance = current + amount;
      tx.set(walletRef, { balance: FieldValue.increment(amount), updatedAt: FieldValue.serverTimestamp() }, { merge: true });

      const txRef = db.collection('transactions').doc();
      tx.set(txRef, {
        userId,
        type: 'wallet_credit',
        amount,
        newBalance,
        currency: 'XAF',
        ref,
        description: description || 'Crédit EataPay',
        status: 'completed',
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    /* Notify user after the response. */
    runInBackground(async () => {
      const u = await fetchUserForNotification(userId);
      if (u) await notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.WALLET_CREDITED, {
        amount,
        newBalance,
        ref,
      });
    }, 'wallet/credit:notify');

    return NextResponse.json({ success: true, newBalance, ref });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Une erreur est survenue. Veuillez réessayer.' }, { status: 500 });
  }
}
