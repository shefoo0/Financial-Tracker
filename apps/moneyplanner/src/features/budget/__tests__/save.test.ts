import { budgetPeriodFor } from '@/engine';
import { input, settings } from '@/engine/test-fixtures';
import type { Category } from '@/types';

import { budgetWrites, categoryWithBudgetSettings } from '../save';

const today = '2026-12-20';
const groceries: Category = { id: 'groceries', name: 'Groceries', kind: 'cost', sort: 0, archived: false, monthlyLimit: 120000 };
const i = input({ settings: settings({ payday: 25 }), categories: [groceries] });
const now = budgetPeriodFor(today, i); // 25 Nov – 24 Dec
const before = budgetPeriodFor('2026-11-01', i); // 25 Oct – 24 Nov

describe('budgetWrites', () => {
  it('sets the current period (and so every period after it) with one row', () => {
    expect(budgetWrites(groceries, now, 150000, i, today)).toEqual([{ categoryId: 'groceries', periodStart: '2026-11-25', amount: 150000 }]);
  });

  it('changes only a period that has ended: the period after keeps what it had', () => {
    expect(budgetWrites(groceries, before, 90000, i, today)).toEqual([
      { categoryId: 'groceries', periodStart: '2026-10-25', amount: 90000 },
      { categoryId: 'groceries', periodStart: '2026-11-25', amount: 120000 },
    ]);
    // When the period after already has its own row, that row stays as it is.
    const withRow = { ...i, budgets: [{ categoryId: 'groceries', periodStart: '2026-11-25', amount: 130000 }] };
    expect(budgetWrites(groceries, before, 90000, withRow, today)).toHaveLength(1);
  });

  it('writes 0 to remove a budget and never a negative amount', () => {
    expect(budgetWrites(groceries, now, -5, i, today)[0].amount).toBe(0);
  });
});

describe('categoryWithBudgetSettings', () => {
  it('starts rollover in the shown period, keeps its start when it stays on, and clears it when off', () => {
    const on = categoryWithBudgetSettings(groceries, 'everyday', 'leftover', now);
    expect(on).toMatchObject({ groupId: 'everyday', rollover: 'leftover', rolloverSince: '2026-11-25' });
    expect(categoryWithBudgetSettings({ ...on, rolloverSince: '2026-08-25' }, 'everyday', 'all', now).rolloverSince).toBe('2026-08-25');
    expect(categoryWithBudgetSettings(on, 'bills', 'off', now)).toMatchObject({ groupId: 'bills', rollover: 'off', rolloverSince: null });
  });
});
