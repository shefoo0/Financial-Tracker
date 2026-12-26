// "Your week": what was spent from Monday to Sunday without the bills (one-time costs, less money back), day by day and
// by category, and the usual week to compare it with. Pure functions, integer fils.
import { addDays, compareDates, weekday } from '@/lib/dates';
import type { Fils, ISODate, PlanInput, Transaction } from '@/types';

import { isTransfer } from './accounts';
import { refundsIn } from './refunds';

/** How many earlier weeks the usual week looks at, and how many it needs. */
const USUAL_WEEKS = 8;
const USUAL_NEEDS = 2;

export interface WeekView {
  /** Monday and Sunday. */
  start: ISODate;
  end: ISODate;
  /** The seven days add up to this. */
  total: Fils;
  days: { date: ISODate; amount: Fils }[];
  /** Biggest first; null = no category. */
  categories: { categoryId: string | null; amount: Fils }[];
  /** The middle one of the last weeks' totals (one big buy doesn't move it); null until there are two full weeks. */
  usual: Fils | null;
}

/** The Monday of the week `d` is in. */
export const weekStart = (d: ISODate): ISODate => addDays(d, -((weekday(d) + 6) % 7));

/** The week to show when none is asked for: this one on a Sunday, otherwise the last one that ended. */
export function latestWeek(today: ISODate): ISODate {
  const start = weekStart(today);
  return addDays(start, 6) === today ? start : addDays(start, -7);
}

/** The same, but this week while the last one is empty: someone who starts today sees what they just added. */
export function weekToShow(input: PlanInput, today: ISODate): ISODate {
  const start = latestWeek(today);
  if (start === weekStart(today) || costsIn(input, start, today).some((t) => t.amount > 0)) return start;
  return costsIn(input, weekStart(today), today).some((t) => t.amount > 0) ? weekStart(today) : start;
}

/** One-time costs in the week up to today, after money back is taken off (from the latest cost in its category first). */
function costsIn(input: PlanInput, start: ISODate, today: ISODate): Transaction[] {
  const end = addDays(start, 6);
  const txs = input.transactions.filter((t) => t.date >= start && t.date <= end && t.date <= today && !isTransfer(t));
  const back = refundsIn(input.categories, [], txs).byCategory;
  const costs = txs.filter((t) => t.kind === 'cost').sort((a, b) => compareDates(b.date, a.date));
  return costs.map((t) => {
    const off = Math.min(t.amount, (t.categoryId && back.get(t.categoryId)) || 0);
    if (off === 0) return t;
    back.set(t.categoryId as string, (back.get(t.categoryId as string) ?? 0) - off);
    return { ...t, amount: t.amount - off };
  });
}

const sum = (ts: { amount: Fils }[]) => ts.reduce((s, t) => s + t.amount, 0);

export function weekView(input: PlanInput, start: ISODate, today: ISODate): WeekView {
  const costs = costsIn(input, start, today);
  const byCategory = new Map<string | null, Fils>();
  for (const t of costs) byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount);
  return {
    start,
    end: addDays(start, 6),
    total: sum(costs),
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return { date, amount: sum(costs.filter((t) => t.date === date)) };
    }),
    categories: [...byCategory].filter(([, amount]) => amount > 0).map(([categoryId, amount]) => ({ categoryId, amount })).sort((a, b) => b.amount - a.amount || (String(a.categoryId) < String(b.categoryId) ? -1 : 1)),
    usual: usualWeek(input, start, today),
  };
}

function usualWeek(input: PlanInput, start: ISODate, today: ISODate): Fils | null {
  let first: ISODate | null = null;
  for (const t of input.transactions) if (t.kind === 'cost' && !isTransfer(t) && (first == null || t.date < first)) first = t.date;
  if (first == null) return null;
  const totals: Fils[] = [];
  // A week that started before the first cost is only partly known.
  for (let i = 1, w = addDays(start, -7); i <= USUAL_WEEKS && w >= first; i++, w = addDays(w, -7)) totals.push(sum(costsIn(input, w, today)));
  if (totals.length < USUAL_NEEDS) return null;
  totals.sort((a, b) => a - b);
  const mid = totals.length >> 1;
  return totals.length % 2 ? totals[mid] : Math.round((totals[mid - 1] + totals[mid]) / 2);
}
