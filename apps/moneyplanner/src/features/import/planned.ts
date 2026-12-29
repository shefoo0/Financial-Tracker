// What the plan already counts, so a statement does not add it a second time.
import { chequeDay, chequeOutflows, debtOutflows, occurrencesInRange } from '@/engine';
import type { PlannedFlow } from '@/import/parse';
import { addDays } from '@/lib/dates';
import type { ISODate, PlanInput } from '@/types';

/** Recurring payments, debt payments and cheques from `from` to a few days after today. */
export function plannedFlows(input: PlanInput, from: ISODate, today: ISODate): PlannedFlow[] {
  const to = addDays(today, 5);
  // `ref` is what a matching statement row links to: the row then marks it paid (or cleared) on the day the bank says.
  const payment = (debtId: string, date: ISODate, amount: number) => input.debtPayments.find((p) => p.debtId === debtId && p.date === date && p.amount === amount);
  return [
    ...occurrencesInRange(input.recurring, input.overrides, from, to).map((o) => ({ name: o.name, date: o.date, kind: o.kind, amount: o.amount, ref: { kind: 'occurrence' as const, id: o.recurringId, date: o.originalDate } })),
    ...debtOutflows(input, from, to)
      .filter((p) => p.kind !== 'card')
      .map((p) => {
        const logged = payment(p.debtId, p.date, p.amount);
        return { name: p.label, date: p.date, kind: 'cost' as const, amount: p.amount, ref: logged ? { kind: 'payment' as const, id: logged.id } : { kind: 'due' as const, id: p.debtId, date: p.originalDate } };
      }),
    ...chequeOutflows(input, from, to).map((c) => ({ name: `Cheque to ${c.payee}`, date: chequeDay(c), kind: 'cost' as const, amount: c.amount, ref: { kind: 'cheque' as const, id: c.id } })),
  ];
}
