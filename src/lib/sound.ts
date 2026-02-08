'use client';

/**
 * Global utility to play the platform notification sound.
 * Handles audio context and browser restrictions gracefully.
 */
export const playNotificationSound = () => {
  if (typeof window === 'undefined') return;

  const audio = new Audio('/notification.mp3');
  audio.play().catch((error) => {
    // Browsers often block audio until the user interacts with the page.
    // We log this silently as it's a known restriction for auto-play.
    console.debug('Notification sound playback blocked by browser until user interaction:', error);
  });
};
