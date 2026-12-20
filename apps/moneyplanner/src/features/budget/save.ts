// What saving a category's budget writes. A budget row repeats every period until a later row changes it, so:
// - saving the current (or a coming) period sets the budget from that period on;
// - saving a period that has ended changes only that period: the period after it keeps what it had (a row is added
//   there when it had none of its own).
import { budgetAmount, shiftPeriod, type BudgetPeriod } from '@/engine';
import { compareDates } from '@/lib/dates';
import type { Budget, Category, Fils, ISODate, PlanInput, Rollover } from '@/types';

export function budgetWrites(category: Category, period: BudgetPeriod, amount: Fils, input: PlanInput, today: ISODate): Budget[] {
  const writes: Budget[] = [{ categoryId: category.id, periodStart: period.start, amount: Math.max(0, amount) }];
  if (compareDates(period.end, today) < 0) {
    const next = shiftPeriod(period, 1, input);
    const own = (input.budgets ?? []).some((b) => b.categoryId === category.id && b.periodStart === next.start);
    if (!own) writes.push({ categoryId: category.id, periodStart: next.start, amount: budgetAmount(category, next.start, input.budgets) ?? 0 });
  }
  return writes;
}

/** The category after its group or rollover changed; turning rollover on starts it from `period` (no old leftovers). */
export function categoryWithBudgetSettings(category: Category, groupId: string, rollover: Rollover, period: BudgetPeriod): Category {
  const wasOn = (category.rollover ?? 'off') !== 'off';
  const on = rollover !== 'off';
  return {
    ...category,
    groupId,
    rollover,
    rolloverSince: on ? (wasOn ? (category.rolloverSince ?? period.start) : period.start) : null,
  };
}
