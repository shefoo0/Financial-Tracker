// Reported by the developer (2026-12): a salary due on the 27th came early, and marking it paid did not add it to the balance.
import { Text } from 'react-native';

import { defaultSettings } from '@/data/defaults';
import type { Repository } from '@/data/repository';
import { balanceHistory, forecast, monthSummary, periodBudget } from '@/engine';
import { accountBalanceAt, totalBalanceAt } from '@/engine/balances';
import { card, cheque, loan } from '@/engine/test-fixtures';
import { listUpcoming, type UpcomingItem } from '@/features/dashboard/upcoming';
import { clearCheque, setOccurrencePaid } from '@/features/payday/early';
import { markPaid } from '@/features/payday/markPaid';
import type { PlanInput } from '@/types';

import { recurring, renderWithRepo, transaction } from '../../../../test-support/render';

const TODAY = '2026-12-23';
let n = 0;
const ids = () => `id-${++n}`;

async function planInput(repo: Repository): Promise<PlanInput> {
  const b = await repo.exportAll();
  return { ...b, balanceSnapshots: b.balanceSnapshots, accounts: b.accounts };
}

/** `since`: the day the balances were typed in. */
async function setup(since: string) {
  const settings = { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: since };
  const { repo } = await renderWithRepo(<Text>x</Text>, {
    settings,
    accounts: [{ id: 'sav', name: 'Savings', type: 'bank', startingBalance: 100000, startingBalanceDate: since, archived: false, sort: 1, createdAt: `${since}T08:00:00.000Z` }],
    recurring: [
      recurring({ id: 'salary', name: 'Salary', kind: 'income', amount: 1800000, startDate: '2026-12-24', schedule: { type: 'monthly', day: 27 } }),
      recurring({ id: 'rent', name: 'Rent', kind: 'cost', amount: 300000, startDate: '2026-12-24', schedule: { type: 'monthly', day: 28 } }),
      recurring({ id: 'side', name: 'Side job', kind: 'income', amount: 70000, startDate: '2026-12-24', schedule: { type: 'monthly', day: 29 }, accountId: 'sav' }),
      recurring({ id: 'net', name: 'Netflix', kind: 'cost', amount: 5000, startDate: '2026-12-24', schedule: { type: 'monthly', day: 30 }, cardId: 'C1' }),
    ],
    transactions: [transaction({ id: 'gift', description: 'Gift', kind: 'cost', amount: 10000, date: '2026-12-26', planned: true })],
    cheques: [cheque({ id: 'Q1', payee: 'Landlord', amount: 40000, date: '2026-12-29' })],
    debts: [
      loan({ id: 'L1', name: 'Car loan', balance: 1000000, balanceDate: since, monthlyPayment: 30000, paymentDay: 27 }),
      loan({ id: 'L2', name: 'Home loan', balance: 1000000, balanceDate: since, monthlyPayment: 20000, paymentDay: 5 }),
      card({ id: 'C1', name: 'Visa', balance: 0, balanceDate: since }),
    ],
  });
  await repo.upsertBalanceSnapshot({ date: since, balance: 500000 });
  return repo;
}

const rowOf = (input: PlanInput, title: string): UpcomingItem => listUpcoming(input, TODAY, 40).find((u) => u.title.startsWith(title))!;
const at = async (repo: Repository, date = TODAY) => totalBalanceAt(await planInput(repo), date);

describe.each([
  ['an earlier day', '2026-12-22'],
  ['the same day', TODAY],
])('paid before its due date, balance typed on %s', (_, since) => {
  it.each([
    ['Salary', 1800000],
    ['Rent', -300000],
    ['Side job', 70000],
    ['Netflix', -5000],
    ['Gift', -10000],
    ['Cheque to Landlord', -40000],
    ['Car loan', -30000],
    ['Home loan', -20000],
  ])('%s moves the balance now, once, and Undo takes it back', async (title, net) => {
    const repo = await setup(since);
    const before = await planInput(repo);
    const start = await at(repo);
    const later = await at(repo, '2027-01-10');
    const undo = await markPaid(repo, before, rowOf(before, title).markPaid, TODAY, ids);
    const after = await planInput(repo);
    expect(totalBalanceAt(after, TODAY)).toBe(start + net);
    expect(forecast(after, { today: TODAY }).balanceAsOf).toBe(start + net);
    expect(balanceHistory(after, TODAY, 5).at(-1)!.balance).toBe(start + net);
    // Not a second time on the due date.
    expect(totalBalanceAt(after, '2027-01-10')).toBe(later);
    await undo!();
    const undone = await planInput(repo);
    expect({ ...undone, exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
  });

  it('Mark unpaid on the item takes the salary back to its due date', async () => {
    const repo = await setup(since);
    const start = await at(repo);
    const item = (await planInput(repo)).recurring.find((r) => r.id === 'salary')!;
    const args = { item, originalDate: '2026-12-27', today: TODAY, makeId: ids };
    await setOccurrencePaid(repo, { ...args, existing: undefined, paid: true });
    expect(await at(repo)).toBe(start + 1800000);
    await setOccurrencePaid(repo, { ...args, existing: (await repo.listOverrides('salary'))[0], paid: false });
    expect(await at(repo)).toBe(start);
    expect(await repo.listOverrides('salary')).toEqual([]);
  });
});

it('puts the money in the account it belongs to', async () => {
  const repo = await setup(TODAY);
  const input = await planInput(repo);
  await markPaid(repo, input, rowOf(input, 'Side job').markPaid, TODAY, ids);
  expect(accountBalanceAt(await planInput(repo), 'sav', TODAY)).toBe(170000);
});

it('a payment with a date you had moved goes back to that date with Undo', async () => {
  const repo = await setup('2026-12-22');
  const moved = { id: 'o1', recurringId: 'salary', originalDate: '2026-12-27', skip: false, newDate: '2026-12-26', newAmount: 1700000, paid: false };
  await repo.upsertOverride(moved);
  const input = await planInput(repo);
  const undo = await markPaid(repo, input, rowOf(input, 'Salary').markPaid, TODAY, ids);
  expect(await at(repo)).toBe(500000 + 100000 + 1700000);
  await undo!();
  expect(await repo.listOverrides('salary')).toEqual([moved]);
});

it('the budget keeps an early salary in the period it was due in', async () => {
  const repo = await setup('2026-12-22');
  const input = await planInput(repo);
  const income = periodBudget(input, TODAY).income;
  await markPaid(repo, input, rowOf(input, 'Salary').markPaid, TODAY, ids);
  expect(periodBudget(await planInput(repo), TODAY).income).toBe(income);
});

it('a cleared cheque stays off the balance and in the month; a cancelled one does not', async () => {
  const repo = await setup('2026-12-01');
  await repo.upsertCheques([cheque({ id: 'Q2', payee: 'School', amount: 25000, date: '2026-12-10' })]);
  const due = await at(repo);
  const spent = monthSummary('2026-12', await planInput(repo)).cheques;
  const q2 = (await repo.listCheques()).find((c) => c.id === 'Q2')!;
  await clearCheque(repo, q2, TODAY);
  expect(await at(repo)).toBe(due);
  expect(monthSummary('2026-12', await planInput(repo)).cheques).toBe(spent);
  expect((await repo.listCheques()).find((c) => c.id === 'Q2')!.date).toBe('2026-12-10');
  await repo.upsertCheques([{ ...q2, status: 'cancelled' }]);
  expect(await at(repo)).toBe(due + 25000);
});
