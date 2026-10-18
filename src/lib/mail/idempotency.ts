/**
 * @fileOverview Email send idempotency.
 *
 * A retried request (or a resumed background task) must not send the same
 * transactional email twice. Each send carries a caller-supplied idempotency
 * key; a Firestore doc keyed by that key records one of three states:
 *
 *   - absent / stale  → `fresh`   : claim it and send.
 *   - `sending` (new) → `in_flight`: another attempt is mid-send → skip.
 *   - `sent`          → `sent`    : already delivered → skip.
 *
 * A `sending` claim older than the TTL is treated as `fresh` again so a crash
 * between claim and send cannot permanently suppress the email.
 */

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';

/** How long an unanswered in-flight claim blocks a duplicate before takeover. */
export const EMAIL_IDEMPOTENCY_TTL_MS = 2 * 60_000;

const COLLECTION = 'email_idempotency';

export type ClaimDecision = 'fresh' | 'sent' | 'in_flight';

export interface ClaimRecord {
  status?: string;
  /** Epoch ms the `sending` claim was taken (numeric for TTL comparison). */
  claimedAtMs?: number;
}

/** Pure decision: may this send proceed? */
export function decideClaim(
  existing: ClaimRecord | null,
  nowMs: number,
  ttlMs: number = EMAIL_IDEMPOTENCY_TTL_MS,
): ClaimDecision {
  if (!existing) return 'fresh';
  if (existing.status === 'sent') return 'sent';
  if (typeof existing.claimedAtMs === 'number' && nowMs - existing.claimedAtMs <= ttlMs) {
    return 'in_flight';
  }
  return 'fresh';
}

/**
 * Atomically claim the key. Returns `fresh` when this attempt owns the send,
 * otherwise `sent`/`in_flight`. Fails open (`fresh`) if the guard is offline.
 */
export async function claimEmailSend(key: string): Promise<ClaimDecision> {
  const db = getAdminFirestore();
  if (!db) return 'fresh';
  const ref = db.collection(COLLECTION).doc(encodeURIComponent(key));
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? (snap.data() as ClaimRecord) : null;
      const decision = decideClaim(existing, Date.now());
      if (decision === 'fresh') {
        tx.set(ref, {
          key,
          status: 'sending',
          claimedAt: FieldValue.serverTimestamp(),
          claimedAtMs: Date.now(),
        });
      }
      return decision;
    });
  } catch {
    return 'fresh';
  }
}

/** Mark the key delivered — a later retry is suppressed. */
export async function markEmailSent(key: string): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;
  await db
    .collection(COLLECTION)
    .doc(encodeURIComponent(key))
    .set({ status: 'sent', sentAt: FieldValue.serverTimestamp() }, { merge: true })
    .catch(() => {});
}

/** Release the claim after a failed send so a genuine retry can proceed. */
export async function releaseEmailClaim(key: string): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;
  await db.collection(COLLECTION).doc(encodeURIComponent(key)).delete().catch(() => {});
}
