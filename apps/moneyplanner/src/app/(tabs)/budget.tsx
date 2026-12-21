// The Budget tab (research/budgeting-plan.md 5.3, design/budget/budget.png): what is left until payday in a ring with
// a today tick, Left to plan, and the category groups with a pace bar on every budget. ‹ › and swipes move between
// periods; tapping a category opens its budget sheet; a long press moves it up or down in its group.
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, ScreenHeader, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import { budgetPeriodFor, periodBudget, periodStartDay, shiftPeriod, type CategoryBudget, type PeriodBudget } from '@/engine';
import { CategorySheet, ProBadge } from '@/features/budget/CategorySheet';
import { moveCategory } from '@/features/budget/groups';
import { periodLabel } from '@/features/budget/labels';
import { PeriodNoteCard } from '@/features/budget/PeriodNote';
import { GoalsCard } from '@/features/goals/GoalsCard';
import { CategoryTile, LineIcon, PACE_WORDS, PaceBar, PaceChip, ProgressRing, StackBar, usePlanColors } from '@/features/budget/visuals';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { useToday } from '@/features/dashboard/useToday';
import { QuickAddButton, QuickAddSpacer } from '@/features/quickadd/QuickAddButton';
import { useTheme } from '@/hooks/use-theme';
import { compareDates, diffDays } from '@/lib/dates';
import { formatCompact, formatMoney, formatMoneyTrim } from '@/lib/money';
import { haptic } from '@/lib/haptics';
import { usePro } from '@/lib/pro';
import type { Category, PlanInput } from '@/types';

export default function BudgetScreen() {
  const { data, loading, error, reload } = usePlanInput();
  if (error && !data) return <ErrorScreen onRetry={reload} />;
  if (!data) return loading ? <LoadingScreen layout="budget" /> : <ErrorScreen onRetry={reload} />;
  return <BudgetBody input={data} />;
}

