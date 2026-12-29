// Re-audit 2026-12-29: each of these was what a user would see. Card payments and balances typed today must be counted once.
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { dpay, txn } from '@/data/memory/repository-contract';
import type { Repository } from '@/data/repository';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { debtStats } from '@/engine';
import { card } from '@/features/debts/testing/fixtures';
import { saveDebtPayment, saveOneTime } from '@/features/payday/early';
import type { ParsedRow } from '@/import/parse';
import { addDays } from '@/lib/dates';
import type { PlanInput } from '@/types';

import { chooseMatch, linkRows, matchWrites, recordsAround, withTodaysBalance } from '../link';
import { plannedFlows } from '../planned';
import { buildReviewRows, toCardPayments, toTransactions, type ReviewRow } from '../review';
import { applyTarget, MAIN_TARGET, pairedUpdates, pairTransfers, type ImportTarget } from '../target';

const VISA: ImportTarget = { kind: 'card', id: 'v' };
let n = 0;
const load = async (r: Repository) => (await r.exportAll()) as unknown as PlanInput;
const row = (date: string, description: string, amount: number, kind: 'cost' | 'income' = 'cost') => ({ date, description, amount, kind, confidence: 1, warnings: [], raw: '' }) as unknown as ParsedRow;

/** AED 10,000 in the main account; a card with nothing owed, statement and due day as given. */
async function person(statementDay: number, dueDay: number, start = '2027-01-01') {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: start, onboarded: true });
  await r.upsertDebt(card({ id: 'v', balance: 0, balanceDate: '2027-01-01', statementDay, dueDay }));
  const at = async (day: string) => ({ main: accountBalances(await load(r), day)[0].balance, owed: cardsOwed(await load(r), day)[0].owed });
  return { r, at };
}
const buy = (date: string, amount: number) => txn({ id: `t${++n}`, date, amount, cardId: 'v' });
const pay = (date: string, amount: number, id = 'p') => dpay({ id, debtId: 'v', date, amount, kind: 'regular' });

/** The same steps as the review screen's Import button. */
async function importRows(r: Repository, parsed: ParsedRow[], target: ImportTarget, today: string, change: (rows: ReviewRow[], plan: PlanInput) => ReviewRow[] = (x) => x) {
  const plan = await load(r);
  const planned = plannedFlows(plan, addDays(parsed.map((x) => x.date).sort()[0], -5), today);
  const aimed = applyTarget(buildReviewRows(parsed, plan.transactions, [], plan.categories, planned), target, plan.debts, plan.debtPayments);
  const rows = change(linkRows(pairTransfers(aimed, target, plan.transactions, plan.accounts ?? []), recordsAround(plan, parsed), plan), plan);
  const importId = `i${++n}`;
  const idFor = (i: number) => `${importId}-${i}`;
  const transferId = (i: number) => `tr-${idFor(i)}`;
  const writes = withTodaysBalance(plan, matchWrites(rows, plan, { importId, matchId: (i) => `match-${idFor(i)}`, recordId: idFor }), today);
  await r.saveImportBatch({ transactions: [...toTransactions(rows, importId, idFor, transferId), ...pairedUpdates(rows, plan.transactions, transferId)], debtPayments: toCardPayments(rows, idFor, plan.debtPayments), importRecord: { id: importId, sourceName: 's', fileKind: 'text', importedAt: '2027-01-01T08:00:00.000Z', rowCount: rows.length }, template: null, writes });
  return rows;
}

