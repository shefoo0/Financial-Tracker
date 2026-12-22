// The category budget sheet (design/budget/sheet.png): the amount, suggestions from past spending (Pro), the last
// 6 periods against the budget, the group, the 80%/over alerts, and carrying over what's left (Pro). Saving writes from the shown period.
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Button, MoneyField, SelectField, Sheet, T, ToggleRow } from '@/components/ui';
import { hiddenFromA11y, withAlpha } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { DEFAULT_GROUPS } from '@/data/defaults';
import { useRepoMutation } from '@/data/DataProvider';
import { budgetAmount, categoryHistory, groupOf, suggestBudget, type BudgetPeriod } from '@/engine';
import { showPro } from '@/features/pro/showPro';
import { useTheme } from '@/hooks/use-theme';
import { MONTHS, parseISODate } from '@/lib/dates';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { Budget, Category, Fils, ISODate, PlanInput, Rollover } from '@/types';

import { budgetWrites, categoryWithBudgetSettings } from './save';
import { LineIcon } from './visuals';

export function CategorySheet({
  category,
  period,
  input,
  today,
  onClose,
}: {
  category: Category | null;
  period: BudgetPeriod;
  input: PlanInput;
  today: ISODate;
  onClose: () => void;
}) {
  return (
    <Sheet visible={category != null} onClose={onClose} title={category?.name} testID="budget-sheet">
      {category && <SheetBody key={category.id + period.start} category={category} period={period} input={input} today={today} onClose={onClose} />}
    </Sheet>
  );
}

