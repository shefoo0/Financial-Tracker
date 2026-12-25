// First-time budget setup (design/budget/setup.png): 3 short steps, each with Skip. 1 the period (payday to payday
// or calendar month), 2 the amounts (old monthly limits filled in; Pro fills the rest from the last 3 months in one
// tap), 3 done. "Plan it" on the Budget tab opens step 2 (?step=amounts).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, Segmented, T } from '@/components/ui';
import { withAlpha } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import { DEFAULT_GROUPS } from '@/data/defaults';
import { budgetAmount, budgetPeriodFor, groupOf, paydayView, periodBudget, periodStartDay, suggestBudget, type BudgetPeriod } from '@/engine';
import { SafeAfterBudgetsEditor } from '@/features/edit/editors';
import { AmountInput } from '@/features/budget/AmountInput';
import { ProBadge } from '@/features/budget/CategorySheet';
import { periodLabel } from '@/features/budget/labels';
import { budgetWrites } from '@/features/budget/save';
import { CategoryTile, LineIcon } from '@/features/budget/visuals';
import { useToday } from '@/features/dashboard/useToday';
import { showPro } from '@/features/pro/showPro';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { formatCompact, formatMoney, formatMoneyTrim } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { Budget, BudgetPeriodKind, Category, Fils, PlanInput } from '@/types';

type Step = 1 | 2 | 3;
const TITLES: Record<Step, string> = { 1: 'Your period', 2: 'Set amounts', 3: 'All set' };

export default function BudgetSetup() {
  const { data, error, reload } = usePlanInput();
  const { step } = useLocalSearchParams<{ step?: string }>();
  if (!data) {
    return (
      <Screen testID="budget-setup-screen">
        <Stack.Screen options={{ title: 'Budget setup' }} />
        {error ? <EmptyState title="Could not load your plan" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="budget-setup-retry" />} /> : <T tone="secondary">Loading…</T>}
      </Screen>
    );
  }
  return <SetupBody input={data} start={step === 'amounts' ? 2 : 1} />;
}

