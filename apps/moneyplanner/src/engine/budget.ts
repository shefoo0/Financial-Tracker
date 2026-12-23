// The budget ("your payday plan", research/budgeting-plan.md): periods, what each category may spend, what it has
// spent, pace, rollover, Left to plan, and goal amounts. Pure TypeScript on 'YYYY-MM-DD' strings and integer fils.
//
// What counts (plan section 5.2):
// - Spending is a cost on any account or card, on the day it happens (a card purchase uses the budget the day you buy).
// - Money moved between the user's own accounts and payments to cards are never spending (cards whose purchases are
//   recorded are settled by the payment; the purchases were the spending).
// - Income in a cost category is a refund: it lowers that category's spending.
// - A known cost (recurring item, planned item) in a category that has a budget counts against that budget; in a
//   category without one it is a bill. Debt payments and cheques are always bills.
import { DEFAULT_GROUPS } from '@/data/defaults';
import type { AppAlert, Budget, Category, CategoryGroup, Fils, Goal, GoalMove, ISODate, PlanInput } from '@/types';
import { formatMoneyTrim } from '@/lib/money';
import { addDays, compareDates, daysInMonth, diffDays, monthKey, monthStart, parseISODate, toISODate } from '@/lib/dates';

import { isTransfer } from './accounts';
import { cardsWithPurchases } from './forecast';
import { debtOutflows } from './debts/schedule';
import { monthlyEquivalent, occurrencesInRange } from './recurring';

// ---- Periods ----

export interface BudgetPeriod {
  /** First day; also the period's key (budget rows and notes use it). */
  start: ISODate;
  /** Last day (inclusive). */
  end: ISODate;
  /** Number of days, at least 28. */
  days: number;
}

/**
 * The day of the month periods start on, or null for calendar months. The payday setting, else the day of the
 * biggest monthly salary (a salary on the last day starts periods on the last day).
 */
export function periodStartDay(input: Pick<PlanInput, 'settings' | 'recurring'>): number | null {
  if (input.settings.budgetPeriod === 'month') return null;
  const day = input.settings.payday;
  if (day != null && day >= 1 && day <= 31) return day;
  const all = input.recurring.filter((r) => r.kind === 'income' && r.schedule.type === 'monthly' && (r.schedule.everyMonths ?? 1) === 1);
  // A salary that has ended (its day changed, a new job) no longer sets the periods when another one runs.
  const open = all.filter((r) => r.endDate == null);
  const monthly = open.length ? open : all;
  if (monthly.length === 0) return null;
  const salary = monthly.reduce((best, r) => (monthlyEquivalent(r) > monthlyEquivalent(best) ? r : best));
  const d = (salary.schedule as { day: number | 'last' }).day;
  return d === 'last' ? 31 : d;
}

/** `day` of the given month, moved to the month's last day when the month is shorter. */
function clampedDay(year: number, month: number, day: number): ISODate {
  return toISODate(year, month, Math.min(day, daysInMonth(year, month)));
}

