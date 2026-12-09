import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { HapticsLevel } from '../types';

let hapticsLevel: HapticsLevel = 'light';

export function setHapticsLevelRuntime(level: HapticsLevel): void {
  hapticsLevel = level;
}

function triggerByLevel(level: HapticsLevel, kind: 'selection' | 'impact' | 'success'): void {
  if (level === 'off' || Platform.OS === 'web') return;
  try {
    if (kind === 'success') {
      if (level === 'heavy') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      return;
    }
    if (level === 'light') {
      if (kind === 'selection') {
        Haptics.selectionAsync().catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } else if (level === 'medium') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }
  } catch {
    // No-op on unsupported devices
  }
}

export function previewHapticsLevel(level: HapticsLevel): void {
  triggerByLevel(level, 'impact');
}

export function impactLight(): void {
  triggerByLevel(hapticsLevel, 'impact');
}

export function selection(): void {
  triggerByLevel(hapticsLevel, 'selection');
}

export function notificationSuccess(): void {
  triggerByLevel(hapticsLevel, 'success');
}
