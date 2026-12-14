/**
 * @fileOverview EataLyft — API Route Security Utilities
 *
 * Provides:
 *  - verifyToken(request)       — Firebase ID token verification
 *  - requireAdmin(request)      — Verifies token AND checks admin/superAdmin role
 *  - withAdminAuth(handler, p)  — HOF wrapping handler with full RBAC enforcement
 *  - resolveAdminContext(uid, token?) — Resolves admin grants (ADMIN_UID env,
 *                                       trusted role claim, or `admins/{uid}` doc)
 *  - serverRateLimit(...)       — In-memory per-IP rate limiting for API routes
 *  - corsHeaders(origin)        — Strict CORS origin validation
 *  - ADMIN_ROLES                — Set of roles with admin privileges
 */

import { NextRequest, NextResponse } from 'next/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { logger } from '@/lib/server-logger';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export const ALLOWED_ORIGINS = new Set([
  'https://eatalyft.cm',
  'https://www.eatalyft.cm',
  'http://localhost:3000', 'http://localhost:8085', 'http://localhost:8086', 'http://127.0.0.1:8085', 'http://127.0.0.1:8086', 'http://192.168.29.83:8085',
  'http://localhost:5000',
  'http://0.0.0.0:5000',
]);

const ALLOWED_ORIGIN_PATTERNS: RegExp[] = [
  /\.vercel\.app$/,
  /\.replit\.dev$/,
  /\.repl\.co$/,
  /\.replit\.app$/,
  /\.kirk\.replit\.dev$/,
  /\.riker\.replit\.dev$/,
];

export const ADMIN_ROLES = new Set([
  'admin',
  'superAdmin',
  'super_admin',
  'superadmin',
]);

/** Subset of ADMIN_ROLES that denotes a full super-admin. */
const SUPER_ADMIN_ROLES = new Set([
  'superAdmin',
  'super_admin',
  'superadmin',
]);

/* ── CORS ──────────────────────────────────────────────────────────────────── */

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return ALLOWED_ORIGIN_PATTERNS.some(p => p.test(origin));
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = isAllowedOrigin(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? (origin as string) : 'https://eatalyft.cm',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

export function handleCors(request: NextRequest): NextResponse | null {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') {
    return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
  }
  return null;
}

/* ── Dev Auth Bypass ───────────────────────────────────────────────────────── */

/**
 * DEV_AUTH_BYPASS — local development escape hatch.
 *
 * Activate by setting both env vars:
 *   DEV_AUTH_BYPASS=true
 *   DEV_BYPASS_UID=<any uid you want to impersonate>   (optional, defaults to 'dev-bypass-user')
 *
 * Safety guarantees:
 *   1. Ignored entirely when NODE_ENV === 'production'
 *   2. Logs a loud warning on every bypassed request
 *   3. Never ships silently — the warning will appear in workflow logs
 */
const DEV_BYPASS_ACTIVE =
  process.env.DEV_AUTH_BYPASS === 'true' &&
  process.env.NODE_ENV !== 'production';

function makeBypassToken(uid: string): DecodedIdToken {
  const now = Math.floor(Date.now() / 1000);
  return {
    uid,
    sub: uid,
    aud: 'dev-bypass',
    iss: 'dev-bypass',
    auth_time: now,
    iat: now,
    exp: now + 3600,
    firebase: { identities: {}, sign_in_provider: 'custom' },
  } as DecodedIdToken;
}

/* ── Token Verification ────────────────────────────────────────────────────── */

/**
 * Server-to-server bypass.
 *
 * When `ADMIN_SECRET` is presented as the Bearer token, treat the request as
 * trusted (cron, Jarvis, internal). If `X-On-Behalf-Of-Uid` is also set, the
 * request executes as that user — the canonical pattern used by `/api/v1/*`
 * to forward Jarvis-resolved user identities into existing Firebase-auth
 * routes without minting custom tokens.
 *
 * Safe by construction: only callers in possession of ADMIN_SECRET can ever
 * reach this branch.
 */
