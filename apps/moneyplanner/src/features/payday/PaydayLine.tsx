// The payday line, the app's picture: the balance from today until payday, down with every bill and up again with the
// salary (the gold dot). The calm look draws the same days as bars. Decorative parts are hidden from screen readers;
// the whole picture has one label.
import { View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';

import { FontFamily } from '@/constants/theme';
import { shortDate } from '@/features/dashboard/helpers';
import { useLook } from '@/hooks/use-look';
import { useTheme } from '@/hooks/use-theme';
import { diffDays } from '@/lib/dates';
import { formatCompact, formatMoneyTrim } from '@/lib/money';
import type { Fils, Forecast, ISODate } from '@/types';

const HEIGHT = 168;
const TOP = 36;
const BOTTOM = 112;
const SIDE = 20;

export interface LineDay {
  date: ISODate;
  balance: Fils;
  /** The day's biggest cost, for its label. */
  bill: { label: string; amount: Fils } | null;
}

/** Today up to payday and a little after, so the line has somewhere to land. */
export function lineDays(fc: Forecast, until: ISODate): LineDay[] {
  const toPayday = Math.max(1, diffDays(fc.asOf, until));
  const days = fc.days.slice(0, toPayday + Math.max(1, Math.round(toPayday / 8)));
  return [
    { date: fc.asOf, balance: fc.balanceAsOf, bill: null },
    ...days.map((d) => {
      const costs = d.events.filter((e) => e.kind === 'cost');
      const top = costs.length ? costs.reduce((a, b) => (b.amount > a.amount ? b : a)) : null;
      return { date: d.date, balance: d.balance, bill: top ? { label: top.label, amount: top.amount } : null };
    }),
  ];
}

export function PaydayLine({ fc, until, isPayday, currency, width }: { fc: Forecast; until: ISODate; isPayday: boolean; currency: string; width: number }) {
  const c = useTheme();
  const calm = useLook() === 'calm';
  const days = lineDays(fc, until);
  const payAt = Math.min(days.length - 1, Math.max(1, diffDays(fc.asOf, until)));
  const before = days.slice(0, payAt);
  const low = before.reduce((best, d, i) => (d.balance < before[best].balance ? i : best), 0);
  const big = before.reduce((best, d, i) => ((d.bill?.amount ?? 0) > (before[best]?.bill?.amount ?? 0) ? i : best), 0);
  const min = Math.min(...days.map((d) => d.balance));
  const max = Math.max(...days.map((d) => d.balance));
  const y = (v: number) => (max === min ? (TOP + BOTTOM) / 2 : BOTTOM - ((v - min) / (max - min)) * (BOTTOM - TOP));
  const endWord = isPayday ? 'Payday' : 'Month end';
  const label = `Balance until ${isPayday ? 'payday' : 'the end of the month'}: ${formatMoneyTrim(days[0].balance, currency)} today, lowest ${formatMoneyTrim(before[low].balance, currency)} on ${shortDate(before[low].date)}, then ${formatMoneyTrim(days[payAt].balance, currency)} on ${shortDate(until)}.`;
  const text = { fontFamily: FontFamily.regular, fontSize: 13 };

  if (calm) {
    // Bars start at zero; a day below zero is a short bar in the warning colour.
    const step = (width - SIDE * 2) / days.length;
    const top = Math.max(max, 1);
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label} testID="payday-line">
        <Svg width={width} height={HEIGHT}>
          {days.map((d, i) => {
            const h = Math.max(6, (Math.max(0, d.balance) / top) * 118);
            const fill = d.balance < 0 ? c.fieldOver : i === 0 ? c.fieldInk : i === payAt ? c.fieldLine : c.backgroundSelected;
            const wide = Math.max(3, step - Math.min(5, step * 0.3));
            return <Rect key={d.date} x={SIDE + i * step} y={132 - h} width={wide} height={h} rx={Math.min(5, wide / 2)} fill={fill} />;
          })}
          <SvgText {...text} x={SIDE} y={154} fill={c.fieldInk}>
            Today
          </SvgText>
          <SvgText {...text} x={width - SIDE} y={154} textAnchor="end" fill={c.fieldLine}>{`${endWord}, ${shortDate(until)}`}</SvgText>
        </Svg>
      </View>
    );
  }

  // Today sits a little in from the edge; the line runs on to both edges.
  const from = SIDE;
  const x = (i: number) => from + (i / (days.length - 1)) * (width - from);
  // A change shows as a short slope on its day, so quiet days stay flat.
  const slope = Math.min(18, (x(1) - x(0)) * 0.8);
  let d = `M0 ${y(days[0].balance).toFixed(1)}`;
  days.forEach((day, i) => {
    if (i === 0 || day.balance === days[i - 1].balance) return;
    d += ` L${(x(i) - slope).toFixed(1)} ${y(days[i - 1].balance).toFixed(1)} L${x(i).toFixed(1)} ${y(day.balance).toFixed(1)}`;
  });
  d += ` L${width} ${y(days[days.length - 1].balance).toFixed(1)}`;

  const payX = x(payAt);
  const payY = y(days[payAt].balance);
  const lowX = Math.min(Math.max(x(low) + 4, SIDE), width - 150);
  const lowY = y(before[low].balance) + 24;
  const bigX = x(big) + 6;
  const bill = before[big]?.bill;
  // The biggest bill is named just above the level it leaves behind, where nothing else is written.
  const showBill = bill != null && bigX > 130 && bigX < payX - 90 && Math.abs(payY - y(before[big].balance)) > 26;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="payday-line">
      <Svg width={width} height={HEIGHT}>
        <Path d={`${d} V${HEIGHT} H0 Z`} fill={c.fieldInk} fillOpacity={0.07} />
        <Path d={d} fill="none" stroke={c.fieldLine} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={payX} cy={payY} r={10} fill={c.gold} />
        <SvgText {...text} x={SIDE} y={y(days[0].balance) - 14} fill={c.fieldInk}>{`${formatCompact(days[0].balance)} today`}</SvgText>
        {showBill ? (
          <SvgText {...text} x={bigX} y={y(before[big].balance) - 12} fill={c.fieldInk}>
            {bill.label.length > 16 ? `${bill.label.slice(0, 15).trimEnd()}…` : bill.label}
          </SvgText>
        ) : null}
        {low > 0 ? <SvgText {...text} x={lowX} y={lowY} fill={c.fieldSub}>{`Lowest ${formatCompact(before[low].balance)}`}</SvgText> : null}
        <SvgText {...text} x={Math.min(payX + 14, width - SIDE)} y={payY < 34 ? 16 : payY - 18} textAnchor="end" fill={c.fieldInk}>{`${endWord}, ${shortDate(until)}`}</SvgText>
      </Svg>
    </View>
  );
}
