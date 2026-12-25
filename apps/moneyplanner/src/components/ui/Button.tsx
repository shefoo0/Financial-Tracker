import { Pressable, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { T } from './text';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  testID,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'destructive' | 'plain';
  disabled?: boolean;
  testID?: string;
  accessibilityHint?: string;
}) {
  const c = useTheme();
  const bg = { primary: c.button, secondary: c.backgroundSelected, destructive: c.negative, plain: 'transparent' }[variant];
  const fg = { primary: c.onHero.ink, secondary: c.text, destructive: c.onNegative, plain: c.accent }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      <T variant="label" style={{ fontSize: 16, lineHeight: 22, color: fg, textAlign: 'center' }}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center' },
});
