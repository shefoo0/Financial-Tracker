// Which bill a card payment pays. The engine lets a "regular" payment stand for the one due in its own calendar month,
// but a bill due on the 28th can be paid on the 1st, and one due on the 5th at the end of the month before (audit,
// 2026-12-29). Then the payment is an extra one and the bill it pays is skipped, as in markPaid.
import { allDebtPayments, statementDateFor } from '@/engine';
import { addDays, addMonthKey, compareDates, monthKey } from '@/lib/dates';
import type { CreditCard, DebtOverride, DebtPayment, ISODate, PlanInput } from '@/types';

/** The change to a due payment that `paymentId` caused: it goes when that payment is deleted. */
export const skipIdOf = (paymentId: string) => `skip-${paymentId}`;

/** The bill a payment on this day is for: due after the last statement that closed before it. */
function billFor(card: CreditCard, input: PlanInput, date: ISODate) {
  const from = addMonthKey(monthKey(date), -2);
  const dues = allDebtPayments({ ...input, debts: [card, ...input.debts.filter((d) => d.type === 'plan')] }, `${from}-01`, addDays(date, 75)).filter((p) => p.debtId === card.id);
  const inPeriod = (due: ISODate) => {
    const closes = statementDateFor(card, due);
    const nextDue = `${addMonthKey(monthKey(due), 1)}-01`;
    // Any day of the next due month gives its statement.
    return compareDates(closes, date) < 0 && compareDates(date, statementDateFor(card, nextDue)) <= 0;
  };
  const month = monthKey(date);
  return { bill: dues.find((p) => inPeriod(p.originalDate)), own: dues.find((p) => monthKey(p.originalDate) === month) };
}

/** A new regular card payment as it must be saved, with the skipped bill when it pays one of another month. */
export function settleCardPayment(input: PlanInput, payment: DebtPayment): { payment: DebtPayment; skip: DebtOverride | null } {
  const card = input.debts.find((d): d is CreditCard => d.id === payment.debtId && d.type === 'card');
  if (!card || payment.kind !== 'regular') return { payment, skip: null };
  const { bill, own } = billFor(card, input, payment.date);
  if (bill && monthKey(bill.originalDate) !== monthKey(payment.date)) {
    const changed = input.debtOverrides.find((o) => o.debtId === card.id && o.originalDate === bill.originalDate);
    return { payment: { ...payment, kind: 'extra' }, skip: { newDate: null, newAmount: null, ...changed, id: changed?.id ?? skipIdOf(payment.id), debtId: card.id, originalDate: bill.originalDate, skip: true } };
  }
  // Nothing due that it pays, and its own month's bill was already paid before it: that one stays.
  if (!bill && own && compareDates(own.originalDate, payment.date) < 0) return { payment: { ...payment, kind: 'extra' }, skip: null };
  return { payment, skip: null };
}
