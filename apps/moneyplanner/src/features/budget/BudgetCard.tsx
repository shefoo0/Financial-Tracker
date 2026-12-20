// The Home Budget card (design/budget/home.png): a small ring with the share used, what is left and for how many
// days, the pace chip, and the 3 categories closest to their limit. Tap "Open budget" for the Budget tab.
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, SectionHeader, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { periodBudget, periodStartDay, type CategoryBudget, type PeriodBudget } from '@/engine';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

import { PACE_WORDS, PaceBar, PaceChip, ProgressRing, paceColor } from './visuals';

/** The categories closest to (or furthest over) their budget, most used first. */
export function closestToLimit(pb: PeriodBudget, n = 3): CategoryBudget[] {
  const used = (c: CategoryBudget) => (c.available > 0 ? (c.spent + c.upcoming) / c.available : Infinity);
  return [...pb.categories].sort((a, b) => used(b) - used(a) || a.left - b.left).slice(0, n);
}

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
  const days = `${pb.daysLeft} ${pb.daysLeft === 1 ? 'day' : 'days'}`;
  const perDay = Math.floor(pb.perDay / 100) * 100;
  const until = periodStartDay(input) != null ? 'to payday' : 'left this month';
  const sub = over || pb.perDay <= 0 ? `${days} ${until}` : `${days} · about ${formatMoneyTrim(perDay, currency)} a day`;
  const top = closestToLimit(pb);
  const open = () => router.navigate('/budget' as never);

  return (
    <Card testID="home-budget-card">
      <SectionHeader title="Budget" />
      <View
        style={styles.head}
        accessible
        accessibilityLabel={`Budget: ${over ? `${formatMoney(-pb.left, currency)} over` : `${formatMoney(pb.left, currency)} left`} of ${formatMoney(pb.available, currency)}, ${pct}% used. ${PACE_WORDS[pb.status]}. ${sub}.`}>
        <ProgressRing used={used} available={pb.available} progress={pb.progress > 0 && pb.progress < 1 ? pb.progress : null} status={pb.status} size={88} stroke={9}>
          <T variant="label" style={styles.pct} maxFontSizeMultiplier={1.2}>{`${pct}%`}</T>
          <T variant="caption" tone="secondary" style={styles.small} maxFontSizeMultiplier={1.2}>
            used
          </T>
        </ProgressRing>
        <View style={styles.side}>
          <T variant="heading" tone={over ? 'negative' : 'default'} style={styles.left} testID="home-budget-left">
            {over ? `${formatMoneyTrim(-pb.left, currency)} over` : `${formatMoneyTrim(pb.left, currency)} left`}
          </T>
          <T variant="caption" tone="secondary">
            {sub}
          </T>
          <PaceChip status={pb.status} />
        </View>
      </View>
      {top.map((cb) => (
        <View
          key={cb.categoryId}
          style={styles.cat}
          accessible
          accessibilityLabel={`${cb.name}: ${cb.left < 0 ? `${formatMoney(-cb.left, currency)} over` : `${formatMoney(cb.left, currency)} left`}. ${PACE_WORDS[cb.status]}.`}
          testID={`home-budget-cat-${cb.categoryId}`}>
          <View style={styles.catTop}>
            <T variant="label" numberOfLines={1} style={styles.flex}>
              {cb.name}
            </T>
            <T variant="label" style={{ color: cb.status === 'ok' ? c.textSecondary : paceColor(cb.status, c), fontVariant: ['tabular-nums'] }}>
              {cb.left < 0 ? `${formatMoneyTrim(-cb.left, currency)} over` : `${formatMoneyTrim(cb.left, currency)} left`}
            </T>
          </View>
          <PaceBar spent={cb.spent} upcoming={cb.upcoming} available={cb.available} progress={pb.progress > 0 && pb.progress < 1 ? pb.progress : null} status={cb.status} />
        </View>
      ))}
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open budget" testID="home-budget-open" style={styles.link} hitSlop={8}>
        <T variant="label" tone="accent">
          Open budget ›
        </T>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  side: { flex: 1, gap: Spacing.one },
  left: { fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pct: { fontSize: 17, lineHeight: 20, fontWeight: '800' },
  small: { fontSize: 11, lineHeight: 13 },
  cat: { gap: 2 },
  catTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
