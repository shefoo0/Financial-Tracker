import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { haptic } from '@/lib/haptics';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => Promise.reject(new Error('no motor'))),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

describe('haptics', () => {
  it('taps on a phone and never throws when the phone cannot', async () => {
    haptic.select();
    haptic.tap();
    haptic.success();
    await Promise.resolve();
    expect(Haptics.selectionAsync).toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
  });

  it('does nothing on the web build', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    jest.clearAllMocks();
    haptic.tap();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  });
});