function BudgetBody({ input }: { input: PlanInput }) {
  const router = useRouter();
  const c = useTheme();
  const { isPro } = usePro();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Category | null>(null);
  const saveCategories = useRepoMutation(async (r, cats: Category[]) => {
    for (const cat of cats) await r.upsertCategory(cat);
  });
  /** Moves a category one place up (-1) or down (+1) among `order`, the ids of its group as shown. */
  const move = (order: string[], id: string, dir: -1 | 1) => {
    const changed = moveCategory(input.categories, order, id, dir);
    if (!changed.length) return;
    haptic.tap();
    void saveCategories(changed).catch(() => Alert.alert('Could not move the category', 'Please try again.'));
  };
  const askMove = (order: string[], id: string, name: string) => {
    const i = order.indexOf(id);
    Alert.alert(`Move ${name}`, undefined, [
      ...(i > 0 ? [{ text: 'Move up', onPress: () => move(order, id, -1) }] : []),
      ...(i < order.length - 1 ? [{ text: 'Move down', onPress: () => move(order, id, 1) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const { currency } = input.settings;
  const money = (v: number) => formatMoney(v, currency);

  const period = useMemo(() => shiftPeriod(budgetPeriodFor(today, input), offset, input), [today, input, offset]);
  const pb = useMemo(() => periodBudget(input, today, period), [input, today, period]);
  const payday = periodStartDay(input) != null;

  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) >= 60) setOffset((o) => o + (g.dx < 0 ? 1 : -1));
      },
    }),
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    AccessibilityInfo.announceForAccessibility(periodLabel(period));
  }, [period]);

  const stepBtn = [styles.stepBtn, { backgroundColor: c.glass, borderColor: c.glassBorder }];
  const catIndex = (id: string) => input.categories.findIndex((x) => x.id === id);
  const unbudgeted = input.categories.filter((x) => x.kind === 'cost' && !x.archived && !pb.categories.some((b) => b.categoryId === x.id));

  return (
    <View style={styles.flex}>
      <Screen testID="budget-screen">
        <View {...swipe.panHandlers} style={styles.body} testID="budget-swipe-area">
          <ScreenHeader
            title="Budget"
            subtitle={payday ? 'Your payday plan' : 'Your monthly plan'}
            right={
              <View style={styles.stepper}>
                <Pressable onPress={() => setOffset((o) => o - 1)} accessibilityRole="button" accessibilityLabel="Previous period" testID="budget-prev" style={stepBtn}>
                  <LineIcon name="left" color={c.text} />
                </Pressable>
                <Pressable onPress={() => setOffset((o) => o + 1)} accessibilityRole="button" accessibilityLabel="Next period" testID="budget-next" style={stepBtn}>
                  <LineIcon name="right" color={c.text} />
                </Pressable>
              </View>
            }
          />
          {offset !== 0 && <Button label="Back to this period" variant="secondary" onPress={() => setOffset(0)} testID="budget-today" />}

          {pb.categories.length === 0 && compareDates(period.end, today) < 0 ? (
            <Card testID="budget-empty-past">
              <EmptyState title="No budget in this period" message="Budgets start in the period you set them. Spending from back then is still in Month and Reports." />
            </Card>
          ) : pb.categories.length === 0 ? (
            <Card testID="budget-empty">
              <EmptyState
                title="Give every dirham a job"
                message={`Set how much each category may spend ${payday ? 'from payday to payday' : 'each month'}. The ring shows what is left, and a tick on every bar shows where you should be today.`}
                action={<Button label="Set up my budget" onPress={() => router.push('/budget-setup')} testID="budget-setup-start" />}
              />
            </Card>
          ) : (
            <Hero pb={pb} today={today} currency={currency} payday={payday} />
          )}

          <LeftToPlan pb={pb} currency={currency} onPlan={() => router.push('/budget-setup?step=amounts')} />

          {pb.groups.map((g) => {
            const shut = collapsed.has(g.groupId);
            return (
              <Card key={g.groupId} testID={`budget-group-${g.groupId}`} style={styles.group}>
                <Pressable
                  onPress={() =>
                    setCollapsed((s) => {
                      const n = new Set(s);
                      if (n.has(g.groupId)) n.delete(g.groupId);
                      else n.add(g.groupId);
                      return n;
                    })
                  }
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !shut }}
                  accessibilityLabel={`${g.name}: ${leftWords(g.left, g.available, currency)}`}
                  testID={`budget-group-toggle-${g.groupId}`}
                  style={styles.groupHead}>
                  <T variant="heading" style={styles.flex} numberOfLines={1}>
                    {g.name}
                  </T>
                  <T variant="caption" tone={g.left < 0 ? 'negative' : 'secondary'}>
                    {g.left < 0 ? `${currency} ${formatCompact(-g.left)} over ${formatCompact(g.available)}` : `${currency} ${formatCompact(g.left)} left of ${formatCompact(g.available)}`}
                  </T>
                  <LineIcon name={shut ? 'down' : 'up'} size={18} color={c.textSecondary} />
                </Pressable>
                {!shut &&
                  g.categories.map((cb, i) => (
                    <CategoryRow
                      key={cb.categoryId}
                      cb={cb}
                      index={catIndex(cb.categoryId)}
                      progress={pb.progress}
                      currency={currency}
                      divider={i > 0}
                      onPress={() => setOpen(input.categories.find((x) => x.id === cb.categoryId) ?? null)}
                      first={i === 0}
                      last={i === g.categories.length - 1}
                      onMove={(dir) => move(g.categories.map((x) => x.categoryId), cb.categoryId, dir)}
                      onLongPress={g.categories.length > 1 ? () => askMove(g.categories.map((x) => x.categoryId), cb.categoryId, cb.name) : undefined}
                    />
                  ))}
              </Card>
            );
          })}

          {pb.groups.length > 0 && (
            <Pressable
              onPress={() => router.push('/budget-groups')}
              accessibilityRole="button"
              accessibilityLabel={isPro ? 'Edit groups' : 'Edit groups, a Pro feature'}
              testID="budget-edit-groups"
              style={[styles.link, styles.rowCenter]}>
              <T variant="label" tone="accent">
                Edit groups ›
              </T>
              {!isPro && <ProBadge />}
            </Pressable>
          )}

          <GoalsCard input={input} period={period} today={today} />

          {unbudgeted.length > 0 && pb.categories.length > 0 && (
            <Card testID="budget-unbudgeted" style={styles.group}>
              <T variant="heading">Without a budget</T>
              <T variant="caption" tone="secondary">
                {pb.unbudgetedSpent > 0 ? `${money(pb.unbudgetedSpent)} spent here this period. ` : ''}Tap one to give it a budget.
              </T>
              <View style={styles.addChips}>
                {unbudgeted.map((x) => (
                  <Pressable
                    key={x.id}
                    onPress={() => setOpen(x)}
                    accessibilityRole="button"
                    accessibilityLabel={`Add a budget for ${x.name}`}
                    testID={`budget-add-${x.id}`}
                    style={({ pressed }) => [styles.addChip, { borderColor: c.border, backgroundColor: pressed ? c.backgroundSelected : 'transparent' }]}>
                    <CategoryTile categoryId={x.id} index={catIndex(x.id)} size={26} />
                    <T variant="label">{x.name}</T>
                  </Pressable>
                ))}
              </View>
            </Card>
          )}
          <PeriodNoteCard periodStart={period.start} />
          <QuickAddSpacer />
        </View>
      </Screen>
      <QuickAddButton testID="quick-add" />
      <CategorySheet category={open} period={period} input={input} today={today} onClose={() => setOpen(null)} />
    </View>
  );
}

