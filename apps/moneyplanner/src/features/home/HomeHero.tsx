// The top of Home: hello, what is safe to spend until payday, and the payday line.
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HeroAmount, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { paydayView } from '@/engine';
import { shortDate } from '@/features/dashboard/helpers';
import { PaydayLine } from '@/features/payday/PaydayLine';
import { AvatarButton } from '@/features/profiles/ProfileButton';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { addDays, monthEnd, monthKey } from '@/lib/dates';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { Forecast, ISODate, PlanInput } from '@/types';

export function HomeHello({ hello }: { hello: string }) {
  const c = useTheme();
  return (
    <View style={styles.hello} testID="dashboard-header">
      <T numberOfLines={1} accessibilityRole="header" style={{ flex: 1, color: c.fieldInk, fontSize: 17, lineHeight: 24, fontWeight: '500' }}>
        {hello}
      </T>
      <AvatarButton />
    </View>
  );
}

export function HomeHero({ hello, input, fc, today, onExplain }: { hello: string; input: PlanInput; fc: Forecast; today: ISODate; onExplain: () => void }) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const v = useMemo(() => paydayView(input, today), [input, today]);
  const big = useBigText();
  const { currency } = input.settings;
  const days = `${v.daysLeft} ${v.daysLeft === 1 ? 'day' : 'days'}`;
  const until = v.nextPayday ? `until payday on ${shortDate(v.nextPayday)}` : 'until the end of the month (no payday set)';
  const after = v.budgetsLeft > 0 ? ', after budgets' : '';
  const end = v.nextPayday ?? addDays(monthEnd(monthKey(today)), 1);
  return (
    <View testID="payday-card" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <HomeHello hello={hello} />
      <T variant="label" style={{ color: c.fieldSub, fontWeight: '400', fontSize: 15, marginTop: 20 }}>
        {`${v.nextPayday ? 'Safe to spend until payday' : 'Safe to spend this month'}${after}`}
      </T>
      <HeroAmount fils={v.safeToSpend} currency={currency} size={58} accessibilityLabel={`Safe to spend ${until}${after}: ${formatMoney(v.safeToSpend, currency)}`} testID="payday-safe" />
      <View style={[styles.row, big && styles.rowBig]}>
        <T style={[{ color: c.fieldInk, fontSize: 15 }, !big && { flex: 1 }]} testID="payday-summary">
          {v.safeToSpend > 0 ? `${formatMoneyTrim(Math.floor(v.perDay / 100) * 100, currency)} a day for ${days}` : `${days} to go`}
        </T>
        <Pressable onPress={onExplain} accessibilityRole="button" accessibilityLabel="How it adds up" testID="payday-toggle" hitSlop={6} style={styles.how}>
          <T variant="label" style={{ color: c.fieldSub, fontWeight: '400', textDecorationLine: 'underline' }}>
            How it adds up
          </T>
        </Pressable>
      </View>
      {/* The line runs from edge to edge. */}
      <View style={styles.line}>{width > 0 ? <PaydayLine fc={fc} until={end} isPayday={v.nextPayday != null} currency={currency} width={width + Spacing.gutter * 2} /> : null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  hello: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  rowBig: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
  how: { minHeight: 44, justifyContent: 'center' },
  line: { height: 168, marginHorizontal: -Spacing.gutter, marginBottom: -Spacing.four },
});
