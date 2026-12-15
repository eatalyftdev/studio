/**
 * Shared guard for gift-card review endpoints. Only `wallet_operator` or
 * admin roles may approve/decline (auditable server-side actions carrying
 * `reviewedBy` + `idempotencyKey`); there is deliberately no arbitrary
 * edit-balance endpoint.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

const OPERATOR_ROLES = new Set([
  'wallet_operator',
  'admin',
  'superadmin',
  'superAdmin',
  'super_admin',
]);

export async function requireGiftcardOperator(
  request: NextRequest,
): Promise<{ uid: string } | { error: NextResponse }> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth;
  const { decoded } = auth;

  const claimRole = (decoded as unknown as Record<string, unknown>).role;
  if (typeof claimRole === 'string' && OPERATOR_ROLES.has(claimRole)) {
    return { uid: decoded.uid };
  }

  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('users').doc(decoded.uid).get();
      const role = snap.data()?.role;
      if (typeof role === 'string' && OPERATOR_ROLES.has(role)) {
        return { uid: decoded.uid };
      }
    }
  } catch {
    // Fall through to 403.
  }

  return {
    error: NextResponse.json(
      { success: false, error: 'FORBIDDEN', message: 'wallet_operator or admin role required.' },
      { status: 403 },
    ),
  };
}
