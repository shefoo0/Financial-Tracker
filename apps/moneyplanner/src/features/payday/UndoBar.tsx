// A short confirmation with Undo that floats above the bottom of the screen for 5 seconds.
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { stripNow } from '@/features/ads/AdCard';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';

export const UNDO_MS = 5000;

/** `wide`: the full width, just above the tab bar, for longer messages (quick add). */
export function UndoBar({
  message,
  onUndo,
  onDismiss,
  testID = 'undo-bar',
  wide = false,
}: {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  testID?: string;
  wide?: boolean;
}) {
  const c = useTheme();
  const big = useBigText();
  useEffect(() => {
    const t = setTimeout(onDismiss, UNDO_MS);
    return () => clearTimeout(t);
  }, [message, onDismiss]);
  return (
    // The SafeAreaView keeps the bar above the home indicator.
    <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
    <View pointerEvents="box-none" style={{ marginLeft: Spacing.three, marginRight: Spacing.three, marginBottom: wide ? 80 + stripNow.height : 16 }}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        testID={testID}
        style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, backgroundColor: c.toast, borderRadius: wide || big ? 18 : Radius.pill, paddingVertical: wide || big ? Spacing.two : 0, paddingLeft: Spacing.three, paddingRight: Spacing.one, minHeight: 48 }}>
        <T variant="label" numberOfLines={big ? 5 : wide ? 3 : 2} style={{ flex: 1, color: c.toastInk }}>
          {message}
        </T>
        <Pressable
          onPress={onUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          testID="undo-button"
          style={{ minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two }}>
          <T variant="label" style={{ color: c.toastAction, fontWeight: '800' }}>
            Undo
          </T>
        </Pressable>
      </View>
    </View>
    </SafeAreaView>
  );
}
