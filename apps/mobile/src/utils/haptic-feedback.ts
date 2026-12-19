import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export function triggerSuccessHaptic(): void {
  if (Platform.OS !== 'web') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      .catch((error: unknown) => {
        console.warn('Success haptic feedback is unavailable.', error);
      });
  }
}

export function triggerSelectionHaptic(): void {
  if (Platform.OS !== 'web') {
    void Haptics.selectionAsync().catch((error: unknown) => {
      console.warn('Selection haptic feedback is unavailable.', error);
    });
  }
}
