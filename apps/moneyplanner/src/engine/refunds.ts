// Money back in a spending category (a refund) lowers that category's spending; it is not income. Month, Year and
// Reports use this, so they agree with the budget. Only what was spent in the same span can come off: money back for
// something bought earlier stays income there, so no category is ever below zero and the total is always the same.
import type { Category, Fils, Occurrence, Transaction } from '@/types';
import { isTransfer } from './accounts';

export interface Refunds {
  /** Taken off each category's spending. */
  byCategory: Map<string, Fils>;
  /** The parts taken off one-time and recurring spending; together they come off one-time income. */
  oneTime: Fils;
  recurring: Fils;
}

export function refundsIn(categories: Category[], occs: Pick<Occurrence, 'kind' | 'categoryId' | 'amount'>[], txs: Transaction[]): Refunds {
  const out: Refunds = { byCategory: new Map(), oneTime: 0, recurring: 0 };
  const costIds = new Set(categories.filter((c) => c.kind === 'cost').map((c) => c.id));
  const back = new Map<string, Fils>();
  const add = (m: Map<string, Fils>, k: string, n: Fils) => m.set(k, (m.get(k) ?? 0) + n);
  for (const t of txs) if (t.kind === 'income' && t.categoryId && costIds.has(t.categoryId) && !isTransfer(t)) add(back, t.categoryId, t.amount);
  if (back.size === 0) return out;
  const once = new Map<string, Fils>();
  const often = new Map<string, Fils>();
  for (const t of txs) if (t.kind === 'cost' && t.categoryId && back.has(t.categoryId) && !isTransfer(t)) add(once, t.categoryId, t.amount);
  for (const o of occs) if (o.kind === 'cost' && o.categoryId && back.has(o.categoryId)) add(often, o.categoryId, o.amount);
  for (const [id, amount] of back) {
    const a = Math.min(amount, once.get(id) ?? 0);
    const b = Math.min(amount - a, often.get(id) ?? 0);
    if (a + b === 0) continue;
    out.byCategory.set(id, a + b);
    out.oneTime += a;
    out.recurring += b;
  }
  return out;
}
