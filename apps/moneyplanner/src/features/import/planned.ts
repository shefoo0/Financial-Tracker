// What the plan already counts, so a statement does not add it a second time.
import { chequeDay, chequeOutflows, isHeld, debtOutflows, occurrencesInRange } from '@/engine';
import type { PlannedFlow } from '@/import/parse';
import { addDays, formatDate } from '@/lib/dates';
import type { ISODate, PlanInput } from '@/types';

/** Recurring payments, debt payments and cheques from `from` to a few days after today (those say when they are due). */
export function plannedFlows(input: PlanInput, from: ISODate, today: ISODate): PlannedFlow[] {
  const to = addDays(today, 5);
  const named = (name: string, date: ISODate) => (date > today ? { name, label: `${name}, due ${formatDate(date)} (tick it on Home if it came early)` } : { name });
  return [
    ...occurrencesInRange(input.recurring, input.overrides, from, to).map((o) => ({ ...named(o.name, o.date), date: o.date, kind: o.kind, amount: o.amount })),
    ...debtOutflows(input, from, to)
      .filter((p) => p.kind !== 'card')
      .map((p) => ({ ...named(p.label, p.date), date: p.date, kind: 'cost' as const, amount: p.amount })),
    ...chequeOutflows(input, from, to).map((c) => ({
      ...(isHeld(c, today) ? { name: `Cheque to ${c.payee}`, label: `Cheque to ${c.payee} (tick it on Home when it clears)` } : named(`Cheque to ${c.payee}`, c.date)),
      date: chequeDay(c), kind: 'cost' as const,
      amount: c.amount,
    })),
  ];
}
