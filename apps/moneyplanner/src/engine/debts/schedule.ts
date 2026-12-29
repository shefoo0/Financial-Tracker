// Scheduled payments of loans, cards and instalment plans (pure, no React or storage).
// Money is integer fils; dates are 'YYYY-MM-DD'.
import type {
  CreditCard,
  Debt,
  DebtOverride,
  DebtPayment,
  Fils,
  InstalmentPlan,
  ISODate,
  Loan,
  PlanInput,
} from '@/types';
import { addDays, addMonthKey, addMonths, compareDates, daysInMonth, diffDays, monthKey, monthStart, toISODate } from '@/lib/dates';
import { accountOf, countsAfterStart } from '../accounts';
import { occurrencesInRange } from '../recurring';

export interface DebtScheduledPayment {
  debtId: string;
  /** Date it happens (after a move override). */
  date: ISODate;
  /** Date it was scheduled for before overrides. */
  originalDate: ISODate;
  amount: Fils;
  kind: 'loan' | 'card' | 'plan';
  label: string;
  /** A logged payment's account; missing = the main account, which scheduled ones are expected to leave. */
  accountId?: string | null;
}

/** Hard cap on months simulated per debt (a runaway guard: 125 years). */
const MAX_MONTHS = 1500;

/** Debts that are not archived. Tolerates inputs without the milestone 2 lists. */
export function activeDebts(input: PlanInput): Debt[] {
  return (input.debts ?? []).filter((d) => !d.archived);
}

const paymentsOf = (input: PlanInput, debtId: string): DebtPayment[] =>
  (input.debtPayments ?? []).filter((p) => p.debtId === debtId);

function overridesOf(input: PlanInput, debtId: string): Map<ISODate, DebtOverride> {
  const m = new Map<ISODate, DebtOverride>();
  for (const o of input.debtOverrides ?? []) if (o.debtId === debtId) m.set(o.originalDate, o);
  return m;
}

/** The latest original date of an override that moves a payment, so moved payments are not cut off. */
function extendLimit(limit: ISODate, ov: Map<ISODate, DebtOverride>): ISODate {
  let out = limit;
  for (const o of ov.values()) if (o.newDate && compareDates(o.originalDate, out) > 0) out = o.originalDate;
  return out;
}

/** The date in a month for a day number 1-31, clamped to the month's end. */
export function dayIn(month: string, day: number): ISODate {
  const [y, m] = month.split('-').map(Number);
  const d = Math.floor(Number(day)) || 1;
  return toISODate(y, m, Math.min(Math.max(1, d), daysInMonth(y, m)));
}

const sum = (xs: { amount: Fils }[]) => xs.reduce((s, x) => s + x.amount, 0);

/** Logged payments of a debt dated on or after `after` (they reduce the remaining balance). */
function loggedAfter(input: PlanInput, debtId: string, after: ISODate): DebtPayment[] {
  return paymentsOf(input, debtId).filter((p) => compareDates(p.date, after) >= 0);
}

/** How many days from a due date a payment can be and still be for that one, when it is in another month. */
export const NEAR_DAYS = 10;

/**
 * The month whose payment a regular one of a loan or plan is for: its own calendar month, or the one next to it when it
 * was paid within a few days of that due date (due the 28th, paid on the 1st) and `free` says nothing paid it yet.
 */
function monthPaid(date: ISODate, day: (month: string) => ISODate | undefined, free: (month: string) => boolean): string {
  const own = monthKey(date);
  const gap = (month: string) => {
    const due = day(month);
    return due && free(month) ? Math.abs(diffDays(due, date)) : Infinity;
  };
  const near = [addMonthKey(own, -1), addMonthKey(own, 1)].sort((a, b) => gap(a) - gap(b))[0];
  return gap(near) <= NEAR_DAYS && gap(near) < gap(own) ? near : own;
}

