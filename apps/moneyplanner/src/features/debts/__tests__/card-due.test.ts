import { createMemoryRepository } from '@/data/memory/memory-repository';
import { dpay, txn } from '@/data/memory/repository-contract';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { linkRows } from '@/features/import/link';
import { buildReviewRows } from '@/features/import/review';
import { applyTarget, MAIN_TARGET } from '@/features/import/target';
import { saveDebtPayment } from '@/features/payday/early';
import type { ParsedRow } from '@/import/parse';
import type { DebtPayment, PlanInput, StatementMatch } from '@/types';

import { markPaid } from '@/features/payday/markPaid';
import { debtSchedule } from '@/engine';
import { card, loan } from '../testing/fixtures';

const TODAY = '2027-04-06';
/** 3,000 bought on 12 Mar (due 28 Mar), 70 on 20 Mar (due 28 Apr); AED 10,000 in the bank. */
async function person() {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: '2027-01-01', onboarded: true });
  await r.upsertDebt(card({ id: 'v', balance: 0, balanceDate: '2027-01-01', statementDay: 14, dueDay: 28 }));
  await r.upsertTransactions([txn({ id: 'a', date: '2027-03-12', amount: 300_000, cardId: 'v' }), txn({ id: 'b', date: '2027-03-20', amount: 7_000, cardId: 'v' })]);
  const now = async () => {
    const p = (await r.exportAll()) as unknown as PlanInput;
    return { main: accountBalances(p, TODAY)[0].balance, owed: cardsOwed(p, TODAY)[0].owed };
  };
  return { r, now };
}
const pay = (o: Partial<DebtPayment>) => dpay({ id: 'p', debtId: 'v', date: '2027-04-01', amount: 300_000, kind: 'regular', ...o });

it('a late payment logged by hand pays the bill of the month before, once', async () => {
  const { r, now } = await person();
  await saveDebtPayment(r, pay({}), 'add', TODAY);
  expect(await now()).toEqual({ main: 700_000, owed: 7_000 });
});

it('changing the note or amount of that payment keeps the bill paid; deleting it brings the bill back', async () => {
  const { r, now } = await person();
  await saveDebtPayment(r, pay({}), 'add', TODAY);
  const saved = (await r.listDebtPayments())[0];
  await saveDebtPayment(r, { ...saved, note: 'late' }, 'add', TODAY, saved);
  expect(await now()).toEqual({ main: 700_000, owed: 7_000 });
  await saveDebtPayment(r, { ...saved, amount: 200_000 }, 'add', TODAY, saved);
  expect(await now()).toEqual({ main: 800_000, owed: 107_000 });
  await saveDebtPayment(r, saved, 'delete', TODAY);
  expect(await r.listDebtOverrides()).toEqual([]);
  // Counted as paid on its due date again.
  expect(await now()).toEqual({ main: 700_000, owed: 7_000 });
});

it('moving it to the month the bill was due in makes it an ordinary payment', async () => {
  const { r, now } = await person();
  await saveDebtPayment(r, pay({}), 'add', TODAY);
  const saved = (await r.listDebtPayments())[0];
  await saveDebtPayment(r, { ...saved, date: '2027-03-27' }, 'add', TODAY, saved);
  expect((await r.listDebtPayments())[0].kind).toBe('regular');
  expect(await now()).toEqual({ main: 700_000, owed: 7_000 });
});

it('"Paid" on a bill of another month, then deleting that payment: the bill is back with the amount the user had set', async () => {
  const { r } = await person();
  await r.upsertDebtOverride({ id: 'mine', debtId: 'v', originalDate: '2027-04-28', newDate: null, newAmount: 5_000, skip: false });
  await markPaid(r, (await r.exportAll()) as unknown as PlanInput, { kind: 'debt', debtId: 'v', originalDate: '2027-04-28', date: '2027-04-28', amount: 5_000 } as never, TODAY, () => 'x');
  expect(await r.listDebtOverrides()).toMatchObject([{ id: 'skip-x', skip: true }]);
  await saveDebtPayment(r, (await r.listDebtPayments())[0], 'delete', TODAY);
  expect(await r.listDebtOverrides()).toMatchObject([{ originalDate: '2027-04-28', newAmount: 5_000, skip: false }]);
});

it('a loan paid three days late, on the 1st, when the user says so: that month is paid once and the next one is still due', async () => {
  const { r } = await person();
  await r.upsertDebt(loan({ id: 'l', balance: 1_000_000, balanceDate: '2027-01-01', monthlyPayment: 100_000, paymentDay: 28 }));
  await saveDebtPayment(r, pay({ debtId: 'l', amount: 100_000 }), 'add', TODAY, undefined, '2027-03-28');
  const p = (await r.exportAll()) as unknown as PlanInput;
  // January and February on their days, March on 1 April.
  expect(accountBalances(p, TODAY)[0].balance).toBe(1_000_000 - 300_000 - 300_000);
  expect(debtSchedule(p.debts.find((d) => d.id === 'l')!, p, '2027-03-01', '2027-04-30').map((x) => x.date)).toEqual(['2027-04-28']);
});

it('a matched transfer does not hide another transfer of the same amount', async () => {
  const { r } = await person();
  await r.upsertTransaction(txn({ id: 't', date: '2027-03-01', amount: 50_000, description: 'Rent share' }));
  const match: StatementMatch = { id: 'm', importId: 'i', date: '2027-03-01', description: 'TRANSFER AHMED', amount: 50_000, kind: 'cost', ref: { kind: 'transaction', id: 't' }, undo: '{}' };
  await r.applyWrites({ matches: [match] });
  const plan = (await r.exportAll()) as unknown as PlanInput;
  const seen = (description: string) => {
    const row = { date: '2027-03-01', description, amount: 50_000, kind: 'cost', confidence: 1, warnings: [], raw: '' } as unknown as ParsedRow;
    return linkRows(applyTarget(buildReviewRows([row], [], [], []), MAIN_TARGET, [], []), [], plan)[0].seen;
  };
  expect([seen('TRANSFER SARA'), seen('MOB BANKING TRANSFER AHMED ALI') !== undefined]).toEqual([undefined, true]);
});
