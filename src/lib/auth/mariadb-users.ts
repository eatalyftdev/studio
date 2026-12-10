import { getAdminFirestore } from '@/lib/firebase-admin';
import { nextSequentialId, prefixForRole } from '@/lib/firebase/counters';

export interface FirebaseProfileInput {
  uid: string;
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  role?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  status?: 'active' | 'pending';
  profile?: Record<string, unknown>;
}

/**
 * Firebase-first user & wallet profile sync (replaces legacy MariaDB profile sync).
 * Assigns sequential custom member IDs (ET001, ET002...) automatically.
 */
export async function ensureFirebaseUserProfile(input: FirebaseProfileInput) {
  if (!input.uid || input.uid.length > 128) throw new Error('INVALID_FIREBASE_UID');
  const roleSlug = input.role || 'customer';
  const db = getAdminFirestore();
  const prefix = prefixForRole(roleSlug);
  let memberId = `${prefix}001`;

  if (db) {
    const userRef = db.collection('users').doc(input.uid);
    const existing = await userRef.get();
    memberId = existing.data()?.memberId || (await nextSequentialId(prefix));

    await userRef.set(
      {
        uid: input.uid,
        memberId,
        ...(input.email ? { email: input.email.trim().toLowerCase() } : {}),
        ...(input.phone ? { phone: input.phone.trim() } : {}),
        ...(input.fullName ? { displayName: input.fullName.trim() } : {}),
        role: roleSlug,
        status: input.status || 'active',
        ...(input.profile ? input.profile : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    await db.collection('wallets').doc(input.uid).set(
      {
        uid: input.uid,
        memberId,
        currency: 'XAF',
        status: 'active',
      },
      { merge: true },
    );
  }

  return { uid: input.uid, memberId, role: roleSlug, status: input.status || 'active' };
}