/** Months (YYYY-MM) whose scheduled payment a logged 'regular' payment of a loan stands for. */
function regularMonths(loan: Loan, logs: DebtPayment[], ov: Map<ISODate, DebtOverride>): Set<string> {
  const out = new Set<string>();
  const day = (month: string) => dayIn(month, loan.paymentDay);
  const free = (month: string) => !out.has(month) && compareDates(day(month), loan.balanceDate) > 0 && !ov.get(day(month))?.skip;
  for (const p of [...logs].sort((a, b) => compareDates(a.date, b.date))) if (p.kind === 'regular') out.add(monthPaid(p.date, day, free));
  return out;
}

/** The change that skips the due payment another payment was made for: it goes when that payment is deleted. */
export const skipIdOf = (paymentId: string) => `skip-${paymentId}`;

/** A logged payment that stands for a scheduled one: a regular one, or an extra one that a due payment was skipped for. */
export const standsForDue = (p: DebtPayment, input: PlanInput): boolean => p.kind === 'regular' || (input.debtOverrides ?? []).some((o) => o.id === skipIdOf(p.id) && o.skip);

/** What partial payments already paid of a month's payment. */
const partlyPaid = (logs: DebtPayment[], month: string): Fils => sum(logs.filter((p) => p.kind === 'partial' && monthKey(p.date) === month));

/** Something that adds to what a card owes (a refund is negative). */
export interface CardCharge {
  date: ISODate;
  amount: Fils;
  label: string;
  /** The item, plan or card it comes from. */
  refId: string;
  kind: 'purchase' | 'instalment' | 'interest';
}

interface Sim {
  payments: DebtScheduledPayment[];
  /** Balance left after the last simulated payment. */
  remaining: Fils;
  /** Cards: estimated interest added to the balance, dated on the due date it follows. */
  interest?: { date: ISODate; amount: Fils }[];
}

function loanSim(loan: Loan, input: PlanInput, to: ISODate): Sim {
  const logs = loggedAfter(input, loan.id, loan.balanceDate);
  let remaining = Math.max(0, loan.balance - sum(logs));
  const ov = overridesOf(input, loan.id);
  const replaced = regularMonths(loan, logs, ov);
  const limit = extendLimit(to, ov);
  const payments: DebtScheduledPayment[] = [];
  const first = monthKey(loan.balanceDate);
  const rate = loan.annualRatePct && loan.annualRatePct > 0 ? loan.annualRatePct : 0;
  // With a rate, stop after 30 years: a payment that doesn't beat the interest never pays it off.
  const maxMonths = rate ? 360 : MAX_MONTHS;
  for (let i = 0; i < maxMonths && remaining > 0; i++) {
    const month = addMonthKey(first, i);
    const orig = dayIn(month, loan.paymentDay);
    if (compareDates(orig, loan.balanceDate) <= 0) continue;
    if (compareDates(orig, limit) > 0) break;
    if (loan.endDate && compareDates(orig, loan.endDate) > 0) break;
    if (rate) remaining += Math.round((remaining * rate) / 12 / 100);
    if (replaced.has(month)) continue;
    const o = ov.get(orig);
    if (o?.skip) continue;
    const amount = Math.min((o?.newAmount ?? loan.monthlyPayment) - partlyPaid(logs, month), remaining);
    if (amount <= 0) continue;
    remaining -= amount;
    payments.push({ debtId: loan.id, date: o?.newDate ?? orig, originalDate: orig, amount, kind: 'loan', label: `${loan.name} payment` });
  }
  return { payments, remaining };
}

/**
 * All instalments of a plan (also when it sits on a card), after logged payments and overrides. A regular logged payment
 * stands for its own month's instalment (what is left of it: for the next ones), a partial one lowers its month's, and
 * anything paid beyond that comes off the end. Instalments nobody logged count as paid on their dates, like every other debt.
 * `consumed` is the number of instalments fully covered by logged payments.
 */