function SheetBody({ category, period, input, today, onClose }: { category: Category; period: BudgetPeriod; input: PlanInput; today: ISODate; onClose: () => void }) {
  const c = useTheme();
  const { isPro } = usePro();
  const { currency } = input.settings;
  const current = budgetAmount(category, period.start, input.budgets);
  const [amount, setAmount] = useState<Fils | null>(current);
  const groups = input.categoryGroups ?? DEFAULT_GROUPS;
  // The Pro screen opens below a sheet, so close it first.
  const unlock = () => {
    onClose();
    showPro();
  };
  const [groupId, setGroupId] = useState(groupOf(category, groups));
  const [rollover, setRollover] = useState<Rollover>(category.rollover ?? 'off');
  const muted = input.settings.budgetAlertsMuted ?? [];
  const [alertsOn, setAlertsOn] = useState(!muted.includes(category.id));
  const [saving, setSaving] = useState(false);
  // The field keeps its own text: a new key shows an amount picked from a suggestion.
  const [fieldKey, setFieldKey] = useState(0);

  const suggestion = useMemo(() => suggestBudget(category.id, period, input, today), [category.id, period, input, today]);
  const history = useMemo(() => categoryHistory(category.id, period, input, today), [category.id, period, input, today]);

  const save = useRepoMutation(async (r, budgets: Budget[], cat: Category | null, mutedNext: string[] | null) => {
    for (const b of budgets) await r.setBudget(b);
    if (cat) await r.upsertCategory(cat);
    if (mutedNext) await r.updateSettings({ budgetAlertsMuted: mutedNext });
  });

  const submit = async (value: Fils | null) => {
    setSaving(true);
    try {
      const next = categoryWithBudgetSettings(category, groupId, rollover, period);
      const changed = next.groupId !== groupOf(category, groups) || (next.rollover ?? 'off') !== (category.rollover ?? 'off');
      const writes = value === current ? [] : budgetWrites(category, period, value ?? 0, input, today);
      const mutedNext = alertsOn === !muted.includes(category.id) ? null : alertsOn ? muted.filter((id) => id !== category.id) : [...muted, category.id];
      await save(writes, changed ? next : null, mutedNext);
      AccessibilityInfo.announceForAccessibility(value ? `Budget saved: ${formatMoney(value, currency)}` : 'Budget removed');
      onClose();
    } catch {
      Alert.alert('Could not save the budget', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const suggestions: { label: string; value: Fils }[] = [];
  if (suggestion.lastPeriod > 0) suggestions.push({ label: 'Last period', value: suggestion.lastPeriod });
  if (suggestion.average3 != null) suggestions.push({ label: '3-month average', value: suggestion.average3 });

  return (
    <View style={styles.body}>
      <MoneyField key={fieldKey} label="Budget each period" value={amount} onChange={setAmount} currency={currency} testID="budget-sheet-amount" hint="Repeats every period until you change it." />

      {suggestions.length > 0 && (
        <View style={styles.chips} testID="budget-sheet-suggestions">
          {suggestions.map((s) => {
            // "Last period" is free (the 6-period chart shows it anyway); the 3-month average is Pro.
            const locked = !isPro && s.label !== 'Last period';
            return (
              <Pressable
                key={s.label}
                onPress={() => {
                  if (locked) return unlock();
                  setAmount(s.value);
                  setFieldKey((k) => k + 1);
                }}
                accessibilityRole="button"
                accessibilityLabel={locked ? `${s.label}, a Pro feature. Opens Pro.` : `Use ${s.label.toLowerCase()}: ${formatMoney(s.value, currency)}`}
                testID={`budget-sheet-suggest-${s.label === 'Last period' ? 'last' : 'average'}`}
                style={({ pressed }) => [styles.sugg, { borderColor: c.border, backgroundColor: pressed ? c.backgroundSelected : 'transparent' }]}>
                <T variant="caption" tone="secondary">
                  {s.label}
                </T>
                <T variant="label">{locked ? '•••' : formatMoneyTrim(s.value, currency)}</T>
                {locked && <ProBadge />}
              </Pressable>
            );
          })}
        </View>
      )}

      <HistoryChart history={history} currency={currency} />

      <SelectField
        label="Group"
        value={groupId}
        options={[...groups].sort((a, b) => a.sort - b.sort).map((g) => ({ value: g.id, label: g.name }))}
        onChange={setGroupId}
        testID="budget-sheet-group"
      />

      <ToggleRow
        label="Alert me at 80% and when over"
        description="A reminder on the day this category gets close to its budget."
        value={alertsOn}
        onChange={setAlertsOn}
        testID="budget-sheet-alerts"
      />

      {isPro ? (
        <>
          <ToggleRow
            label="Carry over what's left"
            description="What you don't spend is added to the next period."
            value={rollover !== 'off'}
            onChange={(on) => setRollover(on ? 'leftover' : 'off')}
            testID="budget-sheet-rollover"
          />
          {rollover !== 'off' && (
            <ToggleRow
              label="Carry overspending too"
              description="Going over takes it off the next period."
              value={rollover === 'all'}
              onChange={(on) => setRollover(on ? 'all' : 'leftover')}
              testID="budget-sheet-rollover-all"
            />
          )}
        </>
      ) : (
        <Pressable
          onPress={unlock}
          accessibilityRole="button"
          accessibilityLabel="Carry over what's left, a Pro feature. Opens Pro."
          testID="budget-sheet-rollover-pro"
          style={styles.proRow}>
          <View style={{ flex: 1 }}>
            <T>Carry over what&apos;s left</T>
            <T variant="caption" tone="secondary">
              What you don&apos;t spend is added to the next period.
            </T>
          </View>
          <ProBadge />
        </Pressable>
      )}

      <Button label={saving ? 'Saving…' : 'Save'} onPress={() => submit(amount && amount > 0 ? amount : null)} disabled={saving} testID="budget-sheet-save" />
      {current != null && (
        <Button label="Remove budget" variant="plain" onPress={() => submit(null)} disabled={saving} testID="budget-sheet-remove" accessibilityHint="Stops budgeting this category from this period" />
      )}
    </View>
  );
}

export function ProBadge() {
  const c = useTheme();
  return (
    <View style={[styles.pro, { backgroundColor: withAlpha(c.warning, 0.16) }]} {...hiddenFromA11y}>
      <LineIcon name="lock" size={11} color={c.warning} strokeWidth={2.6} />
      <T variant="caption" style={{ color: c.warning, fontWeight: '800', fontSize: 11, lineHeight: 14 }} maxFontSizeMultiplier={1.2}>
        PRO
      </T>
    </View>
  );
}

const CHART_H = 84;

function HistoryChart({ history, currency }: { history: ReturnType<typeof categoryHistory>; currency: string }) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...history.map((h) => Math.max(h.used, h.budget ?? 0)));
  const latestBudget = history[history.length - 1]?.budget ?? null;
  const lineY = latestBudget ? CHART_H - (latestBudget / max) * CHART_H : null;
  const label = history
    .map((h) => {
      const { month } = parseISODate(h.period.start);
      return `${MONTHS[month - 1]}: ${formatMoney(h.used, currency)}${h.budget ? ` of ${formatMoney(h.budget, currency)}` : ''}`;
    })
    .join('; ');
  return (
    <View style={styles.chartWrap} accessible accessibilityLabel={`Last ${history.length} periods. ${label}`} testID="budget-sheet-history">
      <T variant="label" tone="secondary">
        Last {history.length} periods
      </T>
      <View style={{ height: CHART_H }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.bars}>
          {history.map((h, i) => {
            const over = h.budget != null && h.used > h.budget;
            const last = i === history.length - 1;
            return (
              <View key={h.period.start} style={styles.barCol}>
                <View
                  style={{
                    height: Math.max(2, (h.used / max) * CHART_H),
                    borderRadius: 6,
                    backgroundColor: over ? c.negative : last ? c.accent : withAlpha(c.accent, 0.45),
                  }}
                />
              </View>
            );
          })}
        </View>
        {lineY != null && width > 0 && (
          <Svg width={width} height={CHART_H} style={StyleSheet.absoluteFill} {...hiddenFromA11y}>
            <Line x1={0} x2={width} y1={lineY} y2={lineY} stroke={c.textSecondary} strokeWidth={1.5} strokeDasharray="5 4" />
          </Svg>
        )}
      </View>
      <View style={styles.labels} {...hiddenFromA11y}>
        {history.map((h) => (
          <T key={h.period.start} variant="caption" tone="secondary" style={styles.barLabel} maxFontSizeMultiplier={1.2}>
            {MONTHS[parseISODate(h.period.start).month - 1]}
          </T>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  sugg: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44, paddingHorizontal: 12, borderRadius: Radius.pill, borderWidth: 1 },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: Radius.pill },
  proRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 52, paddingVertical: Spacing.two },
  chartWrap: { gap: Spacing.two },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two, height: '100%' },
  labels: { flexDirection: 'row', gap: Spacing.two },
  barCol: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  barLabel: { flex: 1, textAlign: 'center', fontSize: 11 },
});
