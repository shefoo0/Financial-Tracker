// Plan tab: recurring income and costs, with monthly totals.
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, ScreenHeader, SectionHeader, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput } from '@/data/DataProvider';
import { expandRecurring, monthlyEquivalent, stillRunning } from '@/engine';
import { ModuleCards } from '@/features/plan/ModuleCards';
import { describeEnd, describeSchedule } from '@/features/items/schedule';
import { useTheme } from '@/hooks/use-theme';
import { today } from '@/lib/dates';
import { formatCompact, formatMoney, formatMoneyTrim } from '@/lib/money';
import type { Kind, RecurringItem } from '@/types';

const openNew = (kind: Kind) => router.push({ pathname: '/recurring/[id]', params: { id: 'new', kind } });

export default function PlanScreen() {
  const { data, error, reload } = usePlanInput();

  if (!data) {
    return (
      <Screen hero={<ScreenHeader onField title="Plan" />}>
        {error ? (
          <EmptyState title="Couldn't load your plan" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="plan-retry" />} />
        ) : (
          <T tone="secondary">Loading…</T>
        )}
      </Screen>
    );
  }

  const { settings, categories, recurring } = data;
  const currency = settings.currency;
  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;

  if (recurring.length === 0) {
    return (
      <Screen hero={<ScreenHeader onField title="Plan" />}>
        <EmptyState
          title="Plan your regular money"
          message="Recurring items are income and costs that repeat, like your salary, rent, subscriptions or insurance. Add them once and they appear in every month, the dashboard and the forecast."
          action={
            <View style={styles.emptyButtons}>
              <Button label="Add income" onPress={() => openNew('income')} testID="plan-add-income" />
              <Button label="Add cost" variant="secondary" onPress={() => openNew('cost')} testID="plan-add-cost" />
            </View>
          }
        />
        {/* First things first: adding income and costs; debts and cheques come after. */}
        <ModuleCards input={data} />
      </Screen>
    );
  }

  const sections: {
    kind: Kind;
    title: string;
    empty: string;
    testID: string;
  }[] = [
    {
      kind: 'income',
      title: 'Income',
      empty: 'No recurring income yet.',
      testID: 'plan-add-income',
    },
    {
      kind: 'cost',
      title: 'Bills',
      empty: 'No recurring costs yet.',
      testID: 'plan-add-cost',
    },
  ];

  const monthly = (kind: Kind) => recurring.filter((r) => r.kind === kind && stillRunning(r, today())).reduce((sum, r) => sum + monthlyEquivalent(r), 0);
  const hero = (
    <View>
      <ScreenHeader onField title="Plan" />
      <View style={styles.sums}>
        <Sum label="In every month" fils={monthly('income')} currency={currency} testID="plan-total-income" />
        <Sum label="Bills every month" fils={monthly('cost')} currency={currency} testID="plan-total-cost" />
      </View>
    </View>
  );

  return (
    <Screen testID="plan-screen" hero={hero}>
      {sections.map((s) => {
        const items = recurring
          .filter((r) => r.kind === s.kind)
          .map((r) => ({ r, monthly: monthlyEquivalent(r) }))
          .sort((a, b) => Number(stillRunning(b.r, today())) - Number(stillRunning(a.r, today())) || b.monthly - a.monthly || a.r.name.localeCompare(b.r.name));
        return (
          <View key={s.kind} style={styles.section}>
            <SectionHeader title={s.title} />
            {items.length === 0 ? <T tone="secondary">{s.empty}</T> : null}
            {items.length > 0 && (
              <Card flat style={styles.list}>
                {items.map(({ r, monthly }) => (
                  <PlanRow
                    key={r.id}
                    item={r}
                    monthly={monthly}
                    currency={currency}
                    category={categoryName(r.categoryId)}
                  />
                ))}
              </Card>
            )}
            <Button
              label={s.kind === 'income' ? 'Add income' : 'Add cost'}
              variant="secondary"
              onPress={() => openNew(s.kind)}
              testID={s.testID}
            />
          </View>
        );
      })}
      {/* Your own income and costs first; debts, cheques and import below. */}
      <ModuleCards input={data} />
    </Screen>
  );
}

function Sum({ label, fils, currency, testID }: { label: string; fils: number; currency: string; testID: string }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${formatMoney(fils, currency)}`} testID={testID}>
      <T variant="label" style={{ color: c.fieldSub, fontWeight: '400', fontSize: 15 }}>
        {label}
      </T>
      <T variant="title" maxFontSizeMultiplier={1.2} style={{ color: c.fieldInk, fontSize: 32, lineHeight: 42, fontVariant: ['tabular-nums'] }}>
        {formatCompact(fils)}
      </T>
    </View>
  );
}

function PlanRow({
  item,
  monthly,
  currency,
  category,
}: {
  item: RecurringItem;
  monthly: number;
  currency: string;
  category: string | null;
}) {
  const c = useTheme();
  const schedule = describeSchedule(item.schedule, item.startDate);
  const end = describeEnd(item);
  const amount = formatMoney(item.amount, currency);
  const perMonth = `≈ ${formatMoney(monthly, currency)} / month`;
  const lines = [category, schedule, end].filter(Boolean).join(' · ');
  // Instalment progress: payments that have come due so far, out of the total count.
  const done = item.count == null ? null : Math.min(item.count, expandRecurring(item, [], item.startDate, today()).length);
  const progress = item.count != null && done != null ? done / item.count : null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recurring/[id]', params: { id: item.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${amount}, ${schedule}${end ? `, ${end}` : ''}, ${perMonth}`}
      accessibilityHint="Opens the item to edit"
      testID={`plan-item-${item.id}`}
      style={({ pressed }) => [styles.row, (pressed || !stillRunning(item, today())) && { opacity: 0.6 }]}>
      <View style={styles.rowText}>
        <T numberOfLines={2} style={{ fontWeight: '500' }}>
          {item.name}
        </T>
        <T variant="caption" tone="secondary">
          {lines}
        </T>
        {progress != null && (
          <View style={styles.progressRow} accessible accessibilityLabel={`${done} of ${item.count} payments made`}>
            <View style={[styles.track, { backgroundColor: c.backgroundSelected }]}>
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: c.accent,
                    width: `${Math.round(progress * 100)}%`,
                  },
                ]}
              />
            </View>
            <T variant="caption" tone="secondary">
              {done} of {item.count}
            </T>
          </View>
        )}
      </View>
      <View style={styles.rowAmount}>
        <T variant="number" tone={item.kind === 'income' ? 'positive' : 'default'}>
          {item.kind === 'income' ? '+' : ''}
          {formatMoneyTrim(item.amount, currency).slice(currency.length + 1)}
        </T>
        {/* Only when the item doesn't already say it: a monthly amount is its own monthly amount. */}
        {monthly !== item.amount ? (
          <T variant="caption" tone="secondary">{`${formatCompact(monthly)} a month`}</T>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sums: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 40, rowGap: Spacing.two, marginTop: Spacing.three },
  section: { gap: Spacing.two },
  emptyButtons: {
    alignSelf: 'stretch',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  list: { gap: 0 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  track: { flex: 1, height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: 6, borderRadius: Radius.pill },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    minHeight: 62,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowAmount: { alignItems: 'flex-end', flexShrink: 1, maxWidth: '50%' },
});
