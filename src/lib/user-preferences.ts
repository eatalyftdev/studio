export type ThemePreference = 'light' | 'dark';
export type FeedbackPreference = 'sound' | 'vibration';

const THEME_KEY = 'theme';

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readThemePreference(fallback: ThemePreference = 'light'): ThemePreference {
  const value = storage()?.getItem(THEME_KEY);
  return value === 'dark' ? 'dark' : value === 'light' ? 'light' : fallback;
}

export function writeThemePreference(theme: ThemePreference): void {
  storage()?.setItem(THEME_KEY, theme);
}

export function readFeedbackPreference(kind: FeedbackPreference, fallback = true): boolean {
  const value = storage()?.getItem(`eatalyft_alert_${kind}`);
  return value === 'off' ? false : value === 'on' ? true : fallback;
}

export function writeFeedbackPreference(kind: FeedbackPreference, enabled: boolean): void {
  storage()?.setItem(`eatalyft_alert_${kind}`, enabled ? 'on' : 'off');
}
