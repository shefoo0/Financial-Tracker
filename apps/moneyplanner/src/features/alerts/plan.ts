// Which alerts become notifications, and what they say. Pure.
import { addDays, diffDays, formatRange, parseISODate, today } from '@/lib/dates';
import { formatMoneyTrim } from '@/lib/money';
import type { AppAlert, BillReminders, ISODate, PlanInput } from '@/types';
import { chequesInRange, isHeld, weekStart } from '@/engine';
import { listUpcoming } from '@/features/dashboard/upcoming';

export const MAX_NOTIFICATIONS = 20;
export const NOTIFY_HOUR = 9;
export const GENERIC_TITLE = 'Money Planner';
export const GENERIC_BODY = 'Something needs attention in Money Planner';

export const BILL_GENERIC_BODY = 'A bill is due soon in Money Planner';
export const BILL_TITLE = 'Bill reminder';
export const LEAD_DAY_OPTIONS = [0, 1, 2, 3] as const;
const BILL_HORIZON_DAYS = 45;

export interface BillDue {
  /** Unique per payment. */
  key: string;
  /** The item behind it (what muting is by). */
  refId: string;
  date: ISODate;
  title: string;
  /** Formatted, e.g. "AED 6,500". */
  amount: string;
}

/** Unpaid costs due in the next weeks: recurring costs, debt payments, cheques, planned one-time costs. */
export function buildBills(input: PlanInput, todayStr: ISODate): BillDue[] {
  const cur = input.settings.currency;
  // A cheque that did not clear yet has its own question.
  const held = new Set((input.cheques ?? []).filter((c) => isHeld(c, todayStr)).map((c) => c.id));
  return listUpcoming(input, todayStr, BILL_HORIZON_DAYS)
    .filter((u) => u.kind === 'cost' && !held.has(u.refId))
    .map((u) => ({ key: u.key, refId: u.refId, date: u.date, title: u.title, amount: formatMoneyTrim(u.amount, cur) }));
}

/** Regular income due from today on, for the question on the day itself. */
export function buildIncome(input: PlanInput, todayStr: ISODate): BillDue[] {
  const cur = input.settings.currency;
  const due = (input.waiting ?? []).map((w) => ({ key: `r-${w.recurringId}-${w.originalDate}`, refId: w.recurringId, date: todayStr, title: w.name, amount: formatMoneyTrim(w.amount, cur) }));
  const next = listUpcoming(input, todayStr, BILL_HORIZON_DAYS)
    .filter((u) => u.kind === 'income' && u.markPaid.kind === 'recurring')
    .map((u) => ({ key: u.key, refId: u.refId, date: u.date, title: u.title, amount: formatMoneyTrim(u.amount, cur) }));
  return [...due, ...next];
}

/** Cheques to ask about, once: the morning after their date (the bank clears them during the day). */
export function buildCheques(input: PlanInput, todayStr: ISODate): BillDue[] {
  return chequesInRange(input, todayStr, addDays(todayStr, BILL_HORIZON_DAYS))
    .map((c) => ({ key: `c-${c.id}`, refId: c.id, date: addDays(c.date, 1), title: c.payee, amount: formatMoneyTrim(c.amount, input.settings.currency) }))
    .filter((c) => c.date >= todayStr);
}

/** "due today", "due tomorrow", "due in 3 days". */
export function dueLabel(due: ISODate, from: ISODate): string {
  const n = diffDays(from, due);
  return n <= 0 ? 'due today' : n === 1 ? 'due tomorrow' : `due in ${n} days`;
}

/** Label for a lead time choice. */
export function leadLabel(days: number): string {
  return days === 0 ? 'Same day' : days === 1 ? '1 day' : `${days} days`;
}

export interface PlannedNotification {
  alertId: string;
  at: Date;
  title: string;
  body: string;
  /** The screen a tap opens; without it the app just opens. */
  href?: string;
}

/** Sundays planned ahead, so the summary still comes when the app isn't opened for a while. */
const WEEKS_AHEAD = 4;
export const WEEK_TITLE = 'Your week is ready';

