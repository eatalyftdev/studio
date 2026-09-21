/**
 * consent — versioned cookie-consent store (Phase 5).
 *
 * Categories: necessary (always on) | analytics | marketing.
 * Stored with version + timestamp. Analytics must check `canLoadAnalytics()`
 * before initialising any tracker. Footer "Cookie settings" reopens prefs
 * via the `eatalyft:open-cookie-settings` window event.
 */

export const CONSENT_VERSION = 2;
const STORE_KEY = 'eatalyft_consent_v2';

export interface ConsentState {
  version: number;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  decidedAt: string;
}

export function loadConsent(): ConsentState | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentState>;
    if (parsed.version !== CONSENT_VERSION || parsed.necessary !== true) return null;
    return {
      version: CONSENT_VERSION,
      necessary: true,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      decidedAt: String(parsed.decidedAt ?? new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveConsent(analytics: boolean, marketing: boolean): ConsentState {
  const state: ConsentState = {
    version: CONSENT_VERSION,
    necessary: true,
    analytics,
    marketing,
    decidedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch { /* private mode — treat as undecided next visit */ }
  return state;
}

/** Gate every analytics/tracker init behind this. */
export function canLoadAnalytics(): boolean {
  return loadConsent()?.analytics === true;
}

export function canLoadMarketing(): boolean {
  return loadConsent()?.marketing === true;
}

export function openCookieSettings(): void {
  try {
    window.dispatchEvent(new CustomEvent('eatalyft:open-cookie-settings'));
  } catch { /* noop */ }
}

/**
 * One-time migration from the retired timer-based banner
 * (`eatalyft-privacy-consent`: 'all' | 'essential'). Returning users are
 * never re-asked — their old choice maps onto the versioned store.
 */
export function migrateLegacyConsent(): void {
  try {
    if (localStorage.getItem('eatalyft_consent_v2')) return;
    const legacy = localStorage.getItem('eatalyft-privacy-consent');
    if (legacy === 'all') saveConsent(true, true);
    else if (legacy === 'essential') saveConsent(false, false);
  } catch { /* noop */ }
}
