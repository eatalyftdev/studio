'use client';

/**
 * @fileOverview EataLyft Horizon — Audio Feedback System
 * Three distinct sounds:
 *  - playNotificationSound()  general alerts (mission events, messages)
 *  - playSuccessSound()       successful operations
 *  - playErrorSound()         failed operations (+ haptic on mobile)
 *
 * All calls are safe and fire-and-forget — browser auto-play restrictions
 * are handled gracefully.
 */

function isFeedbackEnabled(key: 'sound' | 'vibration'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(`eatalyft_alert_${key}`) !== 'off';
  } catch {
    return true;
  }
}

function tryPlay(src: string): void {
  try {
    const audio = new Audio(src);
    audio.volume = 0.6;
    audio.play().catch(() => {
      /* Auto-play blocked — user hasn't interacted yet. Silently skip. */
    });
  } catch {
    /* Silently skip on environments where Audio isn't available. */
  }
}

/** General mission / message notification — plays sound + triggers haptic pulse. */
export const playNotificationSound = (): void => {
  if (typeof window === 'undefined') return;
  if (isFeedbackEnabled('sound')) tryPlay('/notification.mp3');

  /* Haptic alert: two short pulses where the browser/device exposes vibration. */
  if (isFeedbackEnabled('vibration') && 'vibrate' in navigator) {
    navigator.vibrate([120, 60, 120]);
  }
};

/** Played when an action succeeds. */
export const playSuccessSound = (): void => {
  if (typeof window === 'undefined') return;
  if (isFeedbackEnabled('sound')) tryPlay('/online.mp3');

  /* Haptic pulse: a single short vibration to signal "confirmed". */
  if (isFeedbackEnabled('vibration') && 'vibrate' in navigator) {
    navigator.vibrate(100);
  }
};

/** Play alert feedback according to type and user preferences. */
export const playAlertFeedback = (type: 'success' | 'error' | 'default' = 'default'): void => {
  if (type === 'error') return playErrorSound();
  if (type === 'success') return playSuccessSound();
  return playNotificationSound();
};

/** Played when an action fails. Also triggers device haptics. */
export const playErrorSound = (): void => {
  if (typeof window === 'undefined') return;
  if (isFeedbackEnabled('sound')) tryPlay('/offline.mp3');

  /* Haptic feedback: two short pulses to signal "denied / error". */
  if (isFeedbackEnabled('vibration') && 'vibrate' in navigator) {
    navigator.vibrate([180, 80, 180]);
  }
};
