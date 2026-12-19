import { getAdminFirestore } from '@/lib/firebase-admin';

export interface TrustedUserProfile {
  userId: string;
  email: string | null;
  displayName: string | null;
  phone: string | null;
}

/**
 * Resolves trusted user profile data (email and name) from Firestore users.
 * Prevents unauthorized client-side override of financial email destinations.
 */
export async function resolveTrustedUserProfile(userId: string): Promise<TrustedUserProfile> {
  let email: string | null = null;
  let displayName: string | null = null;
  let phone: string | null = null;

  // Firestore users collection
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('users').doc(userId).get();
      if (snap.exists) {
        const u = snap.data();
        if (u) {
          email = u.email || null;
          displayName = u.displayName || u.fullName || u.name || null;
          phone = u.phone || u.phoneNumber || u.mobile || null;
        }
      }
    }
  } catch {
    // best-effort
  }

  return {
    userId,
    email,
    displayName,
    phone,
  };
}
