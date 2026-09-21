/**
 * @fileOverview Shared password-strength policy (push-ready auth hardening).
 *
 * Used by v2 signup AND the OTP profile `secret` so both paths enforce the
 * same rule. Pure + unit-tested (tests/auth-fixes.test.ts).
 *
 * Rule: ≥8 chars, at least 3 of 4 classes (lower/upper/digit/symbol),
 * and not on the common-password blocklist.
 */
import { z } from 'zod';

/** Common/weak passwords rejected even when they satisfy the class rule. */
const BLOCKLIST = new Set([
  'password', 'password1', 'password12', 'password123', 'password1234',
  'passw0rd', 'p@ssword', 'p@ssw0rd', 'qwerty', 'qwerty123', 'azerty',
  'abc123', 'abc12345', '123456', '12345678', '123456789', '11111111',
  '00000000', 'aaaaaaaa', 'letmein', 'welcome', 'welcome1', 'monkey',
  'dragon', 'football', 'iloveyou', 'admin123', 'eatalyft', 'eatalyft123',
  'cameroun', 'cameroon', 'douala', 'yaounde', 'mtn12345', 'orange123',
]);

export interface PasswordCheck {
  ok: boolean;
  reason?: string;
}

/** Pure strength check — no I/O, safe to call anywhere (client + server). */
export function checkPasswordStrength(password: string): PasswordCheck {
  if (typeof password !== 'string' || password.length < 8) {
    return { ok: false, reason: 'Password must be at least 8 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, reason: 'Password must be at most 128 characters.' };
  }
  if (BLOCKLIST.has(password.toLowerCase())) {
    return { ok: false, reason: 'Password is too common. Choose a less predictable one.' };
  }
  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
  if (classes < 3) {
    return {
      ok: false,
      reason: 'Password must mix at least 3 of: lowercase, UPPERCASE, digits, symbols.',
    };
  }
  return { ok: true };
}

/** Zod schema for route bodies — mirrors checkPasswordStrength. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .superRefine((val, ctx) => {
    const check = checkPasswordStrength(val);
    if (!check.ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.reason });
  });

/** Deterministic claim-doc ID for email reservation (no `/` — Firestore-safe). */
export function emailClaimId(email: string): string {
  return encodeURIComponent(email.toLowerCase().trim());
}

/**
 * Validate a post-login `?redirect=` target. Same-origin path only —
 * must start with `/` and must not start with `//` (protocol-relative).
 * Returns the safe target or null.
 */
export function safeRedirectTarget(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 500) return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  return raw;
}
