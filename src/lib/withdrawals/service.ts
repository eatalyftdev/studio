/**
 * EataLyft Withdrawals — wallet → MoMo/Orange Money via Notch transfers.
 *
 * Firestore `withdrawals/{internalRef}` is the live doc; Supabase
 * `withdrawals`/`withdrawal_events` is the SQL mirror. Flow:
 *   requested → (auto < threshold) processing | (else) pending_approval
 *   → processing → completed (provider-verified) | failed → reversed
 *   → cancelled (user/admin, pre-processing only).
 *
 * Rules: completed is written ONLY after retrieveTransfer() confirms with
 * the provider (poll endpoint or admin retry). Failures auto-reverse the
 * hold back to the wallet. References are unique per withdrawal.
 *
 * NOTE: the "hold" is a Firestore `wallets` balance decrement plus a
 * Firestore `transactions` doc. It does NOT write Postgres `ledger_entries`
 * or call `wallet_transfer()` — see ARCHITECTURE.md §26. The Postgres
 * double-entry ledger is not yet the system of record for withdrawals.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendTransfer, retrieveTransfer } from '@/lib/notchpay-service';
import { needsAdminApproval, quoteWithdrawal } from '@/lib/wallet/fees';
import { verifyPin } from '@/lib/wallet/pin';

export type WithdrawalStatus =
  | 'requested' | 'pending_approval' | 'processing'
  | 'completed' | 'failed' | 'reversed' | 'cancelled';

export interface WithdrawalRequest {
  callerUid: string;
  amountMinor: number;
  destinationNumber: string;
  network: 'mtn' | 'orange';
  pin: string;
  ip: string | null;
}

function channelFor(network: string): string {
  return network === 'orange' ? 'cm.orange' : 'cm.mtn';
}

function internalRef(): string {
  return `WD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

async function supabaseProfileId(firebaseUid: string): Promise<string | null> {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return null;
    const { data } = await sb.from('profiles').select('id').eq('firebase_uid', firebaseUid).maybeSingle();
    return (data as { id?: string } | null)?.id ?? null;
  } catch {
    return null;
  }
}

function mirrorWithdrawal(row: Record<string, unknown>): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      await sb.from('withdrawals').upsert(row, { onConflict: 'internal_reference' });
    } catch { /* best-effort */ }
  })();
}

function mirrorEvent(withdrawalId: string | null, from: string | null, to: string, actor: string | null, note?: string): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb || !withdrawalId) return;
      const { data } = await sb.from('withdrawals').select('id').eq('internal_reference', withdrawalId).maybeSingle();
      const wid = (data as { id?: string } | null)?.id;
      if (!wid) return;
      await sb.from('withdrawal_events').insert({
        withdrawal_id: wid, from_status: from, to_status: to, actor_uid: actor, note: note ?? null,
      });
    } catch { /* best-effort */ }
  })();
}

