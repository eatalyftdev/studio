/**
 * Bus manifests feature flag (RUN C).
 *
 * `BUS_MANIFESTS_ENABLED=true` enables the manifest API + UI. Default OFF —
 * off in production until approved. Checked server-side on every manifest
 * route; the UI degrades to a "coming soon" notice when disabled.
 */
export function manifestsEnabled(): boolean {
  return process.env.BUS_MANIFESTS_ENABLED === 'true';
}
