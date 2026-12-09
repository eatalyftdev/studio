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
 *  - Check the session is not revoked in MariaDB `user_sessions`
 *  - Check the user and assigned role are active in MariaDB
 *  - Apply CORS preflight handling
 *
 * Next.js 15 note: params are Promises. Guards await context.params before
 * forwarding to handlers so existing handlers receive plain objects.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from './jwt-tokens';
import { validateSession } from './session-store';
import { isValidRole } from './collections';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';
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

  // Verify the session is still active in MariaDB
  const session = await validateSession(payload.sessionId);
  if (!session) {
    return {
      error: NextResponse.json(
        { error: 'SESSION_EXPIRED', message: 'Session has expired or been revoked. Please log in again.' },
        { status: 401 }
      ),
    };
  }

  // MariaDB is authoritative for account status. Fail closed if the profile
  // cannot be found or the database is unavailable.
  try {
    const users = await dbQuery<(RowDataPacket & {status:string;role_slug:string})[]>(
      `SELECT u.status,r.slug AS role_slug FROM users u
       INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       INNER JOIN roles r ON r.id=ur.role_id
       WHERE u.uid=? AND r.slug=? LIMIT 1`,[payload.uid,payload.role],
    );
    if (!users[0]) {
      return { error: NextResponse.json({error:'PROFILE_NOT_FOUND',message:'User profile is not registered.'},{status:403}) };
    }
    if (users[0].status !== 'active') {
      return { error: NextResponse.json({error:'ACCOUNT_SUSPENDED',message:'Your account is not active.'},{status:403}) };
    }
  } catch (error) {
    console.error('[auth/guard] MariaDB profile check failed',error);
    return { error: NextResponse.json({error:'AUTH_DATABASE_UNAVAILABLE'},{status:503}) };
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

// ─── Handler type ─────────────────────────────────────────────────────────────

type Handler<TParams = any> = (
  request: NextRequest,
  auth: AuthCtx,
  params?: TParams
) => Promise<NextResponse>;

// ─── verifyAuth HOF ───────────────────────────────────────────────────────────

/**
 * Wrap a route handler with token verification.
 * Second argument uses `{ params: Promise<TParams> }` to satisfy Next.js 15's
 * RouteContext requirement. The guard awaits params before forwarding.
 *
 * @example
 * export const GET = verifyAuth(async (req, auth) => {
 *   return NextResponse.json({ uid: auth.uid });
 * });
 */
export function verifyAuth<TParams = Record<string, string | string[]>>(handler: Handler<TParams>) {
  return async (
    request: NextRequest,
    context: { params: Promise<TParams> },
  ): Promise<NextResponse> => {
    const preflight = handleCors(request);
    if (preflight) return preflight;

    const ip = getClientIp(request);
    const rl = serverRateLimit(ip, request.nextUrl.pathname, 120, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.resetAt);

    const result = await extractAndVerify(request);
    if ('error' in result) return result.error;

    // Await params for Next.js 15 compatibility
    const params = context?.params instanceof Promise
      ? await context.params.catch(() => undefined)
      : context?.params;

    return handler(request, result.ctx, params as TParams | undefined);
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
export function verifyRole<TParams = Record<string, string | string[]>>(allowedRoles: UserRole[]) {
  return (handler: Handler<TParams>) =>
    async (
      request: NextRequest,
      context: { params: Promise<TParams> },
    ): Promise<NextResponse> => {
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

      // Await params for Next.js 15 compatibility
      const params = context?.params instanceof Promise
        ? await context.params.catch(() => undefined)
        : context?.params;

      return handler(request, ctx, params as TParams | undefined);
    };
}