/**
 * "Your week" on the next Sundays at 18:00, once there is something to sum up. It has no amounts, so it says the same
 * when the profile is locked.
 */
export function planWeeks(input: PlanInput, now: Date): PlannedNotification[] {
  if (!input.settings.weeklySummary || !input.transactions.some((t) => t.kind === 'cost' && !t.transferId)) return [];
  const start = weekStart(today(now));
  return Array.from({ length: WEEKS_AHEAD + 1 }, (_, i) => addDays(start, i * 7))
    .map((monday) => {
      const { year, month, day } = parseISODate(addDays(monday, 6));
      return {
        alertId: `week-${monday}`,
        at: new Date(year, month - 1, day, 18, 0, 0),
        title: WEEK_TITLE,
        body: `See what you spent from ${formatRange(monday, addDays(monday, 6))}, and what is due next week.`,
        href: `/week?of=${monday}`,
      };
    })
    .filter((n) => n.at.getTime() > now.getTime())
    .slice(0, WEEKS_AHEAD);
}

/**
 * One notification per alert with a `notifyOn` date, at 09:00 local time, the
 * soonest 20 (iOS keeps at most 64 scheduled; the list is rebuilt on every
 * change and when the app opens). Past times are skipped. When the profile is
 * locked the text is generic so no amounts or names show on the lock screen.
 */
export function planNotifications(
  alerts: AppAlert[],
  locked: boolean,
  now: Date,
  bills: BillDue[] = [],
  reminders: BillReminders | null = null,
  income: BillDue[] = [],
  cheques: BillDue[] = [],
): PlannedNotification[] {
  const seen = new Set<string>();
  const out: PlannedNotification[] = [];
  const priority = new Set<string>();
  if (reminders?.on) {
    const muted = new Set(reminders.muted);
    const lead = Math.max(0, Math.min(3, Math.trunc(reminders.leadDays)));
    for (const b of bills) {
      if (muted.has(b.refId)) continue;
      const remindOn = addDays(b.date, -lead);
      const { year, month, day } = parseISODate(remindOn);
      let at = new Date(year, month - 1, day, NOTIFY_HOUR, 0, 0, 0);
      if (at.getTime() <= now.getTime()) {
        if (remindOn !== today(now)) continue;
        at = new Date(now.getTime() + 60_000);
      }
      const id = `bill:${b.key}`;
      priority.add(id);
      out.push({
        alertId: id,
        at,
        title: locked ? GENERIC_TITLE : BILL_TITLE,
        body: locked ? BILL_GENERIC_BODY : `${b.title} ${b.amount} ${dueLabel(b.date, today(now))}`,
      });
    }
  }
  const asks = [
    ...income.map((i) => ({ i, id: `income:${i.key}`, title: `Did ${i.title} arrive?`, body: `${i.amount} is due today. Open Money Planner to add it to your balance.` })),
    ...cheques.map((i) => ({ i, id: `cheque:${i.key}`, title: `Did the cheque to ${i.title} clear?`, body: `${i.amount}. Tick it in Coming up when it does. Until then it is held back from what is safe to spend.` })),
  ];
  for (const { i, id, title, body } of asks) {
    const { year, month, day } = parseISODate(i.date);
    const at = new Date(year, month - 1, day, NOTIFY_HOUR, 0, 0, 0);
    // Later that day the question on Home is enough.
    if (at.getTime() <= now.getTime()) continue;
    priority.add(id);
    out.push({ alertId: id, at, title: locked ? GENERIC_TITLE : title, body: locked ? GENERIC_BODY : body });
  }
  for (const a of alerts) {
    if (!a.notifyOn || seen.has(a.id)) continue;
    seen.add(a.id);
    const { year, month, day } = parseISODate(a.notifyOn);
    let at = new Date(year, month - 1, day, NOTIFY_HOUR, 0, 0, 0);
    if (at.getTime() <= now.getTime()) {
      // Today's 09:00 has passed: remind in a minute instead of skipping it. Earlier days are skipped.
      if (a.notifyOn !== today(now)) continue;
      at = new Date(now.getTime() + 60_000);
    }
    out.push({ alertId: a.id, at, title: locked ? GENERIC_TITLE : a.title, body: locked ? GENERIC_BODY : a.message });
    if (a.severity === 'high' || a.severity === 'caution') priority.add(a.id);
  }
  // Bills and serious alerts keep their place; info and good-news alerts fill what is left.
  const rank = (n: PlannedNotification) => (priority.has(n.alertId) ? 0 : 1);
  const byTime = (x: PlannedNotification, y: PlannedNotification) => x.at.getTime() - y.at.getTime();
  return out
    .sort((x, y) => rank(x) - rank(y) || byTime(x, y))
    .slice(0, MAX_NOTIFICATIONS)
    .sort(byTime);
}

