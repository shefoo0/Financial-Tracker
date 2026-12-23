import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A small form in a box in the middle of the screen. It scrolls when it is taller than the space above the keyboard. */
export function Dialog({ visible, onClose, children, testID }: { visible: boolean; onClose: () => void; children: ReactNode; testID?: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        accessibilityViewIsModal
        style={[styles.back, { backgroundColor: c.scrimLight, paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <ScrollView
          testID={testID}
          style={[styles.box, { backgroundColor: c.backgroundElement, borderColor: c.border }]}
          contentContainerStyle={styles.inside}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.three },
  box: { flexGrow: 0, flexShrink: 1, borderWidth: 1, borderRadius: Radius.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
  inside: { padding: Spacing.three, gap: Spacing.three },
});
