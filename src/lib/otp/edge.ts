/**
 * Edge-safe block check (Phase 3).
 * Middleware runs on the edge (no ioredis): this uses Upstash REST over
 * fetch (Web-compatible). Unset credentials → allow (API routes still
 * enforce via the shared store). Key format mirrors otp/abuse.ts.
 */
export async function isIpBlockedEdge(ip: string): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || !ip) return false;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/get/otp:block:ip:${encodeURIComponent(ip)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(800),
    });
    if (!res.ok) return false;
    const j = (await res.json()) as { result?: string | null };
    const until = Number(j.result);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false; // fail open — API layer enforces authoritatively
  }
}
