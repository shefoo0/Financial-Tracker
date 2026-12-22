import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { T } from './text';

/** "Save" in a form's coloured header: the header's own colours turned round, so it reads in every app colour. */
export function HeaderSave({ onPress, testID }: { onPress: () => void; testID: string }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Save" testID={testID} hitSlop={8} style={({ pressed }) => [styles.touch, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.pill, { backgroundColor: c.fieldInk }]}>
        <T variant="label" style={{ color: c.field }} maxFontSizeMultiplier={1.3}>
          Save
        </T>
      </View>
    </Pressable>
  );
}

/** Screen options for a form's Save. iPhone draws a grey glass bubble behind header buttons; this one brings its own. */
export function headerSave(onPress: () => void, testID: string) {
  const element = <HeaderSave onPress={onPress} testID={testID} />;
  return {
    headerRight: () => element,
    ...(Platform.OS === 'ios' ? { unstable_headerRightItems: () => [{ type: 'custom' as const, element, hidesSharedBackground: true }] } : {}),
  };
}

const styles = StyleSheet.create({
  touch: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 34, borderRadius: Radius.pill, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center' },
});
