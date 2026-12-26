// "Your week" (from Sunday's notification or Home): what was spent from Monday to Sunday without the bills, and what is
// due in the week after. Pro adds the comparison with the usual week and where the money went.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, HeroAmount, IconBadge, Pill, Screen, ScreenHeader, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePlanInput } from '@/data/DataProvider';
import { weekStart, weekToShow, weekView, type WeekView } from '@/engine';
import { AdCard } from '@/features/ads/AdCard';
import { CategoryTile } from '@/features/budget/visuals';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { useToday } from '@/features/dashboard/useToday';
import { againstUsual } from '@/features/week/words';
import { WeekBars } from '@/features/week/WeekBars';
import { useTheme } from '@/hooks/use-theme';
import { addDays, diffDays, formatDate, formatRange, isValidISODate, weekdayName } from '@/lib/dates';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { ISODate, PlanInput } from '@/types';

export default function WeekScreen() {
  const { data, loading, error, reload } = usePlanInput();
  if (!data) return loading && !error ? <LoadingScreen /> : <ErrorScreen onRetry={reload} />;
  return <WeekBody input={data} />;
}

function WeekBody({ input }: { input: PlanInput }) {
  const router = useRouter();
  const c = useTheme();
  const { isPro } = usePro();
  const today = useToday();
  const { of } = useLocalSearchParams<{ of?: string }>();
  // A week that hasn't begun has nothing to show.
  const start = of && isValidISODate(of) && of <= today ? weekStart(of) : weekToShow(input, today);
  const week = useMemo(() => weekView(input, start, today), [input, start, today]);
  const { currency } = input.settings;
  const money = (v: number) => formatMoneyTrim(v, currency).slice(currency.length + 1);

  const nextStart = addDays(start, 7);
  const nextEnd = addDays(start, 13);
  const next = useMemo(
    () => (nextEnd < today ? [] : listUpcoming(input, today, diffDays(today, nextEnd)).filter((u) => u.delayed || u.date >= nextStart)),
    [input, today, nextStart, nextEnd],
  );

  const hero = (
    <View style={styles.hero}>
      <ScreenHeader onField title="Your week" />
      <T variant="label" style={[styles.range, { color: c.fieldSub }]} testID="week-range">
        {formatRange(week.start, week.end)}
      </T>
      <View>
        <T variant="label" style={{ color: c.fieldSub, fontWeight: '400' }}>
          Spent, without bills
        </T>
        <HeroAmount fils={week.total} currency={currency} testID="week-total" />
        {isPro ? (
          <T style={{ color: c.fieldInk }} testID="week-usual">
            {againstUsual(week, currency, week.end > today)}
          </T>
        ) : null}
      </View>
      <WeekBars days={week.days} currency={currency} />
    </View>
  );

  return (
    <Screen testID="week-screen" hero={hero}>
      {week.total === 0 ? (
        <T tone="secondary" testID="week-empty">
          Nothing spent in this week, apart from your bills. Costs you add with + show here.
        </T>
      ) : null}
      {isPro && week.categories.length > 0 ? <Where week={week} input={input} money={money} /> : null}

      {/* An older week, opened from a late notification: the week after it is over too. */}
      {nextEnd < today ? null : (
        <View>
          <T variant="heading" accessibilityRole="header">
            {today >= nextStart ? 'This week' : 'Next week'}
          </T>
          {next.length === 0 ? (
            <T tone="secondary" style={styles.none} testID="week-next-empty">
              Nothing due.
            </T>
          ) : (
            next.map((u, i) => {
              const income = u.kind === 'income';
              const when = dayOf(u.date, today);
              return (
                <Pressable
                  key={u.key}
                  onPress={() => router.push(u.href as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`${u.title}, ${u.delayed ? 'delayed, ' : ''}${when}, ${income ? 'income' : 'cost'} ${formatMoney(u.amount, currency)}`}
                  testID={`week-next-${i}`}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
                  {income ? <IconBadge glyph="↓" color={c.warning} size={40} /> : <CategoryTile categoryId={u.categoryId ?? ''} index={input.categories.findIndex((x) => x.id === u.categoryId)} />}
                  <View style={styles.flex}>
                    <T style={{ fontWeight: '500' }} numberOfLines={2}>
                      {u.title}
                    </T>
                    <T variant="caption" tone={u.delayed ? 'warning' : 'secondary'}>
                      {u.delayed ? `Delayed, ${u.when}` : when}
                    </T>
                  </View>
                  <T variant="number" tone={income ? 'positive' : 'default'}>
                    {income ? '+' : ''}
                    {money(u.amount)}
                  </T>
                </Pressable>
              );
            })
          )}
        </View>
      )}

      {isPro ? null : (
        <Card style={styles.pro} testID="week-pro">
          <View style={styles.proHead}>
            <T variant="label" style={styles.flex}>
              Compared with your usual week
            </T>
            <Pill label="PRO" tone="accent" />
          </View>
          <T variant="caption" tone="secondary">
            Also see where the money went, category by category.
          </T>
          <Pressable onPress={() => router.push('/pro')} accessibilityRole="button" accessibilityLabel="See Pro" testID="week-see-pro" style={styles.link}>
            <T variant="label" tone="accent">
              See Pro ›
            </T>
          </Pressable>
        </Card>
      )}
      <AdCard testID="ad-card-week" />
    </Screen>
  );
}

const dayOf = (d: ISODate, today: ISODate) => (d === today ? 'Today' : `${weekdayName(d)} ${formatDate(d).slice(0, -5)}`);

function Where({ week, input, money }: { week: WeekView; input: PlanInput; money: (v: number) => string }) {
  const c = useTheme();
  const top = week.categories[0].amount;
  return (
    <View style={styles.where} testID="week-where">
      <T variant="heading" accessibilityRole="header">
        Where it went
      </T>
      {week.categories.map(({ categoryId, amount }) => {
        const index = input.categories.findIndex((x) => x.id === categoryId);
        const name = input.categories[index]?.name ?? 'Other / uncategorized';
        return (
          <View key={categoryId ?? 'none'} style={styles.cat} accessible accessibilityLabel={`${name}: ${formatMoney(amount, input.settings.currency)}`}>
            <CategoryTile categoryId={categoryId ?? ''} index={index} />
            <View style={styles.flex}>
              <View style={styles.catHead}>
                <T style={[styles.flex, { fontWeight: '500' }]} numberOfLines={1}>
                  {name}
                </T>
                <T variant="number">{money(amount)}</T>
              </View>
              <View style={[styles.track, { backgroundColor: c.backgroundSelected }]}>
                <View style={[styles.fill, { width: `${Math.max(2, (amount / top) * 100)}%`, backgroundColor: c.accent }]} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: Spacing.three },
  range: { marginTop: -Spacing.three, fontWeight: '400' },
  none: { paddingVertical: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 62, paddingVertical: Spacing.one },
  where: { gap: Spacing.three },
  cat: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  catHead: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two, marginBottom: 6 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  pro: { padding: 18, gap: Spacing.one },
  proHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
