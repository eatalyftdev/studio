import { getAdminClient } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export interface TrustedUserProfile {
  userId: string;
  email: string | null;
  displayName: string | null;
  phone: string | null;
}

/**
 * Resolves trusted user profile data (email and name) directly from authoritative
 * server-side databases (Supabase profiles and Firestore users).
 * Prevents unauthorized client-side override of financial email destinations.
 */
export async function resolveTrustedUserProfile(userId: string): Promise<TrustedUserProfile> {
  let email: string | null = null;
  let displayName: string | null = null;
  let phone: string | null = null;

  // 1. Try Supabase admin profiles table
  try {
    const admin = getAdminClient();
    if (admin) {
      const { data } = await admin
        .from('profiles')
        .select('email, display_name, full_name, phone')
        .or(`id.eq.${userId},firebase_uid.eq.${userId}`)
        .maybeSingle();

      if (data) {
        email = data.email || null;
        displayName = data.display_name || data.full_name || null;
        phone = data.phone || null;
      }
    }
  } catch {
    // best-effort
  }

  // 2. Fall back to Firestore users collection
  if (!email || !phone) {
    try {
      const db = getAdminFirestore();
      if (db) {
        const snap = await db.collection('users').doc(userId).get();
        if (snap.exists) {
          const u = snap.data();
          if (u) {
            email = email || u.email || null;
            displayName = displayName || u.displayName || u.fullName || u.name || null;
            phone = phone || u.phone || u.phoneNumber || u.mobile || null;
          }
        }
      }
    } catch {
      // best-effort
    }
  }

  return {
    userId,
    email,
    displayName,
    phone,
  };
}
