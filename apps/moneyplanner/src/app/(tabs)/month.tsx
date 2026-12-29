// The Month tab: a calendar on the coloured field (gold is payday, a dot is a day with something on it), what happens
// on each day, and what is free at the end. ‹ › and swipes move between months; tapping a day shows only that day.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, Card, FieldButton, Pill, Screen, ScreenHeader, T } from '@/components/ui';
import { hiddenFromA11y } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput } from '@/data/DataProvider';
import { categoryLimits, monthBalances, monthSummary, occurrencesInRange, salaryOf } from '@/engine';
import { LineIcon, StackBar, usePlanColors } from '@/features/budget/visuals';
import { buildMonthItems } from '@/features/dashboard/month-items';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { useToday } from '@/features/dashboard/useToday';
import { MonthGrid } from '@/features/month/MonthGrid';
import { useQuickAdd } from '@/features/quickadd/QuickAdd';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { addMonthKey, formatDate, formatMonth, monthEnd, monthKey, monthStart } from '@/lib/dates';
import { formatCompact, formatMoney, formatMoneyTrim } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

export default function MonthScreen() {
  const { data, loading, error, reload } = usePlanInput();
  if (error && !data) return <ErrorScreen onRetry={reload} />;
  if (!data) return loading ? <LoadingScreen /> : <ErrorScreen onRetry={reload} />;
  return <MonthBody input={data} />;
}

