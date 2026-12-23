import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { T, type Tone } from './text';

/** A tappable (or static) list row: title, optional subtitle, optional right-hand value. */
export function ListRow({
  title,
  subtitle,
  value,
  valueTone,
  onPress,
  testID,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  valueTone?: Tone;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const big = useBigText();
  const content = (
    <>
      <View style={big ? undefined : { flex: 1 }}>
        <T numberOfLines={2}>{title}</T>
        {subtitle ? (
          <T variant="caption" tone="secondary" numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {value ? (
        <T variant="number" tone={valueTone}>
          {value}
        </T>
      ) : null}
    </>
  );
  const label = accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ');
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.row, { borderBottomColor: c.border }, styles.rowDivider, big && styles.stack, pressed && { backgroundColor: c.backgroundSelected }]}>
      {content}
    </Pressable>
  ) : (
    <View style={[styles.row, styles.rowDivider, big && styles.stack, { borderBottomColor: c.border }]} accessible accessibilityLabel={label} testID={testID}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 52, paddingVertical: Spacing.two },
  stack: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth },
});