export function planInstalments(plan: InstalmentPlan, input: PlanInput): { payments: DebtScheduledPayment[]; consumed: number } {
  const n = Math.max(0, Math.floor(plan.payments));
  const ov = overridesOf(input, plan.id);
  const logs = paymentsOf(input, plan.id).sort((a, b) => compareDates(a.date, b.date));
  const rows = Array.from({ length: n }, (_, i) => {
    const full = Math.max(0, i === n - 1 ? plan.total - plan.monthlyAmount * (n - 1) : plan.monthlyAmount);
    return { orig: addMonths(plan.firstPaymentDate, i), full, due: full };
  });
  let spare = 0;
  const cover = (amount: Fils, month: string, orNext: boolean) => {
    let left = amount;
    const own = rows.findIndex((r) => monthKey(r.orig) === month);
    if (own >= 0 && rows[own].due > 0) {
      const use = Math.min(left, rows[own].due);
      rows[own].due -= use;
      left -= use;
    }
    while (orNext && left > 0) {
      const next = rows.find((r) => r.due > 0 && monthKey(r.orig) >= month) ?? rows.find((r) => r.due > 0);
      if (!next) break;
      const use = Math.min(left, next.due);
      next.due -= use;
      left -= use;
    }
    spare += left;
  };
  for (const p of logs) {
    if (p.kind === 'extra') spare += p.amount;
    else if (p.kind === 'partial') cover(p.amount, monthKey(p.date), false);
    else {
      const of = (month: string) => rows.find((r) => monthKey(r.orig) === month);
      cover(p.amount, monthPaid(p.date, (m) => of(m)?.orig, (m) => { const r = of(m)!; return r.due === r.full && !ov.get(r.orig)?.skip; }), true);
    }
  }
  // An extra payment that stands for a skipped instalment (paid in another month) settles that one, not the last.
  for (const r of rows) {
    if (!ov.get(r.orig)?.skip) continue;
    const use = Math.min(spare, r.due);
    r.due -= use;
    spare -= use;
  }
  for (let i = rows.length - 1; i >= 0 && spare > 0; i--) {
    if (ov.get(rows[i].orig)?.skip) continue;
    const use = Math.min(spare, rows[i].due);
    rows[i].due -= use;
    spare -= use;
  }
  let consumed = 0;
  const payments: DebtScheduledPayment[] = [];
  for (const { orig, full, due } of rows) {
    if (due <= 0 && full > 0) {
      consumed++;
      continue;
    }
    const o = ov.get(orig);
    if (o?.skip || due <= 0) continue;
    // A set amount is for the whole instalment: what a partial payment covered comes off it too.
    const amount = o?.newAmount == null ? due : Math.max(0, o.newAmount - (full - due));
    if (amount > 0) payments.push({ debtId: plan.id, date: o?.newDate ?? orig, originalDate: orig, amount, kind: 'plan', label: `${plan.name} instalment` });
  }
  return { payments, consumed };
}

/** Whether a plan is paid as part of a card (the card exists and isn't archived). */
function linkedCard(plan: InstalmentPlan, input: PlanInput): CreditCard | null {
  if (!plan.cardId) return null;
  const c = activeDebts(input).find((d) => d.id === plan.cardId);
  return c && c.type === 'card' ? c : null;
}

/** The amount a card plan pays on a due date for a balance. */
export function cardPaymentFor(card: CreditCard, balance: Fils): Fils {
  if (balance <= 0) return 0;
  if (card.plan === 'full') return balance;
  if (card.plan === 'fixed') return Math.min(Math.max(0, card.fixedAmount ?? 0), balance);
  return Math.min(balance, Math.max(Math.round((balance * card.minPct) / 100), card.minFloor));
}

/** Estimated interest for a month on a balance, at the card's monthly rate. */
export const interestFor = (card: CreditCard, balance: Fils): Fils =>
  balance > 0 ? Math.round((balance * Math.max(0, card.monthlyRatePct)) / 100) : 0;

/**
 * Purchases (and refunds, negative) charged to a card after its balance date, oldest first: one-time items and
 * recurring items with this cardId, up to `to`. Transfers are not purchases. `actualOnly` leaves out planned items.
 */