function MonthBody({ input }: { input: PlanInput }) {
  const router = useRouter();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const todayStr = useToday();
  const currentMonth = monthKey(todayStr);
  const [month, setMonthOnly] = useState(currentMonth);
  const [day, setDay] = useState<ISODate | null>(null);
  const setMonth = useCallback((next: string | ((m: string) => string)) => {
    setMonthOnly(next);
    setDay(null);
  }, []);
  const { setDate } = useQuickAdd();
  const planColors = usePlanColors();
  const { currency } = input.settings;
  const money = (v: number) => formatMoney(v, currency);

  const ms = useMemo(() => monthSummary(month, input), [month, input]);
  const limits = useMemo(() => categoryLimits(month, input), [month, input]);
  const balances = useMemo(() => monthBalances(month, input, todayStr), [month, input, todayStr]);
  const items = useMemo(
    () => buildMonthItems(occurrencesInRange(input.recurring, input.overrides, monthStart(month), monthEnd(month)), input.transactions, monthStart(month), monthEnd(month), input),
    [month, input],
  );

  // Swipe left for the next month, right for the previous one (the stepper buttons stay).
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < 60) return;
        setMonth((m) => addMonthKey(m, g.dx < 0 ? 1 : -1));
      },
    }),
  );

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    AccessibilityInfo.announceForAccessibility(formatMonth(month));
  }, [month]);

  const newDate = month === currentMonth ? todayStr : monthStart(month);

  // "Add" in the tab bar starts on the month (or the day) shown here.
  const addOn = day ?? (month === currentMonth ? undefined : newDate);
  useFocusEffect(
    useCallback(() => {
      setDate(addOn);
      return () => setDate(undefined);
    }, [setDate, addOn]),
  );

  // Payday: the days the biggest regular income arrives.
  const paydays = useMemo(() => {
    const salary = salaryOf(input.recurring, monthEnd(month)) ?? salaryOf(input.recurring, monthStart(month));
    if (!salary) return new Set<ISODate>();
    return new Set(occurrencesInRange([salary], input.overrides, monthStart(month), monthEnd(month)).map((o) => o.date));
  }, [input, month]);
  const busy = useMemo(() => new Set(items.map((it) => it.date)), [items]);
  const rows = items.map((it, i) => ({ it, i })).filter(({ it }) => day == null || it.date === day);

  const parts = [
    { key: 'recurring', label: 'Regular costs', value: ms.recurringCosts, color: planColors.bills },
    { key: 'oneTime', label: 'One-time costs', value: ms.oneTimeCosts, color: planColors.goals },
    { key: 'debts', label: 'Debt payments', value: ms.debtPayments, color: planColors.debts },
    { key: 'cheques', label: 'Cheques', value: ms.cheques, color: planColors.cheques },
    { key: 'free', label: 'Free', value: Math.max(0, ms.freeMoney), color: planColors.free },
  ];

  const hero = (
    <View {...swipe.panHandlers} testID="month-swipe-area">
      <ScreenHeader
        onField
        title={formatMonth(month)}
        small={width < 360}
        right={
          <View style={styles.stepper}>
            <FieldButton onPress={() => router.push('/search')} label="Search everything you've added" testID="month-search">
              <LineIcon name="search" color={c.fieldInk} />
            </FieldButton>
            <FieldButton onPress={() => setMonth(addMonthKey(month, -1))} label="Previous month" testID="month-prev">
              <LineIcon name="left" color={c.fieldInk} />
            </FieldButton>
            <FieldButton onPress={() => setMonth(addMonthKey(month, 1))} label="Next month" testID="month-next">
              <LineIcon name="right" color={c.fieldInk} />
            </FieldButton>
          </View>
        }
      />
      <MonthGrid month={month} today={todayStr} paydays={paydays} busy={busy} picked={day} onPick={setDay} />
    </View>
  );

  return (
    <Screen testID="month-screen" hero={hero}>
      <View {...swipe.panHandlers} style={styles.body}>
        <View>
          <View style={styles.listHead}>
            <T variant="heading" style={styles.flex}>
              {day ? formatDate(day) : month === currentMonth ? 'This month' : formatMonth(month)}
            </T>
            {day ? (
              <Pressable onPress={() => setDay(null)} accessibilityRole="button" accessibilityLabel="Show all days" testID="month-show-all" style={styles.link}>
                <T variant="label" tone="accent">
                  Show all
                </T>
              </Pressable>
            ) : month !== currentMonth ? (
              <Pressable onPress={() => setMonth(currentMonth)} accessibilityRole="button" accessibilityLabel="Today" accessibilityHint="Jump to the current month" testID="month-today" style={styles.link}>
                <T variant="label" tone="accent">
                  Back to today
                </T>
              </Pressable>
            ) : null}
          </View>
          {rows.length === 0 ? (
            <T tone="secondary" style={styles.none} testID="month-empty">
              {day ? 'Nothing planned on this day.' : 'Nothing in this month yet.'}
            </T>
          ) : (
            rows.map(({ it, i }) => {
              const sub = [formatDate(it.date), ...it.badges].join(' · ');
              return (
                <Pressable
                  key={it.key}
                  onPress={() => router.push(it.href as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`${it.title}, ${it.kind === 'cost' ? 'cost' : 'income'} ${money(it.amount)}, ${sub}`}
                  testID={`month-item-${i}`}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
                  <View style={styles.flex}>
                    <T numberOfLines={2} style={{ fontWeight: '500' }}>
                      {it.title}
                    </T>
                    <View style={styles.when}>
                      <T variant="caption" tone="secondary">
                        {formatDate(it.date)}
                      </T>
                      {it.badges.map((b) => (
                        <Pill key={b} label={b} tone={b === 'Paid' ? 'positive' : b === 'Moved' ? 'accent' : 'warning'} />
                      ))}
                    </View>
                  </View>
                  <T variant="number" tone={it.kind === 'cost' ? 'default' : 'positive'}>
                    {it.kind === 'cost' ? '' : '+'}
                    {formatMoneyTrim(it.amount, currency).slice(currency.length + 1)}
                  </T>
                </Pressable>
              );
            })
          )}
          <View style={styles.add}>
            <Button label="Add one-time item" variant="secondary" onPress={() => router.push(`/transaction/new?date=${day ?? newDate}`)} testID="month-add-item" />
          </View>
        </View>

        <Card testID="month-summary" style={styles.free}>
          <View style={styles.freeTop} accessible accessibilityLabel={`Free money: ${money(ms.freeMoney)}`} testID="month-free">
            <T variant="heading" style={styles.flex}>
              {month === currentMonth ? 'Free this month' : 'Free in the month'}
            </T>
            <T variant="heading" tone={ms.freeMoney < 0 ? 'negative' : 'default'} style={styles.tabular}>
              {formatCompact(ms.freeMoney)}
            </T>
          </View>
          <StackBar parts={parts} height={12} />
          <View>
            <Line label="Income" value={money(ms.totalIncome)} testID="month-income" spoken="Total income" />
            <Line label="Regular costs" value={money(ms.recurringCosts)} swatch={planColors.bills} />
            <Line label="One-time costs" value={money(ms.oneTimeCosts)} swatch={planColors.goals} />
            {ms.debtPayments > 0 ? <Line label="Debt payments" value={money(ms.debtPayments)} swatch={planColors.debts} testID="month-debts" /> : null}
            {ms.cheques > 0 ? <Line label="Cheques" value={money(ms.cheques)} swatch={planColors.cheques} testID="month-cheques" /> : null}
            <Line label="Spent in total" value={`${money(ms.totalSpend)}${ms.spentPct == null ? '' : ` (${ms.spentPct.toFixed(1)}%)`}`} testID="month-spent" spoken="Total spend" />
            {ms.paidToCards > 0 ? <Line label="Paid to cards" value={money(ms.paidToCards)} testID="month-paid-to-cards" /> : null}
            <Line label="Balance at the start" value={money(balances.opening)} testID="month-opening" spoken="Opening balance" />
            <Line label={balances.projected ? 'Expected at the end' : 'Balance at the end'} value={money(balances.closing)} testID="month-closing" spoken={`Closing balance${balances.projected ? ', projected' : ''}`} />
          </View>
          {ms.paidToCards > 0 ? (
            <T variant="caption" tone="secondary">
              Card purchases count as spending when you make them; paying the card only settles it, so it is not counted again.
            </T>
          ) : null}
        </Card>

        {limits.length > 0 && (
          <Card style={styles.limits} testID="month-limits">
            <T variant="heading" accessibilityRole="header">
              Limits
            </T>
            {limits.map((l, i) => {
              const tone = l.pct >= 100 ? c.negative : l.pct >= 80 ? c.warning : c.accent;
              const status = l.over ? `${money(l.spent - l.limit)} over` : `${money(l.left)} left`;
              return (
                <View key={l.categoryId} style={styles.limitRow} testID={`month-limit-${i}`} accessible accessibilityLabel={`${l.name}: spent ${money(l.spent)} of ${money(l.limit)}, ${status}`}>
                  <View style={styles.freeTop}>
                    <T numberOfLines={2} style={styles.flex}>
                      {l.name}
                    </T>
                    <T variant="number" style={l.pct >= 80 ? { color: tone } : undefined}>
                      {status}
                    </T>
                  </View>
                  <View style={[styles.track, { backgroundColor: c.backgroundSelected }]}>
                    <View style={{ width: `${Math.min(100, l.pct)}%`, height: '100%', backgroundColor: tone, borderRadius: Radius.sm }} />
                  </View>
                  <T variant="caption" tone="secondary">{`${money(l.spent)} of ${money(l.limit)} · ${l.pct}%`}</T>
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </Screen>
  );
}

function Line({ label, value, swatch, testID, spoken }: { label: string; value: string; swatch?: string; testID?: string; spoken?: string }) {
  const big = useBigText();
  return (
    <View style={[styles.line, big && styles.lineBig]} accessible accessibilityLabel={`${spoken ?? label}: ${value}`} testID={testID}>
      {swatch ? <View style={[styles.swatch, { backgroundColor: swatch }]} {...hiddenFromA11y} /> : null}
      <T variant="label" tone="secondary" style={[{ fontWeight: '400' }, big ? { flexGrow: 1 } : { flex: 1 }]}>
        {label}
      </T>
      <T variant="label" style={styles.tabular}>
        {value}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: Spacing.four },
  stepper: { flexDirection: 'row', gap: Spacing.two },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
  link: { minHeight: 44, justifyContent: 'center' },
  none: { paddingVertical: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 62, paddingVertical: Spacing.one },
  when: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  add: { marginTop: Spacing.two },
  free: { gap: 14, padding: 20 },
  // The amount goes to the next line when both don't fit.
  lineBig: { flexWrap: 'wrap' },
  freeTop: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  tabular: { fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 30 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  limits: { gap: Spacing.three, padding: 20 },
  limitRow: { gap: Spacing.one },
  track: { height: 8, borderRadius: Radius.sm, overflow: 'hidden' },
});
