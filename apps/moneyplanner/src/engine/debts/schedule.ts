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
import { addDays, addMonthKey, addMonths, compareDates, daysInMonth, monthKey, monthStart, toISODate } from '@/lib/dates';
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
function dayIn(month: string, day: number): ISODate {
  const [y, m] = month.split('-').map(Number);
  const d = Math.floor(Number(day)) || 1;
  return toISODate(y, m, Math.min(Math.max(1, d), daysInMonth(y, m)));
}

const sum = (xs: { amount: Fils }[]) => xs.reduce((s, x) => s + x.amount, 0);

/** Logged payments of a debt dated on or after `after` (they reduce the remaining balance). */
function loggedAfter(input: PlanInput, debtId: string, after: ISODate): DebtPayment[] {
  return paymentsOf(input, debtId).filter((p) => compareDates(p.date, after) >= 0);
}

/** Months (YYYY-MM) that have a logged 'regular' payment: that month's scheduled payment is replaced. */
function regularMonths(logs: DebtPayment[]): Set<string> {
  return new Set(logs.filter((p) => p.kind === 'regular').map((p) => monthKey(p.date)));
}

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
  const replaced = regularMonths(logs);
  const ov = overridesOf(input, loan.id);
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
 * All instalments of a plan (also when it sits on a card), after logged payments and overrides.
 * Logged payments of the plan are used up against the earliest instalments first.
 * `consumed` is the number of instalments fully covered by logged payments.
 */