export function cardPurchases(card: CreditCard, input: PlanInput, to: ISODate, actualOnly = false): CardCharge[] {
  const from = addDays(card.balanceDate, 1);
  if (compareDates(from, to) > 0) return [];
  const out: CardCharge[] = [];
  for (const t of input.transactions ?? []) {
    if (t.cardId !== card.id || t.transferId || (actualOnly && t.planned)) continue;
    if (compareDates(t.date, from) < 0 || compareDates(t.date, to) > 0) continue;
    out.push({ date: t.date, amount: t.kind === 'cost' ? t.amount : -t.amount, label: t.description, refId: t.id, kind: 'purchase' });
  }
  if (!actualOnly) {
    // Regular costs on the card, and single ones the user paid with it.
    const paidWith = new Set((input.overrides ?? []).filter((o) => o.cardId === card.id).map((o) => o.recurringId));
    const onCard = (input.recurring ?? []).filter((r) => r.cardId === card.id || paidWith.has(r.id));
    for (const o of occurrencesInRange(onCard, input.overrides ?? [], from, to)) if (o.cardId === card.id) out.push({ date: o.date, amount: o.kind === 'cost' ? o.amount : -o.amount, label: o.name, refId: o.recurringId, kind: 'purchase' });
  }
  return out.sort((a, b) => compareDates(a.date, b.date));
}

/** The statement date that a due date pays: the statement day before the due day (this month or last month). */
export function statementDateFor(card: CreditCard, dueDate: ISODate): ISODate {
  const month = monthKey(dueDate);
  return card.statementDay < card.dueDay ? dayIn(month, card.statementDay) : dayIn(addMonthKey(month, -1), card.statementDay);
}