function shiftMonth(year: number, month: number, n: number): { year: number; month: number } {
  const i = year * 12 + (month - 1) + n;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

function periodFromStart(start: ISODate, startDay: number | null): BudgetPeriod {
  const { year, month } = parseISODate(start);
  const next = shiftMonth(year, month, 1);
  const nextStart = startDay == null ? monthStart(monthKey(toISODate(next.year, next.month, 1))) : clampedDay(next.year, next.month, startDay);
  const end = addDays(nextStart, -1);
  return { start, end, days: diffDays(start, end) + 1 };
}

/** The budget period that contains `date`. */
export function budgetPeriodFor(date: ISODate, input: Pick<PlanInput, 'settings' | 'recurring'>): BudgetPeriod {
  const startDay = periodStartDay(input);
  if (startDay == null) return periodFromStart(monthStart(monthKey(date)), null);
  const { year, month } = parseISODate(date);
  const thisMonth = clampedDay(year, month, startDay);
  if (compareDates(date, thisMonth) >= 0) return periodFromStart(thisMonth, startDay);
  const prev = shiftMonth(year, month, -1);
  return periodFromStart(clampedDay(prev.year, prev.month, startDay), startDay);
}

/** The period `n` periods after (or before, when negative) the given one. */
export function shiftPeriod(period: BudgetPeriod, n: number, input: Pick<PlanInput, 'settings' | 'recurring'>): BudgetPeriod {
  const startDay = periodStartDay(input);
  const { year, month } = parseISODate(period.start);
  const m = shiftMonth(year, month, n);
  return periodFromStart(startDay == null ? toISODate(m.year, m.month, 1) : clampedDay(m.year, m.month, startDay), startDay);
}

// ---- Groups ----

/** The group of the starting categories (their ids are stable); anything else is Everyday until the user moves it. */
const DEFAULT_GROUP_OF: Record<string, string> = {
  housing: 'bills',
  utilities: 'bills',
  insurance: 'bills',
  subscriptions: 'bills',
  education: 'bills',
  savings: 'savings',
  'loans-cards': 'debt',
};

export const EVERYDAY_GROUP = 'everyday';

/** The group a cost category shows in: its own (when that group still exists), else its default, else Everyday. */
export function groupOf(category: Category, groups: CategoryGroup[] = DEFAULT_GROUPS): string {
  const exists = (id: string | null | undefined): id is string => !!id && groups.some((g) => g.id === id);
  if (exists(category.groupId)) return category.groupId;
  const fallback = DEFAULT_GROUP_OF[category.id];
  if (exists(fallback)) return fallback;
  return exists(EVERYDAY_GROUP) ? EVERYDAY_GROUP : (groups[0]?.id ?? EVERYDAY_GROUP);
}

// ---- Budget amounts ----

/**
 * A category's budget for the period starting on `periodStart`: the latest budget row on or before it (budgets
 * repeat until changed), else the category's default (the old monthly limit). Null when there is none (or it is 0).
 */
export function budgetAmount(category: Category, periodStart: ISODate, budgets: Budget[] = []): Fils | null {
  let row: Budget | null = null;
  for (const b of budgets) {
    if (b.categoryId !== category.id || compareDates(b.periodStart, periodStart) > 0) continue;
    if (!row || compareDates(b.periodStart, row.periodStart) > 0) row = b;
  }
  const amount = row ? row.amount : (category.monthlyLimit ?? null);
  return amount != null && amount > 0 ? amount : null;
}

// ---- Spending in a period ----

interface Flows {
  /** Per cost category: what has happened (up to and including today), refunds taken off. */
  spent: Map<string, Fils>;
  /** Per cost category: known costs later in the period (recurring, planned). */
  upcoming: Map<string, Fils>;
  /** Known costs not tied to a cost category: recurring and planned items with no category. */
  uncategorisedKnown: Fils;
  /** Costs that happened with no category (not known in advance). */
  uncategorisedSpent: Fils;
  income: Fils;
  /** Debt payments (cards with recorded purchases left out) and cheques in the period. */
  debtAndCheques: Fils;
}

function add(map: Map<string, Fils>, key: string, amount: Fils) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

/** Paid ahead of its due date (a salary that came early): it still belongs to the period it was due in. */
const onDueDates = (input: PlanInput) => input.overrides.map((o) => (o.paid && o.newDate && compareDates(o.newDate, o.originalDate) < 0 ? { ...o, newDate: null } : o));

function periodFlows(period: BudgetPeriod, input: PlanInput, today: ISODate): Flows {
  const costIds = new Set(input.categories.filter((c) => c.kind === 'cost').map((c) => c.id));
  const f: Flows = { spent: new Map(), upcoming: new Map(), uncategorisedKnown: 0, uncategorisedSpent: 0, income: 0, debtAndCheques: 0 };
  const happened = (date: ISODate) => compareDates(date, today) <= 0;

  for (const o of occurrencesInRange(input.recurring, onDueDates(input), period.start, period.end)) {
    if (o.kind === 'income') {
      f.income += o.amount;
      continue;
    }
    const cat = o.categoryId && costIds.has(o.categoryId) ? o.categoryId : null;
    if (!cat) f.uncategorisedKnown += o.amount;
    else add(happened(o.date) || o.paid ? f.spent : f.upcoming, cat, o.amount);
  }
  for (const t of input.transactions) {
    if (isTransfer(t) || compareDates(t.date, period.start) < 0 || compareDates(t.date, period.end) > 0) continue;
    const cat = t.categoryId && costIds.has(t.categoryId) ? t.categoryId : null;
    const done = !t.planned && happened(t.date);
    if (t.kind === 'income') {
      // Income in a cost category is a refund of that spending.
      if (cat) add(done ? f.spent : f.upcoming, cat, -t.amount);
      else f.income += t.amount;
      continue;
    }
    if (cat) add(done ? f.spent : f.upcoming, cat, t.amount);
    else if (done) f.uncategorisedSpent += t.amount;
    else f.uncategorisedKnown += t.amount;
  }
  const cards = cardsWithPurchases(input);
  for (const p of debtOutflows(input, period.start, period.end)) if (!cards.has(p.debtId)) f.debtAndCheques += p.amount;
  // In the period it is dated in, also when the bank clears it later.
  for (const c of input.cheques ?? []) {
    if (c.status !== 'cancelled' && compareDates(c.date, period.start) >= 0 && compareDates(c.date, period.end) <= 0) f.debtAndCheques += c.amount;
  }
  return f;
}

// ---- Pace ----

export type PaceStatus = 'ok' | 'fast' | 'over';

/** How far into the period `today` is (0..1, counting today as passed); 0 before it starts, 1 after it ends. */
export function periodProgress(period: BudgetPeriod, today: ISODate): number {
  if (compareDates(today, period.start) < 0) return 0;
  if (compareDates(today, period.end) > 0) return 1;
  return (diffDays(period.start, today) + 1) / period.days;
}

/** Spending faster than the days passing gets a little room (5% of the budget) before it shows as "fast". */
const PACE_ROOM = 0.05;

export function paceStatus(available: Fils, spent: Fils, committed: Fils, progress: number): PaceStatus {
  if (committed > available) return 'over';
  if (available > 0 && spent > available * (progress + PACE_ROOM)) return 'fast';
  return 'ok';
}

// ---- The budget of a period ----

export interface CategoryBudget {
  categoryId: string;
  name: string;
  groupId: string;
  /** This period's budget. */
  budget: Fils;
  /** Carried over from the period before (rollover; can be negative with 'all'). */
  carried: Fils;
  /** budget + carried */
  available: Fils;
  /** Happened so far (refunds taken off). */
  spent: Fils;
  /** Known costs still to come this period. */
  upcoming: Fils;
  /** available - spent - upcoming; negative when over. */
  left: Fils;
  /** (spent + upcoming) / available * 100, whole number (can be above 100); 100 when available is 0 or less. */
  pct: number;
  status: PaceStatus;
}

export interface GroupBudget {
  groupId: string;
  name: string;
  available: Fils;
  spent: Fils;
  upcoming: Fils;
  left: Fils;
  categories: CategoryBudget[];
}

export interface PeriodBudget {
  period: BudgetPeriod;
  /** Share of the period passed (0..1): the tick on the ring and bars. */
  progress: number;
  /** Days from today to the end of the period, counting today (0 when the period is over, all its days when ahead). */
  daysLeft: number;
  categories: CategoryBudget[];
  groups: GroupBudget[];
  /** Totals over the categories with a budget. */
  available: Fils;
  spent: Fils;
  upcoming: Fils;
  left: Fils;
  /** What's left a day until the period ends, never below 0. */
  perDay: Fils;
  status: PaceStatus;
  /**
   * Income in the period (refunds not included). For a period that has not ended it is at least the plan's monthly
   * income (recurring income that is still running), so a salary added today counts before its first payday.
   */
  income: Fils;
  /**
   * Known costs that are not budgets: recurring and planned items without a budgeted category, debt payments and
   * cheques. Spending that just happened in a category without a budget is in `unbudgetedSpent`, not here.
   */
  bills: Fils;
  /** Costs that happened in categories without a budget (or no category). */
  unbudgetedSpent: Fils;
  /** Money set aside for goals this period (the goals' monthly amounts). */
  goals: Fils;
  /** This period's budgets, without what was carried over (carried money is not new income). */
  budgeted: Fils;
  /** income - bills - budgets (this period's, without carry-overs) - goals. Zero means every dirham has a job. */
  leftToPlan: Fils;
}

/** How far back a rollover chain looks. */
const ROLLOVER_PERIODS = 12;

function categoryRow(
  c: Category,
  period: BudgetPeriod,
  input: PlanInput,
  today: ISODate,
  flows: Flows,
  carried: Fils,
  groups: CategoryGroup[],
): CategoryBudget | null {
  const budget = budgetAmount(c, period.start, input.budgets);
  if (budget == null) return null;
  const spent = flows.spent.get(c.id) ?? 0;
  const upcoming = flows.upcoming.get(c.id) ?? 0;
  const available = budget + carried;
  const left = available - spent - upcoming;
  return {
    categoryId: c.id,
    name: c.name,
    groupId: groupOf(c, groups),
    budget,
    carried,
    available,
    spent,
    upcoming,
    left,
    pct: available > 0 ? Math.round(((spent + upcoming) / available) * 100) : 100,
    status: paceStatus(available, spent, spent + upcoming, periodProgress(period, today)),
  };
}

/**
 * What a category carries into `period` from the periods before it: its rollover setting, from the period it was
 * turned on in (`rolloverSince`), at most 12 periods back; a period without a budget ends the chain.
 */
export function carriedInto(category: Category, period: BudgetPeriod, input: PlanInput, today: ISODate): Fils {
  const mode = category.rollover ?? 'off';
  const since = category.rolloverSince;
  if (mode === 'off' || !since) return 0;
  // Walk back to the first period of the chain, then forward.
  const chain: BudgetPeriod[] = [];
  let p = shiftPeriod(period, -1, input);
  for (let i = 0; i < ROLLOVER_PERIODS && compareDates(p.end, since) >= 0 && budgetAmount(category, p.start, input.budgets) != null; i++) {
    chain.unshift(p);
    p = shiftPeriod(p, -1, input);
  }
  let carried = 0;
  for (const q of chain) {
    const flows = periodFlows(q, input, today);
    const available = (budgetAmount(category, q.start, input.budgets) ?? 0) + carried;
    const left = available - (flows.spent.get(category.id) ?? 0) - (flows.upcoming.get(category.id) ?? 0);
    carried = mode === 'leftover' ? Math.max(0, left) : left;
  }
  return carried;
}

/** The whole budget of the period that contains `date` (or `period` itself), as of `today`. */
export function periodBudget(input: PlanInput, today: ISODate, period: BudgetPeriod = budgetPeriodFor(today, input)): PeriodBudget {
  const groups = [...(input.categoryGroups ?? DEFAULT_GROUPS)].sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1));
  const flows = periodFlows(period, input, today);
  const costCats = input.categories.filter((c) => c.kind === 'cost' && !c.archived).sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1));

  const categories: CategoryBudget[] = [];
  let bills = flows.uncategorisedKnown + flows.debtAndCheques;
  let unbudgetedSpent = flows.uncategorisedSpent;
  for (const c of costCats) {
    const row = categoryRow(c, period, input, today, flows, carriedInto(c, period, input, today), groups);
    if (row) categories.push(row);
    else {
      // No budget: its known costs are bills, its other spending is unbudgeted.
      bills += knownIn(c.id, period, input, today);
      unbudgetedSpent += (flows.spent.get(c.id) ?? 0) + (flows.upcoming.get(c.id) ?? 0) - knownIn(c.id, period, input, today);
    }
  }
  // Archived categories never get a budget, but what they hold still counts.
  for (const c of input.categories.filter((x) => x.kind === 'cost' && x.archived)) {
    bills += knownIn(c.id, period, input, today);
    unbudgetedSpent += (flows.spent.get(c.id) ?? 0) + (flows.upcoming.get(c.id) ?? 0) - knownIn(c.id, period, input, today);
  }

  const sum = (k: 'available' | 'spent' | 'upcoming' | 'left') => categories.reduce((s, c) => s + c[k], 0);
  const available = sum('available');
  const spent = sum('spent');
  const upcoming = sum('upcoming');
  const left = sum('left');
  const progress = periodProgress(period, today);
  const daysLeft =
    compareDates(today, period.end) > 0 ? 0 : compareDates(today, period.start) < 0 ? period.days : diffDays(today, period.end) + 1;
  const goals = goalsThisPeriod(input, today, period);
  const income = compareDates(period.end, today) < 0 ? flows.income : Math.max(flows.income, plannedMonthlyIncome(input, period));

  const groupRows: GroupBudget[] = groups
    .map((g) => {
      const cs = categories.filter((c) => c.groupId === g.id);
      return {
        groupId: g.id,
        name: g.name,
        available: cs.reduce((s, c) => s + c.available, 0),
        spent: cs.reduce((s, c) => s + c.spent, 0),
        upcoming: cs.reduce((s, c) => s + c.upcoming, 0),
        left: cs.reduce((s, c) => s + c.left, 0),
        categories: cs,
      };
    })
    .filter((g) => g.categories.length > 0);

  return {
    period,
    progress,
    daysLeft,
    categories,
    groups: groupRows,
    available,
    spent,
    upcoming,
    left,
    perDay: daysLeft > 0 ? Math.max(0, Math.floor(left / daysLeft)) : 0,
    status: categories.length === 0 ? 'ok' : paceStatus(available, spent, spent + upcoming, progress),
    income,
    bills,
    unbudgetedSpent,
    goals,
    budgeted: categories.reduce((s, c) => s + c.budget, 0),
    leftToPlan: income - bills - categories.reduce((s, c) => s + c.budget, 0) - goals,
  };
}

