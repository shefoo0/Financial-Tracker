// Things that normally happen to a person's money, through the same functions the buttons call (developer, 2026-12:
// "test all different scenarios that can happen normally for a person").
import { Text } from 'react-native';

import { defaultSettings } from '@/data/defaults';
import type { BackupData, Repository } from '@/data/repository';
import { paydayView, salaryOf } from '@/engine';
import { accountBalances, totalBalanceAt } from '@/engine/balances';
import { card, loan } from '@/engine/test-fixtures';
import { plannedFlows } from '@/features/import/planned';
import { changeAmountFromNow, changeScheduleFromNow, editTouchesPast, stopFromNow } from '@/features/items/change';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { balanceIsFromToday, keepBankBalances, saveDebtPayment, saveOneTime } from '@/features/payday/early';
import { markPaid } from '@/features/payday/markPaid';
import { matchPlan } from '@/import/parse';

import { recurring, renderWithRepo, transaction } from '../../../../test-support/render';

const TODAY = '2026-12-23';
let n = 0;
const ids = () => `e-${++n}`;
const salary = recurring({ id: 'salary', name: 'Salary', kind: 'income', amount: 1000000, startDate: '2026-09-01', schedule: { type: 'monthly', day: 25 } });
const gym = recurring({ id: 'gym', name: 'Gym', kind: 'cost', amount: 20000, startDate: '2026-09-01', schedule: { type: 'monthly', day: 10 } });

async function setup(since: string, seed: Partial<BackupData> = {}): Promise<Repository> {
  const settings = { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: since };
  return (await renderWithRepo(<Text>x</Text>, { settings, recurring: [salary, gym], ...seed })).repo;
}
const at = async (repo: Repository, date = TODAY) => totalBalanceAt(await repo.exportAll(), date);
// Since 1 Oct: salary in Oct and Nov, gym in Oct, Nov and Dec.
const LONG = 500000 + 2 * 1000000 - 3 * 20000;

