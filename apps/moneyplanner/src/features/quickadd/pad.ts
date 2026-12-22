// Quick add's pure parts (research/budgeting-plan.md 6.8): the number pad's text, the order of the category chips,
// and the item it saves. No React here.
import { addDays, compareDates } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import type { Category, Fils, ISODate, Transaction } from '@/types';

import { placeOf, type Where } from '@/features/accounts/where';

export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back';

/** The most digits before the point (AED 999,999,999). */
const MAX_WHOLE = 9;

/** The pad text after a key: one point, at most 2 decimals, no leading zeros, at most 9 whole digits. */
export function pressKey(text: string, key: PadKey): string {
  if (key === 'back') return text.slice(0, -1);
  if (key === '.') {
    if (text.includes('.')) return text;
    return text === '' ? '0.' : `${text}.`;
  }
  const [whole, dec] = text.split('.');
  if (dec != null) return dec.length >= 2 ? text : text + key;
  if (whole === '0') return key; // "0" then "5" is "5"
  if (whole.length >= MAX_WHOLE) return text;
  return text + key;
}

/** The pad text as fils (0 when empty). */
export const padFils = (text: string): Fils => {
  const t = text.endsWith('.') ? text.slice(0, -1) : text;
  return t === '' ? 0 : Math.abs(parseAmount(t) ?? 0);
};

/** "45.5" -> "45.50" for the big amount; empty shows "0". */
export function padDisplay(text: string): string {
  if (text === '') return '0';
  const [whole, dec] = text.split('.');
  const w = Number(whole || '0').toLocaleString('en-US');
  return dec == null ? w : `${w}.${dec}`;
}

/**
 * Cost categories for the chips: the most used in the last 90 days first, then the ones with a budget, then the
 * rest in their own order. Archived categories are left out.
 */
export function chipOrder(categories: Category[], transactions: Transaction[], budgeted: Set<string>, today: ISODate): Category[] {
  const since = addDays(today, -90);
  const uses = new Map<string, number>();
  for (const t of transactions) {
    if (t.kind !== 'cost' || !t.categoryId || t.transferId || compareDates(t.date, since) < 0 || compareDates(t.date, today) > 0) continue;
    uses.set(t.categoryId, (uses.get(t.categoryId) ?? 0) + 1);
  }
  return categories
    .filter((c) => c.kind === 'cost' && !c.archived)
    .sort(
      (a, b) =>
        (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) ||
        Number(budgeted.has(b.id)) - Number(budgeted.has(a.id)) ||
        a.sort - b.sort ||
        (a.id < b.id ? -1 : 1),
    );
}

/**
 * The item quick add saves: a cost in the category, or with refund on, money back in that category (income in a
 * cost category lowers its spending).
 */
export function quickItem(args: { id: string; amount: Fils; category: Category; refund: boolean; date: ISODate; where: Where; today: ISODate }): Transaction {
  return {
    id: args.id,
    kind: args.refund ? 'income' : 'cost',
    date: args.date,
    description: args.refund ? `${args.category.name} refund` : args.category.name,
    categoryId: args.category.id,
    amount: args.amount,
    note: '',
    source: 'manual',
    importId: null,
    planned: compareDates(args.date, args.today) > 0,
    ...placeOf(args.where),
  };
}

/** The font size at which the typed amount fits `width`: 42, smaller for a long amount or a narrow phone. */
export function amountSize(text: string, width: number): number {
  // Widths in ems of the semibold title font: letters and digits are about even, the marks between them narrow.
  const ems = [...text].reduce((sum, ch) => sum + (',. '.includes(ch) ? 0.3 : 0.68), 0);
  return Math.max(12, Math.min(42, Math.floor(width / ems)));
}