function cardSim(card: CreditCard, input: PlanInput, to: ISODate): Sim {
  const logs = loggedAfter(input, card.id, card.balanceDate);
  // Below zero = the bank owes the user (a refund or paying too much): it goes off the next purchases.
  let balance = card.balance;
  // Purchases recorded on the card are billed on their statement and paid on the following due date.
  // Which bill a payment is for must not depend on how far this looks: it always sees past the last payment.
  const regular = logs.filter((p) => p.kind === 'regular').sort((a, b) => compareDates(a.date, b.date));
  const beyond = regular.length ? addDays(regular[regular.length - 1].date, 70) : to;
  const purchases = cardPurchases(card, input, compareDates(beyond, to) > 0 ? beyond : to);
  const used = new Set<string>();
  const lastPurchase = purchases.length ? purchases[purchases.length - 1].date : '0000-00-00';
  let billed = 0;
  const lastLog = logs.reduce((m, p) => (monthKey(p.date) > m ? monthKey(p.date) : m), '');
  const ov = overridesOf(input, card.id);
  const limit = extendLimit(to, ov);
  const instalments = activeDebts(input)
    .filter((d): d is InstalmentPlan => d.type === 'plan' && d.cardId === card.id)
    .flatMap((p) => planInstalments(p, input).payments)
    .filter((p) => compareDates(p.date, card.balanceDate) > 0);
  const lastInstalment = instalments.reduce<ISODate>((m, p) => (compareDates(p.date, m) > 0 ? p.date : m), '0000-00-00');
  const payments: DebtScheduledPayment[] = [];
  const interest: { date: ISODate; amount: Fils }[] = [];
  /**
   * Whether payments after the due day were for that bill (and marks them). Up to the next statement they are. After it
   * they can be for the next bill too: then the amount says which, and the calendar month when both are as close.
   */
  const paidLate = (month: string, due: ISODate, bill: Fils, owed: Fils): boolean => {
    const nextDue = dayIn(addMonthKey(month, 1), card.dueDay);
    const nextCloses = statementDateFor(card, nextDue);
    let rest = bill;
    let found = false;
    for (const p of regular) {
      if (rest <= 0) break;
      if (used.has(p.id) || compareDates(p.date, due) <= 0 || compareDates(p.date, nextDue) > 0) continue;
      if (compareDates(p.date, nextCloses) > 0) {
        const o = ov.get(nextDue);
        const more = sum(purchases.slice(billed).filter((x) => compareDates(x.date, nextCloses) <= 0)) + sum(instalments.filter((x) => monthKey(x.date) === monthKey(nextDue)));
        const next = o?.skip ? 0 : (o?.newAmount ?? cardPaymentFor(card, owed - bill + more));
        const [here, there] = [Math.abs(p.amount - rest), Math.abs(p.amount - next)];
        if (next > 0 && (here > there || (here === there && monthKey(p.date) !== month))) continue;
      }
      used.add(p.id);
      rest -= p.amount;
      found = true;
    }
    return found;
  };
  const first = monthKey(card.balanceDate);
  for (let i = 0; i < MAX_MONTHS; i++) {
    const month = addMonthKey(first, i);
    if (compareDates(monthStart(month), limit) > 0) break;
    if (balance <= 0 && lastLog < month && monthKey(lastInstalment) < month && billed >= purchases.length && compareDates(lastPurchase, monthStart(month)) < 0) break;
    balance += sum(instalments.filter((p) => monthKey(p.date) === month));
    const orig = dayIn(month, card.dueDay);
    // Payments logged by the due day (and parts of this month's payment) lower it; later ones come off after it.
    const paidIn = logs.filter((p) => monthKey(p.date) === month);
    const before = sum(paidIn.filter((p) => p.kind === 'partial' || compareDates(p.date, orig) <= 0));
    balance -= before;
    const after = sum(paidIn) - before;
    if (compareDates(orig, card.balanceDate) <= 0 || compareDates(orig, limit) > 0) {
      balance -= after;
      continue;
    }
    const statement = statementDateFor(card, orig);
    while (billed < purchases.length && compareDates(purchases[billed].date, statement) <= 0) balance += purchases[billed++].amount;
    const o = ov.get(orig);
    const whole = card.plan === 'full' && o?.newAmount == null;
    // Paid between the statement and the due day. One before the statement closed only lowers it, unless a set amount is due.
    const inTime = regular.filter((p) => !used.has(p.id) && compareDates(p.date, orig) <= 0 && (compareDates(p.date, statement) > 0 || (!whole && monthKey(p.date) === month)));
    for (const p of inTime) used.add(p.id);
    if (!o?.skip) {
      const paid = sum(inTime);
      const planned = o?.newAmount ?? cardPaymentFor(card, balance + paid);
      // The whole balance is already lower by what was paid; a set amount is not.
      const pay = Math.min(planned - paid - (whole ? 0 : partlyPaid(logs, month)), balance);
      const late = pay > 0 ? paidLate(month, orig, pay, balance) : false;
      if (pay > 0 && !late && inTime.length === 0) {
        balance -= pay;
        payments.push({ debtId: card.id, date: o?.newDate ?? orig, originalDate: orig, amount: pay, kind: 'card', label: `${card.name} payment` });
      }
    }
    balance -= after;
    if (card.plan !== 'full') {
      const charge = interestFor(card, balance);
      if (charge > 0) {
        balance += charge;
        interest.push({ date: orig, amount: charge });
      }
    }
  }
  return { payments, remaining: balance, interest };
}

/**
 * Everything that adds to what a card owes after its balance date, up to `to`, oldest first: purchases (refunds
 * negative), the instalments of plans that sit on the card, and estimated interest. These are the card's spending in
 * the balance; paying the card only moves money from the bank to the card.
 */
export function cardCharges(card: CreditCard, input: PlanInput, to: ISODate): CardCharge[] {
  const plans: CardCharge[] = activeDebts(input)
    .filter((d): d is InstalmentPlan => d.type === 'plan' && d.cardId === card.id)
    .flatMap((p) => planInstalments(p, input).payments)
    .filter((p) => compareDates(p.date, card.balanceDate) > 0 && compareDates(p.date, to) <= 0)
    .map((p) => ({ date: p.date, amount: p.amount, label: `${p.label} (on ${card.name})`, refId: p.debtId, kind: 'instalment' }));
  const interest: CardCharge[] = (cardSim(card, input, to).interest ?? [])
    .filter((x) => compareDates(x.date, to) <= 0)
    .map((x) => ({ ...x, label: `${card.name} interest (estimate)`, refId: card.id, kind: 'interest' }));
  return [...cardPurchases(card, input, to), ...plans, ...interest].sort((a, b) => compareDates(a.date, b.date));
}