describe('a late card payment is counted once', () => {
  // Statement day 10, due the 5th. 1,000 was due 5 Feb and is paid on 12 Feb; nothing else was bought.
  it('paid a week late, after the next statement closed: the bill it was for is not counted as paid as well', async () => {
    const { r, at } = await person(10, 5);
    await r.upsertTransaction(buy('2027-01-08', 100_000));
    await saveDebtPayment(r, pay('2027-02-12', 100_000), 'add', '2027-02-12');
    expect(await at('2027-02-12')).toEqual({ main: 900_000, owed: 0 });
  });

  it('the same, with a different amount bought for the next bill', async () => {
    const { r, at } = await person(10, 5);
    await r.upsertTransactions([buy('2027-01-08', 100_000), buy('2027-02-08', 40_000)]);
    await importRows(r, [row('2027-02-12', 'CREDIT CARD PAYMENT', 100_000)], MAIN_TARGET, '2027-02-12');
    expect(await at('2027-02-12')).toEqual({ main: 900_000, owed: 40_000 });
  });

  // Saved as a regular payment of February by an earlier version, which was right.
  it('changing only the account of a late payment saved earlier does not bring its bill back', async () => {
    const { r, at } = await person(10, 5);
    await r.upsertTransaction(buy('2027-01-08', 100_000));
    await r.upsertDebtPayment(pay('2027-02-12', 100_000));
    expect(await at('2027-02-12')).toEqual({ main: 900_000, owed: 0 });
    const saved = (await r.listDebtPayments())[0];
    await saveDebtPayment(r, { ...saved, accountId: null }, 'add', '2027-02-20', saved);
    expect(await at('2027-02-12')).toEqual({ main: 900_000, owed: 0 });
  });

  it('one import of the card statement brings both the purchase and its late payment', async () => {
    const { r, at } = await person(14, 28);
    await importRows(r, [row('2027-03-12', 'IKEA DUBAI', 300_000), row('2027-04-01', 'PAYMENT RECEIVED THANK YOU', 300_000, 'income')], VISA, '2027-04-06');
    expect(await at('2027-04-06')).toEqual({ main: 700_000, owed: 0 });
  });

  it('the bank statement is imported first, the card statement with the purchases after it', async () => {
    const { r, at } = await person(14, 28);
    await importRows(r, [row('2027-04-01', 'CREDIT CARD PAYMENT', 300_000)], MAIN_TARGET, '2027-04-06');
    await importRows(r, [row('2027-03-12', 'IKEA DUBAI', 300_000)], VISA, '2027-04-06');
    expect(await at('2027-04-06')).toEqual({ main: 700_000, owed: 0 });
  });

  it('a payment logged on the due day, then corrected to the 1st of the next month', async () => {
    const { r, at } = await person(14, 28);
    await r.upsertTransaction(buy('2027-03-12', 300_000));
    await saveDebtPayment(r, pay('2027-03-28', 300_000), 'add', '2027-04-06');
    const saved = (await r.listDebtPayments())[0];
    await saveDebtPayment(r, { ...saved, date: '2027-04-01' }, 'add', '2027-04-06', saved);
    expect(await at('2027-04-06')).toEqual({ main: 700_000, owed: 0 });
  });

  it('paid late in two parts: the next bill is still expected', async () => {
    const { r, at } = await person(14, 28);
    await r.upsertTransactions([buy('2027-03-12', 300_000), buy('2027-03-20', 7_000)]);
    await saveDebtPayment(r, pay('2027-04-01', 100_000, 'p1'), 'add', '2027-04-06');
    await saveDebtPayment(r, pay('2027-04-03', 200_000, 'p2'), 'add', '2027-04-06');
    expect(await at('2027-04-06')).toEqual({ main: 700_000, owed: 7_000 });
    expect(debtStats(await load(r), '2027-04-06').perDebt[0].nextPayment).toMatchObject({ date: '2027-04-28', amount: 7_000 });
  });

  it('deleting it brings back a bill whose amount the user had changed', async () => {
    const { r } = await person(14, 28);
    await r.upsertTransaction(buy('2027-03-12', 300_000));
    await r.upsertDebtOverride({ id: 'mine', debtId: 'v', originalDate: '2027-03-28', newDate: null, newAmount: 250_000, skip: false });
    await saveDebtPayment(r, pay('2027-04-01', 250_000), 'add', '2027-04-06');
    await saveDebtPayment(r, (await r.listDebtPayments())[0], 'delete', '2027-04-06');
    expect(await r.listDebtOverrides()).toMatchObject([{ id: 'mine', newAmount: 250_000, skip: false }]);
  });
});