/** Monthly income of the recurring income items that have not ended before the period starts. */
function plannedMonthlyIncome(input: PlanInput, period: BudgetPeriod): Fils {
  return input.recurring
    .filter((r) => r.kind === 'income' && (r.endDate == null || compareDates(r.endDate, period.start) >= 0))
    .reduce((s, r) => s + monthlyEquivalent(r), 0);
}

/** Known costs (recurring and planned items) of one category in the period, refunds not included. */
function knownIn(categoryId: string, period: BudgetPeriod, input: PlanInput, today: ISODate): Fils {
  let total = 0;
  for (const o of occurrencesInRange(input.recurring, onDueDates(input), period.start, period.end)) {
    if (o.kind === 'cost' && o.categoryId === categoryId) total += o.amount;
  }
  for (const t of input.transactions) {
    if (isTransfer(t) || t.kind !== 'cost' || t.categoryId !== categoryId) continue;
    if (compareDates(t.date, period.start) < 0 || compareDates(t.date, period.end) > 0) continue;
    // A planned item, or one dated later in the period, was known in advance.
    if (t.planned || compareDates(t.date, today) > 0) total += t.amount;
  }
  return total;
}

// ---- Alerts (a category at 80% and over its budget) ----

/** The day in the period the category's spending first reached `share` of what it may spend, or null. */
function crossedOn(categoryId: string, available: Fils, share: number, period: BudgetPeriod, input: PlanInput, today: ISODate): ISODate | null {
  if (available <= 0) return null;
  const last = compareDates(today, period.end) < 0 ? today : period.end;
  for (let d = period.start; compareDates(d, last) <= 0; d = addDays(d, 1)) {
    const spent = periodFlows(period, input, d).spent.get(categoryId) ?? 0;
    if (spent >= available * share) return d;
  }
  return null;
}

