/**
 * Bus manifests feature flag (RUN C / finish).
 *
 * Gate: `BUS_MANIFESTS_AGENCY_IDS`, an environment allowlist of agency ids.
 * Empty = off for everyone; a comma-separated list enables those agencies;
 * `*` enables every agency. Production uses `*`; a list is only for a
 * deliberate, temporary single-agency test. Changing it needs a redeploy.
 *
 * `BUS_MANIFESTS_ENABLED=true` remains a master override (default OFF) and
 * bypasses the allowlist entirely.
 */
export function manifestsEnabled(): boolean {
  return process.env.BUS_MANIFESTS_ENABLED === 'true';
}

/** Parsed `BUS_MANIFESTS_AGENCY_IDS` (comma/space separated). */
export function manifestsAllowlist(): string[] {
  return String(process.env.BUS_MANIFESTS_AGENCY_IDS ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Master switch OR `*` OR a per-agency allowlist entry. */
export function manifestsAllowedForAgency(agencyId: string | null | undefined): boolean {
  if (manifestsEnabled()) return true;
  const ids = manifestsAllowlist();
  if (ids.includes('*')) return true;
  if (!agencyId) return false;
  return ids.includes(agencyId);
}
