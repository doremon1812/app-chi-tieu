import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export function impactLight(): void {
  if (Platform.OS === 'web') return;
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } catch {
    // No-op on unsupported devices
  }
}

export function selection(): void {
  if (Platform.OS === 'web') return;
  try {
    Haptics.selectionAsync().catch(() => {});
  } catch {
    // No-op on unsupported devices
  }
}

export function notificationSuccess(): void {
  if (Platform.OS === 'web') return;
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } catch {
    // No-op on unsupported devices
  }
}
