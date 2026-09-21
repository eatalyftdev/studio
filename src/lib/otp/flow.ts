/**
 * OTP signup state machine (Phase 1, server-only).
 *
 * PHONE_PENDING →(valid code)→ PHONE_VERIFIED →(profile)→ PROFILE_COMPLETE
 * →(activate)→ ACTIVE. Steps advance via single-use HMAC tokens bound to
 * (phone, state, expiry); the nonce hash rotates in signup_sessions, so
 * skipped or replayed tokens fail closed. Unverified attempts create NO
 * account. KYC stays separate (post-signup tier gating, untouched).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { loadOtpKnobs } from './config';
import { hashCode, hashPhone, hashToken, issueSignupToken, maskPhone, parseSignupToken, randomCode, safeEqualHex, type SignupState } from './crypto';
import {
  activeBlock,
  bumpAttempts,
  countDeviceSends,
  countRecentSends,
  deleteSignupSession,
  expireOlderPending,
  getSignupSession,
  insertRequest,
  isReserved,
  latestPendingRequest,
  markExpired,
  markVerified,
  putSignupSession,
  recordStrike,
  reservePhone,
} from './store';
import { recordIpFailure, recordIpSuccess } from './abuse';
import { passwordSchema } from '@/lib/auth/password';

export class OtpFlowError extends Error {
  code: string;
  status: number;
  retryAfterSec?: number;
  constructor(code: string, message: string, status = 400, retryAfterSec?: number) {
    super(message);
    this.name = 'OtpFlowError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

/** Channel sender, injected (Meta adapter lands in Phase 2, fakes in tests). */
export interface OtpSender {
  send: (args: { to: string; code: string; lang: 'en' | 'fr'; purpose: string; country: string }) => Promise<{ providerMessageId: string | null; error?: string }>;
}

export interface RequestInput {
  phoneDigits: string;
  country: string;
  callingCode: string;
  ip: string | null;
  deviceId: string | null;
  lang: 'en' | 'fr';
  turnstileToken?: string;
  attestation?: { platform: 'android' | 'ios'; token: string; nonce: string };
}

async function phoneRegistered(phoneDigits: string, e164: string): Promise<boolean> {
  const reserved = await isReserved(phoneDigits);
  if (reserved.reserved) return true;
  try {
    const db = getAdminFirestore();
    if (!db) return false;
    // Phone formats vary across eras — check E.164, digits, and national tail.
    const variants = [e164, `+${phoneDigits}`, phoneDigits, phoneDigits.slice(-9)];
    for (const v of new Set(variants)) {
      const snap = await db.collection('users').where('phone', '==', v).limit(1).get().catch(() => null);
      if (snap && !snap.empty) return true;
      const snap2 = await db.collection('users').where('phoneNumber', '==', v).limit(1).get().catch(() => null);
      if (snap2 && !snap2.empty) return true;
    }
  } catch {
    // fail closed toward "not registered" (verify step re-checks anyway)
  }
  return false;
}

