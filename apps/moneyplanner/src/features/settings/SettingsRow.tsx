// One row of the short Settings list: title, the current value, and a chevron. Opens a sheet or a screen.
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { T } from '@/components/ui';
import { LineIcon } from '@/features/budget/visuals';
import { Spacing } from '@/constants/theme';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';

export function SettingsRow({ title, value, onPress, testID, hint }: { title: string; value?: string; onPress: () => void; testID: string; hint?: string }) {
  const c = useTheme();
  // Tighter on a short phone, so the whole list stays on one screen (still above the 44 point touch size).
  const big = useBigText();
  const short = useWindowDimensions().height < 700;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={hint}
      testID={testID}
      style={({ pressed }) => [styles.row, short && !big && styles.short, pressed && { opacity: 0.6 }]}>
      <View style={big ? styles.stack : styles.side}>
        <T numberOfLines={2} style={big ? styles.titleBig : styles.title}>
          {title}
        </T>
        {value ? (
          <T variant="label" tone="secondary" numberOfLines={2} style={big ? styles.valueBig : styles.value}>
            {value}
          </T>
        ) : null}
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LineIcon name="right" size={16} color={c.textSecondary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 58, paddingVertical: Spacing.two },
  short: { minHeight: 46, paddingVertical: 0 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stack: { flex: 1 },
  title: { flexShrink: 0, maxWidth: '58%', fontWeight: '500' },
  titleBig: { fontWeight: '500' },
  value: { flex: 1, textAlign: 'right', fontWeight: '400' },
  valueBig: { fontWeight: '400' },
});
