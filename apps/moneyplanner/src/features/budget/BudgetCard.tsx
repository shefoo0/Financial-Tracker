// The Home Budget card: what is left, a bar with today marked in gold, and what a day may cost. Tap it for the Budget tab.
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { periodBudget, periodStartDay } from '@/engine';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

import { PACE_WORDS, PaceBar } from './visuals';

/** True when some category has a budget this period (the card only shows then). */
export const hasBudget = (input: PlanInput, today: ISODate) => periodBudget(input, today).categories.length > 0;

export function BudgetCard({ input, today }: { input: PlanInput; today: ISODate }) {
  const router = useRouter();
  const c = useTheme();
  const pb = useMemo(() => periodBudget(input, today), [input, today]);
  const { currency } = input.settings;
  if (pb.categories.length === 0) return null;
  const used = pb.spent + pb.upcoming;
  const pct = pb.available > 0 ? Math.round((used / pb.available) * 100) : 100;
  const over = pb.left < 0;
  const perDay = Math.floor(pb.perDay / 100) * 100;
  const days = `${pb.daysLeft} ${pb.daysLeft === 1 ? 'day' : 'days'} ${periodStartDay(input) != null ? 'to payday' : 'left this month'}`;
  const note = over || perDay <= 0 ? days : `${formatMoneyTrim(perDay, currency)} a day keeps you on budget`;
  return (
    <Pressable
      onPress={() => router.navigate('/budget' as never)}
      accessibilityRole="button"
      accessibilityLabel={`Budget: ${over ? `${formatMoney(-pb.left, currency)} over` : `${formatMoney(pb.left, currency)} left`} of ${formatMoney(pb.available, currency)}, ${pct}% used. ${PACE_WORDS[pb.status]}. ${note}.`}
      accessibilityHint="Opens the budget"
      testID="home-budget-card"
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.backgroundSelected : c.soft }]}>
      <View style={styles.top}>
        <T variant="heading" style={{ flex: 1 }}>
          Budget
        </T>
        <T variant="number" tone={over ? 'negative' : 'default'} testID="home-budget-left">
          {over ? `${formatMoneyTrim(-pb.left, currency)} over` : `${formatMoneyTrim(pb.left, currency)} left`}
        </T>
      </View>
      <PaceBar spent={pb.spent} upcoming={pb.upcoming} available={pb.available} progress={pb.progress > 0 && pb.progress < 1 ? pb.progress : null} status={pb.status} height={12} />
      <T variant="caption" tone="secondary">
        {note}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, padding: 20, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
});
