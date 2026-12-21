// Words for budget periods.
import type { BudgetPeriod } from '@/engine';
import { MONTHS, parseISODate } from '@/lib/dates';

/** '25 Nov – 24 Dec' */
export function periodLabel(p: BudgetPeriod): string {
  const d = (iso: string) => {
    const { day, month } = parseISODate(iso);
    return `${day} ${MONTHS[month - 1]}`;
  };
  return `${d(p.start)} – ${d(p.end)}`;
}