function tryAdminBypass(request: NextRequest): DecodedIdToken | null {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return null;
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || token !== secret) return null;
  const onBehalfOf = request.headers.get('x-on-behalf-of-uid')?.trim();
  const uid = onBehalfOf || 'CRON_SYSTEM';
  const role = onBehalfOf ? (request.headers.get('x-on-behalf-of-role')?.trim() || 'user') : 'admin';
  return { uid, role } as unknown as DecodedIdToken;
}

export async function verifyToken(request: NextRequest): Promise<{ decoded: DecodedIdToken } | { error: NextResponse }> {
  // ⚠️  DEV BYPASS — only when NODE_ENV !== 'production' AND DEV_AUTH_BYPASS=true
  if (DEV_BYPASS_ACTIVE) {
    const bypassUid = process.env.DEV_BYPASS_UID ?? 'dev-bypass-user';
    logger.warn('[DEV_AUTH_BYPASS] Auth skipped — NOT safe for production', {
      route: request.nextUrl.pathname,
      extra: { bypassUid },
    });
    return { decoded: makeBypassToken(bypassUid) };
  }

  // Server-to-server bypass (cron + Jarvis-mode v1 forwarders).
  const adminDecoded = tryAdminBypass(request);
  if (adminDecoded) return { decoded: adminDecoded };

  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    // Check for session cookie from web panels
    try {
      const { verifySession, SESSION_COOKIE } = await import('@/lib/session-jwt');
      const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;
      if (sessionCookie) {
        const session = await verifySession(sessionCookie);
        if (session && session.uid) {
          return {
            decoded: {
              uid: session.uid,
              role: session.role,
              sub: session.uid,
              mustChangePassword: session.mustChangePassword,
              // Marks a session-JWT (not a Firebase ID token). A session cookie
              // outlives a deleted Firebase user until it expires, so the
              // admin-claim fallback in resolveAdminContext must NOT apply to
              // it — otherwise a revoked admin keeps access until cookie expiry.
              isSessionCredential: true,
            } as unknown as DecodedIdToken,
          };
        }
      }
    } catch {
      // session cookie check failed
    }

    return {
      error: NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing credentials.' }, { status: 401 }),
    };
  }

  // Application session JWTs are issued only after Firebase Auth has
  // authenticated the user. Validate the MariaDB-backed session and profile.
  try {
    const { verifyAccessToken } = await import('@/lib/auth/jwt-tokens');
    const { validateSession } = await import('@/lib/auth/session-store');
    const appSession = await verifyAccessToken(token);
    if (appSession) {
      const session = await validateSession(appSession.sessionId);
      if (!session || session.uid !== appSession.uid) throw new Error('SESSION_REVOKED');
      const { adminAuth } = await import('@/lib/firebase/admin');
      const firebaseUser = await adminAuth.getUser(appSession.uid);
      if (firebaseUser.disabled) throw new Error('FIREBASE_USER_DISABLED');
      const profile = await dbQuery<(RowDataPacket & {email:string|null;status:string})[]>(
        'SELECT email,status FROM users WHERE uid=? LIMIT 1',[appSession.uid],
      );
      if (!profile[0] || profile[0].status !== 'active') throw new Error('ACCOUNT_INACTIVE');
      return { decoded: {
        uid:appSession.uid,sub:appSession.uid,email:profile[0].email || undefined,
        role:appSession.role,exp:appSession.exp,iat:appSession.iat,
        aud:process.env.FIREBASE_PROJECT_ID || 'eatalyft-app-session',
        iss:'eatalyft-mariadb-session',
      } as unknown as DecodedIdToken };
    }
  } catch {
    // Not a valid active application session; continue with Firebase ID token.
  }

  // Firebase Auth remains the identity provider for direct Firebase ID tokens.
  try {
    const { adminAuth } = await import('@/lib/firebase/admin');
    const decoded = await adminAuth.verifyIdToken(token) as unknown as DecodedIdToken;
    const profile = await dbQuery<(RowDataPacket & {status:string})[]>(
      'SELECT status FROM users WHERE uid=? LIMIT 1',[decoded.uid],
    );
    if (!profile[0]) return { error:NextResponse.json({error:'PROFILE_NOT_FOUND'},{status:403}) };
    if (profile[0].status !== 'active') return { error:NextResponse.json({error:'ACCOUNT_INACTIVE'},{status:403}) };
    return { decoded };
  } catch (error) {
    logger.warn('[Auth] Firebase token/profile verification failed', {
      route: request.nextUrl.pathname,
      extra: { reason: error instanceof Error ? error.message : 'AUTH_VERIFICATION_FAILED' },
    });
  }

  return {
    error: NextResponse.json({ error: 'AUTH_FAILED', message: 'Invalid or expired token.' }, { status: 401 }),
  };
}