function leftWords(left: number, available: number, currency: string): string {
  return left < 0 ? `${formatMoney(-left, currency)} over a budget of ${formatMoney(available, currency)}` : `${formatMoney(left, currency)} left of ${formatMoney(available, currency)}`;
}

function Hero({ pb, today, currency, payday }: { pb: PeriodBudget; today: string; currency: string; payday: boolean }) {
  const ended = compareDates(pb.period.end, today) < 0;
  const ahead = compareDates(pb.period.start, today) > 0;
  const used = pb.spent + pb.upcoming;
  const when = ended
    ? 'This period has ended'
    : ahead
      ? `Starts in ${diffDays(today, pb.period.start)} days`
      : pb.daysLeft === 1
        ? payday
          ? 'Payday is tomorrow'
          : 'Last day of the month'
        : payday
          ? `${pb.daysLeft} days to payday`
          : `${pb.daysLeft} days left this month`;
  // A day's amount in whole dirhams, rounded down so following it never overspends.
  const perDay = Math.floor(pb.perDay / 100) * 100;
  const label = `${pb.left < 0 ? `${formatMoney(-pb.left, currency)} over` : `${formatMoney(pb.left, currency)} left`} of ${formatMoney(pb.available, currency)}. ${PACE_WORDS[pb.status]}. ${when}.${
    !ended && !ahead && pb.left > 0 ? ` ${formatMoneyTrim(perDay, currency)} a day to stay on track.` : ''
  } ${periodLabel(pb.period)}.`;
  return (
    <Card testID="budget-hero" style={styles.hero}>
      <View style={styles.heroRow} accessible accessibilityLabel={label}>
        <ProgressRing used={used} available={pb.available} progress={ended || ahead ? null : pb.progress} status={pb.status}>
          <T variant="caption" tone="secondary">
            {pb.left < 0 ? 'Over' : 'Left'}
          </T>
          <T variant="number" tone={pb.left < 0 ? 'negative' : 'default'} style={styles.big} maxFontSizeMultiplier={1.2} testID="budget-left">
            {formatCompact(Math.abs(pb.left))}
          </T>
          <T variant="caption" tone="secondary" maxFontSizeMultiplier={1.2}>
            {`of ${currency} ${formatCompact(pb.available)}`}
          </T>
        </ProgressRing>
        <View style={styles.heroSide}>
          <PaceChip status={pb.status} testID="budget-pace" />
          <T variant="label" style={styles.heroDays}>
            {when}
          </T>
          {!ended && !ahead && pb.left > 0 && (
            <T variant="caption" tone="secondary">
              <T variant="caption" style={{ fontWeight: '700' }}>{`${formatMoneyTrim(perDay, currency)} a day`}</T> to stay on track
            </T>
          )}
          <T variant="caption" tone="secondary">
            {periodLabel(pb.period)}
          </T>
        </View>
      </View>
    </Card>
  );
}