/**
 * Budget alerts for the current period: "at 80%" when a category's spending reaches 80% of what it may spend, and
 * "over budget" when it passes it (then only that one). Muted categories get none. The phone is notified only on
 * the day it happened (`notifyOn` = that day when it is today), so an alert is never sent twice.
 */
export function budgetAlerts(input: PlanInput, today: ISODate): AppAlert[] {
  const pb = periodBudget(input, today);
  const muted = new Set(input.settings.budgetAlertsMuted ?? []);
  const cur = input.settings.currency;
  const fmt = (v: Fils) => formatMoneyTrim(v, cur);
  const out: AppAlert[] = [];
  for (const cb of pb.categories) {
    if (muted.has(cb.categoryId) || cb.available <= 0) continue;
    const over = cb.spent > cb.available;
    if (!over && cb.spent < cb.available * 0.8) continue;
    const kind = over ? 'budget-over' : 'budget-80';
    const date = over
      ? crossedOn(cb.categoryId, cb.available + 1, 1, pb.period, input, today)
      : crossedOn(cb.categoryId, cb.available, 0.8, pb.period, input, today);
    out.push({
      id: `${kind}:${cb.categoryId}:${pb.period.start}`,
      kind,
      severity: over ? 'caution' : 'info',
      title: over ? `${cb.name} is over budget` : `${cb.name} is at ${Math.floor((cb.spent / cb.available) * 100)}% of its budget`,
      message: over
        ? `${fmt(cb.spent)} spent of ${fmt(cb.available)}: ${fmt(cb.spent - cb.available)} over this period.`
        : `${fmt(cb.spent)} spent of ${fmt(cb.available)}: ${fmt(cb.available - cb.spent)} left this period.`,
      date,
      notifyOn: date === today ? today : null,
      refId: cb.categoryId,
    });
  }
  return out;
}