describe('the balance was typed in today', () => {
  it('a purchase, its correction, its deletion, a refund and tomorrow’s plan', async () => {
    const repo = await setup(TODAY);
    const coffee = transaction({ id: 'c', description: 'Coffee', kind: 'cost', amount: 2000, date: TODAY });
    await saveOneTime(repo, coffee, null, TODAY);
    expect(await at(repo)).toBe(498000);
    await saveOneTime(repo, { ...coffee, amount: 3000 }, coffee, TODAY);
    expect(await at(repo)).toBe(497000);
    await saveOneTime(repo, null, { ...coffee, amount: 3000 }, TODAY);
    expect(await at(repo)).toBe(500000);
    await saveOneTime(repo, { ...coffee, id: 'r', kind: 'income' }, null, TODAY);
    expect(await at(repo)).toBe(502000);
    await saveOneTime(repo, { ...coffee, id: 'p', date: '2026-12-24', planned: true }, null, TODAY);
    expect(await at(repo)).toBe(502000);
    // Yesterday's coffee is in the balance typed today.
    await saveOneTime(repo, { ...coffee, id: 'y', date: '2026-12-22' }, null, TODAY);
    expect(await at(repo)).toBe(502000);
  });

  it('a purchase on a card typed in today adds to what the card owes', async () => {
    const repo = await setup(TODAY, { debts: [card({ balance: 10000, balanceDate: TODAY })] });
    await saveOneTime(repo, transaction({ id: 'c', description: 'Shoes', kind: 'cost', amount: 5000, date: TODAY, cardId: 'C1' }), null, TODAY);
    expect(await at(repo)).toBe(500000 - 15000);
  });

  it('a card payment only moves money from the bank to the card', async () => {
    const repo = await setup(TODAY, { debts: [card({ balance: 10000, balanceDate: TODAY })] });
    const p = { id: 'p', debtId: 'C1', date: TODAY, amount: 10000, kind: 'regular' as const, note: '' };
    await saveDebtPayment(repo, p, 'add', TODAY);
    const b = await repo.exportAll();
    expect(accountBalances(b, TODAY)[0].balance).toBe(490000);
    expect(totalBalanceAt(b, TODAY)).toBe(490000);
    await saveDebtPayment(repo, p, 'delete', TODAY);
    expect(await at(repo)).toBe(490000);
    expect(accountBalances(await repo.exportAll(), TODAY)[0].balance).toBe(500000);
  });

  it('a card payment comes off the account it was paid from, and moves when that is changed', async () => {
    const sav = { id: 'sav', name: 'ADCB', type: 'bank' as const, startingBalance: 300000, startingBalanceDate: TODAY, archived: false, sort: 1, createdAt: TODAY };
    const repo = await setup(TODAY, { accounts: [sav], debts: [card({ balance: 10000, balanceDate: TODAY })] });
    const balances = async () => accountBalances(await repo.exportAll(), TODAY).map((a) => a.balance);
    const p = { id: 'p', debtId: 'C1', date: TODAY, amount: 10000, kind: 'regular' as const, note: '', accountId: 'sav' };
    const total = await at(repo);
    await saveDebtPayment(repo, p, 'add', TODAY);
    expect(await balances()).toEqual([500000, 290000]);
    expect(await at(repo)).toBe(total);
    const { accountId: _, ...fromMain } = p;
    await saveDebtPayment(repo, fromMain, 'add', TODAY, p);
    expect(await balances()).toEqual([490000, 300000]);
    await saveDebtPayment(repo, fromMain, 'delete', TODAY);
    expect(await balances()).toEqual([500000, 300000]);
    expect(await at(repo)).toBe(total);
  });

  it('a salary the typed balance already holds is not added again, now or on its date', async () => {
    const repo = await setup(TODAY);
    const input = await repo.exportAll();
    expect(balanceIsFromToday(input, {}, TODAY)).toBe(true);
    const row = listUpcoming(input, TODAY, 5).find((u) => u.title === 'Salary')!;
    await markPaid(repo, input, row.markPaid, TODAY, ids, true);
    expect(await at(repo)).toBe(500000);
    expect(await at(repo, '2026-12-26')).toBe(500000);
  });

  it('marked as received first, then the balance corrected: what you type is what you see', async () => {
    const repo = await setup('2026-12-20');
    const input = await repo.exportAll();
    await markPaid(repo, input, listUpcoming(input, TODAY, 5).find((u) => u.title === 'Salary')!.markPaid, TODAY, ids);
    await repo.updateSettings({ startingBalance: 1490000, startingBalanceDate: TODAY });
    expect(await at(repo)).toBe(1490000);
    expect(await at(repo, '2026-12-26')).toBe(1490000);
  });
});

