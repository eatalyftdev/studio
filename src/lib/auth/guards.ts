/**
 * @fileOverview EataLyft — Route Guard HOFs
 *
 * verifyAuth  — Extracts and validates the Bearer access token on any route.
 * verifyRole  — Extends verifyAuth with role-based access control.
 *
 * Usage:
 *   export const GET = verifyAuth(async (req, ctx) => { ... });
 *   export const POST = verifyRole(['admin'])(async (req, ctx) => { ... });
 *
 * The guards also:
 *  - Enforce per-IP rate limiting (120 req/min)
 *  - Check the session is not revoked in Firestore
 *  - Check the user is not suspended in their role collection
 *  - Apply CORS preflight handling
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from './jwt-tokens';
import { validateSession } from './session-store';
import { collectionForRole, isValidRole } from './collections';
import { getClientIp, serverRateLimit, rateLimitResponse, corsHeaders, handleCors } from '@/lib/api-auth';
import type { UserRole, AccessTokenPayload } from './types';
import type { JWTPayload } from 'jose';

// ─── Auth Context ─────────────────────────────────────────────────────────────

export interface AuthCtx {
  uid: string;
  role: UserRole;
  sessionId: string;
  payload: AccessTokenPayload & JWTPayload;
}

// ─── Token Extraction ─────────────────────────────────────────────────────────

async function extractAndVerify(request: NextRequest): Promise<
  { ctx: AuthCtx } | { error: NextResponse }
> {
  const authHeader = request.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return {
      error: NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Missing Authorization header.' },
        { status: 401 }
      ),
    };
  }

  const payload = await verifyAccessToken(token);
  if (!payload) {
    return {
      error: NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Invalid or expired access token.' },
        { status: 401 }
      ),
    };
  }

  if (!isValidRole(payload.role)) {
    return {
      error: NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Token contains an unrecognized role.' },
        { status: 401 }
      ),
    };
  }

  // Verify the session is still active in Firestore
  const session = await validateSession(payload.sessionId);
  if (!session) {
    return {
      error: NextResponse.json(
        { error: 'SESSION_EXPIRED', message: 'Session has expired or been revoked. Please log in again.' },
        { status: 401 }
      ),
    };
  }

  // Verify the user account is not suspended
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const firestore = getAdminFirestore();
    const col = collectionForRole(payload.role as UserRole);
    const userSnap = await firestore.collection(col).doc(payload.uid).get();
    if (userSnap.exists) {
      const status = userSnap.data()?.status as string | undefined;
      if (status === 'suspended') {
        return {
          error: NextResponse.json(
            { error: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended. Contact support.' },
            { status: 403 }
          ),
        };
      }
    }
  } catch {
    // Non-blocking — if Firestore is unavailable don't block valid sessions
  }

  return {
    ctx: {
      uid:       payload.uid,
      role:      payload.role as UserRole,
      sessionId: payload.sessionId,
      payload,
    },
  };
}

// ─── verifyAuth HOF ───────────────────────────────────────────────────────────

type Handler<TParams = any> = (
  request: NextRequest,
  auth: AuthCtx,
  params?: TParams
) => Promise<NextResponse>;

/**
 * Wrap a route handler with token verification.
 *
 * @example
 * export const GET = verifyAuth(async (req, auth) => {
 *   return NextResponse.json({ uid: auth.uid });
 * });
 */
export function verifyAuth<TParams = any>(handler: Handler<TParams>) {
  return async (request: NextRequest, context?: { params: TParams }): Promise<NextResponse> => {
    const preflight = handleCors(request);
    if (preflight) return preflight;

    const ip = getClientIp(request);
    const rl = serverRateLimit(ip, request.nextUrl.pathname, 120, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.resetAt);

    const result = await extractAndVerify(request);
    if ('error' in result) return result.error;

    return handler(request, result.ctx, context?.params);
  };
}

// ─── verifyRole HOF ───────────────────────────────────────────────────────────

/**
 * Wrap a route handler with token verification AND role-based access control.
 *
 * @param allowedRoles — one or more roles that may access the route
 *
 * @example
 * export const POST = verifyRole(['admin'])(async (req, auth) => { ... });
 * export const GET  = verifyRole(['rider', 'driver'])(async (req, auth) => { ... });
 */
export function verifyRole<TParams = any>(allowedRoles: UserRole[]) {
  return (handler: Handler<TParams>) =>
    async (request: NextRequest, context?: { params: TParams }): Promise<NextResponse> => {
      const preflight = handleCors(request);
      if (preflight) return preflight;

      const ip = getClientIp(request);
      const rl = serverRateLimit(ip, request.nextUrl.pathname, 120, 60_000);
      if (!rl.allowed) return rateLimitResponse(rl.resetAt);

      const result = await extractAndVerify(request);
      if ('error' in result) return result.error;

      const { ctx } = result;
      if (!allowedRoles.includes(ctx.role)) {
        return NextResponse.json(
          {
            error:   'FORBIDDEN',
            message: `This endpoint requires one of: ${allowedRoles.join(', ')}. Your role: ${ctx.role}.`,
          },
          { status: 403 }
        );
      }

      return handler(request, ctx, context?.params);
    };
}