/**
 * What a card owes at the end of `date`: its balance, plus charges, minus payments made (logged or scheduled) by then.
 * Below zero when the card is in credit, so that a refund or paying too much is never lost from the total.
 */
export function cardOwedAt(card: CreditCard, input: PlanInput, date: ISODate): Fils {
  if (compareDates(date, card.balanceDate) < 0) return card.balance;
  const charges = sum(cardCharges(card, input, date));
  const logged = sum(loggedAfter(input, card.id, card.balanceDate).filter((p) => compareDates(p.date, date) <= 0));
  const scheduled = sum(cardSim(card, input, date).payments.filter((p) => compareDates(p.date, date) <= 0));
  return card.balance + charges - logged - scheduled;
}

/** `cardOwedAt` for any day up to `to`, worked out once: for charts, which ask for every day. */
export function cardOwedUpTo(card: CreditCard, input: PlanInput, to: ISODate): (date: ISODate) => Fils {
  const moves = [
    ...cardCharges(card, input, to).map((c) => ({ date: c.date, amount: c.amount })),
    ...loggedAfter(input, card.id, card.balanceDate).map((p) => ({ date: p.date, amount: -p.amount })),
    ...cardSim(card, input, to).payments.map((p) => ({ date: p.date, amount: -p.amount })),
  ].sort((a, b) => compareDates(a.date, b.date));
  const totals: Fils[] = [];
  for (const m of moves) totals.push((totals[totals.length - 1] ?? card.balance) + m.amount);
  return (date) => {
    if (compareDates(date, card.balanceDate) < 0) return card.balance;
    let lo = 0;
    let hi = moves.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compareDates(moves[mid].date, date) <= 0) lo = mid + 1;
      else hi = mid;
    }
    return lo === 0 ? card.balance : totals[lo - 1];
  };
}

function simulate(debt: Debt, input: PlanInput, to: ISODate): Sim {
  if (debt.type === 'loan') return loanSim(debt, input, to);
  if (debt.type === 'card') return cardSim(debt, input, to);
  const { payments } = planInstalments(debt, input);
  const remaining = Math.max(0, debt.total - sum(paymentsOf(input, debt.id)));
  return { payments, remaining: payments.reduce((r, p) => r - p.amount, remaining) };
}

const byDate = (a: DebtScheduledPayment, b: DebtScheduledPayment) =>
  compareDates(a.date, b.date) || compareDates(a.originalDate, b.originalDate);

/**
 * Scheduled payments of one debt between from and to (inclusive), after logged payments and overrides.
 * Archived debts give []. A plan that sits on an active card gives [] too: its instalments are
 * added to the card's balance, so they are paid as part of the card (use `planInstalments` to list them).
 */
export function debtSchedule(debt: Debt, input: PlanInput, from: ISODate, to: ISODate): DebtScheduledPayment[] {
  if (debt.archived || compareDates(from, to) > 0) return [];
  if (debt.type === 'plan' && linkedCard(debt, input)) return [];
  return simulate(debt, input, to)
    .payments.filter((p) => compareDates(p.date, from) >= 0 && compareDates(p.date, to) <= 0)
    .sort(byDate);
}

/** Scheduled payments of all active debts between from and to, sorted by date. */
export function allDebtPayments(input: PlanInput, from: ISODate, to: ISODate): DebtScheduledPayment[] {
  const out: DebtScheduledPayment[] = [];
  for (const d of activeDebts(input)) out.push(...debtSchedule(d, input, from, to));
  return out.sort(byDate);
}