function LeftToPlan({ pb, currency, onPlan }: { pb: PeriodBudget; currency: string; onPlan: () => void }) {
  const c = useTheme();
  const col = usePlanColors();
  if (pb.income <= 0) return null;
  const free = Math.max(0, pb.leftToPlan);
  const parts = [
    { key: 'bills', label: 'Bills', value: pb.bills, color: col.bills },
    { key: 'budgets', label: 'Budgets', value: pb.budgeted, color: col.budgets },
    { key: 'goals', label: 'Goals', value: pb.goals, color: col.goals },
    { key: 'free', label: pb.leftToPlan < 0 ? 'Over' : 'Free', value: free, color: col.free },
  ];
  const over = pb.leftToPlan < 0;
  const label = `Left to plan: ${over ? `${formatMoney(-pb.leftToPlan, currency)} more planned than` : formatMoney(pb.leftToPlan, currency) + ' of'} ${formatMoney(pb.income, currency)} income. Bills ${formatMoney(pb.bills, currency)}, budgets ${formatMoney(pb.budgeted, currency)}, goals ${formatMoney(pb.goals, currency)}.`;
  return (
    <Card testID="budget-left-to-plan" style={styles.group}>
      <View style={styles.rowCenter}>
        <T variant="heading" style={styles.flex}>
          Left to plan
        </T>
        <Pressable onPress={onPlan} accessibilityRole="button" accessibilityLabel="Plan it" testID="budget-plan-it" hitSlop={10} style={styles.link}>
          <T variant="label" tone="accent">
            Plan it ›
          </T>
        </Pressable>
      </View>
      <View accessible accessibilityLabel={label} style={styles.group}>
        <T variant="caption" tone="secondary">
          <T variant="heading" tone={over ? 'negative' : 'accent'} style={styles.ltp}>
            {over ? `${formatMoneyTrim(-pb.leftToPlan, currency)} over` : formatMoneyTrim(pb.leftToPlan, currency)}
          </T>
          {` of ${formatMoneyTrim(pb.income, currency)} income`}
        </T>
        <StackBar parts={parts} />
        <View style={styles.legend}>
          {parts.map((p) => (
            <View key={p.key} style={styles.legendItem}>
              <View
                style={[
                  styles.swatch,
                  p.key === 'free' ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textSecondary } : { backgroundColor: p.color },
                ]}
              />
              <T variant="caption">{`${p.label} ${formatCompact(p.key === 'free' ? Math.abs(pb.leftToPlan) : p.value)}`}</T>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

function CategoryRow({
  cb,
  index,
  progress,
  currency,
  divider,
  onPress,
  first,
  last,
  onMove,
  onLongPress,
}: {
  cb: CategoryBudget;
  index: number;
  progress: number;
  currency: string;
  divider: boolean;
  onPress: () => void;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  /** Offers Move up / Move down (only when the group has more than one category). */
  onLongPress?: () => void;
}) {
  const c = useTheme();
  const words = cb.left < 0 ? `${currency} ${formatCompact(-cb.left)} over ${formatCompact(cb.available)}` : `${currency} ${formatCompact(cb.left)} left of ${formatCompact(cb.available)}`;
  const extra = [
    cb.upcoming > 0 ? `${formatMoney(cb.upcoming, currency)} still to come` : null,
    cb.carried !== 0 ? `${formatMoney(cb.carried, currency)} carried over` : null,
  ].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${cb.name}: ${leftWords(cb.left, cb.available, currency)}, spent ${formatMoney(cb.spent, currency)}. ${PACE_WORDS[cb.status]}.${extra.length ? ' ' + extra.join(', ') + '.' : ''}`}
      accessibilityHint="Opens the budget for this category"
      accessibilityActions={onLongPress ? [...(first ? [] : [{ name: 'moveUp', label: 'Move up' }]), ...(last ? [] : [{ name: 'moveDown', label: 'Move down' }])] : undefined}
      onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
      onLongPress={onLongPress}
      delayLongPress={400}
      testID={`budget-cat-${cb.categoryId}`}
      style={({ pressed }) => [styles.catRow, divider && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }, pressed && { opacity: 0.7 }]}>
      <CategoryTile categoryId={cb.categoryId} index={index} />
      <View style={styles.flex}>
        <View style={styles.rowCenter}>
          <T variant="label" style={styles.flex} numberOfLines={1}>
            {cb.name}
          </T>
          <PaceChip status={cb.status} compact />
        </View>
        <T variant="caption" tone={cb.left < 0 ? 'negative' : 'secondary'}>
          {words}
          {cb.carried !== 0 ? ` · ${cb.carried > 0 ? '+' : ''}${formatCompact(cb.carried)} carried` : ''}
        </T>
        <PaceBar spent={cb.spent} upcoming={cb.upcoming} available={cb.available} progress={progress > 0 && progress < 1 ? progress : null} status={cb.status} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: Spacing.three },
  stepper: { flexDirection: 'row', gap: Spacing.two },
  stepBtn: { width: 44, height: 44, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { padding: 20 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, flexWrap: 'wrap' },
  heroSide: { flex: 1, minWidth: 150, gap: Spacing.one },
  heroDays: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  big: { fontSize: 28, lineHeight: 34, fontWeight: '800' },
  group: { gap: Spacing.two },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  link: { minHeight: 44, justifyContent: 'center' },
  ltp: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  catRow: { flexDirection: 'row', gap: Spacing.three, paddingVertical: Spacing.two, alignItems: 'flex-start' },
  addChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44, paddingLeft: 6, paddingRight: 12, borderRadius: Radius.pill, borderWidth: 1 },
});
