/**
 * @fileOverview EataLyft — API Route Security Utilities
 *
 * Provides:
 *  - verifyToken(request)       — Firebase ID token verification
 *  - requireAdmin(request)      — Verifies token AND checks admin/superAdmin role
 *  - withAdminAuth(handler, p)  — HOF wrapping handler with full RBAC enforcement
 *  - resolveAdminContext(uid)   — Loads permissions from Firestore (supports roleId)
 *  - serverRateLimit(...)       — In-memory per-IP rate limiting for API routes
 *  - corsHeaders(origin)        — Strict CORS origin validation
 *  - ADMIN_ROLES                — Set of roles with admin privileges
 */

import { NextRequest, NextResponse } from 'next/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { logger } from '@/lib/server-logger';

export const ALLOWED_ORIGINS = new Set([
  'https://eatalyft.cm',
  'https://www.eatalyft.cm',
  'http://localhost:3000',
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
    return {
      error: NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing credentials.' }, { status: 401 }),
    };
  }

  // ── 1. Try Firebase ID token ──────────────────────────────────────────────
  try {
    const { getAuth } = await import('@/ai/firebase');
    const auth = getAuth();
    const decoded = await auth.verifyIdToken(token) as unknown as DecodedIdToken;
    return { decoded };
  } catch {
    // Firebase verify failed — fall through to Supabase
  }

  // ── 2. Try Supabase JWT ───────────────────────────────────────────────────
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (admin) {
      const { data: { user }, error } = await admin.auth.getUser(token);
      if (!error && user) {
        const meta = (user.user_metadata || {}) as Record<string, any>;
        const now  = Math.floor(Date.now() / 1000);
        return {
          decoded: {
            uid:        user.id,
            sub:        user.id,
            email:      user.email ?? '',
            role:       meta.role ?? 'user',
            aud:        'supabase',
            iss:        'supabase',
            auth_time:  now,
            iat:        now,
            exp:        now + 3600,
            firebase:   { identities: {}, sign_in_provider: 'supabase' },
          } as DecodedIdToken,
        };
      }
    }
  } catch {
    // Supabase verify also failed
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
  if ('error' in result) return result;

  const { decoded } = result;
  const role: string | undefined = decoded.role || (decoded as any).customClaims?.role;
  const uid = decoded.uid;

  // Fast-path: token claims already mark this user as admin.
  if (ADMIN_ROLES.has(role ?? '')) {
    return { decoded, uid };
  }

  // Fall back to Firestore-based admin context — admins created via the UI
  // typically don't have custom-claims set on their tokens, so we must look
  // them up in /admins or check role inside /users.
  try {
    const ctx = await resolveAdminContext(uid);
    if (ctx) return { decoded, uid };

    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (db) {
      const userSnap = await db.collection('users').doc(uid).get();
      const userRole = userSnap.exists ? (userSnap.data()?.role as string | undefined) : undefined;
      if (ADMIN_ROLES.has(userRole ?? '')) {
        return { decoded, uid };
      }
    }
  } catch (err: any) {
    logger.warn('[RBAC] Admin Firestore fallback check failed', {
      route: request.nextUrl.pathname,
      userId: uid,
      extra: { err: err?.message },
    });
  }

  logger.warn('[RBAC] Unauthorized admin access attempt', {
    route: request.nextUrl.pathname,
    userId: uid,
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
}

const SUPER_ADMIN_UID = process.env.ADMIN_UID || '';

/**
 * Resolve admin permissions for a given UID from Firestore.
 * Merges direct permissions + role-based permissions.
 */
export async function resolveAdminContext(uid: string): Promise<AuthContext | null> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return null;

    if (uid === SUPER_ADMIN_UID) {
      return { uid, email: '', isSuperAdmin: true, permissions: ['*'], role: 'super_admin' };
    }

    const adminSnap = await db.collection('admins').doc(uid).get();
    if (!adminSnap.exists) return null;

    const data = adminSnap.data()!;
    let permissions: string[] = data.permissions || [];

    if (data.roleId) {
      const roleSnap = await db.collection('roles').doc(data.roleId).get();
      if (roleSnap.exists) {
        const roleData = roleSnap.data()!;
        permissions = [...new Set([...permissions, ...(roleData.permissions || [])])];
      }
    }

    return {
      uid,
      email: data.email || '',
      isSuperAdmin: data.isSuperAdmin === true,
      permissions,
      role: data.role || 'admin',
      roleId: data.roleId,
    };
  } catch {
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
    if ('error' in tokenResult) return tokenResult.error;

    const uid = tokenResult.decoded.uid;
    const authCtx = await resolveAdminContext(uid);

    if (!authCtx) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Not an admin account.' }, { status: 403 });
    }

    if (requiredPermission) {
      const hasPermission =
        authCtx.permissions.includes('*') || authCtx.permissions.includes(requiredPermission);
      if (!hasPermission) {
        logger.warn('[RBAC] Permission denied', {
          route: request.nextUrl.pathname,
          userId: uid,
          extra: { required: requiredPermission, held: authCtx.permissions },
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

      // Debug Visibility
      console.log("[AUTH DEBUG]:", {
        hasHeader: !!authHeader,
        tokenExists: !!rawToken,
        envLoaded: !!process.env.ADMIN_SECRET,
        route: request.nextUrl.pathname
      });

      if (!rawToken) {
          logger.error('[withAuth] Missing Authorization header');
          return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing Authorization header' }, { status: 401 });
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
           const authCtx = await resolveAdminContext(decoded.uid);
           if (!authCtx) {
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