export async function requestWithdrawal(input: WithdrawalRequest) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });

  const q = quoteWithdrawal(Math.round(input.amountMinor));
  const dest = input.destinationNumber.replace(/\D/g, '');
  if (dest.length < 9 || dest.length > 13) {
    throw Object.assign(new Error('Invalid destination number.'), { status: 400 });
  }

  // KYC: verified identity required for payouts.
  const { kycTierOf } = await import('@/lib/listings');
  const { status: kyc } = await kycTierOf(input.callerUid).catch(() => ({ status: 'UNVERIFIED', tier: 0 }));
  if (kyc !== 'VERIFIED') {
    throw Object.assign(new Error('Identity verification (VERIFIED) is required for withdrawals.'), { status: 403, code: 'KYC_REQUIRED' });
  }

  const userRef = db.collection('users').doc(input.callerUid);
  const walletRef = db.collection('wallets').doc(input.callerUid);
  const [userSnap, walletSnap] = await Promise.all([userRef.get(), walletRef.get()]);
  const pinHash = (userSnap.data() as Record<string, unknown> | undefined)?.txnPinHash as string | undefined;
  if (!pinHash) throw Object.assign(new Error('Set a transaction PIN first.'), { status: 403, code: 'PIN_NOT_SET' });
  if (!input.pin || !(await verifyPin(input.pin, pinHash))) {
    const { recordIpFailure } = await import('@/lib/otp/abuse');
    const strike = await recordIpFailure(input.ip || 'unknown').catch(() => null);
    throw Object.assign(
      new Error('Incorrect transaction PIN.'),
      { status: 401, code: 'WRONG_PIN', ...(strike?.blocked ? { blocked: true } : {}) }
    );
  }

  const balance = Number((walletSnap.data() as Record<string, unknown> | undefined)?.balance ?? 0);
  if (balance < q.amount) {
    throw Object.assign(new Error('Insufficient balance.'), { status: 402, code: 'INSUFFICIENT_BALANCE' });
  }

  const ref = internalRef();
  const auto = !needsAdminApproval(q.amount);
  const now = FieldValue.serverTimestamp();

  // Move funds wallet → hold atomically with doc creation.
  const docRef = db.collection('withdrawals').doc(ref);
  await db.runTransaction(async (tx) => {
    const w = await tx.get(walletRef);
    if (Number((w.data() as Record<string, unknown> | undefined)?.balance ?? 0) < q.amount) {
      throw Object.assign(new Error('Insufficient balance.'), { status: 402 });
    }
    tx.set(walletRef, { balance: FieldValue.increment(-q.amount), updatedAt: now }, { merge: true });
    tx.set(docRef, {
      id: ref,
      internalReference: ref,
      userId: input.callerUid,
      amount: q.amount,
      fee: q.fee,
      net: q.net,
      currency: 'XAF',
      destinationNumber: dest,
      network: input.network,
      status: auto ? 'processing' : 'pending_approval',
      providerReference: null,
      createdAt: now,
      updatedAt: now,
    });
  });

  const profileId = await supabaseProfileId(input.callerUid);
  if (profileId) {
    mirrorWithdrawal({
      profile_id: profileId,
      amount_minor: q.amount,
      fee_minor: q.fee,
      net_minor: q.net,
      currency: 'XAF',
      destination_number: dest,
      network: input.network,
      status: auto ? 'processing' : 'pending_approval',
      internal_reference: ref,
    });
    mirrorEvent(ref, null, auto ? 'processing' : 'pending_approval', input.callerUid, 'request');
  }

  // Auto-approve path: initiate the provider transfer immediately.
  if (auto) {
    return await initiateProviderTransfer(ref, input.callerUid);
  }
  return { success: true, reference: ref, status: 'pending_approval', amount: q.amount, fee: q.fee, net: q.net };
}

export async function initiateProviderTransfer(ref: string, actorUid: string) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const docRef = db.collection('withdrawals').doc(ref);
  const snap = await docRef.get();
  if (!snap.exists) throw Object.assign(new Error('Withdrawal not found.'), { status: 404 });
  const w = snap.data() as Record<string, unknown>;
  if (!['pending_approval', 'failed'].includes(String(w.status))) {
    throw Object.assign(new Error(`Cannot initiate from status ${w.status}.`), { status: 422 });
  }

  const userSnap = await db.collection('users').doc(String(w.userId)).get();
  const u = (userSnap.data() as Record<string, unknown> | undefined) || {};
  const name = String(u.displayName || u.name || 'EataLyft User');

  const r = await sendTransfer({
    trxID: ref,
    amount: Number(w.net),
    currency: 'XAF',
    channel: channelFor(String(w.network)),
    name,
    phone: String(w.destinationNumber),
    description: `Withdrawal ${ref}`,
  });

  if (!r.ok) {
    await docRef.update({ status: 'failed', failureReason: 'PROVIDER_INIT_FAILED', updatedAt: FieldValue.serverTimestamp() });
    mirrorEvent(ref, String(w.status), 'failed', actorUid, 'provider init failed');
    // Auto-reverse the hold back to the wallet.
    await reverseToWallet(ref, 'auto: provider init failed');
    return { success: false, reference: ref, status: 'reversed', error: 'PROVIDER_INIT_FAILED' };
  }

  const providerRef = String((r.transfer as { reference?: string }).reference || ref);
  await docRef.update({ status: 'processing', providerReference: providerRef, updatedAt: FieldValue.serverTimestamp() });
  mirrorEvent(ref, String(w.status), 'processing', actorUid, `provider ref ${providerRef}`);
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (sb) await sb.from('withdrawals').update({ status: 'processing', provider_reference: providerRef }).eq('internal_reference', ref);
  } catch { /* best-effort */ }
  return { success: true, reference: ref, status: 'processing', providerReference: providerRef };
}

