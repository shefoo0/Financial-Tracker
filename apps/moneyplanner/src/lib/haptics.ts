// Light taps the hand can feel (UX polish U1): choosing, saving, reaching a goal. Off on the web; a phone without a
// vibration motor or with system haptics off simply feels nothing. Never throws.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const safe = (run: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  run().catch(() => {});
};

export const haptic = {
  /** Picking an option (a plan, a chip). */
  select: () => safe(() => Haptics.selectionAsync()),
  /** Something saved or moved. */
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A goal milestone, Pro unlocked. */
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