describe('a plan that changes', () => {
  it('a raise (or a new rent) keeps the past payments at the old amount', async () => {
    const repo = await setup('2026-10-01');
    const after = { ...salary, amount: 1200000 };
    expect(editTouchesPast(salary, after, [], TODAY)).toBe('amount');
    await changeAmountFromNow(repo, salary, after, [], TODAY, ids);
    expect(await at(repo)).toBe(LONG);
    expect(await at(repo, '2026-12-25')).toBe(LONG + 1200000);
  });

  it('a raise the day an early salary came does not change that salary', async () => {
    const repo = await setup('2026-10-01');
    const input = await repo.exportAll();
    await markPaid(repo, input, listUpcoming(input, TODAY, 5).find((u) => u.title === 'Salary')!.markPaid, TODAY, ids);
    await changeAmountFromNow(repo, salary, { ...salary, amount: 1200000 }, await repo.listOverrides('salary'), TODAY, ids);
    expect(await at(repo, '2026-12-26')).toBe(LONG + 1000000);
  });

  it('a new salary day keeps the past, and does not pay twice in a month', async () => {
    const repo = await setup('2026-10-01');
    const after = { ...salary, schedule: { type: 'monthly' as const, day: 1 } };
    expect(editTouchesPast(salary, after, [], TODAY)).toBe('payments');
    await changeScheduleFromNow(repo, salary, after, [], TODAY, ids);
    const input = await repo.exportAll();
    expect(totalBalanceAt(input, TODAY)).toBe(LONG);
    expect(totalBalanceAt(input, '2027-01-02')).toBe(LONG + 1000000);
    // The salary that ended does not hide the one that runs.
    expect(salaryOf(input.recurring, TODAY)!.schedule).toMatchObject({ day: 1 });
    expect(paydayView(input, TODAY).nextPayday).toBe('2027-01-01');
  });

  it('moved a few days right after payday: the next one is next month', async () => {
    const repo = await setup('2026-10-01');
    await changeScheduleFromNow(repo, salary, { ...salary, schedule: { type: 'monthly', day: 28 } }, [], '2026-11-26', ids);
    expect(await at(repo, '2026-11-30')).toBe(500000 + 2000000 - 40000);
    expect(await at(repo, '2026-12-28')).toBe(500000 + 3000000 - 60000);
  });

  it('instalments keep their number when the day changes', async () => {
    const sofa = recurring({ id: 'sofa', name: 'Sofa', kind: 'cost', amount: 10000, startDate: '2026-10-05', schedule: { type: 'monthly', day: 5 }, count: 5 });
    const repo = await setup('2026-10-01', { recurring: [sofa] });
    await changeScheduleFromNow(repo, sofa, { ...sofa, schedule: { type: 'monthly', day: 20 } }, [], TODAY, ids);
    expect(await at(repo, '2028-01-01')).toBe(500000 - 50000);
  });

  it('a cancelled subscription keeps what was paid and stops', async () => {
    const repo = await setup('2026-10-01');
    await stopFromNow(repo, gym, [], TODAY);
    expect(await at(repo)).toBe(LONG);
    expect(listUpcoming(await repo.exportAll(), TODAY, 90).some((u) => u.title === 'Gym')).toBe(false);
  });

  it('a fixed mistake may still change the past', () => {
    expect(editTouchesPast(gym, { ...gym, name: 'Fitness First' }, [], TODAY)).toBe('no');
    expect(editTouchesPast(gym, { ...gym, startDate: '2026-12-01' }, [], TODAY)).toBe('no');
    expect(editTouchesPast({ ...gym, startDate: '2026-12-24' }, { ...gym, startDate: '2026-12-24', amount: 1 }, [], TODAY)).toBe('no');
  });
});

describe('debts', () => {
  const car = loan({ balance: 90000, balanceDate: '2026-10-01', monthlyPayment: 30000, paymentDay: 15 });
  it('paid off: the payments made stay paid, also when it is opened again', async () => {
    const repo = await setup('2026-10-01', { debts: [car] });
    expect(await at(repo)).toBe(LONG - 90000);
    await keepBankBalances(repo, TODAY, () => repo.upsertDebt({ ...car, archived: true }));
    expect(await at(repo)).toBe(LONG - 90000);
    await keepBankBalances(repo, TODAY, () => repo.upsertDebt(car));
    expect(await at(repo)).toBe(LONG - 90000);
  });

  it('a new figure from the bank does not give past payments back', async () => {
    const repo = await setup('2026-10-01', { debts: [car] });
    await keepBankBalances(repo, TODAY, () => repo.upsertDebt({ ...car, balance: 5000, balanceDate: TODAY }));
    expect(await at(repo)).toBe(LONG - 90000);
  });
});

describe('a bank statement on top of the plan', () => {
  const row = (date: string, description: string, amount: number, kind: 'income' | 'cost' = 'cost') => ({ date, description, amount, kind, confidence: 1, warnings: [], raw: '' });
  it('leaves out the salary and bills the plan counts, and keeps the rest', async () => {
    const repo = await setup('2026-10-01');
    const plan = plannedFlows(await repo.exportAll(), '2026-11-01', TODAY);
    const rows = matchPlan(
      [
        row('2026-11-24', 'WPS TRANSFER ABC LLC', 1000000, 'income'),
        row('2026-12-11', 'GYM NATION DUBAI', 21000),
        row('2026-12-12', 'CARREFOUR', 20000),
        row('2026-12-21', 'WPS TRANSFER ABC LLC', 1000000, 'income'),
        row('2026-12-15', 'REFUND NOON', 20000, 'income'),
      ],
      plan,
    );
    expect(rows.map((r) => r.duplicateOf)).toEqual(['plan:Salary', 'plan:Gym', undefined, 'plan:Salary', undefined]);
    // The early salary is matched with the one due on the 25th, so it cannot count twice.
    expect(rows[3].planned?.ref).toMatchObject({ kind: 'occurrence' });
  });
});
