// The payday line, further ahead: the same thick line on the coloured field, with the past faint before today, a gold
// dot on every payday, round amounts at the side, dates below, and a finger to read any day.
import { Fragment, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { compactAmount, type SeriesPoint } from '@/components/charts/chartMath';
import { useScrub } from '@/components/charts/useScrub';
import { FontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCompact, formatMoneyTrim } from '@/lib/money';

import { amountScale, dateTicks, dayMonth, type Ahead } from './ahead';

const HEIGHT = 292;
const TOP = 26;
const BOTTOM = 240;
/** Room for the amounts at the side. */
const AXIS = 50;
/** The same inset as useScrub's x scale. */
const PAD = 8;

/** Flat between changes; a change is a short slope that ends on its day. */
function steps(points: { x: number; y: number }[], slope: number): string {
  return points
    .map((p, i) => {
      if (i === 0) return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      if (p.y === points[i - 1].y) return i === points.length - 1 ? `L${p.x.toFixed(1)} ${p.y.toFixed(1)}` : '';
      return `L${Math.max(points[i - 1].x, p.x - slope).toFixed(1)} ${points[i - 1].y.toFixed(1)} L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');
}

export function AheadLine({ ahead, spoken, currency, width: full, onDay }: { ahead: Ahead; spoken: string; currency: string; width: number; onDay: (p: SeriesPoint | null) => void }) {
  const c = useTheme();
  const width = full - AXIS;
  const { points, today, paydays, lowest } = ahead;
  const scrub = useScrub({ points, plotW: width, currency, onScrub: onDay });
  const [touched, setTouched] = useState(false);

  const draw = useMemo(() => {
    const { min, max, ticks } = amountScale(points.map((p) => p.balance));
    const x = (i: number) => PAD + (i / Math.max(1, points.length - 1)) * (width - PAD * 2);
    const y = (v: number) => BOTTOM - ((v - min) / (max - min)) * (BOTTOM - TOP);
    const at = points.map((p, i) => ({ x: x(i), y: y(p.balance) }));
    const slope = Math.min(10, Math.max(1, x(1) - x(0)));
    const past = at.slice(0, today + 1);
    const next = [...at.slice(today), { x: width, y: at[at.length - 1].y }];
    return {
      at,
      amounts: ticks.map((v) => ({ v, y: y(v) })),
      past: today > 0 ? steps([{ x: 0, y: past[0].y }, ...past], slope) : '',
      next: steps(next, slope),
      // Never two labels touching, nor one cut off at the edge.
      ticks: dateTicks(points)
        .map((t) => ({ ...t, x: x(t.index) }))
        .filter((t) => t.x > 26 && t.x < width - 26),
    };
  }, [points, today, width]);

  const { at } = draw;
  const active = scrub.active != null ? at[Math.min(scrub.active, at.length - 1)] : null;
  const day = points[Math.min(scrub.active ?? today, points.length - 1)];
  const tagX = active ? Math.min(full - 34, Math.max(34, active.x)) : 0;
  const text = { fontFamily: FontFamily.regular, fontSize: 13 };
  const now = at[today];
  const found = lowest ? at[points.findIndex((p) => p.date === lowest.date)] : null;
  // Down at the zero line there is no room for it; the card below names it anyway.
  const lowAt = found && found.y + 28 < BOTTOM ? found : null;
  const todayUp = now.y + 28 > BOTTOM;
  const inside = (x: number, half: number) => Math.min(width - half - 8, Math.max(half + 8, x));
  const label = `Balance for the ${spoken}: ${formatMoneyTrim(points[today].balance, currency)} today${lowest ? `, lowest ${lowest.afterPayday ? 'after payday ' : ''}${formatMoneyTrim(lowest.balance, currency)} on ${dayMonth(lowest.date)}` : ''}, ${formatMoneyTrim(points[points.length - 1].balance, currency)} at the end.`;
  // Starts at its day and runs under the flat part after it, clear of the drop.
  const lowX = lowAt ? Math.min(width - 104, lowAt.x + 4) : 0;
  // "Today" gives way to the lowest point when the two would touch.
  const todayX = inside(now.x, 20);
  const showToday = !lowAt || todayUp || Math.abs(lowAt.y - now.y) > 18 || todayX + 28 < lowX || todayX - 28 > lowX + 96;
  return (
    <View
      {...scrub.responder}
      {...scrub.accessibility}
      onTouchStart={() => setTouched(true)}
      accessibilityLabel={label}
      accessibilityHint={touched ? undefined : 'Slide along the line to see any day'}
      testID="ahead-line"
      style={{ width: full, height: HEIGHT }}>
      <Svg width={full} height={HEIGHT} pointerEvents="none">
        {draw.amounts.map(({ v, y }) => (
          <Fragment key={v}>
            <Line x1={0} x2={width} y1={y} y2={y} stroke={v === 0 ? c.fieldSub : c.fieldInk} strokeWidth={1} strokeOpacity={v === 0 ? 0.6 : 0.14} />
            {active && Math.abs(active.y - y) < 23 ? null : (
              <SvgText {...text} x={full - 10} y={y + 4.5} textAnchor="end" fill={c.fieldSub}>
                {compactAmount(v)}
              </SvgText>
            )}
          </Fragment>
        ))}
        {draw.ticks.map((t) => (
          <Line key={t.index} x1={t.x} x2={t.x} y1={TOP - 10} y2={BOTTOM} stroke={c.fieldInk} strokeWidth={1} strokeOpacity={0.08} />
        ))}
        {draw.past ? <Path d={`${draw.past} V${BOTTOM} H0 Z`} fill={c.fieldInk} fillOpacity={0.03} /> : null}
        <Path d={`${draw.next} V${BOTTOM} H${now.x} Z`} fill={c.fieldInk} fillOpacity={0.08} />
        {draw.past ? <Path d={draw.past} fill="none" stroke={c.fieldSub} strokeOpacity={0.6} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        <Path d={draw.next} fill="none" stroke={c.fieldLine} strokeWidth={points.length > 200 ? 3 : 4.5} strokeLinejoin="round" strokeLinecap="round" />
        {paydays.map((i) => (
          <Circle key={points[i].date} cx={at[i].x} cy={at[i].y} r={points.length > 200 ? 4.5 : 7} fill={c.gold} />
        ))}
        {active ? (
          <>
            <Line x1={active.x} x2={active.x} y1={6} y2={BOTTOM} stroke={c.fieldInk} strokeWidth={1.5} strokeOpacity={0.5} />
            <Circle cx={active.x} cy={active.y} r={9} fill={c.fieldInk} />
            <Circle cx={active.x} cy={active.y} r={4} fill={c.field} />
            {/* The amount and the date under the finger, on the two axes. */}
            <Rect x={full - AXIS + 2} y={active.y - 12} width={AXIS - 4} height={24} rx={12} fill={c.fieldInk} />
            <SvgText {...text} x={full - AXIS / 2} y={active.y + 4.5} textAnchor="middle" fill={c.field}>
              {compactAmount(day.balance)}
            </SvgText>
            <Rect x={tagX - 32} y={HEIGHT - 32} width={64} height={24} rx={12} fill={c.fieldInk} />
            <SvgText {...text} x={tagX} y={HEIGHT - 15.5} textAnchor="middle" fill={c.field}>
              {dayMonth(day.date)}
            </SvgText>
          </>
        ) : (
          <>
            <Circle cx={now.x} cy={now.y} r={6} fill={c.fieldInk} />
            {showToday ? (
              <SvgText {...text} x={todayUp ? Math.max(38, now.x - 4) : todayX} y={todayUp ? now.y - 14 : now.y + 24} textAnchor={todayUp ? 'end' : 'middle'} fill={c.fieldInk}>
                Today
              </SvgText>
            ) : null}
            {lowAt && lowest ? (
              <SvgText {...text} x={lowX} y={lowAt.y + 24} fill={lowest.balance < 0 ? c.fieldOver : c.fieldInk}>{`Lowest ${formatCompact(lowest.balance)}`}</SvgText>
            ) : null}
          </>
        )}
        {draw.ticks.filter((t) => !active || Math.abs(t.x - tagX) > 58).map((t) => (
          <SvgText key={t.index} {...text} x={t.x} y={HEIGHT - 15.5} textAnchor="middle" fill={c.fieldSub}>
            {t.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}
