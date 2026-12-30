import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { KeyboardSpace } from './keyboard';
import { useReduceMotion } from './Skeleton';
import { T } from './text';

/** 1 → 0 each time the sheet opens: how far down it still is. The dim behind it fades with the modal. */
function useRise(visible: boolean) {
  const reduce = useReduceMotion();
  const [down] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!visible) return;
    if (reduce) {
      down.setValue(0);
      return;
    }
    down.setValue(1);
    const anim = Animated.timing(down, { toValue: 0, duration: 380, easing: Easing.bezier(0.22, 0.8, 0.2, 1), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [visible, reduce, down]);
  return down.interpolate({ inputRange: [0, 1], outputRange: [0, 480] });
}

/** Bottom sheet: dimmed backdrop (tap to close), grab handle, scrollable content. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const translateY = useRise(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.scrim }} accessibilityViewIsModal>
        <KeyboardSpace>
          <View style={styles.modalContainer}>
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
            <Animated.View
              testID={testID}
              style={[styles.sheet, { transform: [{ translateY }], backgroundColor: c.background, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
              <View style={[styles.handle, { backgroundColor: c.textSecondary }]} />
              {title ? (
                <T variant="heading" accessibilityRole="header" style={{ marginBottom: Spacing.two }}>
                  {title}
                </T>
              ) : null}
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {children}
              </ScrollView>
            </Animated.View>
          </View>
        </KeyboardSpace>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, opacity: 0.5, marginBottom: Spacing.three },
  modalContainer: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', maxHeight: '92%', borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet, paddingHorizontal: Spacing.gutter, paddingTop: 12 },
});