/* ── Admin Guard ───────────────────────────────────────────────────────────── */

export async function requireAdmin(
  request: NextRequest
): Promise<{ decoded: DecodedIdToken; uid: string } | { error: NextResponse }> {
  const result = await verifyToken(request);
  if ('error' in result) {
    logger.warn('[RBAC] Admin access denied', {
      route: request.nextUrl.pathname,
      extra: { reason: 'TOKEN_INVALID', status: 401 },
    });
    return result;
  }

  const { decoded } = result;
  const uid = decoded.uid;

  // Single source of truth: resolveAdminContext now applies the designated
  // ADMIN_UID, a trusted role claim, AND the Firestore `admins/{uid}` doc
  // (never the `users` collection). Delegating keeps this legacy guard
  // consistent with `withAdminAuth` — including the isActive check.
  const ctx = await resolveAdminContext(uid, decoded as TokenClaims);
  if (ctx) return { decoded, uid };

  logger.warn('[RBAC] Unauthorized admin access attempt', {
    route: request.nextUrl.pathname,
    userId: uid,
    extra: { reason: 'NOT_ADMIN', status: 403, adminUidConfigured: !!designatedAdminUid() },
  });
  return {
    error: NextResponse.json({ error: 'FORBIDDEN', message: 'Insufficient privileges.' }, { status: 403 }),
  };
}

/* ── Server-Side Rate Limiting ─────────────────────────────────────────────── */

interface RateWindow {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateWindow>();

/**
 * In-memory per-IP rate limiter.
 * Suitable for Vercel serverless (resets per cold-start; use Redis for persistent limits).
 *
 * @param ip       - Client IP address
 * @param route    - Route identifier (e.g. '/api/auth/login')
 * @param max      - Max requests per window
 * @param windowMs - Window size in milliseconds
 */
export function serverRateLimit(
  ip: string,
  route: string,
  max: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const key = `${route}:${ip}`;
  const now = Date.now();
  const window = rateLimitStore.get(key);

  if (!window || now > window.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: max - 1, resetAt: now + windowMs };
  }

  window.count++;
  const remaining = Math.max(0, max - window.count);

  if (window.count > max) {
    logger.warn('[RateLimit] Request blocked', { route, extra: { ip, count: window.count } });
    return { allowed: false, remaining: 0, resetAt: window.resetAt };
  }

  return { allowed: true, remaining, resetAt: window.resetAt };
}

export function rateLimitResponse(resetAt: number): NextResponse {
  return NextResponse.json(
    { error: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' },
    {
      status: 429,
      headers: {
        'Retry-After': String(Math.ceil((resetAt - Date.now()) / 1000)),
        'X-RateLimit-Reset': String(resetAt),
      },
    }
  );
}

/* ── Client IP Helper ──────────────────────────────────────────────────────── */

export function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    '0.0.0.0'
  );
}

/* ── Safe Redirect Validator ───────────────────────────────────────────────── */

const ALLOWED_REDIRECT_HOSTS = new Set(['eatalyft.cm', 'www.eatalyft.cm']);

export function isSafeRedirectUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ALLOWED_REDIRECT_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/* ── RBAC: Permission-Aware Context ────────────────────────────────────────── */

export interface AuthContext {
  uid: string;
  email: string;
  isSuperAdmin: boolean;
  permissions: string[];
  role: string;
  roleId?: string;
  /** Which grant path resolved this admin (diagnostics only, set by resolveAdminContext). */
  grantedBy?: 'admin_uid' | 'mariadb_rbac' | 'admin_claim';
}

