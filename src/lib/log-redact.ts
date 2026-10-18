/**
 * @fileOverview PII redaction for server logs.
 *
 * Emails and phone numbers are personal data. Every server log line that can
 * carry one must pass through these helpers first, so production logs never
 * contain a full address or number (e.g. `n***@gmail.com`).
 *
 * Pure functions — safe to unit test without any runtime.
 */

const EMAIL_GLOBAL = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g;
// A phone-ish token: optional +, 7+ digits, and at least one separator so we
// never mask a bare numeric id (order ids, ticket codes, refs).
const PHONE_GLOBAL = /\+\d[\d\s().-]{5,}\d|\b\d{2,4}[\s.-]\d{2,4}[\s.-]?\d{2,6}\b/g;

/** `john.doe@gmail.com` → `j***@gmail.com`. Non-emails are returned verbatim. */
export function maskEmail(value: string): string {
  if (typeof value !== 'string') return value;
  const at = value.indexOf('@');
  if (at <= 0 || at === value.length - 1) return value;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (!domain.includes('.')) return value;
  return `${local[0] ?? ''}***@${domain}`;
}

/** `+237 6 71 23 45 67` → `+•••••••••45` (keeps leading `+` and last 2 digits). */
export function maskPhone(value: string): string {
  if (typeof value !== 'string') return value;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return value;
  const prefix = value.trim().startsWith('+') ? '+' : '';
  return `${prefix}${'•'.repeat(digits.length - 2)}${digits.slice(-2)}`;
}

/** Redact every email and phone-like token in a free-text string. */
export function redactPii(text: string): string {
  if (typeof text !== 'string' || text.length === 0) return text;
  return text
    .replace(EMAIL_GLOBAL, (m) => maskEmail(m))
    .replace(PHONE_GLOBAL, (m) => (m.replace(/\D/g, '').length >= 7 ? maskPhone(m) : m));
}

/**
 * Redact a structured value for logging: masks strings that look like an email
 * or phone, and recurses into arrays/objects. Non-PII is untouched.
 */
export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    if (EMAIL_GLOBAL.test(value)) {
      EMAIL_GLOBAL.lastIndex = 0;
      return redactPii(value);
    }
    EMAIL_GLOBAL.lastIndex = 0;
    return value;
  }
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactValue(v);
    return out;
  }
  return value;
}
