// What the home-screen widgets show (design/pro-widgets/), worked out in the app and sent to the widgets as plain
// strings and numbers: widget layouts run outside the app and can't use its engine, theme or helpers. No React here.
import { budgetPeriodFor, paydayView, periodBudget, periodStartDay } from '@/engine';
import { buildUpcoming } from '@/features/dashboard/upcoming';
import { MONTHS, parseISODate } from '@/lib/dates';
import { formatMoneyTrim } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

export type WidgetPace = 'ok' | 'fast' | 'over';

export interface WidgetCategory {
  name: string;
  /** "AED 1,145 left" or "AED 100 over". */
  text: string;
  /** Share used, 0..1 (capped at 1). */
  used: number;
  pace: WidgetPace;
}

export interface WidgetBill {
  name: string;
  when: string;
  amount: string;
}

export interface WidgetData {
  /** Free user: the widgets show "Widgets come with Pro" and open the Pro screen. */
  locked: boolean;
  safe: string;
  safeNegative: boolean;
  /** "until payday, 25 Jan" or "until the end of the month". */
  until: string;
  /** "about AED 59 a day", or "" when nothing is safe to spend. */
  perDay: string;
  hasBudget: boolean;
  /** "AED 1,524 left" / "AED 100 over". */
  left: string;
  /** "1,524" for the small ring. */
  leftShort: string;
  over: boolean;
  /** Share of the budget used, 0..1 (capped). */
  used: number;
  /** "46%". */
  usedLabel: string;
  /** "4 days to payday" / "4 days left". */
  days: string;
  pace: WidgetPace;
  categories: WidgetCategory[];
  bills: WidgetBill[];
  /** When the numbers were worked out (ISO), for "updated" and tests. */
  at: string;
}

const day = (d: ISODate) => {
  const { day: n, month } = parseISODate(d);
  return `${n} ${MONTHS[month - 1]}`;
};
const compact = (fils: number) => Math.round(Math.abs(fils) / 100).toLocaleString('en-US');

/** The same numbers for every widget; `isPro` false gives the locked version with no figures in it. */
export function buildWidgetData(input: PlanInput, today: ISODate, isPro: boolean, now: Date = new Date()): WidgetData {
  const cur = input.settings.currency;
  const money = (fils: number) => formatMoneyTrim(fils, cur);
  const empty: WidgetData = {
    locked: true,
    safe: '',
    safeNegative: false,
    until: '',
    perDay: '',
    hasBudget: false,
    left: '',
    leftShort: '',
    over: false,
    used: 0,
    usedLabel: '',
    days: '',
    pace: 'ok',
    categories: [],
    bills: [],
    at: now.toISOString(),
  };
  // Free users never get their figures on the home screen (the locked widget shows none).
  if (!isPro) return empty;

  const v = paydayView(input, today);
  const pb = periodBudget(input, today, budgetPeriodFor(today, input));
  const hasBudget = pb.categories.length > 0;
  const usedShare = pb.available > 0 ? (pb.spent + pb.upcoming) / pb.available : 0;
  const closest = [...pb.categories].sort((a, b) => b.pct - a.pct).slice(0, 3);

  return {
    ...empty,
    locked: false,
    safe: money(v.safeToSpend),
    safeNegative: v.safeToSpend < 0,
    until: v.nextPayday ? `until payday, ${day(v.nextPayday)}` : 'until the end of the month',
    perDay: v.safeToSpend > 0 ? `about ${money(Math.floor(v.perDay / 100) * 100)} a day` : '',
    hasBudget,
    left: pb.left < 0 ? `${money(-pb.left)} over` : `${money(pb.left)} left`,
    leftShort: compact(pb.left),
    over: pb.left < 0,
    used: Math.max(0, Math.min(1, usedShare)),
    usedLabel: `${Math.round(Math.max(0, usedShare) * 100)}%`,
    days: `${pb.daysLeft} ${pb.daysLeft === 1 ? 'day' : 'days'} ${periodIsPayday(input) ? 'to payday' : 'left'}`,
    pace: pb.status,
    categories: closest.map((c) => ({
      name: c.name,
      text: c.left < 0 ? `${money(-c.left)} over` : `${money(c.left)} left`,
      used: c.available > 0 ? Math.max(0, Math.min(1, (c.spent + c.upcoming) / c.available)) : 1,
      pace: c.status,
    })),
    bills: buildUpcoming(input, today, 3, 7)
      .filter((u) => u.kind === 'cost')
      .map((u) => ({ name: u.title, when: u.delayed ? 'Delayed' : u.when === 'today' || u.when === 'tomorrow' ? cap(u.when) : day(u.date), amount: money(u.amount) })),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Same wording as the Budget tab: payday periods only when a payday is known. */
const periodIsPayday = (input: PlanInput) => periodStartDay(input) != null;
