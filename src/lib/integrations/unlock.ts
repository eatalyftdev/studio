/**
 * Vault re-auth (Phase 6, server-only).
 *
 * Mutating secrets requires a FRESH password proof: the admin's password is
 * verified against Firebase (Identity Toolkit signInWithPassword, public Web
 * API key — the same endpoint browsers use), then a short-lived HMAC unlock
 * token (uid-bound, 10 min) is issued. Credential writes/test require the
 * `X-Vault-Unlock` header. Passwords are never stored or logged.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { adminAuth } from '@/lib/firebase/admin';

const PURPOSE = 'vault-unlock';
const TTL_MS = 10 * 60_000;

function b64urlEncode(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64url');
}

function signer(): string {
  const s = process.env.ADMIN_SECRET?.trim();
  if (!s) throw new Error('ADMIN_SECRET is not configured.');
  return s;
}

export function issueUnlockToken(uid: string): string {
  const exp = Date.now() + TTL_MS;
  const body = `${b64urlEncode(uid)}.${b64urlEncode(String(exp))}`;
  const sig = createHmac('sha256', signer()).update(`${PURPOSE}.${body}`, 'utf8').digest('base64url');
  return `${body}.${sig}`;
}

export function verifyUnlockToken(uid: string, token: string): boolean {
  try {
    const [eu, ee, sig] = token.split('.');
    if (!eu || !ee || !sig) return false;
    // Canonical base64url round-trip (rejects padding/smuggling variants).
    if (Buffer.from(eu, 'base64url').toString('base64url') !== eu) return false;
    if (Buffer.from(ee, 'base64url').toString('base64url') !== ee) return false;
    const decodedUid = Buffer.from(eu, 'base64url').toString('utf8');
    const exp = Number(Buffer.from(ee, 'base64url').toString('utf8'));
    if (decodedUid !== uid || !Number.isFinite(exp) || Date.now() > exp) return false;
    const body = `${eu}.${ee}`;
    const expected = createHmac('sha256', signer()).update(`${PURPOSE}.${body}`, 'utf8').digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Verify a password against Firebase Auth (never stored, never logged). */
export async function verifyPassword(email: string, password: string): Promise<{ uid: string } | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) throw new Error('FIREBASE_API_KEY is not configured for re-auth.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: false }),
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const j = (await res.json()) as { localId?: string };
    if (!j.localId) return null;
    // Confirm the account still exists / is enabled on our side.
    const user = await adminAuth.getUser(j.localId).catch(() => null);
    if (!user || user.disabled) return null;
    return { uid: user.uid };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
