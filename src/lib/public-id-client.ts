/**
 * @fileOverview Client-side public-ID generator (firebase web SDK).
 * Use inside React components / hooks where a server action is overkill.
 * Atomic counter increments via Firestore transactions — race-safe.
 *
 * Important: callers MUST tolerate a null return value. Never block the primary
 * write (ride, order, etc.) on this — publicId is purely a tracking enhancement.
 */

import type { Firestore } from '@firebase/firestore';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { PublicIdEntity, prefixFor, formatPublicId, counterDocPath } from './public-id-prefixes';

export async function generatePublicIdClient(
  firestore: Firestore | null | undefined,
  entity: PublicIdEntity,
): Promise<string | null> {
  if (!firestore) return null;
  try {
    const year = new Date().getFullYear();
    const { collection, docId } = counterDocPath(entity, year);
    const counterRef = doc(firestore, collection, docId);

    const next = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists() ? Number(snap.data()?.value || 0) : 0;
      const value = current + 1;
      tx.set(counterRef, {
        value,
        entity,
        year,
        prefix: prefixFor(entity),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      return value;
    });

    return formatPublicId(prefixFor(entity), year, next);
  } catch (err) {
    console.warn(`[public-id-client] generation failed for ${entity}:`, err);
    return null;
  }
}
