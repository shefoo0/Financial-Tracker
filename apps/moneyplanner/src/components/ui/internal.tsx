import { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** '#RRGGBB' plus an opacity (0 to 1) as an 8-digit hex colour. */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
}

/** A flat soft panel on the sheet: no border and no shadow. */
export function Panel({
  children,
  style,
  radius = Radius.lg,
  ...rest
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  testID?: string;
  accessible?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'radiogroup' | 'summary' | 'text';
}) {
  const c = useTheme();
  return (
    <View style={[{ borderRadius: radius, backgroundColor: c.soft }, style]} {...rest}>
      {children}
    </View>
  );
}

export const hiddenFromA11y = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

