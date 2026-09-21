/**
 * @fileOverview Unified notification system — preferences + quiet hours (pure).
 *
 * Enforced SERVER-side in service.ts. Client toggles are UI only.
 */
import type { NotifyCategory, NotifyChannel, NotifyPriority } from './types';

export interface QuietHours {
  enabled: boolean;
  /** Local-time HH:MM, 24h. Overnight ranges (22:00→07:00) supported. */
  start: string;
  end: string;
}

export interface UserPrefs {
  categories: Partial<Record<NotifyCategory, boolean>>;
  channels: Partial<Record<NotifyChannel, boolean>>;
  quiet: QuietHours;
  /** Explicit opt-in allowing urgent dispatch to bypass quiet hours/DND. */
  urgentBypass: boolean;
  locale: 'en' | 'fr';
}

export const DEFAULT_PREFS: UserPrefs = {
  categories: {},
  channels: {},
  quiet: { enabled: true, start: '22:00', end: '07:00' },
  urgentBypass: false,
  locale: 'en',
};

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** True when `now` (Date) falls inside the quiet window (local time). */
export function inQuietHours(quiet: QuietHours, now: Date = new Date()): boolean {
  if (!quiet.enabled) return false;
  const s = toMinutes(quiet.start);
  const e = toMinutes(quiet.end);
  if (s === null || e === null) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

export interface GateDecision {
  allowed: boolean;
  reason: 'ok' | 'category_off' | 'channel_off' | 'quiet_hours';
}

/**
 * Server-side gate: category toggle → channel toggle → quiet hours.
 * Urgent + explicit user opt-in bypasses quiet hours only.
 */
export function gateSend(
  prefs: UserPrefs,
  category: NotifyCategory,
  channel: NotifyChannel,
  priority: NotifyPriority,
  now: Date = new Date(),
): GateDecision {
  if (prefs.categories[category] === false) return { allowed: false, reason: 'category_off' };
  if (prefs.channels[channel] === false) return { allowed: false, reason: 'channel_off' };
  // inapp is the record channel — never gated by quiet hours (badge only).
  if (channel === 'inapp') return { allowed: true, reason: 'ok' };
  if (inQuietHours(prefs.quiet, now)) {
    if (priority === 'urgent' && prefs.urgentBypass) return { allowed: true, reason: 'ok' };
    return { allowed: false, reason: 'quiet_hours' };
  }
  return { allowed: true, reason: 'ok' };
}

export function mergePrefs(stored: Partial<UserPrefs> | null | undefined): UserPrefs {
  return {
    categories: { ...(stored?.categories ?? {}) },
    channels: { ...(stored?.channels ?? {}) },
    quiet: { ...DEFAULT_PREFS.quiet, ...(stored?.quiet ?? {}) },
    urgentBypass: stored?.urgentBypass ?? false,
    locale: stored?.locale === 'fr' ? 'fr' : 'en',
  };
}
