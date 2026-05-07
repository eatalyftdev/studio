'use client';

/**
 * @fileOverview EataLyft — usePanelLink Hook
 *
 * Returns a context-aware URL for navigating within a role panel.
 *
 *   • On a real subdomain (admin.eatalyft.cm) → returns a relative path
 *     without the panel prefix (e.g. "/dashboard").
 *   • On the apex / Replit dev domain → returns the full prefixed path
 *     (e.g. "/admin/dashboard").
 *
 * Also exports `buildPanelUrl()` for use outside of React components.
 */

import { useCallback } from 'react';

const APEX_DOMAIN = process.env.NEXT_PUBLIC_APEX_DOMAIN ?? 'eatalyft.cm';

const ROLE_PREFIX_MAP: Record<string, string> = {
  admin:      '/admin',
  vendor:     '/vendor',
  driver:     '/driver',
  dispatch:   '/dispatch',
  dispatcher: '/dispatch',
  agency:     '/agency',
  creators:   '/creators',
  creator:    '/creators',
  ledger:     '/ledger',
  restaurant: '/vendor',
  customer:   '/dashboard',
};

const SUBDOMAIN_TO_PREFIX: Record<string, string> = {
  admin:      '/admin',
  vendor:     '/vendor',
  driver:     '/driver',
  dispatch:   '/dispatch',
  agency:     '/agency',
  creators:   '/creators',
  ledger:     '/ledger',
  restaurant: '/vendor',
  customer:   '/dashboard',
};

function detectSubdomain(): string | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '0.0.0.0') return null;
  if (host.endsWith('.replit.dev') || host.endsWith('.replit.app') || host.endsWith('.repl.co')) return null;
  if (!host.endsWith('.' + APEX_DOMAIN)) return null;
  const sub = host.slice(0, -(('.' + APEX_DOMAIN).length));
  if (sub.includes('.')) return null;
  return sub;
}

/**
 * Build a panel URL without React hooks (usable in utilities).
 *
 * @param role    The panel role (admin, driver, etc.)
 * @param path    The path within the panel (must start with /)
 * @param onSubdomain  True when the current host is the panel's subdomain
 */
export function buildPanelUrl(role: string, path: string, onSubdomain: boolean): string {
  const normalised = path.startsWith('/') ? path : '/' + path;
  if (onSubdomain) return normalised;
  const prefix = ROLE_PREFIX_MAP[role] ?? '';
  // Avoid double prefix
  if (normalised.startsWith(prefix + '/') || normalised === prefix) return normalised;
  return prefix + normalised;
}

/**
 * React hook. Returns a stable `link(path)` function.
 *
 * @param role  The role for this panel context.
 */
export function usePanelLink(role: string) {
  const sub = detectSubdomain();
  const onSubdomain = sub !== null && SUBDOMAIN_TO_PREFIX[sub] !== undefined;

  const link = useCallback(
    (path: string) => buildPanelUrl(role, path, onSubdomain),
    [role, onSubdomain],
  );

  return link;
}
