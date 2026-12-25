// The seven days on the coloured field: a bar per day with its amount above, the highest in gold.
import { Animated, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import type { WeekView } from '@/engine';
import { useGrow } from '@/features/budget/visuals';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, weekdayName } from '@/lib/dates';
import { formatCompact, formatMoney } from '@/lib/money';

const HEIGHT = 84;

export function WeekBars({ days, currency }: { days: WeekView['days']; currency: string }) {
  const c = useTheme();
  const top = Math.max(...days.map((d) => d.amount));
  const best = top > 0 ? days.findIndex((d) => d.amount === top) : -1;
  const label = days.map((d) => `${weekdayName(d.date)} ${formatDate(d.date)}: ${formatMoney(d.amount, currency)}`).join('. ');
  return (
    <View style={styles.row} accessible accessibilityLabel={label} testID="week-bars">
      {days.map((d, i) => (
        <View key={d.date} style={styles.day}>
          <T variant="caption" numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.amount, { color: c.fieldInk }]}>
            {d.amount > 0 ? formatCompact(d.amount) : ''}
          </T>
          <Bar height={d.amount > 0 ? Math.max(6, (d.amount / top) * HEIGHT) : 3} color={d.amount === 0 ? c.fieldFill : i === best ? c.gold : c.fieldLine} />
          <T variant="caption" maxFontSizeMultiplier={1.2} style={{ color: c.fieldSub }}>
            {weekdayName(d.date).slice(0, 2)}
          </T>
        </View>
      ))}
    </View>
  );
}

function Bar({ height, color }: { height: number; color: string }) {
  const h = useGrow(height);
  return <Animated.View style={[styles.bar, { height: h, backgroundColor: color, borderRadius: Math.min(8, height / 2) }]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: HEIGHT + 42 },
  day: { flex: 1, alignItems: 'center', gap: 4 },
  amount: { fontSize: 11, fontVariant: ['tabular-nums'] },
  bar: { width: '100%', maxWidth: 48 },
});