export function planInstalments(plan: InstalmentPlan, input: PlanInput): { payments: DebtScheduledPayment[]; consumed: number } {
  const n = Math.max(0, Math.floor(plan.payments));
  const ov = overridesOf(input, plan.id);
  let logged = sum(paymentsOf(input, plan.id));
  let consumed = 0;
  const payments: DebtScheduledPayment[] = [];
  for (let i = 0; i < n; i++) {
    const orig = addMonths(plan.firstPaymentDate, i);
    let amount = i === n - 1 ? plan.total - plan.monthlyAmount * (n - 1) : plan.monthlyAmount;
    amount = Math.max(0, amount);
    const use = Math.min(logged, amount);
    logged -= use;
    amount -= use;
    if (amount <= 0) {
      consumed++;
      continue;
    }
    const o = ov.get(orig);
    if (o?.skip) continue;
    payments.push({
      debtId: plan.id,
      date: o?.newDate ?? orig,
      originalDate: orig,
      amount: o?.newAmount ?? amount,
      kind: 'plan',
      label: `${plan.name} instalment`,
    });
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
    const onCard = (input.recurring ?? []).filter((r) => r.cardId === card.id);
    for (const o of occurrencesInRange(onCard, input.overrides ?? [], from, to)) out.push({ date: o.date, amount: o.kind === 'cost' ? o.amount : -o.amount, label: o.name, refId: o.recurringId, kind: 'purchase' });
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
  let balance = Math.max(0, card.balance - sum(logs));
  // Purchases recorded on the card are billed on their statement and paid on the following due date.
  const purchases = cardPurchases(card, input, to);
  const lastPurchase = purchases.length ? purchases[purchases.length - 1].date : '0000-00-00';
  let billed = 0;
  const replaced = regularMonths(logs);
  const ov = overridesOf(input, card.id);
  const limit = extendLimit(to, ov);
  const instalments = activeDebts(input)
    .filter((d): d is InstalmentPlan => d.type === 'plan' && d.cardId === card.id)
    .flatMap((p) => planInstalments(p, input).payments)
    .filter((p) => compareDates(p.date, card.balanceDate) > 0);
  const lastInstalment = instalments.reduce<ISODate>((m, p) => (compareDates(p.date, m) > 0 ? p.date : m), '0000-00-00');
  const payments: DebtScheduledPayment[] = [];
  const interest: { date: ISODate; amount: Fils }[] = [];
  const first = monthKey(card.balanceDate);
  for (let i = 0; i < MAX_MONTHS; i++) {
    const month = addMonthKey(first, i);
    if (compareDates(monthStart(month), limit) > 0) break;
    if (balance <= 0 && monthKey(lastInstalment) < month && billed >= purchases.length && compareDates(lastPurchase, monthStart(month)) < 0) break;
    balance += sum(instalments.filter((p) => monthKey(p.date) === month));
    const orig = dayIn(month, card.dueDay);
    if (compareDates(orig, card.balanceDate) <= 0 || compareDates(orig, limit) > 0) continue;
    const statement = statementDateFor(card, orig);
    while (billed < purchases.length && compareDates(purchases[billed].date, statement) <= 0) balance += purchases[billed++].amount;
    if (balance < 0) balance = 0;
    const o = ov.get(orig);
    if (!replaced.has(month) && !o?.skip) {
      const planned = o?.newAmount ?? cardPaymentFor(card, balance);
      // The whole balance is already lower by what was paid; a set amount is not.
      const pay = Math.min(planned - (card.plan === 'full' && o?.newAmount == null ? 0 : partlyPaid(logs, month)), balance);
      if (pay > 0) {
        balance -= pay;
        payments.push({ debtId: card.id, date: o?.newDate ?? orig, originalDate: orig, amount: pay, kind: 'card', label: `${card.name} payment` });
      }
    }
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

/** What a card owes at the end of `date`: its balance, plus charges, minus payments made (logged or scheduled) by then. */
export function cardOwedAt(card: CreditCard, input: PlanInput, date: ISODate): Fils {
  if (compareDates(date, card.balanceDate) < 0) return Math.max(0, card.balance);
  const charges = sum(cardCharges(card, input, date));
  const logged = sum(loggedAfter(input, card.id, card.balanceDate).filter((p) => compareDates(p.date, date) <= 0));
  const scheduled = sum(cardSim(card, input, date).payments.filter((p) => compareDates(p.date, date) <= 0));
  return Math.max(0, card.balance + charges - logged - scheduled);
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
 * payments dated after the starting balance date (earlier ones are already in the balance).
 * A logged 'regular' payment has already replaced its month's scheduled one, so nothing is counted twice.
 */
export function debtOutflows(input: PlanInput, from: ISODate, to: ISODate): DebtScheduledPayment[] {
  const out = allDebtPayments(input, from, to);
  const sbd = input.settings?.startingBalanceDate;
  for (const d of activeDebts(input)) {
    for (const p of paymentsOf(input, d.id)) {
      if (compareDates(p.date, from) < 0 || compareDates(p.date, to) > 0) continue;
      if (sbd && compareDates(p.date, sbd) <= 0) continue;
      out.push({ debtId: d.id, date: p.date, originalDate: p.date, amount: p.amount, kind: d.type, label: `${d.name} payment (logged)` });
    }
  }
  return out.sort(byDate);
}

/**
 * What is left to pay today: balance minus logged payments (loans, cards) or total minus logged payments (plans).
 * A card also adds the purchases recorded on it after its balance date (actual ones, not planned).
 */
export function remainingOf(debt: Debt, input: PlanInput): Fils {
  if (debt.type === 'plan') return Math.max(0, debt.total - sum(paymentsOf(input, debt.id)));
  const bought = debt.type === 'card' ? sum(cardPurchases(debt, input, '9999-12-31', true)) : 0;
  return Math.max(0, debt.balance + bought - sum(loggedAfter(input, debt.id, debt.balanceDate)));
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
  const logs = loggedAfter(input, debt.id, debt.balanceDate).filter((p) => p.kind === 'regular');
  const all = loanSim(debt, input, debt.endDate as ISODate).payments;
  const paid = logs.length + all.filter((p) => compareDates(p.date, beforeDate) < 0).length;
  return { paid, total: logs.length + all.length };
}