export async function requestCode(sender: OtpSender, input: RequestInput): Promise<{ masked: string; retryAfterSec: number; loginHint: boolean }> {
  const knobs = await loadOtpKnobs();
  const { phoneDigits, country, ip, deviceId, lang } = input;

  // Bot gate (PWA): enforced only when the secret is configured.
  if (process.env.TURNSTILE_SECRET_KEY?.trim()) {
    const { verifyTurnstile } = await import('./integrity');
    if (!(await verifyTurnstile(input.turnstileToken ?? '', ip))) {
      throw new OtpFlowError('CAPTCHA_FAILED', 'Spam check failed. Try again.', 403);
    }
  }
  // Device integrity (mobile): enforced only when the admin enables it.
  if (knobs.requireIntegrity) {
    const a = input.attestation;
    if (!a) throw new OtpFlowError('ATTESTATION_REQUIRED', 'Device check required.', 403);
    const { verifyPlayIntegrityToken, verifyAppAttest } = await import('./integrity');
    const verdict = a.platform === 'android'
      ? await verifyPlayIntegrityToken(a.token, a.nonce)
      : await verifyAppAttest({ keyId: 'x', assertion: a.token, challenge: a.nonce });
    if (!verdict.ok) throw new OtpFlowError('ATTESTATION_FAILED', 'Device check failed.', 403);
  }

  if (!knobs.allowedCountries.includes(country)) {
    throw new OtpFlowError('COUNTRY_BLOCKED', 'Signups from this country are paused.', 403);
  }
  const pHash = hashPhone(phoneDigits);
  for (const [type, value] of [['phone', pHash], ['ip', ip ?? ''], ['device', deviceId ?? ''], ['country', country]] as const) {
    if (!value) continue;
    const blocked = await activeBlock(type, value);
    if (blocked) {
      const retry = Math.max(0, Math.ceil((new Date(blocked.blocked_until).getTime() - Date.now()) / 1000));
      throw new OtpFlowError('BLOCKED', 'Too many attempts. Try again later.', 429, retry);
    }
  }
  if (knobs.disposablePrefixes.some((p) => phoneDigits.startsWith(p))) {
    throw new OtpFlowError('NUMBER_BLOCKED', 'This number type is not supported.', 403);
  }

  // Generic response path: registered numbers get a LOGIN code (same UX, no enumeration).
  const registered = await phoneRegistered(phoneDigits, `+${phoneDigits}`);
  const purpose = registered ? 'login' : 'signup';

  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const whitelisted = knobs.whitelistPhones.includes(phoneDigits);
  const recent = await countRecentSends(pHash, since);
  if (!whitelisted && recent >= knobs.maxSends10m) {
    const rung = knobs.blockHours[0] ?? 1;
    await recordStrike('phone', pHash, 'otp-flood', rung);
    throw new OtpFlowError('BLOCKED', 'Too many codes sent. Try again later.', 429, rung * 3600);
  }
  if (deviceId) {
    const deviceRecent = await countDeviceSends(deviceId, since);
    if (deviceRecent >= knobs.maxDeviceSends10m) {
      throw new OtpFlowError('BLOCKED', 'Too many codes sent from this device. Try again later.', 429, 600);
    }
  }

  const existing = await latestPendingRequest(pHash);
  if (existing) {
    const ageSec = (Date.now() - new Date(existing.created_at).getTime()) / 1000;
    const left = Math.ceil(knobs.resendCooldownSec - ageSec);
    if (left > 0) throw new OtpFlowError('COOLDOWN', 'Wait before requesting a new code.', 429, left);
  }

  const code = randomCode(knobs.length);
  const sent = await sender.send({ to: `+${phoneDigits}`, code, lang, purpose, country });
  if (!sent.providerMessageId) {
    throw new OtpFlowError('SEND_FAILED', 'Could not deliver the code. Try another channel.', 502);
  }
  const row = await insertRequest({
    phone_hash: pHash,
    phone_masked: maskPhone(`+${phoneDigits}`, input.callingCode ?? ''),
    country_code: country,
    channel: 'whatsapp',
    code_hash: hashCode(phoneDigits, code),
    purpose,
    expires_at: new Date(Date.now() + knobs.expiryMinutes * 60_000).toISOString(),
    max_attempts: knobs.maxAttempts,
    ip,
    device_id: deviceId,
  });
  await expireOlderPending(pHash, row.id);
  return { masked: row.phone_masked, retryAfterSec: knobs.resendCooldownSec, loginHint: registered };
}

