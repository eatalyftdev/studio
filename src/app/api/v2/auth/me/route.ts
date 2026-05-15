/**
 * @fileOverview GET /api/v2/auth/me
 *
 * Returns the authenticated user's profile from their role-scoped collection.
 * Never exposes: passwordHash, raw tokens, or internal session data.
 *
 * Requires: Authorization: Bearer <accessToken>
 *
 * Response includes:
 *   - uid, role, email, fullName, phone, status
 *   - Role-specific fields (vehicleDetails for drivers, skills for handymen, etc.)
 *   - wallet: { balance, currency }
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth/guards';
import { collectionForRole } from '@/lib/auth/collections';
import { getBalance } from '@/lib/auth/wallet-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = verifyAuth(async (request: NextRequest, auth) => {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const firestore = getAdminFirestore();

    if (!firestore) {
      return NextResponse.json(
        { error: 'INTERNAL_ERROR', message: 'Firebase not configured on this server.' },
        { status: 503 }
      );
    }

    const collection = collectionForRole(auth.role);
    const userSnap   = await firestore.collection(collection).doc(auth.uid).get();

    if (!userSnap.exists) {
      return NextResponse.json(
        { error: 'NOT_FOUND', message: 'User profile not found.' },
        { status: 404 }
      );
    }

    const data = userSnap.data()!;

    // Strip sensitive fields — NEVER expose passwordHash or internal fields
    const { passwordHash: _pw, ...safeProfile } = data;

    // Fetch wallet balance in parallel
    const balance = await getBalance(auth.uid);

    return NextResponse.json({
      ...safeProfile,
      wallet: { balance, currency: 'XAF' },
    });

  } catch (err: any) {
    console.error('[/api/v2/auth/me] Error:', err);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Could not fetch profile.' },
      { status: 500 }
    );
  }
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { 'Allow': 'GET, OPTIONS' } });
}
