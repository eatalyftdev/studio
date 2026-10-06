import { lookup } from 'node:dns/promises';

/**
 * Supabase target guard.
 *
 * Production was serving a client bundle whose `NEXT_PUBLIC_SUPABASE_URL`
 * pointed at `oiiysdiwbgmolqutghsy.supabase.co`, a host that does not resolve
 * (NXDOMAIN). Everything backed by it — app_settings, realtime, /admins,
 * /system — failed, and nothing said why: the URL and the anon key are
 * independent configuration, so a valid-looking key could sit next to a dead
 * host indefinitely.
 *
 * This module decodes the `ref` claim out of the anon key and compares it to
 * the host the app is actually configured to call. A mismatch means the key
 * and the URL belong to two different Supabase projects, which fails at
 * runtime as a 403/503 rather than at boot.
 *
 * Nothing here ever returns, logs or serialises a key value — only the host,
 * the ref strings, and boolean/string codes.
 */

export type TargetReasonCode =
  | 'ok'
  | 'url-missing'
  | 'key-missing'
  | 'url-host-not-supabase'
  | 'key-not-jwt'
  | 'key-no-ref-claim'
  | 'ref-mismatch'
  | 'host-unresolvable';

export interface SupabaseTargetCheck {
  ok: boolean;
  checkedAt: string;
  /** Hostname from the configured URL — never the full URL, never a key. */
  host: string | null;
  /** Project ref parsed out of the host (`<ref>.supabase.co`). */
  hostRef: string | null;
  /** Project ref from the anon key's JWT `ref` claim. */
  keyRef: string | null;
  /** JWT `role` claim, so an operator can see which key was configured. */
  keyRole: string | null;
  /** null when DNS was not attempted (no host, or check skipped). */
  dnsResolves: boolean | null;
  reasons: TargetReasonCode[];
}

const SUPABASE_HOST_SUFFIX = '.supabase.co';

/** Extract `ref` + `role` from a Supabase legacy JWT anon/service key. */
export function decodeKeyClaim(
  key: string | undefined,
): { ref: string | null; role: string | null; kind: 'jwt' | 'opaque' | 'absent' } {
  const raw = key?.trim();
  if (!raw) return { ref: null, role: null, kind: 'absent' };

  // Supabase legacy keys are 3-segment JWTs. The newer `sb_publishable_...`
  // keys are opaque and carry no decodable ref — reported as 'opaque' rather
  // than treated as a failure, because the caller may legitimately use one.
  const parts = raw.split('.');
  if (parts.length !== 3) return { ref: null, role: null, kind: 'opaque' };

  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const claims = JSON.parse(json) as { ref?: unknown; role?: unknown };
    return {
      ref: typeof claims.ref === 'string' && claims.ref.length > 0 ? claims.ref : null,
      role: typeof claims.role === 'string' && claims.role.length > 0 ? claims.role : null,
      kind: 'jwt',
    };
  } catch {
    // Not base64url/JSON we can read. Distinguish "two dots but not a JWT"
    // from "decodes but has no ref" so the admin status is actionable.
    return { ref: null, role: null, kind: 'opaque' };
  }
}

/** `<ref>.supabase.co` -> `<ref>`. Returns null for any other host shape. */
export function refFromHost(host: string): string | null {
  const h = host.trim().toLowerCase();
  if (!h.endsWith(SUPABASE_HOST_SUFFIX)) return null;
  const ref = h.slice(0, -SUPABASE_HOST_SUFFIX.length);
  // A regional/multi-level host would leave dots behind; only a bare project
  // ref is a valid match for the JWT `ref` claim.
  if (!ref || ref.includes('.')) return null;
  return ref;
}

/** Hostname of the configured Supabase URL, without emitting the URL itself. */
export function hostFromUrl(url: string | undefined): string | null {
  const raw = url?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function resolves(host: string, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const timed = Promise.race([
      lookup(host).then(() => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
    return await timed;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Full target check. Never throws — a guard that can itself crash the boot
 * sequence would be worse than no guard.
 */
export async function checkSupabaseTarget(
  opts: {
    url?: string;
    anonKey?: string;
    dnsTimeoutMs?: number;
    /** Skip DNS (unit tests, or a caller that has already checked). */
    skipDns?: boolean;
    /** Injectable resolver so tests never depend on real network/DNS. */
    resolver?: (host: string) => Promise<boolean>;
  } = {},
): Promise<SupabaseTargetCheck> {
  const { url, anonKey, dnsTimeoutMs = 3000, skipDns = false, resolver } = opts;

  const host = hostFromUrl(url);
  const hostRef = host ? refFromHost(host) : null;
  const { ref: keyRef, role: keyRole, kind } = decodeKeyClaim(anonKey);

  const reasons: TargetReasonCode[] = [];

  if (!host) reasons.push('url-missing');
  if (!anonKey?.trim()) reasons.push('key-missing');

  if (host && !hostRef) reasons.push('url-host-not-supabase');
  if (kind === 'opaque' && !keyRef) reasons.push('key-no-ref-claim');

  // The mismatch is the case that produces a live 403/503: valid key, valid
  // host, two different projects.
  if (hostRef && keyRef && hostRef !== keyRef) reasons.push('ref-mismatch');

  let dnsResolves: boolean | null = null;
  if (host && hostRef && !skipDns) {
    try {
      dnsResolves = resolver ? await resolver(host) : await resolves(host, dnsTimeoutMs);
    } catch {
      dnsResolves = false;
    }
    if (!dnsResolves) reasons.push('host-unresolvable');
  }

  const ok = reasons.length === 0;
  if (ok) reasons.push('ok');

  return {
    ok,
    checkedAt: new Date().toISOString(),
    host,
    hostRef,
    keyRef,
    keyRole,
    dnsResolves,
    reasons,
  };
}

/** Single stable token for logs/Sentry, e.g. `SUPABASE_TARGET:ref-mismatch`. */
export function targetCode(check: SupabaseTargetCheck): string {
  return `SUPABASE_TARGET:${check.reasons.join(',')}`;
}

/** Operator-facing lines. Names and booleans only — never a key or full URL. */
export function targetLines(check: SupabaseTargetCheck): string[] {
  const out = [`SUPABASE_TARGET:${check.ok ? 'ok' : 'FAIL'} host=${check.host ?? 'unset'}`];
  if (check.hostRef || check.keyRef) {
    out.push(`  host ref = ${check.hostRef ?? 'n/a'}  key ref = ${check.keyRef ?? 'n/a'}`);
  }
  if (check.dnsResolves === false) out.push('  DNS: host does not resolve');
  for (const r of check.reasons) {
    if (r !== 'ok') out.push(`  reason: ${r}`);
  }
  return out;
}