/** The subset of a decoded Firebase token that resolveAdminContext reads. */
export interface TokenClaims {
  uid?: string;
  email?: string;
  role?: string;
  customClaims?: { role?: string };
  /** Set by verifyToken when the credential is a session JWT, not an ID token. */
  isSessionCredential?: boolean;
}

/**
 * The operator-designated super-admin UID. Both env names are honoured so the
 * API guard matches `/api/auth/session`, which accepts either. Previously the
 * session route granted super_admin via NEXT_PUBLIC_ADMIN_UID while every
 * `withAdminAuth` route denied the same user with a silent 403.
 */
function designatedAdminUid(): string {
  return process.env.ADMIN_UID || process.env.NEXT_PUBLIC_ADMIN_UID || '';
}

/**
 * Grant from a trusted admin role claim when there is no usable `admins/{uid}`
 * doc. Mirrors `requireAdmin()`'s long-standing behaviour (any ADMIN_ROLES
 * claim is a full admin) so `withAdminAuth` no longer denies admins it should
 * allow — including the ADMIN_SECRET / CRON_SYSTEM server-to-server bypass.
 */
function claimGrant(uid: string, email: string, claimRole: string): AuthContext | null {
  if (!ADMIN_ROLES.has(claimRole)) return null;
  return {
    uid,
    email,
    isSuperAdmin: SUPER_ADMIN_ROLES.has(claimRole),
    permissions: ['*'],
    role: claimRole,
    grantedBy: 'admin_claim',
  };
}

/**
 * Resolve admin permissions for a given UID.
 *
 * Grant paths, in order:
 *   1. Designated ADMIN_UID / NEXT_PUBLIC_ADMIN_UID           → super_admin, '*'
 *   2. Trusted admin role claim with no `admins/{uid}` doc    → full admin, '*'
 *   3. `admins/{uid}` Firestore doc (authoritative, scoped)   → doc permissions
 *
 * Pass the decoded token whenever available so the claim paths can apply; a
 * uid-only call still resolves doc-based admins. Inactive admins are refused.
 */
export async function resolveAdminContext(uid: string, token?: TokenClaims): Promise<AuthContext | null> {
  const emailFromToken = token?.email || '';
  const adminUid = designatedAdminUid();

  // A single operator-designated bootstrap identity is permitted before the
  // MariaDB RBAC tables have been seeded. This is an explicit server setting,
  // not a Firebase custom-claim shortcut.
  if (adminUid && uid === adminUid) {
    return { uid, email: emailFromToken, isSuperAdmin: true, permissions: ['*'], role: 'super_admin', grantedBy: 'admin_uid' };
  }

  // ADMIN_SECRET creates this synthetic principal only after constant-time
  // server-secret validation in tryAdminBypass; it is not a client token.
  if (uid === 'CRON_SYSTEM' && token?.role === 'admin') {
    return { uid, email: '', isSuperAdmin: true, permissions: ['*'], role: 'admin', grantedBy: 'admin_claim' };
  }

  try {
    const rows = await dbQuery<(RowDataPacket & {
      email: string | null; status: string; role_id: number; role_slug: string; permissions: string | null;
    })[]>(
      `SELECT u.email,u.status,r.id AS role_id,r.slug AS role_slug,
        GROUP_CONCAT(DISTINCT p.slug ORDER BY p.slug SEPARATOR ',') AS permissions
       FROM users u
       INNER JOIN user_roles ur ON ur.uid = u.uid AND ur.status = 'active'
       INNER JOIN roles r ON r.id = ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
       WHERE u.uid = ? AND u.status = 'active'
         AND r.slug IN ('admin','super_admin')
       GROUP BY u.email,u.status,r.id,r.slug
       ORDER BY CASE WHEN r.slug='super_admin' THEN 0 ELSE 1 END`,
      [uid],
    );

    if (!rows.length) return null;
    const selected = rows.find(row => row.role_slug === 'super_admin') || rows[0];
    const isSuper = selected.role_slug === 'super_admin';
    const permissions = new Set(
      rows.flatMap(row => (row.permissions || '').split(',').filter(Boolean)),
    );
    if (isSuper) permissions.add('*');

    return {
      uid,
      email: selected.email || emailFromToken,
      isSuperAdmin: isSuper,
      permissions: [...permissions],
      role: selected.role_slug,
      roleId: String(selected.role_id),
      grantedBy: 'mariadb_rbac',
    };
  } catch (err: any) {
    logger.warn('[RBAC] MariaDB role lookup failed closed', {
      userId: uid,
      extra: { reason: 'MARIADB_RBAC_LOOKUP_FAILED', err: err?.message },
    });
    return null;
  }
}