export async function verifyCode(input: { phoneDigits: string; code: string; ip: string | null }): Promise<{ token: string; loginHint: boolean }> {
  const knobs = await loadOtpKnobs();
  const blocked = await activeBlock('phone', hashPhone(input.phoneDigits));
  if (blocked) {
    const retry = Math.max(0, Math.ceil((new Date(blocked.blocked_until).getTime() - Date.now()) / 1000));
    throw new OtpFlowError('BLOCKED', 'Too many attempts. Try again later.', 429, retry);
  }
  const row = await latestPendingRequest(hashPhone(input.phoneDigits));
  if (!row) throw new OtpFlowError('NO_CODE', 'Request a code first.', 404);
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await markExpired(row.id);
    throw new OtpFlowError('CODE_EXPIRED', 'Code expired. Request a new one.', 410);
  }
  if (row.attempts >= row.max_attempts) {
    await bumpAttempts(row.id, row.attempts, true);
    throw new OtpFlowError('CODE_DEAD', 'Too many wrong entries. Request a new code.', 410);
  }
  if (!safeEqualHex(hashCode(input.phoneDigits, input.code.trim()), row.code_hash)) {
    const attempts = row.attempts + 1;
    const dead = attempts >= row.max_attempts;
    await bumpAttempts(row.id, attempts, dead);
    // Lockout fix: ordinary typos must NOT feed the shared 5h IP block —
    // 3 mistyped codes used to lock the whole IP (carrier NAT: many users).
    // Only an EXHAUSTED code (CODE_DEAD, i.e. maxAttempts consecutive misses)
    // counts toward IP abuse. Per-code attempt caps + the per-phone send-flood
    // ladder still stop guessing attacks.
    if (dead && input.ip) {
      await recordIpFailure(input.ip).catch(() => {});
    }
    throw new OtpFlowError(dead ? 'CODE_DEAD' : 'WRONG_CODE', dead ? 'Too many wrong entries.' : `Wrong code. ${row.max_attempts - attempts} left.`, dead ? 410 : 401);
  }

  await markVerified(row.id);
  // Success resets the IP failure counter (recordIpSuccess was previously
  // defined but never called, so the counter could only decay by TTL).
  if (input.ip) {
    await recordIpSuccess(input.ip).catch(() => {});
  }
  // A number is "registered" only now; reserve it and advance the session.
  await reservePhone(input.phoneDigits, 'registered');
  const nonce = randomUUID();
  const { token, hash } = issueSignupToken(input.phoneDigits, 'PHONE_VERIFIED', nonce);
  await putSignupSession({
    phone: input.phoneDigits,
    token_hash: hash,
    state: 'PHONE_VERIFIED',
    expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
  });
  // Best-effort legacy receipt (realtor flow reader).
  try {
    const db = getAdminFirestore();
    await db?.collection('verified_phones').doc(hashPhone(input.phoneDigits)).set({ phone: input.phoneDigits, verifiedAt: new Date() });
  } catch {
    // ignore
  }
  return { token, loginHint: row.purpose === 'login' };
}

function ipBlocksEnabled(): boolean {
  return true; // shared store honours its own knobs; see otp/abuse.ts (Phase 3)
}

const ProfileSchema = z.object({
  token: z.string().min(10),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email().max(120).optional(),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  country: z.string().length(2),
  city: z.string().trim().min(2).max(80),
  // Same strength policy as v2 signup (was: min 6, no classes — weak secrets accepted).
  secret: passwordSchema.optional(),
  terms: z.literal(true, { errorMap: () => ({ message: 'Terms required.' }) }),
  referralCode: z.string().trim().max(32).optional(),
});

export type ProfileInput = {
  token: string;
  fullName: string;
  email?: string;
  dob?: string;
  country: string;
  city: string;
  secret?: string;
  terms: true;
  referralCode?: string;
};

async function requireSessionState(token: string, expected: 'PHONE_VERIFIED' | 'PROFILE_COMPLETE'): Promise<{ phone: string }> {
  const parsed = parseSignupToken(token);
  if (!parsed) throw new OtpFlowError('BAD_TOKEN', 'Invalid or expired signup token.', 401);
  if (parsed.state !== expected) throw new OtpFlowError('WRONG_STEP', 'Resume at the correct step.', 409);
  if (parsed.exp * 1000 <= Date.now()) throw new OtpFlowError('TOKEN_EXPIRED', 'Session expired. Re-verify your number.', 401);
  const session = await getSignupSession(parsed.phone);
  if (!session || session.state !== expected || session.token_hash !== hashToken(token)) {
    throw new OtpFlowError('STALE_TOKEN', 'This step was already completed or superseded.', 409);
  }
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    throw new OtpFlowError('TOKEN_EXPIRED', 'Session expired. Re-verify your number.', 401);
  }
  return { phone: parsed.phone };
}

