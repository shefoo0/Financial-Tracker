// A month as a calendar on the coloured field: payday is a gold circle, today has a ring, a dot marks a day with
// something on it. Tapping a day picks it; tapping it again clears it.
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { hiddenFromA11y } from '@/components/ui/internal';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, monthEnd, monthStart, parseISODate, toISODate } from '@/lib/dates';
import type { ISODate } from '@/types';

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Weeks of a month from Monday to Sunday, with null outside the month. */
export function weeksOf(month: string): (ISODate | null)[][] {
  const { year, month: m } = parseISODate(monthStart(month));
  const last = parseISODate(monthEnd(month)).day;
  const lead = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (ISODate | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: last }, (_, i) => toISODate(year, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function MonthGrid({
  month,
  today,
  paydays,
  busy,
  picked,
  onPick,
}: {
  month: string;
  today: ISODate;
  paydays: ReadonlySet<ISODate>;
  busy: ReadonlySet<ISODate>;
  picked: ISODate | null;
  onPick: (day: ISODate | null) => void;
}) {
  const c = useTheme();
  const weeks = useMemo(() => weeksOf(month), [month]);
  return (
    <View style={styles.grid} testID="month-grid">
      <View style={styles.week} {...hiddenFromA11y}>
        {WEEK.map((d) => (
          <T key={d} variant="caption" maxFontSizeMultiplier={1.2} style={[styles.head, { color: c.fieldSub }]}>
            {d}
          </T>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const pay = paydays.has(day);
            const on = day === picked;
            const n = parseISODate(day).day;
            const words = [formatDate(day), day === today ? 'today' : '', pay ? 'payday' : '', busy.has(day) ? 'has items' : 'nothing planned'].filter(Boolean).join(', ');
            return (
              <View key={i} style={styles.cell}>
                <Pressable
                  onPress={() => onPick(on ? null : day)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={words}
                  testID={`month-day-${n}`}
                  style={[styles.day, { borderColor: day === today || (on && pay) ? c.fieldInk : 'transparent', backgroundColor: pay ? c.gold : on ? c.fieldFill : 'transparent' }]}>
                  <T maxFontSizeMultiplier={1.2} style={{ color: pay ? INK_ON_GOLD : day < today ? c.fieldSub : c.fieldInk, fontWeight: pay || on ? '600' : '400', fontVariant: ['tabular-nums'] }}>
                    {n}
                  </T>
                  {busy.has(day) && !pay ? <View style={[styles.dot, { backgroundColor: c.fieldLine }]} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Gold is light in every look, so its number is always dark. */
const INK_ON_GOLD = '#10241D';

const styles = StyleSheet.create({
  grid: { marginTop: 12, marginHorizontal: -6 },
  week: { flexDirection: 'row' },
  head: { flex: 1, textAlign: 'center', paddingBottom: 4 },
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 2.5 },
});
