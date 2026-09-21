/**
 * prompts/manager — single overlay queue (Phase 5, pure + tested).
 *
 * Exactly one prompt shows at a time, in priority order:
 *   cookie (first visit) → install (engaged) → notify pre-prompt (contextual)
 *   → location (feature-need). Native dialogs never fire on page load.
 *
 * Suppression: already granted/installed/decided, per-prompt cooldowns,
 * "not now" memory, and critical-UI guards (checkout, OTP, KYC camera,
 * dirty forms, open keyboard).
 */

export type PromptKind = 'cookie' | 'install' | 'notify' | 'location';

export interface PromptState {
  kind: PromptKind;
  context?: string;
}

/** Lower number = shows first. */
const PRIORITY: Record<PromptKind, number> = { cookie: 0, install: 1, notify: 2, location: 3 };

export interface PromptMemory {
  /** kind → epoch ms of last dismissal ("not now"). */
  dismissedAt: Partial<Record<PromptKind, number>>;
  /** kinds the user completed (installed, granted, decided). */
  done: PromptKind[];
}

export const COOLDOWN_MS: Record<PromptKind, number> = {
  cookie: 0, // first-visit gate handled by `done`; re-ask never (footer reopens)
  install: 7 * 24 * 3600_000,
  notify: 3 * 24 * 3600_000,
  location: 24 * 3600_000,
};

/** Routes/conditions where NO prompt may ever appear. */
export function isCriticalUI(pathname: string, flags: { formDirty?: boolean; keyboardOpen?: boolean } = {}): boolean {
  if (flags.formDirty || flags.keyboardOpen) return true;
  return (
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/verify') ||
    pathname.startsWith('/kyc') ||
    pathname.startsWith('/profile/verify') ||
    pathname.includes('/pay') ||
    pathname.includes('camera')
  );
}

export interface Eligibility {
  cookie: boolean; // no stored consent
  install: boolean; // engaged && not installed && not denied-ish
  notify: boolean; // contextual moment && permission === 'default'
  location: boolean; // feature requested && permission === 'default'
}

/**
 * Pick the single prompt to show. Returns null when nothing qualifies.
 * Pure — the host component supplies eligibility + memory + route state.
 */
export function pickPrompt(
  eligible: Eligibility,
  memory: PromptMemory,
  pathname: string,
  flags?: { formDirty?: boolean; keyboardOpen?: boolean },
  now: number = Date.now(),
): PromptKind | null {
  if (isCriticalUI(pathname, flags)) return null;
  const candidates: PromptKind[] = (Object.keys(PRIORITY) as PromptKind[]).filter((kind) => {
    if (!eligible[kind]) return false;
    if (memory.done.includes(kind)) return false;
    const last = memory.dismissedAt[kind] ?? 0;
    if (now - last < COOLDOWN_MS[kind]) return false;
    return true;
  });
  candidates.sort((a, b) => PRIORITY[a] - PRIORITY[b]);
  return candidates[0] ?? null;
}

export function markDone(memory: PromptMemory, kind: PromptKind): PromptMemory {
  return { ...memory, done: [...new Set([...memory.done, kind])] };
}

export function markDismissed(memory: PromptMemory, kind: PromptKind, now: number = Date.now()): PromptMemory {
  return { ...memory, dismissedAt: { ...memory.dismissedAt, [kind]: now } };
}

const MEMORY_KEY = 'eatalyft_prompts_v1';

export function loadPromptMemory(): PromptMemory {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return { dismissedAt: {}, done: [] };
    const p = JSON.parse(raw) as Partial<PromptMemory>;
    return { dismissedAt: p.dismissedAt ?? {}, done: Array.isArray(p.done) ? p.done : [] };
  } catch {
    return { dismissedAt: {}, done: [] };
  }
}

export function savePromptMemory(memory: PromptMemory): void {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch { /* noop */ }
}
