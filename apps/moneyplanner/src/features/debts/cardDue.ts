// Saving a payment that the user (or a statement row) says is for one due payment. The engine works out by itself which
// bill a "regular" payment is for; where it could take it for another, the payment is an extra one and its bill is skipped.
import type { WriteSet } from '@/data/repository';
import { allDebtPayments, skipIdOf, statementDateFor, type DebtScheduledPayment } from '@/engine';
import { addDays, addMonthKey, compareDates, monthKey } from '@/lib/dates';
import type { DebtPayment, ISODate, PlanInput } from '@/types';

/** `payment` for the payment due on `due` (its original date), and what saving it changes. */
export function payDue(input: PlanInput, payment: Omit<DebtPayment, 'kind'>, due: ISODate): { writes: WriteSet; undo: WriteSet } {
  const debt = input.debts.find((d) => d.id === payment.debtId);
  const clear =
    monthKey(payment.date) === monthKey(due) &&
    (debt?.type !== 'card' ||
      (compareDates(payment.date, statementDateFor(debt, due)) > 0 &&
        compareDates(payment.date, statementDateFor(debt, `${addMonthKey(monthKey(due), 1)}-01`)) <= 0 &&
        pays(input, { ...payment, kind: 'regular' }) === due));
  if (clear) return { writes: { debtPayments: [{ ...payment, kind: 'regular' }] }, undo: { remove: { debtPayments: [payment.id] } } };
  const changed = input.debtOverrides.find((o) => o.debtId === payment.debtId && o.originalDate === due);
  const skip = { newDate: null, newAmount: null, ...changed, id: skipIdOf(payment.id), debtId: payment.debtId, originalDate: due, skip: true };
  return {
    writes: { debtPayments: [{ ...payment, kind: 'extra' }], debtOverrides: [skip], ...(changed ? { remove: { debtOverrides: [changed.id] } } : {}) },
    undo: { remove: { debtPayments: [payment.id], debtOverrides: [skip.id] }, ...(changed ? { debtOverrides: [changed] } : {}) },
  };
}

/** The due payments around a day: the last one before it and the next one from it on. */
export function duesAround(input: PlanInput, debtId: string, date: ISODate): DebtScheduledPayment[] {
  const list = duesOf(input, debtId, date);
  const before = list.filter((p) => compareDates(p.originalDate, date) < 0).slice(-1);
  return [...before, ...list.filter((p) => compareDates(p.originalDate, date) >= 0).slice(0, 1)];
}

const duesOf = (input: PlanInput, debtId: string, date: ISODate) => allDebtPayments(input, addDays(date, -45), addDays(date, 45)).filter((p) => p.debtId === debtId);

/** The due payment a regular one stands for when nothing else is said, or null (it only lowers what is owed). `input` is without the payment. */
export function pays(input: PlanInput, payment: DebtPayment): ISODate | null {
  const left = new Set(duesOf({ ...input, debtPayments: [...input.debtPayments, payment] }, payment.debtId, payment.date).map((p) => p.originalDate));
  return duesAround(input, payment.debtId, payment.date).find((p) => !left.has(p.originalDate))?.originalDate ?? null;
}

/** The plan as if a payment had not been logged. */
export function withoutPayment(input: PlanInput, paymentId: string): PlanInput {
  const again = dueAgain(input, paymentId);
  const gone = new Set([...(again.remove?.debtOverrides ?? []), ...(again.debtOverrides ?? []).map((o) => o.id)]);
  return { ...input, debtPayments: input.debtPayments.filter((p) => p.id !== paymentId), debtOverrides: [...input.debtOverrides.filter((o) => !gone.has(o.id)), ...(again.debtOverrides ?? [])] };
}

/** The due payment a deleted payment was made for is due again, with the changes the user had made to it. */
export function dueAgain(input: PlanInput, paymentId: string): WriteSet {
  const skip = input.debtOverrides.find((o) => o.id === skipIdOf(paymentId));
  if (!skip) return {};
  return skip.newAmount != null || skip.newDate != null ? { debtOverrides: [{ ...skip, skip: false }] } : { remove: { debtOverrides: [skip.id] } };
}