// ---- Suggestions (Pro: "Fill from my last 3 months") ----

/** Rounds up to the next AED 50 (5,000 fils). */
export const roundUpTo50 = (fils: Fils): Fils => Math.ceil(fils / 5000) * 5000;

export interface BudgetSuggestion {
  /** Spent (and known) in the period before. */
  lastPeriod: Fils;
  /** Average of the last 3 periods, rounded up to AED 50; null when none of them had spending. */
  average3: Fils | null;
}

/** What a category spent before `period`, to suggest its budget. */
export function suggestBudget(categoryId: string, period: BudgetPeriod, input: PlanInput, today: ISODate): BudgetSuggestion {
  const totals: Fils[] = [];
  for (let i = 1; i <= 3; i++) {
    const f = periodFlows(shiftPeriod(period, -i, input), input, today);
    totals.push(Math.max(0, (f.spent.get(categoryId) ?? 0) + (f.upcoming.get(categoryId) ?? 0)));
  }
  const withSpend = totals.filter((t) => t > 0);
  return {
    lastPeriod: totals[0],
    average3: withSpend.length === 0 ? null : roundUpTo50(Math.round(totals.reduce((s, t) => s + t, 0) / 3)),
  };
}

export interface CategoryHistoryPoint {
  period: BudgetPeriod;
  /** Spent and known in that period, refunds taken off (never below 0). */
  used: Fils;
  /** That period's budget, or null when it had none. */
  budget: Fils | null;
}