/**
 * Everything that leaves the bank for debts between from and to: scheduled payments plus logged
 * payments dated after their account's starting balance date (earlier ones are already in the balance).
 * A logged 'regular' payment has already replaced its month's scheduled one, so nothing is counted twice.
 */
export function debtOutflows(input: PlanInput, from: ISODate, to: ISODate): DebtScheduledPayment[] {
  const out = allDebtPayments(input, from, to);
  for (const d of activeDebts(input)) {
    for (const p of paymentsOf(input, d.id)) {
      if (compareDates(p.date, from) < 0 || compareDates(p.date, to) > 0) continue;
      if (input.settings?.startingBalanceDate && !countsAfterStart(accountOf(p, input), p.date, input)) continue;
      out.push({ debtId: d.id, date: p.date, originalDate: p.date, amount: p.amount, kind: d.type, label: `${d.name} payment (logged)`, ...(p.accountId ? { accountId: p.accountId } : {}) });
    }
  }
  return out.sort(byDate);
}

/**
 * What is left to pay at the end of `date`, by the same rules as the balances: scheduled payments up to then count as
 * made, a card adds what was charged to it. Never below zero.
 */
export function remainingOf(debt: Debt, input: PlanInput, date: ISODate): Fils {
  if (debt.type === 'card') return Math.max(0, cardOwedAt(debt, input, date));
  if (debt.type === 'plan') {
    const { payments } = planInstalments(debt, input);
    const paid = sum(payments.filter((p) => compareDates(p.date, date) <= 0));
    return Math.max(0, debt.total - sum(paymentsOf(input, debt.id)) - paid);
  }
  const { payments, remaining } = loanSim(debt, input, date);
  // A payment moved to a later date is still owed.
  return remaining + sum(payments.filter((p) => compareDates(p.date, date) > 0));
}

/** The plan without card purchases after `date`: for "when is what I owe today paid off?" new purchases never end. */
export function withoutNewPurchases(input: PlanInput, date: ISODate): PlanInput {
  const cards = new Set(activeDebts(input).filter((d) => d.type === 'card').map((d) => d.id));
  const onCard = (x: { cardId?: string | null }) => !!x.cardId && cards.has(x.cardId);
  if (!input.recurring.some(onCard) && !input.transactions.some(onCard)) return input;
  return {
    ...input,
    transactions: input.transactions.filter((t) => !onCard(t) || compareDates(t.date, date) <= 0),
    recurring: input.recurring.map((r) => (onCard(r) && (r.endDate == null || compareDates(r.endDate, date) > 0) ? { ...r, endDate: date } : r)),
  };
}

/** True when a loan's schedule includes estimated interest (an annual rate is set). */
export const loanHasRate = (debt: Debt): boolean => debt.type === 'loan' && !!debt.annualRatePct && debt.annualRatePct > 0;

/** Result of simulating a debt to the end of its schedule (up to `to`). */
export function debtLifetime(debt: Debt, input: PlanInput, to: ISODate): { payments: DebtScheduledPayment[]; remaining: Fils } {
  return simulate(debt, input, to);
}

/**
 * "k of N paid" for a loan with an end date or an instalment plan, counting the payments before
 * `beforeDate` (the payment about to be shown). Null for cards and loans without an end date.
 */
export function debtProgress(debt: Debt, input: PlanInput, beforeDate: ISODate): { paid: number; total: number } | null {
  if (debt.type === 'card' || (debt.type === 'loan' && !debt.endDate)) return null;
  if (debt.type === 'plan') {
    const { payments, consumed } = planInstalments(debt, input);
    const paid = consumed + payments.filter((p) => compareDates(p.date, beforeDate) < 0).length;
    return { paid: Math.min(paid, debt.payments), total: debt.payments };
  }
  const logs = loggedAfter(input, debt.id, debt.balanceDate).filter((p) => standsForDue(p, input));
  const all = loanSim(debt, input, debt.endDate as ISODate).payments;
  const paid = logs.length + all.filter((p) => compareDates(p.date, beforeDate) < 0).length;
  return { paid, total: logs.length + all.length };
}
