import { SignJWT } from 'jose/jwt/sign';
import { jwtVerify } from 'jose/jwt/verify';
import type { JWTPayload } from 'jose';

export const SESSION_COOKIE = '__eatalyft_session';
export const WEB_IDLE_TIMEOUT_SECONDS = 60 * 60;          // 1 hour idle timeout on web
export const MOBILE_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days on mobile
export const SESSION_MAX_AGE_SECONDS = WEB_IDLE_TIMEOUT_SECONDS;
export const SESSION_EXTENDED_MAX_AGE_SECONDS = MOBILE_SESSION_MAX_AGE_SECONDS;

const ISSUER = 'eatalyft.cm';
const AUDIENCE = 'eatalyft-app';

export interface SessionClaims extends JWTPayload {
  uid: string;
  role: string;
  email?: string | null;
  platform?: 'web' | 'mobile';
  mustChangePassword?: boolean;
  jti?: string;
}

let _cachedKey: Uint8Array | null = null;

function getKey(): Uint8Array {
  if (_cachedKey) return _cachedKey;
  const secret = process.env.SESSION_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_JWT_SECRET must be set and at least 32 characters long.');
  }
  _cachedKey = new TextEncoder().encode(secret);
  return _cachedKey;
}

export function isSessionConfigured(): boolean {
  const s = process.env.SESSION_JWT_SECRET;
  return !!s && s.length >= 32;
}

export function createSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch { /* fall through */ }
  return `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export async function signSession(claims: {
  uid: string;
  role: string;
  email?: string | null;
  platform?: 'web' | 'mobile';
  rememberMe?: boolean;
  mustChangePassword?: boolean;
  sessionId?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const platform = claims.platform ?? 'web';
  const maxAge = platform === 'mobile' ? MOBILE_SESSION_MAX_AGE_SECONDS : WEB_IDLE_TIMEOUT_SECONDS;
  const sessionId = claims.sessionId ?? createSessionId();

  return new SignJWT({
    uid: claims.uid,
    role: claims.role,
    email: claims.email ?? null,
    platform,
    jti: sessionId,
    ...(claims.mustChangePassword ? { mustChangePassword: true } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + maxAge)
    .setSubject(claims.uid)
    .setJti(sessionId)
    .sign(getKey());
}

export async function verifySession(token: string | undefined | null): Promise<SessionClaims | null> {
  if (!token) return null;
  if (!isSessionConfigured()) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload.uid !== 'string' || typeof payload.role !== 'string') {
      return null;
    }
    return payload as SessionClaims;
  } catch {
    return null;
  }
}

export function buildCookieAttributes(opts: { clearing?: boolean; rememberMe?: boolean; platform?: 'web' | 'mobile' } = {}) {
  const isProd = process.env.NODE_ENV === 'production';
  const apex = (process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm').toLowerCase();
  let appHost = apex;
  try {
    appHost = new URL(process.env.NEXT_PUBLIC_APP_URL || `https://${apex}`).hostname.toLowerCase();
  } catch {
    appHost = apex;
  }
  const shareAcrossSubdomains = appHost === apex || appHost === `www.${apex}`;
  const ttl = opts.platform === 'mobile' ? MOBILE_SESSION_MAX_AGE_SECONDS : WEB_IDLE_TIMEOUT_SECONDS;

  return {
    name: SESSION_COOKIE,
    value: '',
    options: {
      httpOnly: true as const,
      secure: isProd,
      sameSite: 'lax' as const,
      path: '/' as const,
      maxAge: opts.clearing ? 0 : ttl,
      ...(isProd && shareAcrossSubdomains ? { domain: '.' + apex } : {}),
    },
  };
}