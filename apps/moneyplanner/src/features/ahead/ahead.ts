// "Your balance ahead": the days a range shows, the paydays on it and its lowest point. Pure.
import { niceTicks, type SeriesLine, type SeriesPoint } from '@/components/charts/chartMath';
import { salaryOf } from '@/engine';
import { forecastFor, historyFor } from '@/features/plan/memo';
import { addDays, compareDates, MONTHS, parseISODate } from '@/lib/dates';
import type { ChartRange, Fils, Forecast, ForecastEvent, ISODate, PlanInput } from '@/types';

export const AHEAD_RANGES: { key: ChartRange; label: string; spoken: string; days: number }[] = [
  { key: '1W', label: '1W', spoken: 'next week', days: 7 },
  { key: '1M', label: '1M', spoken: 'next month', days: 30 },
  { key: '3M', label: '3M', spoken: 'next 3 months', days: 91 },
  { key: '6M', label: '6M', spoken: 'next 6 months', days: 182 },
  { key: '1Y', label: '1Y', spoken: 'next year', days: 365 },
];

export interface Lowest {
  date: ISODate;
  balance: Fils;
  /** Counted from the next payday on: until then the balance never goes below today's. */
  afterPayday: boolean;
}

export interface Ahead {
  fc: Forecast;
  points: SeriesPoint[];
  /** Index of today; before it is what was recorded, after it what is expected. */
  today: number;
  /** Indexes of the days the salary arrives. */
  paydays: number[];
  lowest: Lowest | null;
}

export const dayMonth = (d: ISODate): string => {
  const { day, month } = parseISODate(d);
  return `${day} ${MONTHS[month - 1]}`;
};

const lines = (events: ForecastEvent[]): SeriesLine[] => events.map((e) => ({ label: e.label, amount: e.kind === 'income' ? e.amount : -e.amount }));

/** Days of `fc` on which the salary (the biggest regular income still running) arrives. */
export function paydaysOf(input: PlanInput, fc: Forecast): ISODate[] {
  const salary = salaryOf(input.recurring, addDays(fc.asOf, 1));
  if (!salary) return [];
  return fc.days.filter((d) => d.events.some((e) => e.source === 'recurring' && e.refId === salary.id)).map((d) => d.date);
}

/**
 * The lowest balance ahead. When nothing before the next payday goes below today's balance, today itself would be the
 * answer and say nothing, so it is the lowest from that payday on.
 */
export function lowestAhead(fc: Forecast, payday: ISODate | null): Lowest | null {
  const min = (days: Forecast['days']) => (days.length ? days.reduce((a, b) => (b.balance < a.balance ? b : a)) : null);
  const low = min(fc.days);
  if (!low) return null;
  if (payday && low.balance >= fc.balanceAsOf) {
    const later = min(fc.days.filter((d) => compareDates(d.date, payday) >= 0));
    if (later) return { date: later.date, balance: later.balance, afterPayday: true };
  }
  return { date: low.date, balance: low.balance, afterPayday: false };
}

export function aheadOf(input: PlanInput, today: ISODate, range: ChartRange): Ahead {
  const ahead = (AHEAD_RANGES.find((r) => r.key === range) ?? AHEAD_RANGES[2]).days;
  const fc = forecastFor(input, today, ahead, 12);
  // A fifth of what is ahead is enough of the past to see where the line comes from.
  const past = historyFor(input, today, 400)
    .filter((h) => compareDates(h.date, fc.asOf) < 0)
    .slice(-Math.round(ahead / 4.5));
  const points: SeriesPoint[] = [
    ...past.map((h) => ({ date: h.date, balance: h.balance, title: dayMonth(h.date), lines: lines(h.events), monthly: false, kind: 'actual' as const })),
    { date: fc.asOf, balance: fc.balanceAsOf, title: fc.asOf === today ? 'Today' : dayMonth(fc.asOf), lines: [], monthly: false, kind: 'actual' as const },
    ...fc.days.map((d) => ({ date: d.date, balance: d.balance, title: dayMonth(d.date), lines: lines(d.events), monthly: false, kind: 'forecast' as const })),
  ];
  const paydays = paydaysOf(input, fc);
  return { fc, points, today: past.length, paydays: points.flatMap((p, i) => (paydays.includes(p.date) ? [i] : [])), lowest: lowestAhead(fc, paydays[0] ?? null) };
}

/**
 * Date labels: every other day for a week, the 1st, 8th, 15th and 22nd for a month, the 1st of each month for 3
 * months, else the months, with the year where a new one starts.
 */
export function dateTicks(points: { date: ISODate }[]): { index: number; label: string }[] {
  const at = (keep: (day: number, index: number) => boolean, label: (d: ISODate) => string) =>
    points.flatMap((p, index) => (keep(parseISODate(p.date).day, index) ? [{ index, label: label(p.date) }] : []));
  if (points.length <= 14) return at((_, i) => i % 2 === 0, dayMonth);
  if (points.length <= 45) return at((day) => [1, 8, 15, 22].includes(day), dayMonth);
  if (points.length <= 130) return at((day) => day === 1, dayMonth);
  const firsts = at((day) => day === 1, (d) => (parseISODate(d).month === 1 ? d.slice(0, 4) : MONTHS[parseISODate(d).month - 1]));
  const step = Math.ceil(firsts.length / 7);
  // Counted from January, so the year is always one of the labels.
  const january = Math.max(0, firsts.findIndex((f) => /^\d/.test(f.label)));
  return firsts.filter((_, i) => (i - january) % step === 0);
}

/**
 * The amounts the chart runs between, and the round ones labelled at its side. Zero is included unless the balance
 * stays far above it: then the changes would be too small to see.
 */
export function amountScale(values: Fils[]): { min: Fils; max: Fils; ticks: Fils[] } {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const far = low > 0 && high - low < high * 0.35 && high > low;
  const pad = far ? (high - low) * 0.15 : 0;
  const min = far ? low - pad : Math.min(0, low);
  const max = Math.max(high + pad, min + 100);
  return { min, max, ticks: niceTicks(min, max, 4) };
}
