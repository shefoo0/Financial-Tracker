// The Budget tab's goals panel: what is saved and what this period asks for. Opens the Goals screen.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { goalAskInPeriod, goalProgress, type BudgetPeriod } from '@/engine';
import { LineIcon } from '@/features/budget/visuals';
import { useTheme } from '@/hooks/use-theme';
import { formatCompact, formatMoney } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

import { activeGoals } from './goals';

export function GoalsCard({ input, period, today }: { input: PlanInput; period: BudgetPeriod; today: ISODate }) {
  const c = useTheme();
  const router = useRouter();
  const { currency } = input.settings;
  const goals = activeGoals(input.goals);
  const moves = input.goalMoves ?? [];
  const total = goals.reduce((s, g) => s + goalAskInPeriod(g, moves, period), 0);
  const saved = goals.reduce((s, g) => s + Math.max(0, goalProgress(g, moves, today).saved), 0);
  const open = () => router.push('/goals');

  if (goals.length === 0)
    return (
      <Card testID="budget-goals" style={styles.card}>
        <T variant="heading" accessibilityRole="header">
          Goals
        </T>
        <T tone="secondary">School fees, the rent cheque, Eid: put a little aside each period so big costs never land on one payday.</T>
        <Button label="Start a goal" variant="secondary" onPress={open} testID="budget-goals-start" />
      </Card>
    );
  const words = `${formatCompact(saved)} saved${total > 0 ? `, ${formatCompact(total)} this period` : ''}`;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`Goals: ${goals.length}, ${formatMoney(saved, currency)} saved${total > 0 ? `, ${formatMoney(total, currency)} to set aside this period` : ''}. Opens Goals.`}
      testID="budget-goals-open"
      style={({ pressed }) => [styles.link, { backgroundColor: pressed ? c.backgroundSelected : c.soft }]}>
      <View style={styles.flex}>
        <T variant="heading">Goals</T>
        <T variant="caption" tone="secondary" testID="budget-goals-total">
          {words}
        </T>
      </View>
      <LineIcon name="right" size={20} color={c.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, padding: 20 },
  flex: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.lg, padding: 20 },
});
