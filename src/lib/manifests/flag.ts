/**
 * Bus manifests feature gate.
 *
 * BUS_MANIFESTS_ENABLED=true is the global override. Otherwise a non-empty
 * BUS_MANIFESTS_AGENCY_IDS allowlist enables the route, while
 * manifestsAllowedForAgency performs the authoritative per-agency check.
 * Empty allowlist and no override means disabled.
 */
export function manifestsEnabled(): boolean {
  return process.env.BUS_MANIFESTS_ENABLED === 'true' || manifestsAllowlist().length > 0;
}

export function manifestsAllowlist(): string[] {
  return String(process.env.BUS_MANIFESTS_AGENCY_IDS ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function manifestsAllowedForAgency(agencyId: string | null | undefined): boolean {
  if (process.env.BUS_MANIFESTS_ENABLED === 'true') return true;
  const ids = manifestsAllowlist();
  if (ids.includes('*')) return true;
  if (!agencyId) return false;
  return ids.includes(agencyId);
}
