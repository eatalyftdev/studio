/**
 * @fileOverview Server-side public-ID generator (firebase-admin).
 * Use inside API routes, server actions, and Genkit flows.
 * Atomic counter increments via Firestore transactions — race-safe.
 */

import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { PublicIdEntity, prefixFor, formatPublicId, counterDocPath } from './public-id-prefixes';

/**
 * Generate the next branded public ID for the given entity.
 * Safe to call concurrently — uses transactional read-modify-write on the counter doc.
 *
 * Returns null on failure (e.g. admin SDK not initialised); callers must tolerate
 * a missing publicId and never block primary writes on it.
 */
export async function generatePublicId(entity: PublicIdEntity): Promise<string | null> {
  const db = getDb();
  if (!db) {
    console.warn(`[public-id] Admin DB unavailable, skipping publicId for ${entity}`);
    return null;
  }

  const year = new Date().getFullYear();
  const { collection, docId } = counterDocPath(entity, year);
  const counterRef = db.collection(collection).doc(docId);

  try {
    const next = await db.runTransaction(async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists ? Number(snap.data()?.value || 0) : 0;
      const value = current + 1;
      tx.set(counterRef, {
        value,
        entity,
        year,
        prefix: prefixFor(entity),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return value;
    });

    return formatPublicId(prefixFor(entity), year, next);
  } catch (err) {
    console.error(`[public-id] Counter increment failed for ${entity}:`, err);
    return null;
  }
}

/**
 * Bulk reserve N consecutive IDs for backfill jobs. Returns an array of formatted IDs.
 * Significantly faster than calling generatePublicId N times because it touches the
 * counter doc only once.
 */
export async function reservePublicIds(entity: PublicIdEntity, count: number): Promise<string[]> {
  const db = getDb();
  if (!db || count <= 0) return [];

  const year = new Date().getFullYear();
  const { collection, docId } = counterDocPath(entity, year);
  const counterRef = db.collection(collection).doc(docId);

  try {
    const start = await db.runTransaction(async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists ? Number(snap.data()?.value || 0) : 0;
      const newValue = current + count;
      tx.set(counterRef, {
        value: newValue,
        entity,
        year,
        prefix: prefixFor(entity),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return current + 1;
    });

    const prefix = prefixFor(entity);
    return Array.from({ length: count }, (_, i) => formatPublicId(prefix, year, start + i));
  } catch (err) {
    console.error(`[public-id] Bulk reserve failed for ${entity}:`, err);
    return [];
  }
}
