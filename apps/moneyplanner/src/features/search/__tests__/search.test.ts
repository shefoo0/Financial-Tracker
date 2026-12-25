import { DEFAULT_CATEGORIES, defaultSettings } from '@/data/defaults';
import { card } from '@/engine/test-fixtures';
import type { PlanInput, RecurringItem, Transaction } from '@/types';

import { findItems, searchItems, totalOf } from '../search';

const TODAY = '2026-12-20';
const tx = (id: string, date: string, description: string, amount: number, p: Partial<Transaction> = {}): Transaction => ({
  id, kind: 'cost', date, description, categoryId: 'groceries', amount, note: '', source: 'manual', importId: null, planned: false, ...p,
});
const rent: RecurringItem = { id: 'rent', kind: 'cost', name: 'Rent', categoryId: 'housing', amount: 650000, schedule: { type: 'monthly', day: 5 }, startDate: '2026-10-05', endDate: null, count: null, note: 'Marina flat' };
const plan = (p: Partial<PlanInput>): PlanInput => ({
  settings: { ...defaultSettings(), startingBalanceDate: '2026-01-01' }, categories: DEFAULT_CATEGORIES, recurring: [], overrides: [], transactions: [], debts: [], debtPayments: [], debtOverrides: [], cheques: [], ...p,
});
const shops = [
  tx('a', '2026-12-20', 'Carrefour', 21450),
  tx('b', '2026-12-12', 'Carrefour City', 18625),
  tx('c', '2026-11-28', 'Carrefour', 24000),
  tx('d', '2026-11-14', 'Carrefour', 15925),
  tx('e', '2026-12-01', 'Costa', 2200, { categoryId: 'dining', note: 'with Sara' }),
];
const keys = (input: PlanInput, q: string, f: Parameters<typeof findItems>[2] = 'all') => findItems(searchItems(input, TODAY), q, f).map((x) => x.key);

describe('search', () => {
  it('finds by part of the name, newest first, and adds it up', () => {
    const found = findItems(searchItems(plan({ transactions: shops }), TODAY), 'carref', 'all');
    expect(found.map((x) => x.key)).toEqual(['t-a', 't-b', 't-c', 't-d']);
    expect(totalOf(found)).toEqual({ count: 4, spent: 80000, received: 0, since: '2026-11' });
  });
  it('finds by category, note, all words in any order, and amount', () => {
    const p = plan({ transactions: shops });
    expect(keys(p, 'dining')).toEqual(['t-e']);
    expect(keys(p, 'SARA costa')).toEqual(['t-e']);
    expect(keys(p, 'costa carrefour')).toEqual([]);
    expect(keys(p, '214.5')).toEqual(['t-a']);
    expect(keys(p, '٢١٤')).toEqual(['t-a']);
    expect(keys(plan({ transactions: [tx('x', TODAY, 'TV', 123456)] }), '1,234')).toEqual(['t-x']);
    expect(keys(p, '  ')).toHaveLength(5);
  });
  it('ignores accents and Arabic spelling variants', () => {
    const p = plan({ transactions: [tx('x', TODAY, 'Café Bateel', 100), tx('y', TODAY, 'مطعم أبو شقرة', 100)] });
    expect(keys(p, 'cafe')).toEqual(['t-x']);
    expect(keys(p, 'ابو شقره')).toEqual(['t-y']);
  });
  it('lists every past payment of a bill and the next one, which is not in the total', () => {
    const found = findItems(searchItems(plan({ recurring: [rent] }), TODAY), 'marina', 'bills');
    expect(found.map((x) => [x.date, x.coming])).toEqual([['2027-01-05', true], ['2026-12-05', false], ['2026-11-05', false], ['2026-10-05', false]]);
    expect(totalOf(found)).toEqual({ count: 3, spent: 1950000, received: 0, since: '2026-10' });
  });
  it('filters spending, income and bills; money back belongs to spending and lowers it', () => {
    const p = plan({ recurring: [rent], transactions: [tx('a', TODAY, 'Shop', 5000), tx('r', TODAY, 'Shop refund', 2000, { kind: 'income' }), tx('g', TODAY, 'Gift', 700, { kind: 'income', categoryId: 'other-income' })] });
    expect(keys(p, '', 'spending').sort()).toEqual(['t-a', 't-r']);
    expect(keys(p, '', 'income')).toEqual(['t-g']);
    expect(totalOf(findItems(searchItems(p, TODAY), '', 'spending'))).toMatchObject({ spent: 3000, received: 0 });
    expect(totalOf(findItems(searchItems(p, TODAY), 'refund', 'all'))).toMatchObject({ spent: 0, received: 2000 });
  });
  it('shows moves and card payments without counting them as spending', () => {
    const p = plan({
      debts: [card({ id: 'v', name: 'Visa' })],
      debtPayments: [{ id: 'p', debtId: 'v', date: '2026-12-10', amount: 4000, kind: 'extra', note: '' }] as unknown as PlanInput['debtPayments'],
      transactions: [tx('m', TODAY, 'To savings', 9000, { transferId: 'z' }), tx('c', '2026-12-08', 'Shoes', 4000, { cardId: 'v' })],
    });
    const past = searchItems(p, TODAY).filter((x) => !x.coming);
    expect(past.some((x) => x.key.startsWith('d-v'))).toBe(true);
    expect(totalOf(past)).toMatchObject({ count: 1, spent: 4000 });
    expect(keys(p, 'savings')).toEqual(['t-m']);
    expect(keys(p, 'savings', 'spending')).toEqual([]);
  });
  it('stays quick with ten years of items', () => {
    const many = Array.from({ length: 20000 }, (_, i) => tx(`t${i}`, `20${String(17 + (i % 10)).padStart(2, '0')}-0${1 + (i % 9)}-1${i % 10}`, `Shop ${i}`, 100 + i));
    const t0 = Date.now();
    const items = searchItems(plan({ transactions: many, recurring: [rent] }), TODAY);
    expect(findItems(items, 'shop 1999', 'all').length).toBeGreaterThan(10);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