export async function submitProfile(input: ProfileInput): Promise<{ token: string }> {
  const parsed = ProfileSchema.safeParse(input);
  if (!parsed.success) throw new OtpFlowError('INVALID_PROFILE', parsed.error.issues[0]?.message ?? 'Invalid profile.', 400);
  const { phone } = await requireSessionState(parsed.data.token, 'PHONE_VERIFIED');
  const b = parsed.data;
  if (b.dob) {
    const age = (Date.now() - new Date(`${b.dob}T00:00:00Z`).getTime()) / 31_556_952_000;
    if (!(age >= 13)) throw new OtpFlowError('UNDERAGE', 'You must be 13 or older.', 422);
  }
  const nonce = randomUUID();
  const { token, hash } = issueSignupToken(phone, 'PROFILE_COMPLETE', nonce);
  await supabaseAdmin.from('signup_sessions').update({
    token_hash: hash, state: 'PROFILE_COMPLETE', profile: { ...b, token: undefined },
    expires_at: new Date(Date.now() + 30 * 60_000).toISOString(), updated_at: new Date().toISOString(),
  }).eq('phone', phone);
  return { token };
}

export interface ActivateResult {
  uid: string;
  sessionCookie?: string;
  customToken?: string;
}

/** Finalize: create Firebase user + Firestore profile + session artifacts. */
export async function activate(input: { token: string; platform: 'web' | 'mobile'; deviceId?: string | null }): Promise<ActivateResult> {
  const { phone } = await requireSessionState(input.token, 'PROFILE_COMPLETE');
  const { data: session } = await supabaseAdmin.from('signup_sessions').select('profile').eq('phone', phone).maybeSingle();
  const profile = ((session as { profile?: Record<string, unknown> } | null)?.profile ?? {}) as Record<string, unknown>;

  // Idempotent: a verified phone maps to exactly one account.
  const db = getAdminFirestore();
  if (!db) throw new OtpFlowError('DB_OFFLINE', 'Server not configured.', 503);
  const existing = await db.collection('users').where('phone', '==', `+${phone}`).limit(1).get().catch(() => null);
  if (existing && !existing.empty) {
    await deleteSignupSession(phone);
    throw new OtpFlowError('ALREADY_REGISTERED', 'This number is registered. Please log in.', 409);
  }

  const displayName = String(profile.fullName ?? 'EataLyft User');
  const email = typeof profile.email === 'string' ? profile.email : undefined;
  const fbUser = await adminAuth.createUser({
    phoneNumber: `+${phone}`,
    displayName,
    ...(email ? { email } : {}),
  }).catch((err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    if (code.includes('phone-number-already-exists') || code.includes('email-already-exists')) {
      throw new OtpFlowError('ALREADY_REGISTERED', 'This number is registered. Please log in.', 409);
    }
    throw new OtpFlowError('ACCOUNT_FAILED', 'Could not create the account.', 500);
  });
  const uid = fbUser.uid;
  await adminAuth.setCustomUserClaims(uid, { role: 'customer' }).catch(() => {});

  const names = displayName.trim().split(/\s+/);
  // Optional password/PIN: bcrypt-hashed so email+password login works later
  // (same cost factor as v2 login). OTP/session auth never needs it.
  const secret = typeof profile.secret === 'string' ? profile.secret : undefined;
  const passwordHash = secret ? await bcrypt.hash(secret, 12) : null;
  await db.collection('users').doc(uid).set({
    firstName: names[0] ?? '',
    lastName: names.slice(1).join(' ') ?? '',
    displayName,
    email: email ?? null,
    phone: `+${phone}`,
    phoneDigits: phone,
    dob: profile.dob ?? null,
    country: profile.country ?? null,
    city: profile.city ?? null,
    role: 'customer',
    status: 'active',
    kycStatus: 'unverified',
    kycTier: 0,
    referralCode: `EAT-${uid.slice(0, 6).toUpperCase()}`,
    referredBy: profile.referralCode ?? null,
    termsAcceptedAt: new Date(),
    hasSecret: passwordHash !== null,
    ...(passwordHash ? { passwordHash } : {}),
    createdAt: new Date(),
    updatedAt: new Date(),
  }, { merge: true });

  await deleteSignupSession(phone);

  if (input.platform === 'mobile') {
    const customToken = await adminAuth.createCustomToken(uid).catch(() => null);
    if (!customToken) throw new OtpFlowError('ACCOUNT_FAILED', 'Account created — sign in to continue.', 500);
    return { uid, customToken };
  }
  const { signSession } = await import('@/lib/session-jwt');
  const sessionCookie = await signSession({ uid, role: 'customer', email: email ?? null });
  return { uid, sessionCookie };
}
