import * as Haptics from 'expo-haptics';

export type MobileAlertType = 'success' | 'error' | 'default';

/**
 * Plays native haptic feedback for an in-app notification.
 * Remote/local notification sounds are handled by expo-notifications through
 * the platform notification handler, so this helper never schedules duplicate
 * notifications or interrupts the current screen.
 */
export async function triggerMobileAlertFeedback(type: MobileAlertType = 'default'): Promise<void> {
  try {
    if (type === 'error') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (type === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Haptics are optional and may be unavailable on simulators or desktop Expo.
  }
}
