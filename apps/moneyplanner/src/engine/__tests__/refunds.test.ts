import type { Category, Transaction } from '@/types';
import { buildReport, monthSummary, periodBudget, periodForKey, totalBalanceAt } from '../index';
import { input } from '../test-fixtures';

const cat = (id: string, kind: 'income' | 'cost' = 'cost'): Category => ({ id, name: id, kind, sort: 0, archived: false, monthlyLimit: kind === 'cost' ? 100_000 : null });
const tx = (id: string, kind: 'income' | 'cost', amount: number, categoryId: string | null, date = '2026-11-10'): Transaction => ({ id, kind, date, description: id, categoryId, amount, note: '', source: 'manual', importId: null, planned: false });
const plan = (...transactions: Transaction[]) => input({ categories: [cat('shop'), cat('food'), cat('pay', 'income')], transactions });

describe('money back in a spending category', () => {
  const p = plan(tx('salary', 'income', 500_000, 'pay'), tx('shoes', 'cost', 40_000, 'shop'), tx('shoes back', 'income', 15_000, 'shop'), tx('lunch', 'cost', 5_000, 'food'));
  it('comes off that spending in Month, Reports and Budget alike, and is not income', () => {
    const m = monthSummary('2026-11', p);
    expect(m).toMatchObject({ totalIncome: 500_000, totalSpend: 30_000, freeMoney: 470_000, costsByCategory: { shop: 25_000, food: 5_000 } });
    const r = buildReport(p, periodForKey('2026-Q4', '2026-11-20')!, '2026-11-20');
    expect(r.spending.map((x) => [x.name, x.amount])).toEqual([['shop', 25_000], ['food', 5_000]]);
    expect(r.income.map((x) => [x.name, x.amount])).toEqual([['pay', 500_000]]);
    expect(periodBudget(p, '2026-11-20').categories.find((c) => c.categoryId === 'shop')?.spent).toBe(25_000);
  });
  it('for something bought in an earlier month stays income, so no category goes below zero', () => {
    const m = monthSummary('2026-11', plan(tx('shoes back', 'income', 15_000, 'shop'), tx('laces', 'cost', 1_000, 'shop')));
    expect(m).toMatchObject({ totalIncome: 14_000, totalSpend: 0, freeMoney: 14_000, costsByCategory: {} });
  });
  it('never changes the balance', () => {
    expect(totalBalanceAt(p, '2026-11-20') - totalBalanceAt(plan(), '2026-11-20')).toBe(470_000);
  });
});
