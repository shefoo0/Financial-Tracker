// A card's statements: what each came to, what it was for, and what paid it.
import { addDays, addMonthKey, compareDates, monthKey } from '@/lib/dates';
import type { CreditCard, DebtPayment, Fils, ISODate, PlanInput, Transaction } from '@/types';

import { occurrencesInRange } from '../recurring';
import { cardOwedAt, dayIn, statementDateFor } from './schedule';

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
  const payments = input.debtPayments.filter((p) => p.debtId === card.id && compareDates(p.date, closes) > 0 && compareDates(p.date, nextCloses) <= 0 && compareDates(p.date, today) <= 0).sort((a, b) => compareDates(a.date, b.date));
  // Everything after the day the balance was set is known exactly. For a statement that closed before that day, the
  // balance is what was left of it then, so what had been paid before it comes on top.
  const known = compareDates(card.balanceDate, until) <= 0;
  const covers = known || compareDates(card.balanceDate, nextCloses) <= 0;
  const owed = known ? cardOwedAt(card, input, until) : card.balance + sum(payments.filter((p) => compareDates(p.date, card.balanceDate) < 0));
  // The open one is only its own purchases: what is left of the last statement is on that one.
  const total = Math.max(0, covers && !open ? owed : sum(items));
  const paid = sum(payments);
  return { closes, due, total, paid, left: covers ? Math.max(0, total - paid) : 0, settled: !covers, open, items, payments };
}

/** The month whose due date the last closed statement has: the one to pay now. */
export function currentDueMonth(card: CreditCard, today: ISODate): string {
  let month = monthKey(today);
  if (compareDates(statementDateFor(card, dayIn(month, card.dueDay)), today) >= 0) month = addMonthKey(month, -1);
  const next = addMonthKey(month, 1);
  return compareDates(statementDateFor(card, dayIn(next, card.dueDay)), today) < 0 ? next : month;
}