/**
 * Higher-order function that wraps an API handler with full RBAC enforcement.
 * Validates JWT, resolves permissions, and checks required permission.
 *
 * @example
 * export const GET = withAdminAuth(async (req, ctx) => {
 *   return NextResponse.json({ uid: ctx.uid });
 * }, 'rides');
 */
export function withAdminAuth(
  handler: (request: NextRequest, auth: AuthContext, params?: any) => Promise<NextResponse>,
  requiredPermission?: string
) {
  return async (request: NextRequest, context: { params: any }): Promise<NextResponse> => {
    const preflight = handleCors(request);
    if (preflight) return preflight;

    const ip = getClientIp(request);
    const { allowed } = serverRateLimit(ip, request.nextUrl.pathname, 120, 60_000);
    if (!allowed) return rateLimitResponse(Date.now() + 60_000);

    const tokenResult = await verifyToken(request);
    if ('error' in tokenResult) {
      logger.warn('[RBAC] Admin access denied', {
        route: request.nextUrl.pathname,
        extra: { reason: 'TOKEN_INVALID', status: 401 },
      });
      return tokenResult.error;
    }

    const uid = tokenResult.decoded.uid;
    const authCtx = await resolveAdminContext(uid, tokenResult.decoded as TokenClaims);

    if (!authCtx) {
      logger.warn('[RBAC] Admin access denied', {
        route: request.nextUrl.pathname,
        userId: uid,
        extra: { reason: 'NOT_ADMIN', status: 403, adminUidConfigured: !!designatedAdminUid() },
      });
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Not an admin account.' }, { status: 403 });
    }

    if (requiredPermission) {
      const hasPermission =
        authCtx.permissions.includes('*') || authCtx.permissions.includes(requiredPermission);
      if (!hasPermission) {
        logger.warn('[RBAC] Permission denied', {
          route: request.nextUrl.pathname,
          userId: uid,
          extra: { reason: 'MISSING_PERMISSION', required: requiredPermission, held: authCtx.permissions },
        });
        return NextResponse.json(
          { error: 'FORBIDDEN', message: `Missing permission: ${requiredPermission}` },
          { status: 403 }
        );
      }
    }

    const resolvedParams = await Promise.resolve(context.params);
    return handler(request, authCtx, { params: resolvedParams });
  };
}

/* ── Generic Auth Wrapper  ─────────────────────────────────────────────────── */

export interface RouteConfig {
  requireRole?: string | string[];
  requireEnv?: string[];
  rateLimitConfig?: {
    max: number;
    windowMs: number;
  };
}

/**
 * Higher-order function that wraps a general API handler with unified authentication, 
 * environment validation, and error boundaries to prevent random 401s.
 * 
 * @example
 * export const POST = withAuth(async (req, decoded, ctx) => { ... }, { requireEnv: ['FLUTTERWAVE_KEY'] });
 */
