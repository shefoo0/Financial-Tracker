// Search on the Month tab: everything added (one-time items, regular income and costs, debt payments, cheques), found by
// name, category, note or amount. No React here.
import { cardsWithPurchases, occurrencesInRange } from '@/engine';
import { buildMonthItems, type MonthItem } from '@/features/dashboard/month-items';
import { buildUpcoming } from '@/features/dashboard/upcoming';
import { normaliseArabic } from '@/import/parse/normalize';
import { monthKey } from '@/lib/dates';
import type { Fils, ISODate, MonthKey, PlanInput } from '@/types';

export type SearchKind = 'spending' | 'income' | 'bills';
export type SearchFilter = 'all' | SearchKind;

export interface SearchItem extends Pick<MonthItem, 'key' | 'date' | 'title' | 'kind' | 'amount' | 'href'> {
  categoryId: string | null;
  categoryName: string | null;
  /** Null = a move between the user's own accounts: only in All. */
  group: SearchKind | null;
  /** The next time it happens, not in the total. */
  coming: boolean;
  /** What it adds to the total: money back lowers spending; a move between accounts or paying a card adds nothing. */
  counts: 'spent' | 'back' | 'received' | 'nothing';
  /** The words it is found by. */
  text: string;
}

const plain = (s: string) => normaliseArabic(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Everything up to today, newest first, and before it what comes next (once per item). */
export function searchItems(input: PlanInput, today: ISODate): SearchItem[] {
  const categories = new Map(input.categories.map((c) => [c.id, c]));
  const txs = new Map(input.transactions.map((t) => [t.id, t]));
  const regular = new Map(input.recurring.map((r) => [r.id, r]));
  const debts = new Map((input.debts ?? []).map((d) => [d.id, d]));
  const cheques = new Map((input.cheques ?? []).map((c) => [c.id, c]));
  const cards = cardsWithPurchases(input);

  const make = (it: SearchItem | Omit<MonthItem, 'badges'>, coming: boolean): SearchItem => {
    const [, screen, id] = it.href.split('/');
    const tx = screen === 'transaction' ? txs.get(id) : undefined;
    const item = screen === 'recurring' ? regular.get(id) : undefined;
    const categoryId = tx ? tx.categoryId : item ? item.categoryId : screen === 'debts' ? 'loans-cards' : null;
    const category = categoryId ? categories.get(categoryId) : undefined;
    const refund = it.kind === 'income' && category?.kind === 'cost';
    const group = tx?.transferId ? null : tx ? (it.kind === 'income' && !refund ? 'income' : 'spending') : it.kind === 'income' ? 'income' : 'bills';
    const nothing = coming || !!tx?.transferId || (screen === 'debts' && cards.has(id));
    const note = tx?.note ?? item?.note ?? (screen === 'debts' ? debts.get(id)?.name : cheques.get(id)?.purpose) ?? '';
    return {
      key: coming ? `next-${it.key}` : it.key,
      date: it.date,
      title: it.title,
      kind: it.kind,
      amount: it.amount,
      href: it.href,
      categoryId,
      categoryName: category?.name ?? null,
      group,
      coming,
      counts: nothing ? 'nothing' : refund ? 'back' : it.kind === 'income' ? 'received' : 'spent',
      text: plain([it.title, category?.name ?? '', note].join(' ')),
    };
  };

  let from = today;
  for (const x of input.transactions) if (x.date < from) from = x.date;
  for (const x of input.recurring) if (x.startDate < from) from = x.startDate;
  for (const x of input.debtPayments ?? []) if (x.date < from) from = x.date;
  for (const x of input.cheques ?? []) if (x.date < from) from = x.date;
  for (const x of input.debts ?? []) if (x.createdAt < from) from = x.createdAt;

  const past = buildMonthItems(occurrencesInRange(input.recurring, input.overrides, from, today), input.transactions, from, today, input);
  const seen = new Set(past.filter((p) => p.date === today).map((p) => p.href));
  const next = buildUpcoming(input, today, Infinity, 366).filter((u) => !(u.date <= today && seen.has(u.href)));
  return [...next.map((u) => make(u, true)), ...past.reverse().map((p) => make(p, false))];
}

/** Items with every word of `query`: in the name, category or note, or an amount that starts with it ("214.5"). */
export function findItems(items: SearchItem[], query: string, filter: SearchFilter): SearchItem[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    if (filter !== 'all' && it.group !== filter) return false;
    const amount = (it.amount / 100).toFixed(2);
    return words.every((w) => {
      if (it.text.includes(w)) return true;
      const n = w.replace(/,/g, '');
      return /^\d+(\.\d*)?$/.test(n) && amount.startsWith(n);
    });
  });
}

export interface SearchTotal {
  count: number;
  spent: Fils;
  received: Fils;
  /** The month of the oldest one counted. */
  since: MonthKey | null;
}

/** What the found items come to so far; what is still to come is left out. */
export function totalOf(items: SearchItem[]): SearchTotal {
  const t: SearchTotal = { count: 0, spent: 0, received: 0, since: null };
  let back = 0;
  for (const it of items) {
    if (it.counts === 'nothing') continue;
    t.count += 1;
    if (it.counts === 'spent') t.spent += it.amount;
    else if (it.counts === 'back') back += it.amount;
    else t.received += it.amount;
    const m = monthKey(it.date);
    if (t.since == null || m < t.since) t.since = m;
  }
  // More money back than was spent on what was found: the rest came in.
  t.received += Math.max(0, back - t.spent);
  t.spent = Math.max(0, t.spent - back);
  return t;
}
