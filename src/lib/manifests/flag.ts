/**
 * Bus manifests feature flag (RUN C / finish).
 *
 * Gate: `BUS_MANIFESTS_AGENCY_IDS`, an environment allowlist of agency ids
 * (ITEM 9). Empty = off for everyone; a comma-separated list enables those
 * agencies; `*` enables all. Changing it needs a redeploy; wiring it into the
 * admin modules toggle is a documented follow-up.
 *
 * `BUS_MANIFESTS_ENABLED=true` remains a master override (default OFF). Both
 * are read server-side on every manifest route; the UI degrades to a
 * "coming soon" notice when disabled.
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
