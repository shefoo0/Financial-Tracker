// Saving a payment that the user (or a statement row) says is for one due payment. The engine works out by itself which
// bill a "regular" payment is for; where it could take it for another, the payment is an extra one and its bill is skipped.
import type { WriteSet } from '@/data/repository';
import { NEAR_DAYS, skipIdOf, statementDateFor } from '@/engine';
import { addMonthKey, compareDates, diffDays, monthKey } from '@/lib/dates';
import type { DebtPayment, ISODate, PlanInput } from '@/types';

/** `payment` for the payment due on `due` (its original date), and what saving it changes. */
export function payDue(input: PlanInput, payment: Omit<DebtPayment, 'kind'>, due: ISODate): { writes: WriteSet; undo: WriteSet } {
  const debt = input.debts.find((d) => d.id === payment.debtId);
  const sameMonth = monthKey(payment.date) === monthKey(due);
  const clear =
    sameMonth &&
    (debt?.type === 'card'
      ? compareDates(payment.date, statementDateFor(debt, due)) > 0 && compareDates(payment.date, statementDateFor(debt, `${addMonthKey(monthKey(due), 1)}-01`)) <= 0
      : Math.abs(diffDays(payment.date, due)) <= NEAR_DAYS);
  if (clear) return { writes: { debtPayments: [{ ...payment, kind: 'regular' }] }, undo: { remove: { debtPayments: [payment.id] } } };
  const changed = input.debtOverrides.find((o) => o.debtId === payment.debtId && o.originalDate === due);
  const skip = { newDate: null, newAmount: null, ...changed, id: skipIdOf(payment.id), debtId: payment.debtId, originalDate: due, skip: true };
  return {
    writes: { debtPayments: [{ ...payment, kind: 'extra' }], debtOverrides: [skip], ...(changed ? { remove: { debtOverrides: [changed.id] } } : {}) },
    undo: { remove: { debtPayments: [payment.id], debtOverrides: [skip.id] }, ...(changed ? { debtOverrides: [changed] } : {}) },
  };
}

/** The due payment a deleted payment was made for is due again, with the changes the user had made to it. */
export function dueAgain(input: PlanInput, paymentId: string): WriteSet {
  const skip = input.debtOverrides.find((o) => o.id === skipIdOf(paymentId));
  if (!skip) return {};
  return skip.newAmount != null || skip.newDate != null ? { debtOverrides: [{ ...skip, skip: false }] } : { remove: { debtOverrides: [skip.id] } };
}