/** A category's last `n` periods up to and including `period`, oldest first (the bars in the category sheet). */
export function categoryHistory(categoryId: string, period: BudgetPeriod, input: PlanInput, today: ISODate, n = 6): CategoryHistoryPoint[] {
  const category = input.categories.find((c) => c.id === categoryId);
  const out: CategoryHistoryPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = shiftPeriod(period, -i, input);
    const f = periodFlows(p, input, today);
    out.push({
      period: p,
      used: Math.max(0, (f.spent.get(categoryId) ?? 0) + (f.upcoming.get(categoryId) ?? 0)),
      budget: category ? budgetAmount(category, p.start, input.budgets) : null,
    });
  }
  return out;
}

// ---- Goals ----

export interface GoalProgress {
  goalId: string;
  saved: Fils;
  /** target - saved, never below 0. */
  remaining: Fils;
  /** saved / target * 100, rounded down, at most 100 (100 when the target is 0). */
  pct: number;
  done: boolean;
  /** Months from this month to the due month, at least 1; null without a due date. */
  monthsLeft: number | null;
  /** What to set aside each month to be ready on time (rounded up to whole dirhams); null without a due date. */
  monthly: Fils | null;
}

function monthsBetween(from: ISODate, to: ISODate): number {
  const a = parseISODate(from);
  const b = parseISODate(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}

export function goalProgress(goal: Goal, moves: GoalMove[], today: ISODate): GoalProgress {
  const saved = moves.filter((m) => m.goalId === goal.id).reduce((s, m) => s + m.amount, 0);
  const remaining = Math.max(0, goal.target - saved);
  const done = saved >= goal.target;
  const monthsLeft = goal.dueDate ? Math.max(1, monthsBetween(today, goal.dueDate)) : null;
  return {
    goalId: goal.id,
    saved,
    remaining,
    pct: goal.target > 0 ? Math.min(100, Math.floor((Math.max(0, saved) / goal.target) * 100)) : 100,
    done,
    monthsLeft,
    monthly: monthsLeft == null ? null : Math.ceil(remaining / monthsLeft / 100) * 100,
  };
}

/**
 * What a goal asks for in a period: its monthly amount as it stood when the period began (moves before the start),
 * so adding money during the period doesn't shrink what the period asks for. 0 for a done goal or one without a date.
 */
export function goalAskInPeriod(goal: Goal, moves: GoalMove[], period: BudgetPeriod): Fils {
  const before = moves.filter((m) => m.goalId === goal.id && compareDates(m.date, period.start) < 0);
  return goalProgress(goal, before, period.start).monthly ?? 0;
}

/**
 * Money the active goals ask for: the sum of their monthly amounts. With a period, each goal's amount as it stood when
 * the period began (see goalAskInPeriod).
 */
export function goalsThisPeriod(input: Pick<PlanInput, 'goals' | 'goalMoves'>, today: ISODate, period?: BudgetPeriod): Fils {
  const moves = input.goalMoves ?? [];
  return (input.goals ?? [])
    .filter((g) => !g.archived)
    .reduce((s, g) => s + (period ? goalAskInPeriod(g, moves, period) : (goalProgress(g, moves, today).monthly ?? 0)), 0);
}

export interface GoalSetAside {
  /** Money already in the active goals (never below 0 per goal). */
  saved: Fils;
  /** What the goals still ask for this period: each goal's amount for the period minus what was added in it. */
  toAdd: Fils;
}

/**
 * Goal money that safe to spend must not treat as free (plan 5.7): what is already saved in the goals (it stays in
 * the user's accounts, so it is in the balance) and what they still ask for this period.
 */
export function goalSetAside(input: PlanInput, today: ISODate): GoalSetAside {
  const period = budgetPeriodFor(today, input);
  const moves = input.goalMoves ?? [];
  let saved = 0;
  let toAdd = 0;
  for (const g of input.goals ?? []) {
    if (g.archived) continue;
    // Money added with a later date is not in the goal yet.
    const sofar = moves.filter((m) => compareDates(m.date, today) <= 0);
    saved += Math.max(0, goalProgress(g, sofar, today).saved);
    const added = moves
      .filter((m) => m.goalId === g.id && m.amount > 0 && compareDates(m.date, period.start) >= 0 && compareDates(m.date, today) <= 0)
      .reduce((a, m) => a + m.amount, 0);
    toAdd += Math.max(0, goalAskInPeriod(g, moves, period) - added);
  }
  return { saved, toAdd };
}

/**
 * What this period's budgets still hold: the money left in every category, bills already planned in it not counted (safe
 * to spend takes those off by themselves). A category that is over holds nothing; it does not free up another one's money.
 */
export function budgetSetAside(input: PlanInput, today: ISODate): Fils {
  return periodBudget(input, today).categories.reduce((s, c) => s + Math.max(0, c.left), 0);
}

/**
 * An emergency fund of `months` months of bills: recurring costs (monthly equivalent), loan and plan payments, rounded
 * up to AED 100.
 */
export function emergencyTarget(input: PlanInput, months = 3): Fils {
  let monthly = 0;
  for (const r of input.recurring) if (r.kind === 'cost' && r.endDate == null) monthly += monthlyEquivalent(r);
  for (const d of input.debts) {
    if (d.archived) continue;
    if (d.type === 'loan') monthly += d.monthlyPayment;
    if (d.type === 'plan') monthly += d.monthlyAmount;
  }
  return Math.ceil((monthly * months) / 10000) * 10000;
}

/** The month a period mostly falls in (for labels); a payday period starting on the 25th belongs to the next month. */
export function periodMonth(period: BudgetPeriod): string {
  const mid = addDays(period.start, Math.floor(period.days / 2));
  return monthKey(mid);
}

