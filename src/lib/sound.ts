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
  tryPlay('/notification.mp3');

  /* Haptic alert: two short pulses so the device vibrates on every notification. */
  if ('vibrate' in navigator) {
    navigator.vibrate([120, 60, 120]);
  }
};

/** Played when an action succeeds. */
export const playSuccessSound = (): void => {
  if (typeof window === 'undefined') return;
  tryPlay('/online.mp3');

  /* Haptic pulse: a single short vibration to signal "confirmed". */
  if ('vibrate' in navigator) {
    navigator.vibrate(100);
  }
};

/** Played when an action fails. Also triggers device haptics. */
export const playErrorSound = (): void => {
  if (typeof window === 'undefined') return;
  tryPlay('/offline.mp3');

  /* Haptic feedback: two short pulses to signal "denied / error". */
  if ('vibrate' in navigator) {
    navigator.vibrate([180, 80, 180]);
  }
};