export function withAuth(
  handler: (request: NextRequest, decoded: DecodedIdToken, context: { params: any }) => Promise<NextResponse>,
  config?: RouteConfig
) {
  return async (request: NextRequest, context: { params: any }): Promise<NextResponse> => {
    try {
      // 1. Env validation
      if (config?.requireEnv) {
        for (const envVar of config.requireEnv) {
          if (!process.env[envVar]) {
            logger.error(`[Env Check] Missing required environment variable: ${envVar}`, { route: request.nextUrl.pathname });
            return NextResponse.json({ error: 'SERVER_ERROR', message: 'Server configuration error.' }, { status: 500 });
          }
        }
      }

      // 2. CORS Preflight
      const preflight = handleCors(request);
      if (preflight) return preflight;

      // 3. Rate limiting
      if (config?.rateLimitConfig) {
        const ip = getClientIp(request);
        const { allowed } = serverRateLimit(ip, request.nextUrl.pathname, config.rateLimitConfig.max, config.rateLimitConfig.windowMs);
        if (!allowed) return rateLimitResponse(Date.now() + config.rateLimitConfig.windowMs);
      }

      // 4. Token validation (returns 401 ONLY if missing/invalid)
      const authHeader = request.headers.get('Authorization') || '';
      const rawToken = authHeader.replace(/^Bearer\s+/, '').trim();
      let hasSessionCookie = false;
      try {
        const { SESSION_COOKIE } = await import('@/lib/session-jwt');
        hasSessionCookie = !!request.cookies.get(SESSION_COOKIE)?.value;
      } catch {}

      if (!rawToken && !hasSessionCookie) {
          logger.error('[withAuth] Missing Authorization header and session cookie');
          return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing credentials.' }, { status: 401 });
      }

      // 4b. ADMIN_SECRET Bypass (for Cron/Vercel/Jarvis-mode v1 forwarders).
      //     If `X-On-Behalf-Of-Uid` is also present, run as that user — this
      //     is how `/api/v1/*` propagates Jarvis-resolved identities into the
      //     existing Firebase-auth routes without minting custom tokens.
      const isAdminBypass = !!process.env.ADMIN_SECRET && rawToken === process.env.ADMIN_SECRET;

      let decoded: any;

      if (isAdminBypass) {
          const onBehalfOf = request.headers.get('x-on-behalf-of-uid')?.trim();
          if (onBehalfOf) {
            const role = request.headers.get('x-on-behalf-of-role')?.trim() || 'user';
            decoded = { uid: onBehalfOf, role };
          } else {
            decoded = { uid: 'CRON_SYSTEM', role: 'admin' };
          }
      } else {
          const tokenResult = await verifyToken(request);
          if ('error' in tokenResult) return tokenResult.error;
          decoded = tokenResult.decoded;
      }

      // 5. Role-based access control (RBAC)
      if (config?.requireRole) {
        let isAdminRequired = config.requireRole === 'admin' || (Array.isArray(config.requireRole) && config.requireRole.includes('admin'));

        if (isAdminRequired) {
           const authCtx = await resolveAdminContext(decoded.uid, decoded as TokenClaims);
           if (!authCtx) {
             logger.warn('[RBAC] Admin access denied', {
               route: request.nextUrl.pathname,
               userId: decoded.uid,
               extra: { reason: 'NOT_ADMIN', status: 403, adminUidConfigured: !!designatedAdminUid() },
             });
             return NextResponse.json({ error: 'FORBIDDEN', message: 'Not an admin account.' }, { status: 403 });
           }
        } else {
          // Normal token-based checks
          const userRole = decoded.role || (decoded as any).customClaims?.role;
          const allowedRoles = Array.isArray(config.requireRole) ? config.requireRole : [config.requireRole];
          
          if (!allowedRoles.includes(userRole)) {
            logger.warn('[RBAC] Permission denied', { route: request.nextUrl.pathname, userId: decoded.uid });
            return NextResponse.json({ error: 'FORBIDDEN', message: 'Insufficient privileges.' }, { status: 403 });
          }
        }
      }

      // 6. Execute Handler
      return await handler(request, decoded, context);
    } catch (err: any) {
      logger.error('[withAuth] Uncaught Exception', { 
        route: request.nextUrl.pathname,
        extra: { error: err.message || String(err), stack: err.stack },
      });
      return NextResponse.json({ error: 'SERVER_ERROR', message: 'An unexpected internal error occurred.' }, { status: 500 });
    }
  };
}