function SetupBody({ input, start }: { input: PlanInput; start: Step }) {
  const c = useTheme();
  const today = useToday();
  const { isPro } = usePro();
  const { currency } = input.settings;
  const [step, setStep] = useState<Step>(start);
  const [kind, setKind] = useState<BudgetPeriodKind>(input.settings.budgetPeriod);
  const [saving, setSaving] = useState(false);

  // The period with the chosen kind (the setting is saved when leaving step 1).
  const withKind = useMemo(() => ({ ...input, settings: { ...input.settings, budgetPeriod: kind } }), [input, kind]);
  const period = useMemo(() => budgetPeriodFor(today, withKind), [today, withKind]);
  const paydayKnown = periodStartDay({ ...withKind, settings: { ...withKind.settings, budgetPeriod: 'payday' } }) != null;

  const cats = useMemo(() => input.categories.filter((x) => x.kind === 'cost' && !x.archived).sort((a, b) => a.sort - b.sort), [input.categories]);
  const groups = input.categoryGroups ?? DEFAULT_GROUPS;
  const isBill = (x: Category) => groupOf(x, groups) !== 'everyday';
  const big = useBigText();
  const [showAll, setShowAll] = useState(false);

  const [drafts, setDrafts] = useState<Record<string, Fils | null>>(() =>
    Object.fromEntries(cats.map((x) => [x.id, budgetAmount(x, period.start, input.budgets)])),
  );
  // The period the drafts were read for: choosing the other period kind in step 1 reads them again.
  const [draftsStart, setDraftsStart] = useState(period.start);
  const [fillKey, setFillKey] = useState(0);
  const suggestions = useMemo(() => Object.fromEntries(cats.map((x) => [x.id, suggestBudget(x.id, period, withKind, today)])), [cats, period, withKind, today]);

  // Left to plan with the drafts in place.
  const draftRows = (p: BudgetPeriod): Budget[] => cats.map((x) => ({ categoryId: x.id, periodStart: p.start, amount: drafts[x.id] ?? 0 }));
  const preview = useMemo(
    () => periodBudget({ ...withKind, budgets: [...(withKind.budgets ?? []), ...draftRows(period)] }, today, period),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withKind, drafts, period, today],
  );

  const saveSettings = useRepoMutation((r, k: BudgetPeriodKind) => r.updateSettings({ budgetPeriod: k }));
  const saveBudgets = useRepoMutation(async (r, rows: Budget[]) => {
    for (const b of rows) await r.setBudget(b);
  });

  const next = async () => {
    setSaving(true);
    try {
      if (step === 1) {
        if (kind !== input.settings.budgetPeriod) await saveSettings(kind);
        if (period.start !== draftsStart) {
          setDrafts(Object.fromEntries(cats.map((x) => [x.id, budgetAmount(x, period.start, input.budgets)])));
          setDraftsStart(period.start);
          setFillKey((k) => k + 1);
        }
      } else if (step === 2) {
        const rows = cats.flatMap((x) => {
          const now = budgetAmount(x, period.start, withKind.budgets);
          const want = drafts[x.id] && drafts[x.id]! > 0 ? drafts[x.id]! : null;
          return want === now ? [] : budgetWrites(x, period, want ?? 0, withKind, today);
        });
        if (rows.length) await saveBudgets(rows);
      }
      const to = (step + 1) as Step;
      setStep(to);
      AccessibilityInfo.announceForAccessibility(`Step ${to} of 3: ${TITLES[to]}`);
    } catch {
      Alert.alert('Could not save', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };
  const skip = () => {
    // A period picked and then skipped was not saved, so the amounts must not be for it either.
    if (step === 1) setKind(input.settings.budgetPeriod);
    setStep((step + 1) as Step);
  };

  const fill = () => {
    if (!isPro) return showPro();
    setDrafts((d) => {
      const n = { ...d };
      for (const x of cats) {
        const s = suggestions[x.id];
        if ((n[x.id] == null || n[x.id] === 0) && s.average3 != null && !isBill(x)) n[x.id] = s.average3;
      }
      return n;
    });
    setFillKey((k) => k + 1);
    AccessibilityInfo.announceForAccessibility('Filled from your last 3 months');
  };

  const hintOf = (x: Category) => {
    const s = suggestions[x.id];
    if (x.monthlyLimit && !(input.budgets ?? []).some((b) => b.categoryId === x.id)) return 'your old limit';
    if (isPro && s.average3 != null) return `average ${formatCompact(s.average3)}`;
    if (s.lastPeriod > 0) return `spent ${formatCompact(s.lastPeriod)} last period`;
    return 'no spending yet';
  };

  const shown = showAll ? cats : cats.filter((x) => !isBill(x) || (drafts[x.id] ?? 0) > 0);
  const hidden = cats.length - shown.length;

  return (
    <Screen
      testID="budget-setup-screen"
      footer={
        <Button label={step === 3 ? 'See my budget' : saving ? 'Saving…' : 'Next'} onPress={step === 3 ? () => router.back() : next} disabled={saving} testID="budget-setup-next" />
      }>
      <Stack.Screen options={{ title: 'Budget setup' }} />
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.flex}>
            <T variant="label" tone="secondary">{`Step ${step} of 3`}</T>
            <T variant="title" accessibilityRole="header">
              {TITLES[step]}
            </T>
          </View>
          {step < 3 && (
            <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip this step" testID="budget-setup-skip" style={styles.skip} hitSlop={8}>
              <T variant="label" tone="accent">
                Skip
              </T>
            </Pressable>
          )}
        </View>
        <View style={styles.dots} accessible={false}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.dot, n === step && styles.dotOn, { backgroundColor: n === step ? c.accent : c.backgroundSelected }]} />
          ))}
        </View>

        {step === 1 && (
          <>
            <Card>
              <T>How long is one budget?</T>
              <Segmented
                label="Budget period"
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'payday', label: 'Payday to payday' },
                  { value: 'month', label: 'Calendar month' },
                ]}
                testID="budget-setup-period"
              />
              <T variant="caption" tone="secondary" testID="budget-setup-period-now">
                {`This period: ${periodLabel(period)}`}
              </T>
              {kind === 'payday' && !paydayKnown && (
                <T variant="caption" tone="warning">
                  Add your salary in Plan to start periods on payday. Until then they follow the calendar month.
                </T>
              )}
            </Card>
            <T variant="caption" tone="secondary">
              A budget from payday to payday follows the money you really have between salaries. You can change this later in Settings → Money.
            </T>
          </>
        )}

        {step === 2 && (
          <>
            <Card style={styles.rowCard}>
              <View style={[styles.okTile, { backgroundColor: withAlpha(c.positive, 0.14) }]}>
                <LineIcon name="check" color={c.positive} />
              </View>
              <T variant="caption" tone="secondary" style={styles.flex}>
                <T variant="caption" style={{ fontWeight: '700' }}>
                  Bills are done for you.
                </T>{' '}
                Rent, DEWA, school fees and instalments come from your plan.
              </T>
            </Card>
            <Pressable
              onPress={fill}
              accessibilityRole="button"
              accessibilityLabel={isPro ? 'Fill from my last 3 months. Averages rounded to 50.' : 'Fill from my last 3 months, a Pro feature. Opens Pro.'}
              testID="budget-setup-fill"
              style={({ pressed }) => [styles.fill, { borderColor: withAlpha(c.accent, 0.5), backgroundColor: pressed ? c.backgroundSelected : c.soft }]}>
              <View style={styles.flex}>
                <View style={styles.rowCenter}>
                  <T variant="label">Fill from my last 3 months</T>
                  {!isPro && <ProBadge />}
                </View>
                <T variant="caption" tone="secondary">{`Averages rounded to ${currency} 50`}</T>
              </View>
              <View style={[styles.fillBtn, { backgroundColor: c.accent }]}>
                <T variant="label" style={{ color: c.background }}>
                  Fill
                </T>
              </View>
            </Pressable>

            <Card style={styles.list}>
              {shown.map((x, i) => (
                <View key={x.id} style={[styles.catRow, i > 0 && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                  <CategoryTile categoryId={x.id} index={input.categories.findIndex((y) => y.id === x.id)} />
                  <View style={[styles.catName, big && styles.catNameBig]}>
                    <T variant="label" numberOfLines={2}>
                      {x.name}
                    </T>
                    <T variant="caption" tone="secondary">
                      {hintOf(x)}
                    </T>
                  </View>
                  {/* On a narrow phone the amount moves under the name instead of squeezing it. */}
                  <View style={styles.amountCell}>
                  <AmountInput
                    key={`${x.id}-${fillKey}`}
                    value={drafts[x.id] ?? null}
                    onChange={(v) => setDrafts((d) => ({ ...d, [x.id]: v }))}
                    currency={currency}
                    accessibilityLabel={`${x.name} budget (${currency})`}
                    testID={`budget-setup-amount-${x.id}`}
                  />
                  </View>
                </View>
              ))}
              {hidden > 0 && (
                <Button label={`Show ${hidden} more categories`} variant="plain" onPress={() => setShowAll(true)} testID="budget-setup-show-all" />
              )}
            </Card>
            <LeftLine value={preview.leftToPlan} income={preview.income} currency={currency} />
          </>
        )}

        {step === 3 && (
          <Card testID="budget-setup-done" style={styles.done}>
            <View style={[styles.okBig, { backgroundColor: withAlpha(c.positive, 0.14) }]}>
              <LineIcon name="check" size={32} color={c.positive} strokeWidth={2.6} />
            </View>
            <T variant="heading" accessibilityRole="header">Your budget is ready</T>
            <T tone="secondary" style={styles.center}>
              {preview.categories.length > 0
                ? `${preview.categories.length} ${preview.categories.length === 1 ? 'category has' : 'categories have'} a budget: ${formatMoney(preview.available, currency)} for ${periodLabel(period)}. A tick on every bar shows where you should be today.`
                : 'No category has a budget yet. Tap any category on the Budget tab to give it one.'}
            </T>
          </Card>
        )}
        {step === 3 && preview.categories.length > 0 && <SafeChoice input={input} />}
      </View>
    </Screen>
  );
}

