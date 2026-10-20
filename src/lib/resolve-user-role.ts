'use client';

/**
 * @fileOverview EataLyft — Client-side Role Resolver
 *
 * Resolves the authenticated user's role without touching the shared `users`
 * collection. Resolution order (fastest first):
 *
 *   1. Firebase ID-token custom claim `role` (no DB round-trip)
 *   2. Presence in a role-specific Firestore collection
 *   3. `users` collection fallback — customers only
 *
 * Used by app-entry, PwaRedirect, and any layout that needs a role check
 * without coupling to the `users` collection.
 */

import type { Firestore } from 'firebase/firestore';
import { doc, getDoc } from 'firebase/firestore';

/**
 * Minimal user shape required by resolveUserRole.
 * Both the full Firebase `User` and the app's `CompatUser` satisfy this.
 */
interface ResolveableUser {
  uid: string;
  getIdToken: () => Promise<string>;
  getIdTokenResult?: () => Promise<{ claims: Record<string, unknown> }>;
}

/** Ordered list of (collection → canonical role string). */
const ROLE_COLLECTIONS: Array<{ col: string; role: string }> = [
  { col: 'admins',           role: 'admin'          },
  { col: 'drivers',          role: 'driver'         },
  { col: 'vendors',          role: 'vendor'         },
  { col: 'delivery_agents',  role: 'agent'          },
  { col: 'agents',           role: 'agent'          },
  { col: 'handymen',         role: 'handyman'       },
  { col: 'nannies',          role: 'nanny'          },
  { col: 'hotels',           role: 'hotel'          },
  { col: 'hotel_managers',   role: 'hotel_manager'  },
  { col: 'agency_managers',  role: 'agency_manager' },
  { col: 'agencies',         role: 'agency_manager' },
  { col: 'sub_agents',       role: 'sub_agent'      },
  { col: 'creators',         role: 'creator'        },
  { col: 'bus_operators',    role: 'agency'         },
  { col: 'dispatch',         role: 'dispatch'       },
  { col: 'realtors',         role: 'realtor'        },
];

/**
 * Returns the role string for the given Firebase user.
 *
 * @param user      - Authenticated Firebase user
 * @param firestore - Client Firestore instance (null-safe)
 * @returns         Role string, e.g. 'driver', 'vendor', 'customer'
 */
export async function resolveUserRole(
  user: ResolveableUser,
  firestore: Firestore | null,
): Promise<string> {
  // ── 1. Firebase custom claim (fastest, set during signup / session mint) ──
  try {
    const result = await user.getIdTokenResult?.();
    const claim = result?.claims['role'] as string | undefined;
    if (claim && claim !== 'customer' && claim !== 'user') {
      return claim;
    }
  } catch {
    /* non-fatal — continue to Firestore */
  }

  if (!firestore) return 'customer';

  // ── 2. Role-specific collections ─────────────────────────────────────────
  for (const { col, role } of ROLE_COLLECTIONS) {
    try {
      const snap = await getDoc(doc(firestore, col, user.uid));
      if (snap.exists()) {
        // Prefer the stored role field if present
        const stored = snap.data()?.role as string | undefined;
        return stored || role;
      }
    } catch {
      /* collection may not exist yet — skip */
    }
  }

  // ── 3. Customer fallback (`users` collection) ─────────────────────────────
  try {
    const snap = await getDoc(doc(firestore, 'users', user.uid));
    if (snap.exists()) {
      const raw = snap.data()?.role as string | undefined;
      return raw === 'user' ? 'customer' : (raw ?? 'customer');
    }
  } catch {
    /* ignore */
  }

  return 'customer';
}
