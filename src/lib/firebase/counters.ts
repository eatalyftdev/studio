import { getAdminFirestore } from '@/lib/firebase-admin';

export type CounterPrefix = 'SA' | 'EU' | 'ER' | 'AB' | 'AG' | 'SRV';

export function prefixForRole(role?: string | null): CounterPrefix {
  const r = (role || '').toLowerCase();
  if (r === 'super_admin' || r === 'admin') return 'SA';
  if (r === 'realtor') return 'ER';
  if (r === 'agency_manager' || r === 'agency' || r === 'partner') return 'AG';
  return 'EU';
}

/**
 * Generates sequential human-readable IDs (e.g. SA001, EU001, ER001, AB001, AG001, SRV001)
 * using an atomic Firestore transaction on `system/counters`.
 */
export async function nextSequentialId(prefix: CounterPrefix, padLength = 3): Promise<string> {
  const db = getAdminFirestore();
  if (!db) {
    return `${prefix}${Date.now().toString().slice(-4)}`;
  }

  const counterRef = db.collection('system').doc('counters');
  const nextNum = await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const data = snap.exists ? snap.data() || {} : {};
    const current = typeof data[prefix] === 'number' ? data[prefix] : 0;
    const updated = current + 1;
    tx.set(counterRef, { [prefix]: updated, updatedAt: new Date().toISOString() }, { merge: true });
    return updated;
  });

  return `${prefix}${String(nextNum).padStart(padLength, '0')}`;
}