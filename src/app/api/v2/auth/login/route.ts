/**
 * @fileOverview POST /api/v2/auth/login
 *
 * Authenticates a user against their role-scoped Firestore collection.
 *
 * Body:
 *   { email: string, password: string, role?: string }
 *
 * Flow:
 *   1. Look up email in user_index (fast — no need to scan all collections)
 *   2. If role provided, validate it matches the index entry
 *   3. Fetch full user doc from the role collection
 *   4. bcrypt.compare(password, doc.passwordHash)
 *   5. Reject if account is suspended
 *   6. Update lastLoginAt
 *   7. Mint access + refresh tokens
 *   8. Persist new session (old sessions remain unless explicitly revoked)
 *   9. Return token pair
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { FieldValue } from 'firebase-admin/firestore';

import { findByEmail } from '@/lib/auth/user-index';
import { collectionForRole } from '@/lib/auth/collections';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt-tokens';
import { createSession } from '@/lib/auth/session-store';
import { ACCESS_TTL } from '@/lib/auth/types';
import type { UserRole } from '@/lib/auth/types';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─── Validation ───────────────────────────────────────────────────────────────

const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
  role:     z.string().optional(),
});

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  // Tighter rate limit on login to slow brute-force
  const rl = serverRateLimit(ip, '/api/v2/auth/login', 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  // 1. Parse + validate
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { email, password, role: roleHint } = parsed.data;
  const normalizedEmail = email.toLowerCase().trim();

  // 2. Look up in user_index
  const indexEntry = await findByEmail(normalizedEmail);
  if (!indexEntry) {
    // Generic message to prevent user enumeration
    return NextResponse.json(
      { error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  // 3. If caller provided a role hint, verify it matches
  if (roleHint && roleHint !== indexEntry.role) {
    return NextResponse.json(
      { error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  const userRole = indexEntry.role as UserRole;
  const uid      = indexEntry.uid;

  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const firestore = getAdminFirestore();

    if (!firestore) {
      return NextResponse.json(
        { error: 'INTERNAL_ERROR', message: 'Firebase not configured on this server.' },
        { status: 503 }
      );
    }

    // 4. Fetch full user doc from role collection
    const collection = collectionForRole(userRole);
    const userSnap   = await firestore.collection(collection).doc(uid).get();

    if (!userSnap.exists) {
      return NextResponse.json(
        { error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const userData = userSnap.data()!;

    // 5. Verify password
    const storedHash: string = userData.passwordHash;
    const isValid = await bcrypt.compare(password, storedHash);
    if (!isValid) {
      return NextResponse.json(
        { error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    // 6. Check suspension / deletion (deleted accounts stay blocked)
    if (userData.status === 'suspended') {
      return NextResponse.json(
        { error: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended. Contact support@eatalyft.cm.' },
        { status: 403 }
      );
    }
    if (userData.status === 'deleted' || userData.deleted === true) {
      return NextResponse.json(
        { error: 'ACCOUNT_DELETED', message: 'This account has been deleted. Contact support@eatalyft.cm to appeal.' },
        { status: 403 }
      );
    }

    // 7. Update lastLoginAt (non-blocking)
    firestore.collection(collection).doc(uid).update({
      lastLoginAt: FieldValue.serverTimestamp(),
    }).catch(() => {});

    // 8. Mint tokens
    const tempId = uuidv4();
    const [accessToken, refreshToken] = await Promise.all([
      signAccessToken({ uid, role: userRole, sessionId: tempId }),
      signRefreshToken({ uid, role: userRole, sessionId: tempId }),
    ]);

    // 9. Persist session
    const sessionId = await createSession({
      uid,
      role:         userRole,
      refreshToken,
      ipAddress:    ip,
      deviceInfo:   request.headers.get('user-agent') ?? undefined,
    });

    // Re-sign with real sessionId
    const [finalAccess, finalRefresh] = await Promise.all([
      signAccessToken({ uid, role: userRole, sessionId }),
      signRefreshToken({ uid, role: userRole, sessionId }),
    ]);

    await firestore.collection('auth_sessions').doc(sessionId).update({
      refreshToken: finalRefresh,
    });

    // 10. Return safe user profile (never expose passwordHash)
    const { passwordHash: _omit, ...safeProfile } = userData;

    return NextResponse.json({
      accessToken:  finalAccess,
      refreshToken: finalRefresh,
      expiresIn:    ACCESS_TTL[userRole],
      role:         userRole,
      uid,
      user:         safeProfile,
    });

  } catch (err: any) {
    console.error('[/api/v2/auth/login] Error:', err);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Login failed. Please try again.' },
      { status: 500 }
    );
  }
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { 'Allow': 'POST, OPTIONS' } });
}
