import { type ReactNode, useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { fontFor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Tone = 'default' | 'secondary' | 'accent' | 'positive' | 'negative' | 'warning' | 'onHero';

export function T({
  children,
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: {
  children: ReactNode;
  variant?: 'title' | 'heading' | 'body' | 'label' | 'caption' | 'number';
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityLabel?: string;
  accessibilityRole?: 'header' | 'text' | 'alert' | 'link';
  maxFontSizeMultiplier?: number;
  onPress?: () => void;
  testID?: string;
}) {
  const c = useTheme();
  // An error that appears is read out: neither phone does that by itself for the "alert" role.
  const spoken = rest.accessibilityRole === 'alert' ? (rest.accessibilityLabel ?? (typeof children === 'string' ? children : null)) : null;
  useEffect(() => {
    if (spoken) AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);
  const color = {
    default: c.text,
    secondary: c.textSecondary,
    accent: c.accent,
    positive: c.positive,
    negative: c.negative,
    warning: c.warning,
    onHero: c.onHero.ink,
  }[tone];
  // One font file per weight, so the weight picks the family (and isn't applied a second time by the phone).
  const { fontWeight, ...flat } = StyleSheet.flatten([textStyles[variant], { color }, style]) as TextStyle;
  // Titles are big already: they grow less, so a word like "Settings" never breaks in the middle.
  const cap = { title: 1.3, heading: 1.7 }[variant as string];
  return (
    <Text maxFontSizeMultiplier={cap} style={[flat, { fontFamily: fontFor(fontWeight) }]} {...rest}>
      {children}
    </Text>
  );
}

export const textStyles = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 38, fontWeight: '500', letterSpacing: -0.6 },
  heading: { fontSize: 19, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  caption: { fontSize: 13, lineHeight: 18 },
  number: { fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'], fontWeight: '500' },
});