const SEVERITY_ORDER = { high: 0, caution: 1, info: 2, good: 3 } as const;

/** Most serious first; same severity keeps the engine's order. */
export function sortBySeverity(alerts: AppAlert[]): AppAlert[] {
  return alerts
    .map((a, i) => ({ a, i }))
    .sort((x, y) => SEVERITY_ORDER[x.a.severity] - SEVERITY_ORDER[y.a.severity] || x.i - y.i)
    .map((x) => x.a);
}

/** The screen an alert is about. */
export function alertRoute(kind: AppAlert['kind']): '/month' | '/debts' | '/cheques' | '/budget' {
  switch (kind) {
    case 'budget-80':
    case 'budget-over':
      return '/budget';
    case 'shortfall-zero':
    case 'shortfall-buffer':
      return '/month';
    case 'cheque-uncovered':
      return '/cheques';
    default:
      return '/debts';
  }
}

export interface ThresholdDrafts {
  debtCautionPct: string;
  debtHighPct: string;
  cardUsagePct: string;
}

export type ThresholdErrors = Partial<Record<keyof ThresholdDrafts, string>>;

/** Whole percentages 1-100; the caution level must be below the high level. */
export function validateThresholds(d: ThresholdDrafts): { errors: ThresholdErrors; value: { debtCautionPct: number; debtHighPct: number; cardUsagePct: number } | null } {
  const errors: ThresholdErrors = {};
  const parse = (key: keyof ThresholdDrafts): number => {
    const t = d[key].trim();
    if (!/^\d{1,3}$/.test(t) || Number(t) < 1 || Number(t) > 100) {
      errors[key] = 'Enter a whole number from 1 to 100.';
      return NaN;
    }
    return Number(t);
  };
  const caution = parse('debtCautionPct');
  const high = parse('debtHighPct');
  const card = parse('cardUsagePct');
  if (!errors.debtCautionPct && !errors.debtHighPct && caution >= high) errors.debtCautionPct = 'The caution level must be lower than the high level.';
  if (Object.keys(errors).length) return { errors, value: null };
  return { errors, value: { debtCautionPct: caution, debtHighPct: high, cardUsagePct: card } };
}

/** When each notification was last due to show (alert id -> time), so that one is never shown twice. */
export type Shown = Record<string, number>;
const KEEP_SHOWN_MS = 48 * 60 * 60 * 1000;

/**
 * Leaves out today's reminders that were already shown: the list is rebuilt each time the app opens or something
 * changes, and "in a minute" would otherwise come again every time. One still on its way keeps its time.
 */
export function withoutRepeats(planned: PlannedNotification[], shown: Shown, now: Date): { planned: PlannedNotification[]; shown: Shown } {
  const t = now.getTime();
  const out: PlannedNotification[] = [];
  for (const n of planned) {
    const before = shown[n.alertId];
    const sameDay = before != null && today(new Date(before)) === today(n.at);
    if (sameDay && before <= t) continue;
    out.push(sameDay && before < n.at.getTime() ? { ...n, at: new Date(before) } : n);
  }
  const next = shownOnly(shown, now);
  for (const n of out) next[n.alertId] = n.at.getTime();
  return { planned: out, shown: next };
}

/** Without the ones that never showed (cancelled) and the old ones. */
export function shownOnly(shown: Shown, now: Date): Shown {
  const t = now.getTime();
  return Object.fromEntries(Object.entries(shown).filter(([, at]) => at <= t && at > t - KEEP_SHOWN_MS));
}
