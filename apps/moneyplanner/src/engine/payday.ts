// "Safe to spend until payday": what is left after the bills that fall before the next salary, the buffer, the
// money set aside for goals and, if the user chose so, what is left in the budgets.
import type { Fils, ISODate, PlanInput } from '@/types';
import { addDays, compareDates, daysInMonth, diffDays, monthEnd, monthKey, parseISODate, toISODate } from '@/lib/dates';

import { isHeld } from './debts/cheques';
import { budgetSetAside, goalSetAside } from './budget';
import { forecast } from './forecast';
import { occurrencesInRange, salaryOf } from './recurring';

export interface PaydayItem {
  date: ISODate;
  label: string;
  amount: Fils;
}

export interface PaydayView {
  /** The next salary date, or null when nothing says when (the view then runs to the end of the month). */
  nextPayday: ISODate | null;
  /** Days from today up to the payday (or the end of the month), counting today. Always at least 1. */
  daysLeft: number;
  balanceNow: Fils;
  billsBeforePayday: Fils;
  /** The part of the bills that are planned one-time costs. */
  plannedBeforePayday: Fils;
  buffer: Fils;
  /** Money already saved in goals (it is in the balance but not free to spend). */
  goalsSaved: Fils;
  /** What the goals still ask for this budget period. */
  goalsToAdd: Fils;
  /** What is left in this period's budgets; 0 unless the user chose to take it off (safeAfterBudgets). */
  budgetsLeft: Fils;
  /** Balance today minus the bills before payday, the buffer, the goal money and budgetsLeft. Can be negative. */
  safeToSpend: Fils;
  /** Safe to spend per day, rounded down, never below 0. */
  perDay: Fils;
  /** The outflows from tomorrow to the day before payday, by date. */
  items: PaydayItem[];
}

/** The next date after `today` that falls on `day` of a month (clamped to short months). */
function nextDayOfMonth(day: number, today: ISODate): ISODate {
  let { year, month } = parseISODate(today);
  for (let i = 0; i < 3; i++) {
    const d = toISODate(year, month, Math.min(day, daysInMonth(year, month)));
    if (compareDates(d, today) > 0) return d;
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return addDays(today, 30);
}

/** Next occurrence of the biggest monthly income (the salary) after today, else the usual payday setting. */
function findNextPayday(input: PlanInput, today: ISODate): ISODate | null {
  const salary = salaryOf(input.recurring, addDays(today, 1));
  if (salary) {
    const next = occurrencesInRange([salary], input.overrides, addDays(today, 1), addDays(today, 400))[0];
    if (next) return next.date;
  }
  const day = input.settings.payday;
  return day != null && day >= 1 && day <= 31 ? nextDayOfMonth(day, today) : null;
}

export function paydayView(input: PlanInput, today: ISODate): PaydayView {
  const nextPayday = findNextPayday(input, today);
  // The first day that is no longer part of the period.
  const boundary = nextPayday ?? addDays(monthEnd(monthKey(today)), 1);
  const daysLeft = Math.max(1, diffDays(today, boundary));
  const fc = forecast(input, { today, days: Math.max(1, daysLeft), months: 0 });
  const buffer = input.settings.buffer;

  const items: PaydayItem[] = [];
  let bills = 0;
  let planned = 0;
  const plannedIds = new Set(input.transactions.filter((t) => t.planned).map((t) => t.id));
  // A cheque whose date has passed can be cashed any day, so it is held back even when payday is tomorrow.
  const held = new Set((input.cheques ?? []).filter((c) => isHeld(c, today)).map((c) => c.id));
  for (const day of fc.days) {
    const later = compareDates(day.date, boundary) >= 0;
    for (const e of day.events) {
      if (e.kind !== 'cost' || (later && !(e.source === 'cheque' && held.has(e.refId)))) continue;
      bills += e.amount;
      if (e.source === 'transaction' && plannedIds.has(e.refId)) planned += e.amount;
      items.push({ date: e.date, label: e.label, amount: e.amount });
    }
  }
  const goals = goalSetAside(input, today);
  const budgetsLeft = input.settings.safeAfterBudgets ? budgetSetAside(input, today) : 0;
  const safeToSpend = fc.balanceAsOf - bills - buffer - goals.saved - goals.toAdd - budgetsLeft;
  return {
    nextPayday,
    daysLeft,
    balanceNow: fc.balanceAsOf,
    billsBeforePayday: bills,
    plannedBeforePayday: planned,
    buffer,
    goalsSaved: goals.saved,
    goalsToAdd: goals.toAdd,
    budgetsLeft,
    safeToSpend,
    perDay: Math.max(0, Math.floor(safeToSpend / daysLeft)),
    items,
  };
}
