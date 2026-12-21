import { buildWidgetData } from '@/features/widgets/data';
import { input, settings } from '@/engine/test-fixtures';
import type { Category, RecurringItem, Transaction } from '@/types';

const cat = (id: string, o: Partial<Category> = {}): Category => ({ id, name: id[0].toUpperCase() + id.slice(1), kind: 'cost', sort: 0, archived: false, monthlyLimit: null, ...o });
const rec = (o: Partial<RecurringItem>): RecurringItem => ({
  id: 'r', kind: 'cost', name: 'DEWA', categoryId: 'utilities', amount: 65000, schedule: { type: 'monthly', day: 22 }, startDate: '2026-01-01', endDate: null, count: null, note: '', ...o,
});
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${Math.random()}`, kind: 'cost', date: '2026-12-10', description: 'x', categoryId: 'groceries', amount: 10000, note: '', source: 'manual', importId: null, planned: false, ...o,
});

const plan = () =>
  input({
    settings: settings({ payday: 25, startingBalance: 500000, startingBalanceDate: '2026-11-25', buffer: 100000 }),
    categories: [cat('salary', { kind: 'income' }), cat('utilities'), cat('groceries', { monthlyLimit: 120000 }), cat('dining', { monthlyLimit: 70000 })],
    recurring: [rec({ id: 'sal', kind: 'income', name: 'Salary', categoryId: 'salary', amount: 1800000, schedule: { type: 'monthly', day: 25 } }), rec({})],
    transactions: [tx({ amount: 30000 }), tx({ categoryId: 'dining', amount: 75000 })],
  });

describe('widget numbers', () => {
  it('give free users the locked version with no figures in it', () => {
    const d = buildWidgetData(plan(), '2026-12-20', false, new Date('2026-12-20T10:00:00Z'));
    expect(d.locked).toBe(true);
    expect([d.safe, d.left, d.until, d.perDay]).toEqual(['', '', '', '']);
    expect(d.categories).toEqual([]);
    expect(d.bills).toEqual([]);
  });

  it('give Pro users safe to spend until payday, the budget and the next bills', () => {
    const d = buildWidgetData(plan(), '2026-12-20', true);
    expect(d.locked).toBe(false);
    expect(d.safe).toMatch(/^AED /);
    expect(d.until).toBe('until payday, 25 Dec');
    expect(d.hasBudget).toBe(true);
    // Dining is over (750 of 700), so it comes first; groceries 300 of 1,200.
    expect(d.categories.map((c) => c.name)).toEqual(['Dining', 'Groceries']);
    expect(d.categories[0]).toMatchObject({ text: 'AED 50 over', pace: 'over', used: 1 });
    expect(d.categories[1]).toMatchObject({ text: 'AED 900 left', used: 0.25 });
    expect(d.left).toBe('AED 850 left');
    expect(d.usedLabel).toBe('55%'); // 1,050 of 1,900
    expect(d.days).toBe('5 days to payday');
    // DEWA on the 22nd is within 7 days; the salary is income, not a bill.
    expect(d.bills).toEqual([{ name: 'DEWA', when: '22 Dec', amount: 'AED 650' }]);
  });

  it('says so when there is no budget yet, and words today and tomorrow', () => {
    const p = plan();
    p.categories = p.categories.map((c) => ({ ...c, monthlyLimit: null }));
    const d = buildWidgetData(p, '2026-12-21', true);
    expect(d.hasBudget).toBe(false);
    expect(d.bills[0].when).toBe('Tomorrow');
  });
});
