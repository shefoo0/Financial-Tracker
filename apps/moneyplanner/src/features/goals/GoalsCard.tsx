// The Budget tab's "Savings & goals" card (design/budget/groups.png): what the goals ask for this period and how far
// each one is. Opens the Goals screen.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { hiddenFromA11y } from '@/components/ui/internal';
import { Spacing } from '@/constants/theme';
import { goalAskInPeriod, goalProgress, type BudgetPeriod } from '@/engine';
import { IconTile } from '@/features/budget/visuals';
import { useTheme } from '@/hooks/use-theme';
import { formatCompact, formatMoney } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

import { activeGoals, goalColor, goalIcon } from './goals';

export function GoalsCard({ input, period, today }: { input: PlanInput; period: BudgetPeriod; today: ISODate }) {
  const c = useTheme();
  const router = useRouter();
  const { currency } = input.settings;
  const goals = activeGoals(input.goals);
  const moves = input.goalMoves ?? [];
  const asks = goals.map((g) => ({ g, ask: goalAskInPeriod(g, moves, period), p: goalProgress(g, moves, today) }));
  const total = asks.reduce((s, x) => s + x.ask, 0);
  const open = () => router.push('/goals');

  return (
    <Card testID="budget-goals" style={styles.card}>
      <View style={styles.head}>
        <T variant="heading" style={styles.flex} accessibilityRole="header">
          Savings & goals
        </T>
        {goals.length > 0 && (
          <T variant="caption" tone="secondary" testID="budget-goals-total">
            {currency} {formatCompact(total)} set aside
          </T>
        )}
      </View>
      {goals.length === 0 ? (
        <>
          <T tone="secondary">School fees, the rent cheque, Eid: put a little aside each period so big costs never land on one payday.</T>
          <Button label="Start a goal" variant="secondary" onPress={open} testID="budget-goals-start" />
        </>
      ) : (
        <>
          {asks.map(({ g, ask, p }) => (
            <Pressable
              key={g.id}
              onPress={open}
              accessibilityRole="button"
              accessibilityLabel={`${g.name}: ${ask > 0 ? `${formatMoney(ask, currency)} this period, ` : ''}${p.pct}% saved. Opens Goals.`}
              testID={`budget-goal-${g.id}`}
              style={styles.row}>
              <IconTile icon={goalIcon(g.kind)} index={goalColor(g.kind)} size={40} />
              <View style={styles.flex}>
                <T variant="label" numberOfLines={1}>
                  {g.name}
                </T>
                <T variant="caption" tone="secondary">
                  {p.done ? 'Goal reached' : ask > 0 ? `${currency} ${formatCompact(ask)} this period · ${p.pct}% saved` : `${p.pct}% saved`}
                </T>
                <View style={[styles.track, { backgroundColor: c.backgroundSelected }]} {...hiddenFromA11y}>
                  <View style={[styles.fill, { width: `${p.pct}%`, backgroundColor: c.accent }]} />
                </View>
              </View>
            </Pressable>
          ))}
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open goals" testID="budget-goals-open" style={styles.link}>
            <T variant="label" tone="accent">
              Goals ›
            </T>
          </Pressable>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.one, minHeight: 56 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 6 },
  fill: { height: 8, borderRadius: 4 },
  link: { minHeight: 44, justifyContent: 'center' },
});
