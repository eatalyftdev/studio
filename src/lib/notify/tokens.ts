/**
 * @fileOverview Push senders — pure helpers (chunking, error taxonomy). Tested.
 */
import { createHash } from 'node:crypto';

/** Firestore doc id for a raw token (sha256 — stable, non-reversible). */
export function tokenDocId(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Split into chunks of `size` (Expo tickets API caps at 100). */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export type TokenVerdict =
  | { action: 'ok' }
  | { action: 'revoke'; reason: string }   // token dead — delete row
  | { action: 'retry'; reason: string };   // transient — backoff + retry

/** Expo Push Service receipt/ticket error taxonomy. */
export function classifyExpoError(status: string, message: string): TokenVerdict {
  const m = `${status} ${message}`.toLowerCase();
  if (m.includes('devicenotregistered') || m.includes('invalidcredentials') || m.includes('invalid push token')) {
    return { action: 'revoke', reason: 'DeviceNotRegistered' };
  }
  if (m.includes('toomanyrequests') || m.includes('rate')) {
    return { action: 'retry', reason: 'rate-limited' };
  }
  if (status === 'error') return { action: 'retry', reason: message.slice(0, 120) };
  return { action: 'ok' };
}

/** Web Push HTTP status taxonomy (RFC 8030: 404/410 = gone). */
export function classifyWebpushStatus(status: number): TokenVerdict {
  if (status === 404 || status === 410) return { action: 'revoke', reason: `HTTP ${status}` };
  if (status === 429 || status >= 500) return { action: 'retry', reason: `HTTP ${status}` };
  if (status >= 200 && status < 300) return { action: 'ok' };
  return { action: 'retry', reason: `HTTP ${status}` };
}

/** FCM send-error taxonomy (firebase-admin / FCM v1 codes). */
export function classifyFcmError(code: string): TokenVerdict {
  const c = code.toLowerCase();
  if (c.includes('registration-token-not-registered') || c.includes('invalid-argument') || c.includes('unregistered')) {
    return { action: 'revoke', reason: code };
  }
  if (c.includes('quota') || c.includes('unavailable') || c.includes('internal') || c.includes('timeout')) {
    return { action: 'retry', reason: code };
  }
  return { action: 'retry', reason: code };
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