export async function verifyWithdrawal(ref: string, actorUid: string) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const docRef = db.collection('withdrawals').doc(ref);
  const snap = await docRef.get();
  if (!snap.exists) throw Object.assign(new Error('Withdrawal not found.'), { status: 404 });
  const w = snap.data() as Record<string, unknown>;
  if (String(w.status) !== 'processing') {
    return { success: true, reference: ref, status: String(w.status), note: 'nothing to verify' };
  }
  const providerRef = String(w.providerReference || ref);
  const r = await retrieveTransfer(providerRef).catch(() => null);
  const ok = r?.ok === true;
  const st = String((r?.transfer as { status?: string } | undefined)?.status || '').toLowerCase();

  if (ok && (st === 'success' || st === 'complete' || st === 'completed')) {
    await docRef.update({ status: 'completed', completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    mirrorEvent(ref, 'processing', 'completed', actorUid, `verified ${providerRef}`);
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (sb) await sb.from('withdrawals').update({ status: 'completed' }).eq('internal_reference', ref);
    } catch { /* best-effort */ }
    return { success: true, reference: ref, status: 'completed' };
  }
  if (!ok || st === 'failed' || st === 'canceled' || st === 'cancelled' || st === 'expired') {
    await docRef.update({ status: 'failed', failureReason: 'PROVIDER_FAILED', updatedAt: FieldValue.serverTimestamp() });
    mirrorEvent(ref, 'processing', 'failed', actorUid, `provider says ${st || 'unreachable'}`);
    await reverseToWallet(ref, 'provider reported failure');
    return { success: true, reference: ref, status: 'reversed' };
  }
  return { success: true, reference: ref, status: 'processing', note: 'provider still pending' };
}

export async function reverseToWallet(ref: string, reason: string) {
  const db = getDb();
  if (!db) return;
  const docRef = db.collection('withdrawals').doc(ref);
  const snap = await docRef.get();
  if (!snap.exists) return;
  const w = snap.data() as Record<string, unknown>;
  const amount = Number(w.amount || 0);
  if (amount <= 0) return;
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async (tx) => {
    const walletRef = db.collection('wallets').doc(String(w.userId));
    const wSnap = await tx.get(walletRef);
    const before = Number((wSnap.data() as Record<string, unknown> | undefined)?.balance ?? 0);
    tx.set(walletRef, { balance: FieldValue.increment(amount), updatedAt: now }, { merge: true });
    tx.update(docRef, { status: 'reversed', reversedAt: now, reverseReason: reason, updatedAt: now });
    const ledgerRef = db.collection('transactions').doc();
    tx.set(ledgerRef, {
      ref: `${ref}-REV`,
      userId: String(w.userId),
      type: 'withdrawal_reversal',
      category: 'withdrawal',
      amount,
      netAmount: amount,
      feeAmount: 0,
      currency: 'XAF',
      status: 'completed',
      newBalance: before + amount,
      description: `Withdrawal reversed: ${reason}`,
      createdAt: now,
      transactionDate: now,
    });
  });
  mirrorEvent(ref, 'failed', 'reversed', null, reason);
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (sb) await sb.from('withdrawals').update({ status: 'reversed' }).eq('internal_reference', ref);
  } catch { /* best-effort */ }
}
