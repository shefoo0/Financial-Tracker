import { DEFAULT_CATEGORIES, defaultSettings } from '@/data/defaults';
import { addDays } from '@/lib/dates';
import type { PlanInput, Transaction } from '@/types';

import { latestWeek, weekStart, weekToShow, weekView } from '../week';

let n = 0;
const tx = (date: string, amount: number, p: Partial<Transaction> = {}): Transaction => ({
  id: `t${n++}`, kind: 'cost', date, description: 'x', categoryId: 'groceries', amount, note: '', source: 'manual', importId: null, planned: false, ...p,
});
const plan = (transactions: Transaction[]): PlanInput => ({
  settings: defaultSettings(), categories: DEFAULT_CATEGORIES, recurring: [], overrides: [], transactions, debts: [], debtPayments: [], debtOverrides: [], cheques: [],
});
const MON = '2026-12-14';
const SUN = '2026-12-20';

describe('which week', () => {
  it('runs from Monday to Sunday', () => {
    for (let i = 0; i < 7; i++) expect(weekStart(addDays(MON, i))).toBe(MON);
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
  it('shows this week on Sunday, and the finished one on the other days', () => {
    expect(latestWeek(SUN)).toBe(MON);
    for (let i = 1; i < 7; i++) expect(latestWeek(addDays(SUN, i))).toBe(MON);
  });
  it('shows this week while the last one is empty and this one is not', () => {
    const next = addDays(MON, 7);
    const wed = addDays(MON, 9);
    expect(weekToShow(plan([]), wed)).toBe(MON);
    expect(weekToShow(plan([tx(wed, 25)]), wed)).toBe(next);
    expect(weekToShow(plan([tx(wed, 25), tx(SUN, 10)]), wed)).toBe(MON);
    expect(weekToShow(plan([tx(addDays(wed, 1), 25, { planned: true })]), wed)).toBe(MON);
    expect(weekToShow(plan([tx(addDays(MON, -1), 25)]), SUN)).toBe(MON);
  });
});

describe('weekView', () => {
  it('adds up one-time costs per day and category, without moves, income or other weeks', () => {
    const w = weekView(plan([tx(MON, 1000), tx(SUN, 500), tx(SUN, 700, { categoryId: 'dining' }), tx(SUN, 50, { categoryId: null }), tx('2026-12-13', 9), tx('2026-12-21', 9), tx(MON, 9999, { transferId: 'm' }), tx(MON, 1_000_000, { kind: 'income', categoryId: 'salary' })]), MON, '2026-12-25');
    expect(w.total).toBe(2250);
    expect(w.days.map((d) => d.amount)).toEqual([1000, 0, 0, 0, 0, 0, 1250]);
    expect(w.categories).toEqual([{ categoryId: 'groceries', amount: 1500 }, { categoryId: 'dining', amount: 700 }, { categoryId: null, amount: 50 }]);
  });
  it('leaves out what is planned for later in the week', () => {
    expect(weekView(plan([tx(MON, 100), tx(SUN, 900, { planned: true })]), MON, '2026-12-16').total).toBe(100);
  });
  it('takes money back off, and the days still add up to the total', () => {
    const w = weekView(plan([tx(MON, 1000), tx('2026-12-16', 300), tx('2026-12-17', 500, { kind: 'income' })]), MON, SUN);
    expect(w.days.map((d) => d.amount)).toEqual([800, 0, 0, 0, 0, 0, 0]);
    expect(w.total).toBe(800);
    // Money back for something bought in an earlier week never makes a week negative.
    expect(weekView(plan([tx(MON, 500, { kind: 'income' })]), MON, SUN).total).toBe(0);
  });
  it('compares with the middle week, once there are two full ones', () => {
    const week = (i: number, amount: number) => tx(addDays(MON, -7 * i), amount);
    expect(weekView(plan([]), MON, SUN).usual).toBeNull();
    expect(weekView(plan([week(1, 100)]), MON, SUN).usual).toBeNull();
    expect(weekView(plan([week(1, 100), week(2, 300)]), MON, SUN).usual).toBe(200);
    expect(weekView(plan([week(1, 100), week(2, 300), week(3, 900000)]), MON, SUN).usual).toBe(300);
    // The first week began mid-week, so it is left out.
    expect(weekView(plan([week(1, 100), tx(addDays(MON, -12), 5)]), MON, SUN).usual).toBeNull();
  });
  it('days, categories and total agree on random weeks', () => {
    let seed = 7;
    const r = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
    for (let k = 0; k < 300; k++) {
      const ids = ['groceries', 'dining', 'transport', null];
      const txs = Array.from({ length: r(25) }, () => tx(addDays(MON, r(28) - 20), 1 + r(90000), { categoryId: ids[r(4)], kind: r(5) === 0 ? 'income' : 'cost', transferId: r(9) === 0 ? 'm' : null }));
      const w = weekView(plan(txs), MON, addDays(MON, r(9)));
      const add = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
      expect(add(w.days)).toBe(w.total);
      expect(add(w.categories)).toBe(w.total);
      expect(Math.min(...w.days.map((d) => d.amount))).toBeGreaterThanOrEqual(0);
    }
  });
});
