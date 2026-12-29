import { defaultSettings } from '@/data/defaults';
import { dpay, txn } from '@/data/memory/repository-contract';
import { cardStatement, currentDueMonth } from '@/engine';
import { card } from '@/features/debts/testing/fixtures';
import type { PlanInput, Transaction } from '@/types';

const visa = card({ id: 'v', balance: 0, balanceDate: '2026-10-01', statementDay: 20, dueDay: 15 });
const buy = (id: string, date: string, amount: number, o: Partial<Transaction> = {}) => txn({ id, date, amount, description: id, cardId: 'v', ...o });
const plan = (over: Partial<PlanInput> = {}): PlanInput => ({
  settings: { ...defaultSettings(), startingBalanceDate: '2026-10-01' }, categories: [], recurring: [], overrides: [], debtOverrides: [], cheques: [], accounts: [], balanceSnapshots: [],
  debts: [visa], debtPayments: [],
  transactions: [buy('a', '2026-11-25', 10000), buy('b', '2026-12-20', 5000), buy('c', '2026-12-21', 700), buy('back', '2026-12-10', 1000, { kind: 'income' })],
  ...over,
});

it('has the purchases up to its closing day, and what they come to', () => {
  const s = cardStatement(visa, plan(), '2027-01', '2026-12-29');
  expect(s).toMatchObject({ closes: '2026-12-20', due: '2027-01-15', total: 14000, paid: 0, left: 14000, open: false });
  expect(s.items.map((x) => x.title)).toEqual(['b', 'back', 'a']);
  expect(cardStatement(visa, plan(), '2027-02', '2026-12-29')).toMatchObject({ open: true, total: 700, due: '2027-02-15' });
});

it('is closed by the payments after it, in one or more parts; the next statement is untouched', () => {
  const part = plan({ debtPayments: [dpay({ id: 'x', debtId: 'v', date: '2026-12-24', amount: 4000, kind: 'partial' })] });
  expect(cardStatement(visa, part, '2027-01', '2026-12-29')).toMatchObject({ total: 14000, paid: 4000, left: 10000 });
  const all = plan({ debtPayments: [...part.debtPayments, dpay({ id: 'y', debtId: 'v', date: '2026-12-28', amount: 10000 })] });
  expect(cardStatement(visa, all, '2027-01', '2026-12-29')).toMatchObject({ paid: 14000, left: 0 });
  expect(cardStatement(visa, all, '2027-02', '2026-12-29')).toMatchObject({ total: 700 });
});

it('a balance set after it closed stands for it; a statement before that is settled', () => {
  const later = { ...visa, balance: 12000, balanceDate: '2026-12-25' };
  const p = plan({ debts: [later], debtPayments: [dpay({ debtId: 'v', date: '2026-12-23', amount: 2000 })] });
  expect(cardStatement(later, p, '2027-01', '2026-12-29')).toMatchObject({ total: 14000, paid: 2000, left: 12000, settled: false });
  // Paid in full on the very day the balance was set.
  const sameDay = plan({ debts: [later], debtPayments: [dpay({ debtId: 'v', date: '2026-12-25', amount: 12000 })] });
  expect(cardStatement(later, sameDay, '2027-01', '2026-12-29')).toMatchObject({ total: 12000, paid: 12000, left: 0 });
  expect(cardStatement(later, p, '2026-12', '2026-12-29')).toMatchObject({ settled: true, left: 0 });
});

it('the statement to show is the last that closed, whichever day of the month it is due', () => {
  expect(currentDueMonth(visa, '2026-12-29')).toBe('2027-01');
  expect(currentDueMonth(visa, '2026-12-20')).toBe('2026-12');
  expect(currentDueMonth(visa, '2026-12-05')).toBe('2026-12');
  const early = card({ statementDay: 1, dueDay: 25 });
  expect(currentDueMonth(early, '2026-12-29')).toBe('2026-12');
  expect(currentDueMonth(early, '2026-12-01')).toBe('2026-11');
});
