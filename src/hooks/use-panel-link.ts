/**
 * @fileOverview EataLyft — usePanelLink Hook
 *
 * Returns a role-prefixed URL for navigating within a specific portal.
 * Since all portals are now on the apex domain, this always ensures 
 * the path starts with the correct role segment (e.g. /admin/dashboard).
 */

import { useCallback } from 'react';

const ROLE_PREFIX_MAP: Record<string, string> = {
  admin:      '/admin',
  vendor:     '/vendor',
  driver:     '/driver',
  dispatch:   '/dispatch',
  agent:      '/agent',
  agency:     '/agency',
  creator:    '/creator',
  ledger:     '/ledger',
  user:       '/user',
  handyman:   '/handyman',
  nanny:      '/nanny',
  hotel:      '/hotel',
};

/**
 * Build a panel URL without React hooks (usable in utilities).
 */
export function buildPanelUrl(role: string, path: string): string {
  const normalised = path.startsWith('/') ? path : '/' + path;
  const prefix = ROLE_PREFIX_MAP[role] ?? `/${role}`;
  
  // Avoid double prefixing
  if (normalised.startsWith(prefix + '/') || normalised === prefix) {
    return normalised;
  }
  
  return prefix + normalised;
}

/**
 * React hook. Returns a stable `link(path)` function.
 *
 * @param role  The role for this panel context.
 */
export function usePanelLink(role: string) {
  const link = useCallback(
    (path: string) => buildPanelUrl(role, path),
    [role],
  );

  return link;
}