describe('a balance typed today, and a statement row of today', () => {
  const TODAY = '2027-03-20';
  it('deleting an imported card payment does not add money', async () => {
    const { r, at } = await person(14, 28, TODAY);
    await r.upsertTransaction(buy('2027-03-12', 300_000));
    await importRows(r, [row(TODAY, 'CREDIT CARD PAYMENT', 300_000)], MAIN_TARGET, TODAY);
    expect((await at(TODAY)).main).toBe(1_000_000);
    await saveDebtPayment(r, (await r.listDebtPayments())[0], 'delete', TODAY);
    expect((await at(TODAY)).main).toBe(1_000_000);
  });

  it('income recorded by hand today, then paired as a transfer by the other account: counted once', async () => {
    const { r, at } = await person(14, 28, TODAY);
    await r.upsertAccount({ id: 'adcb', name: 'ADCB', type: 'bank', startingBalance: 500_000, startingBalanceDate: '2027-01-01', archived: false, sort: 1, createdAt: '2027-01-01' });
    await saveOneTime(r, txn({ id: 'hand', kind: 'income', date: TODAY, amount: 50_000, description: 'From ADCB' }), null, TODAY);
    expect((await at(TODAY)).main).toBe(1_050_000);
    await importRows(r, [row(TODAY, 'TRANSFER OUT', 50_000)], { kind: 'account', id: 'adcb' }, TODAY);
    expect((await at(TODAY)).main).toBe(1_050_000);
  });
});

describe('two different purchases for the same amount, the first matched by hand', () => {
  it.each([
    ['COSTA COFFEE', 'STARBUCKS COFFEE'],
    ['TRANSFER TO MOHAMED HASSAN', 'TRANSFER TO MOHAMED SALEH'],
    ['TRANSFER TO AHMED KHAN', 'TRANSFER TO SARA LOPEZ'],
  ])('%s does not hide %s', async (first, second) => {
    const { r } = await person(14, 28);
    await r.upsertTransaction(txn({ id: 'hand', date: '2027-02-10', amount: 50_000, description: 'Something' }));
    await importRows(r, [row('2027-02-10', first, 50_000)], MAIN_TARGET, '2027-02-20', (rows, plan) => chooseMatch(rows, 0, recordsAround(plan, rows)[0]));
    const [after] = await importRows(r, [row('2027-02-10', second, 50_000)], MAIN_TARGET, '2027-02-20');
    expect(after).toMatchObject({ seen: undefined, selected: true });
  });

  it('the same lunch two days running: the monthly statement adds neither again', async () => {
    const { r, at } = await person(14, 28);
    await r.upsertTransaction(txn({ id: 'hand', date: '2027-02-10', amount: 2_500, description: 'Lunch' }));
    await importRows(r, [row('2027-02-10', 'Purchase at ZAATAR', 2_500)], MAIN_TARGET, '2027-02-20', (rows, plan) => chooseMatch(rows, 0, recordsAround(plan, rows)[0]));
    await importRows(r, [row('2027-02-11', 'Purchase at ZAATAR', 2_500)], MAIN_TARGET, '2027-02-20', (rows) => rows.map((x) => ({ ...x, seen: undefined, selected: true })));
    expect((await at('2027-02-20')).main).toBe(995_000);
    await importRows(r, [row('2027-02-11', 'POS ZAATAR W ZEIT DUBAI', 2_500), row('2027-02-10', 'POS ZAATAR W ZEIT DUBAI', 2_500)], MAIN_TARGET, '2027-02-28');
    expect((await at('2027-02-28')).main).toBe(995_000);
  });
});
