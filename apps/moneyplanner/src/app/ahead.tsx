// Your balance ahead: one line from the last weeks to a week, a month, 3 or 6 months or a year from now. Slide a finger along
// it to see any day; below are the lowest point and the balance at the end of each month.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, HeroAmount, Screen, SectionHeader, T } from '@/components/ui';
import { signed, type SeriesPoint } from '@/components/charts/chartMath';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput } from '@/data/DataProvider';
import { useSettingSetter } from '@/data/useSettingSetter';
import { useBreakAd } from '@/features/ads/AdsProvider';
import { AHEAD_RANGES, aheadOf, dayMonth, type Ahead } from '@/features/ahead/ahead';
import { AheadLine } from '@/features/ahead/AheadLine';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { useToday } from '@/features/dashboard/useToday';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { diffDays, formatMonth } from '@/lib/dates';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { ChartRange, Fils, PlanInput } from '@/types';

export default function AheadScreen() {
  const { data, loading, error, reload } = usePlanInput();
  useBreakAd();
  if (!data) return loading && !error ? <LoadingScreen /> : <ErrorScreen onRetry={reload} />;
  return <AheadBody input={data} />;
}

function AheadBody({ input }: { input: PlanInput }) {
  const c = useTheme();
  const today = useToday();
  const { set } = useSettingSetter();
  const { currency, buffer } = input.settings;
  const [range, setRange] = useState<ChartRange>(input.settings.chartRange);
  const [day, setDay] = useState<SeriesPoint | null>(null);
  const [width, setWidth] = useState(0);
  const ahead = aheadOf(input, today, range);
  const { fc } = ahead;
  const caption = !day ? 'Balance today' : day.title === 'Today' ? 'Today' : `${day.title}, ${day.kind === 'forecast' ? 'expected' : 'recorded'}`;
  const balance = day ? day.balance : fc.balanceAsOf;

  const hero = (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <T variant="label" style={{ color: c.fieldSub, fontWeight: '400', fontSize: 15 }} testID="ahead-caption">
        {caption}
      </T>
      <HeroAmount fils={balance} currency={currency} size={52} accessibilityLabel={`${caption}: ${formatMoney(balance, currency)}`} testID="ahead-balance" />
      <T numberOfLines={1} style={{ color: c.fieldInk, fontSize: 15, minHeight: 24 }} testID="ahead-note">
        {day ? dayNote(day) : nextPayday(ahead, currency)}
      </T>
      <View style={styles.line}>
        {width > 0 ? <AheadLine ahead={ahead} spoken={AHEAD_RANGES.find((r) => r.key === range)?.spoken ?? ''} currency={currency} width={width + Spacing.gutter * 2} onDay={setDay} /> : null}
      </View>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {AHEAD_RANGES.map((r) => {
          const on = r.key === range;
          return (
            <Pressable
              key={r.key}
              onPress={() => {
                setDay(null);
                setRange(r.key);
                void set({ chartRange: r.key });
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={`Show the ${r.spoken}`}
              testID={`ahead-range-${r.key}`}
              style={[styles.chip, on && { backgroundColor: c.fieldInk }]}>
              <T variant="label" maxFontSizeMultiplier={1.3} style={{ color: on ? c.field : c.fieldSub, fontWeight: on ? '500' : '400' }}>
                {r.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Screen testID="ahead-screen" hero={hero}>
      {day ? <DayCard day={day} /> : <LowestCard ahead={ahead} buffer={buffer} currency={currency} />}
      <MonthEnds ahead={ahead} buffer={buffer} currency={currency} />
    </Screen>
  );
}

function dayNote(p: SeriesPoint): string {
  if (p.lines.length === 0) return p.title === 'Today' ? 'Your balance now' : 'Nothing in or out';
  const top = p.lines.reduce((a, b) => (Math.abs(b.amount) > Math.abs(a.amount) ? b : a));
  return `After ${top.label}${p.lines.length > 1 ? ` and ${p.lines.length - 1} more` : ''}`;
}

function nextPayday({ fc, points, paydays }: Ahead, currency: string): string {
  const next = points[paydays[0]];
  if (!next) return 'Slide along the line to see any day';
  const n = diffDays(fc.asOf, next.date);
  return `Payday ${n === 1 ? 'tomorrow' : `in ${n} days`} brings it to ${formatMoneyTrim(next.balance, currency)}`;
}

function LowestCard({ ahead, buffer, currency }: { ahead: Ahead; buffer: Fils; currency: string }) {
  const low = ahead.lowest;
  if (!low) return null;
  const money = (v: Fils) => formatMoneyTrim(v, currency);
  const gap = low.balance - buffer;
  const says = low.balance < 0 ? 'That is below zero.' : gap < 0 ? `That is ${money(-gap)} below your buffer of ${money(buffer)}.` : `That is ${money(gap)} above your buffer.`;
  return (
    <Card testID="ahead-lowest">
      <T style={{ fontWeight: '500' }} tone={low.balance < 0 ? 'negative' : gap < 0 ? 'warning' : 'default'}>
        {`${low.afterPayday ? 'Lowest after payday' : 'Lowest point'}: ${money(low.balance)}`}
      </T>
      <T variant="caption" tone="secondary">{`On ${dayMonth(low.date)}. ${says}`}</T>
    </Card>
  );
}

function DayCard({ day }: { day: SeriesPoint }) {
  return (
    <Card testID="ahead-day">
      <T style={{ fontWeight: '500' }}>{day.title}</T>
      {day.lines.length === 0 ? <T variant="caption" tone="secondary">{day.title === 'Today' ? 'Your balance now.' : 'Nothing in or out on this day.'}</T> : null}
      {day.lines.map((l, i) => (
        <View key={`${l.label}${i}`} style={styles.row}>
          <T variant="caption" tone="secondary" style={{ flex: 1 }}>
            {l.label}
          </T>
          <T variant="number" tone={l.amount > 0 ? 'positive' : 'default'}>
            {signed(l.amount)}
          </T>
        </View>
      ))}
    </Card>
  );
}

function MonthEnds({ ahead, buffer, currency }: { ahead: Ahead; buffer: Fils; currency: string }) {
  const c = useTheme();
  const big = useBigText();
  const { months } = ahead.fc;
  const max = Math.max(1, ...months.map((m) => m.endBalance));
  return (
    <View style={{ gap: Spacing.one }} testID="ahead-months">
      <SectionHeader title="End of each month" />
      {months.map((m) => {
        const tone = m.endBalance < 0 ? 'negative' : m.endBalance < buffer ? 'warning' : 'default';
        return (
          <View key={m.month} accessible accessibilityLabel={`End of ${formatMonth(m.month)}: ${formatMoney(m.endBalance, currency)}`} style={styles.month}>
            <T style={{ width: big ? undefined : 84, flexGrow: big ? 1 : 0, fontWeight: '500' }}>{formatMonth(m.month)}</T>
            {big ? null : (
              <View style={[styles.track, { backgroundColor: c.backgroundSelected }]}>
                <View style={[styles.fill, { backgroundColor: m.endBalance < buffer ? c.warning : c.accent, width: `${Math.max(0, Math.round((m.endBalance / max) * 100))}%` }]} />
              </View>
            )}
            <T variant="number" tone={tone} style={{ minWidth: 72, textAlign: 'right' }}>
              {formatMoneyTrim(m.endBalance, '').trim()}
            </T>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { height: 292, marginHorizontal: -Spacing.gutter, marginTop: Spacing.two },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  chip: { minHeight: 44, minWidth: 56, paddingHorizontal: Spacing.two, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 28 },
  month: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 44 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
