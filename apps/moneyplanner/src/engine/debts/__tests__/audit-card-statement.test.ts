// Audit 2026-12-29: the first two were bugs. The card's statement must say the same as the rest of the app about the same card.
import { defaultSettings } from '@/data/defaults';
import { dpay, txn } from '@/data/memory/repository-contract';
import { cardStatement, currentDueMonth, debtStats } from '@/engine';
import { cardsOwed } from '@/engine/balances';
import { card } from '@/features/debts/testing/fixtures';
import type { CreditCard, PlanInput, Transaction } from '@/types';

const plan = (visa: CreditCard, transactions: Transaction[] = []): PlanInput => ({
  settings: { ...defaultSettings(), startingBalance: 1_000_000, startingBalanceDate: '2026-10-01' }, categories: [], recurring: [], overrides: [], debtOverrides: [], cheques: [], accounts: [], balanceSnapshots: [], debtPayments: [], matches: [],
  debts: [visa], transactions,
});

// Closes on the 14th, due on the 28th. 3,000 bought on 5 Dec: the app took it from the bank on 28 Dec and shows AED 0 owed.
it('does not say "left to pay" for a statement the app has already counted as paid on its due date', () => {
  const visa = card({ id: 'v', balance: 0, balanceDate: '2026-10-01', statementDay: 14, dueDay: 28 });
  const p = plan(visa, [txn({ id: 'a', date: '2026-12-05', amount: 300_000, cardId: 'v' })]);
  expect(cardsOwed(p, '2026-12-29')[0].owed).toBe(0);
  const s = cardStatement(visa, p, currentDueMonth(visa, '2026-12-29'), '2026-12-29');
  expect(s.total).toBe(300_000);
  expect(s.left).toBe(0);
});

// Added on 29 Dec, owing 200, closes on the 1st, due on the 2nd: the next payment is 2 Jan, everywhere.
it('a card added today does not show its balance as due on a day that has passed', () => {
  const visa = card({ id: 'v', balance: 20_000, balanceDate: '2026-12-29', statementDay: 1, dueDay: 2 });
  const p = plan(visa);
  expect(debtStats(p, '2026-12-29').perDebt[0].nextPayment).toMatchObject({ date: '2027-01-02', amount: 20_000 });
  const s = cardStatement(visa, p, currentDueMonth(visa, '2026-12-29'), '2026-12-29');
  expect(s.left > 0 ? s.due : '2027-01-02').toBe('2027-01-02');
});

// Nothing failed when a statement took the payments of every later one too.
it("next month's payment is not listed on this month's statement", () => {
  const visa = card({ id: 'v', balance: 0, balanceDate: '2026-08-01', statementDay: 14, dueDay: 28 });
  const pay = (id: string, date: string, amount: number) => dpay({ id, debtId: 'v', date, amount });
  const p = { ...plan(visa, [txn({ id: 'a', date: '2026-10-05', amount: 9_000, cardId: 'v' }), txn({ id: 'b', date: '2026-11-05', amount: 4_000, cardId: 'v' })]), debtPayments: [pay('x', '2026-10-28', 9_000), pay('y', '2026-11-28', 4_000)] };
  expect(cardStatement(visa, p, '2026-10', '2026-12-29')).toMatchObject({ total: 9_000, paid: 9_000, left: 0, payments: [{ id: 'x' }] });
  expect(cardStatement(visa, p, '2026-11', '2026-12-29')).toMatchObject({ total: 4_000, paid: 4_000, left: 0, payments: [{ id: 'y' }] });
});
