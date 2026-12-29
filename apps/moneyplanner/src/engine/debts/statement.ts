// A card's statements: what each came to, what it was for, and what paid it.
import { addDays, addMonthKey, compareDates, monthKey } from '@/lib/dates';
import type { CreditCard, DebtPayment, Fils, ISODate, PlanInput, Transaction } from '@/types';

import { occurrencesInRange } from '../recurring';
import { cardOwedAt, dayIn, debtSchedule, statementDateFor, type DebtScheduledPayment } from './schedule';

export interface CardStatement {
  /** The day it closes, and the day it is due. */
  closes: ISODate;
  due: ISODate;
  /** What it came to: everything owed when it closed (so far, while it is open). */
  total: Fils;
  paid: Fils;
  left: Fils;
  /** Still adding purchases. */
  open: boolean;
  /** Older than the balance the user set on the card, which already has whatever was left of it. */
  settled: boolean;
  /** Newest first; a refund is below zero. `id` is the transaction's, null for a regular cost. */
  items: { id: string | null; refId: string; date: ISODate; title: string; amount: Fils; categoryId: string | null }[];
  payments: DebtPayment[];
  /** Due payments the app counts as made on their day, though nobody logged them. */
  expected: DebtScheduledPayment[];
}

const sum = (list: { amount: Fils }[]) => list.reduce((s, x) => s + x.amount, 0);

/** The statement due in a month. */
export function cardStatement(card: CreditCard, input: PlanInput, dueMonth: string, today: ISODate): CardStatement {
  const due = dayIn(dueMonth, card.dueDay);
  const closes = statementDateFor(card, due);
  const opens = addDays(statementDateFor(card, dayIn(addMonthKey(dueMonth, -1), card.dueDay)), 1);
  const nextCloses = statementDateFor(card, dayIn(addMonthKey(dueMonth, 1), card.dueDay));
  const open = compareDates(closes, today) >= 0;
  const until = open ? today : closes;
  const items: CardStatement['items'] = [];
  const mine = (t: Transaction) => t.cardId === card.id && !t.transferId && !t.planned && compareDates(t.date, opens) >= 0 && compareDates(t.date, until) <= 0;
  for (const t of input.transactions) if (mine(t)) items.push({ id: t.id, refId: t.id, date: t.date, title: t.description, amount: t.kind === 'cost' ? t.amount : -t.amount, categoryId: t.categoryId });
  if (compareDates(opens, until) <= 0) {
    for (const o of occurrencesInRange(input.recurring, input.overrides, opens, until)) {
      if (o.cardId === card.id) items.push({ id: null, refId: o.recurringId, date: o.date, title: o.name, amount: o.kind === 'cost' ? o.amount : -o.amount, categoryId: o.categoryId });
    }
  }
  items.sort((a, b) => compareDates(b.date, a.date));
  const known = compareDates(card.balanceDate, until) <= 0;
  // A balance set on the due date or later is billed on the next one: it is not what this statement came to.
  const covers = known || compareDates(card.balanceDate, due) < 0;
  const settled = !open && !covers;
  const previous = open ? cardStatement(card, input, addMonthKey(dueMonth, -1), today) : null;
  // The open one also has what was paid since the balance was set, when nothing before it was left to pay.
  const since = open ? (previous!.settled ? card.balanceDate : addDays(closes, 1)) : addDays(closes, 1);
  const last = settled && compareDates(card.balanceDate, nextCloses) <= 0 ? addDays(card.balanceDate, -1) : nextCloses;
  const inside = (d: ISODate) => compareDates(d, since) >= 0 && compareDates(d, last) <= 0 && compareDates(d, today) <= 0;
  const payments = input.debtPayments.filter((p) => p.debtId === card.id && inside(p.date)).sort((a, b) => compareDates(a.date, b.date));
  const expected = open ? [] : debtSchedule(card, input, since, today).filter((p) => inside(p.date));
  const paid = sum(payments) + sum(expected);
  // Everything after the day the balance was set is known exactly. For a statement that closed before that day, the
  // balance is what was left of it then, so what had been paid before it comes on top. The open one is what is owed
  // now, less what is still left of the last one.
  const owed = open
    ? cardOwedAt(card, input, today) - previous!.left + paid
    : known
      ? cardOwedAt(card, input, until)
      : card.balance + sum(payments.filter((p) => compareDates(p.date, card.balanceDate) < 0));
  const total = Math.max(0, settled ? sum(items) : owed);
  return { closes, due, total, paid, left: settled ? 0 : Math.max(0, total - paid), settled, open, items, payments, expected };
}

/** The month whose due date the last closed statement has: the one to pay now. */
export function currentDueMonth(card: CreditCard, today: ISODate): string {
  let month = monthKey(today);
  if (compareDates(statementDateFor(card, dayIn(month, card.dueDay)), today) >= 0) month = addMonthKey(month, -1);
  const next = addMonthKey(month, 1);
  return compareDates(statementDateFor(card, dayIn(next, card.dueDay)), today) < 0 ? next : month;
}