/** Asked once the budgets exist: does Safe to spend on Home keep this money apart? Shows the number it gives. */
function SafeChoice({ input }: { input: PlanInput }) {
  const today = useToday();
  const safe = useMemo(() => paydayView(input, today).safeToSpend, [input, today]);
  return (
    <Card testID="budget-setup-safe">
      <SafeAfterBudgetsEditor settings={input.settings} testID="budget-setup-safe-toggle" />
      <View accessibilityLiveRegion="polite">
        <T variant="label" testID="budget-setup-safe-now">
          {`Safe to spend now: ${formatMoney(safe, input.settings.currency)}`}
        </T>
      </View>
      <T variant="caption" tone="secondary">
        You can change this any time on Home, in How it adds up.
      </T>
    </Card>
  );
}

function LeftLine({ value, income, currency }: { value: Fils; income: Fils; currency: string }) {
  if (income <= 0) return null;
  const over = value < 0;
  return (
    <T tone="secondary" style={styles.center} testID="budget-setup-left">
      {over ? 'Planned more than your income by: ' : 'Left to plan after this: '}
      <T tone={over ? 'negative' : 'accent'} style={{ fontWeight: '800' }}>
        {formatMoneyTrim(Math.abs(value), currency)}
      </T>
    </T>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { width: 26 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  okTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  fill: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 1.5 },
  fillBtn: { minHeight: 44, paddingHorizontal: 20, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  list: { paddingVertical: Spacing.one, gap: 0 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.three, rowGap: Spacing.two, paddingVertical: Spacing.two },
  catNameBig: { minWidth: 200 },
  catName: { flex: 1, minWidth: 110 },
  amountCell: { marginLeft: 'auto' },
  done: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  okBig: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
