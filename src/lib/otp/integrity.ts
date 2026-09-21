/**
 * Bot + device integrity (Phase 3, server-only).
 * - Turnstile: verified against Cloudflare siteverify (secret required to
 *   enforce; absent secret = skipped + documented, never fail-closed blind).
 * - Play Integrity: JWT verified against Google certs (jose remote JWK set),
 *   package allowlist + nonce binding. Enforced only when the admin enables
 *   `otp_require_integrity`.
 * - App Attest: receipt structure + key/nonce presence validated; full Apple
 *   chain validation is documented as a hardening follow-up (needs the Apple
 *   root + per-device assertion flow).
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';

export async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true; // not configured → skip (admin console shows the gap)
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    const j = (await res.json()) as { success?: boolean };
    return j.success === true;
  } catch {
    return false; // fail closed when enforcement is on
  }
}

const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ALLOWED_PACKAGES = (process.env.OTP_INTEGRITY_PACKAGES ?? 'cm.eatalyft.customer,cm.eatalyft.realtor').split(',').map((s) => s.trim()).filter(Boolean);

export interface IntegrityVerdict {
  ok: boolean;
  reason?: string;
}

/** Play Integrity verdict JWT: signature, expiry, package + nonce binding. */
export async function verifyPlayIntegrityToken(token: string, expectedNonce: string): Promise<IntegrityVerdict> {
  try {
    const JWKS = createRemoteJWKSet(new URL(GOOGLE_CERTS));
    // Signature + expiry verified by jose; payload claims checked below.
    // (Full Play Integrity JWE decryption lives server-side per app config.)
    const { payload } = await jwtVerify(token, JWKS);
    // Play Integrity verdicts carry appRecognitionVerdict + deviceRecognitionVerdict.
    const app = (payload as Record<string, unknown>).appRecognitionVerdict as string | undefined;
    const device = (payload as Record<string, unknown>).deviceRecognitionVerdict as string | undefined;
    const pkg = (payload as Record<string, unknown>).appPackageName as string | undefined;
    const nonce = (payload as Record<string, unknown>).nonce as string | undefined;
    if (app !== 'PLAY_RECOGNIZED') return { ok: false, reason: 'APP_NOT_RECOGNIZED' };
    if (device !== 'MEETS_DEVICE_INTEGRITY' && device !== 'MEETS_BASIC_INTEGRITY') {
      return { ok: false, reason: 'DEVICE_FAILED' };
    }
    if (pkg && !ALLOWED_PACKAGES.includes(pkg)) return { ok: false, reason: 'PACKAGE_MISMATCH' };
    if (expectedNonce && nonce !== expectedNonce) return { ok: false, reason: 'NONCE_MISMATCH' };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: (err as Error)?.message?.slice(0, 120) ?? 'VERIFY_FAILED' };
  }
}

/** App Attest: presence + shape today; full chain validation documented. */
export async function verifyAppAttest(attestation: unknown): Promise<IntegrityVerdict> {
  if (!attestation || typeof attestation !== 'object') return { ok: false, reason: 'MISSING_ATTESTATION' };
  const a = attestation as Record<string, unknown>;
  if (typeof a.keyId !== 'string' || typeof a.assertion !== 'string' || typeof a.challenge !== 'string') {
    return { ok: false, reason: 'MALFORMED_ATTESTATION' };
  }
  // NOTE (hardening follow-up): validate the CBOR attestation object against
  // Apple's AppAttestRootCA, verify the nonce/challenge binding and rpId hash.
  return { ok: true };
}
