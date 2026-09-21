/**
 * @fileOverview POST /api/v2/auth/signup
 *
 * Creates a new user in the correct role-scoped collection, registers them
 * in the user_index, creates their EataPay wallet, and returns token pair.
 *
 * Body: SignupPayload (see src/lib/auth/types.ts)
 *
 * Flow:
 *   1. Validate body + role
 *   2. Check email uniqueness in user_index
 *   3. Hash password with bcrypt
 *   4. Generate uid
 *   5. Write user doc to role collection (riders | drivers | ...)
 *   6. Write user_index entry
 *   7. Create zero-balance wallet
 *   8. Mint access + refresh tokens
 *   9. Persist session in auth_sessions
 *  10. Return { accessToken, refreshToken, expiresIn, role, uid }
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { FieldValue } from 'firebase-admin/firestore';

import { isValidRole, collectionForRole } from '@/lib/auth/collections';
import { ACCESS_TTL } from '@/lib/auth/types';
import type { UserRole } from '@/lib/auth/types';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt-tokens';
import { createSession } from '@/lib/auth/session-store';
import {
  upsertUserIndex,
  emailExists,
  emailClaimDocId,
  isAlreadyExistsError,
  EMAIL_CLAIM_COLLECTION,
} from '@/lib/auth/user-index';
import { COLLECTIONS } from '@/lib/auth/collections';
import { passwordSchema } from '@/lib/auth/password';
import { createWallet } from '@/lib/auth/wallet-service';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─── Validation ───────────────────────────────────────────────────────────────

const BaseSchema = z.object({
  role:     z.string(),
  fullName: z.string().min(2).max(120),
  email:    z.string().email(),
  phone:    z.string().min(8).max(20),
  // Shared strength policy (min 8 + 3/4 char classes + blocklist) — see src/lib/auth/password.ts
  password: passwordSchema,
});

const RiderSchema     = BaseSchema;
const AdminSchema     = BaseSchema.extend({ roleLevel: z.enum(['super_admin', 'admin', 'moderator']).optional() });
const DriverSchema    = BaseSchema.extend({
  licenseNumber: z.string().optional(),
  vehicleDetails: z.object({
    make:  z.string(),
    model: z.string(),
    plate: z.string(),
    color: z.string(),
    year:  z.number().optional(),
  }).optional(),
});
const AgentSchema     = BaseSchema.extend({ vehicleType: z.enum(['bike', 'car', 'foot']).optional() });
const HandymanSchema  = BaseSchema.extend({ skills: z.array(z.string()).optional() });

function schemaForRole(role: string) {
  switch (role) {
    case 'driver':         return DriverSchema;
    case 'delivery_agent': return AgentSchema;
    case 'handyman':       return HandymanSchema;
    case 'admin':          return AdminSchema;
    default:               return RiderSchema;
  }
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/v2/auth/signup', 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  // 1. Parse body
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  // 2. Validate role first
  const raw = body as Record<string, unknown>;
  const role = raw?.role as string | undefined;
  if (!role || !isValidRole(role)) {
    return NextResponse.json(
      { error: 'INVALID_ROLE', message: `role must be one of: rider, driver, delivery_agent, handyman, admin` },
      { status: 400 }
    );
  }

  // 3. Validate full schema
  const schema = schemaForRole(role);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email.toLowerCase().trim();

  // 4. Check uniqueness (fast pre-check for the common case; the atomic claim
  //    in step 7 is what actually prevents duplicate registrations under race)
  const taken = await emailExists(email);
  if (taken) {
    return NextResponse.json(
      { error: 'EMAIL_TAKEN', message: 'An account with this email already exists.' },
      { status: 409 }
    );
  }

  // 4b. Fail before the expensive bcrypt hash when the server has no DB
  const { getAdminFirestore: getFs } = await import('@/lib/firebase-admin');
  if (!getFs()) {
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Firebase not configured on this server.' },
      { status: 503 }
    );
  }

  // 5. Hash password
  const passwordHash = await bcrypt.hash(data.password, 12);

  // 6. Build user doc
  const uid = uuidv4();
  const userRole = role as UserRole;
  const collection = collectionForRole(userRole);

  const now = FieldValue.serverTimestamp();
  const baseDoc: Record<string, unknown> = {
    uid,
    fullName:    data.fullName,
    email,
    phone:       data.phone,
    passwordHash,
    createdAt:   now,
    lastLoginAt: now,
    status:      'active',
  };

  // Role-specific fields
  if (userRole === 'driver') {
    const d = data as z.infer<typeof DriverSchema>;
    baseDoc.vehicleDetails  = d.vehicleDetails ?? null;
    baseDoc.licenseNumber   = d.licenseNumber  ?? null;
    baseDoc.onlineStatus    = false;
  }
  if (userRole === 'delivery_agent') {
    const d = data as z.infer<typeof AgentSchema>;
    baseDoc.vehicleType       = d.vehicleType ?? 'bike';
    baseDoc.availabilityStatus = false;
  }
  if (userRole === 'handyman') {
    const d = data as z.infer<typeof HandymanSchema>;
    baseDoc.skills             = d.skills ?? [];
    baseDoc.availabilityStatus = false;
  }
  if (userRole === 'admin') {
    const d = data as z.infer<typeof AdminSchema>;
    baseDoc.roleLevel   = d.roleLevel ?? 'admin';
    baseDoc.permissions = [];
  }

  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const firestore = getAdminFirestore();

    if (!firestore) {
      return NextResponse.json(
        { error: 'INTERNAL_ERROR', message: 'Firebase not configured on this server.' },
        { status: 503 }
      );
    }

    // 7. ATOMIC reservation: claim the email (deterministic doc id) + write
    //    the user doc + index entry in one transaction. A concurrent signup
    //    with the same email loses the claim → 409 below. Wallet creation
    //    stays outside (idempotent, non-transactional side effect).
    try {
      await firestore.runTransaction(async (tx) => {
        const claimRef = firestore.collection(EMAIL_CLAIM_COLLECTION).doc(emailClaimDocId(email));
        const existing = await tx.get(claimRef);
        if (existing.exists) {
          const race = new Error('EMAIL_TAKEN') as Error & { code: number };
          race.code = 6; // ALREADY_EXISTS — see isAlreadyExistsError
          throw race;
        }
        tx.create(claimRef, { uid, email, claimedAt: FieldValue.serverTimestamp() });
        tx.set(firestore.collection(collection).doc(uid), baseDoc);
        tx.set(
          firestore.collection(COLLECTIONS.USER_INDEX).doc(uid),
          { uid, role: userRole, email, phone: data.phone, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      });
    } catch (txErr: unknown) {
      if (isAlreadyExistsError(txErr) || (txErr as Error)?.message === 'EMAIL_TAKEN') {
        return NextResponse.json(
          { error: 'EMAIL_TAKEN', message: 'An account with this email already exists.' },
          { status: 409 }
        );
      }
      throw txErr;
    }

    // 8. Index write kept as a best-effort mirror (already written in the tx)
    await upsertUserIndex({ uid, role: userRole, email, phone: data.phone });

    // 9. Create wallet (idempotent — safe to retry / re-run)
    await createWallet(uid, userRole);

    // 10. Mint tokens
    const sessionId = uuidv4(); // temp — we need sessionId before signing tokens

    const [accessToken, refreshToken] = await Promise.all([
      signAccessToken({ uid, role: userRole, sessionId }),
      signRefreshToken({ uid, role: userRole, sessionId }),
    ]);

    // 11. Persist session
    const realSessionId = await createSession({
      uid,
      role:         userRole,
      refreshToken,
      ipAddress:    ip,
      deviceInfo:   request.headers.get('user-agent') ?? undefined,
    });

    // Re-sign with the real sessionId
    const [finalAccess, finalRefresh] = await Promise.all([
      signAccessToken({ uid, role: userRole, sessionId: realSessionId }),
      signRefreshToken({ uid, role: userRole, sessionId: realSessionId }),
    ]);

    // Update session with real refresh token
    await firestore.collection('auth_sessions').doc(realSessionId).update({
      refreshToken: finalRefresh,
    });

    return NextResponse.json({
      accessToken:  finalAccess,
      refreshToken: finalRefresh,
      expiresIn:    ACCESS_TTL[userRole],
      role:         userRole,
      uid,
    }, { status: 201 });

  } catch (err: any) {
    console.error('[/api/v2/auth/signup] Error:', err);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Sign-up failed. Please try again.' },
      { status: 500 }
    );
  }
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { 'Allow': 'POST, OPTIONS' } });
}
