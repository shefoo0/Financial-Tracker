// Release check 2026-12-29: paying only part of a card's bill, when the bill before it was not logged (it counts as paid).
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { txn } from '@/data/memory/repository-contract';
import type { Repository } from '@/data/repository';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { card } from '@/features/debts/testing/fixtures';
import { saveDebtPayment } from '@/features/payday/early';
import type { ParsedRow } from '@/import/parse';
import { addDays } from '@/lib/dates';
import type { PlanInput } from '@/types';

import { linkRows, matchWrites, recordsAround } from '../link';
import { plannedFlows } from '../planned';
import { buildReviewRows, toCardPayments, toTransactions } from '../review';
import { applyTarget, MAIN_TARGET, pairTransfers } from '../target';

const load = async (r: Repository) => (await r.exportAll()) as unknown as PlanInput;

/** AED 10,000 in the bank. Statement day 14, due the 28th, paid in full: AED 400 was due 28 January, AED 690 is due 28 February. */
async function person() {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: '2027-01-05', onboarded: true });
  await r.upsertDebt(card({ id: 'v', balance: 0, balanceDate: '2027-01-05', statementDay: 14, dueDay: 28, plan: 'full', monthlyRatePct: 0 }));
  await r.upsertTransactions([txn({ id: 'a', date: '2027-01-11', amount: 40_000, cardId: 'v' }), txn({ id: 'b', date: '2027-02-11', amount: 69_000, cardId: 'v' })]);
  const at = async (day: string) => ({ main: accountBalances(await load(r), day)[0].balance, owed: cardsOwed(await load(r), day)[0].owed });
  return { r, at };
}

it('AED 500 of the AED 690 paid on the due day, read from the bank: the bill of January stays paid', async () => {
  const { r, at } = await person();
  expect(await at('2027-02-27')).toEqual({ main: 960_000, owed: 69_000 });
  const plan = await load(r);
  const day = '2027-02-28';
  const parsed = [{ date: day, description: 'CREDIT CARD PAYMENT', amount: 50_000, kind: 'cost', confidence: 1, warnings: [], raw: '' }] as unknown as ParsedRow[];
  // Imported on 1 March.
  const aimed = applyTarget(buildReviewRows(parsed, plan.transactions, [], plan.categories, plannedFlows(plan, addDays(day, -5), '2027-03-01')), MAIN_TARGET, plan.debts, plan.debtPayments);
  const rows = linkRows(pairTransfers(aimed, MAIN_TARGET, plan.transactions, []), recordsAround(plan, parsed), plan);
  const writes = matchWrites(rows, plan, { importId: 'i', matchId: (i) => `m${i}`, recordId: (i) => `r${i}` });
  await r.saveImportBatch({ transactions: toTransactions(rows, 'i', (i) => `r${i}`), debtPayments: toCardPayments(rows, (i) => `r${i}`, []), importRecord: { id: 'i', sourceName: 's', fileKind: 'text', importedAt: '2027-03-01T08:00:00.000Z', rowCount: 1 }, template: null, writes });
  expect(await at('2027-03-01')).toEqual({ main: 910_000, owed: 19_000 });
});

it('the bill of February paid in two halves by hand, the first answered "Due 28 Feb"', async () => {
  const { r, at } = await person();
  const half = (id: string, date: string) => ({ id, debtId: 'v', date, amount: 34_500, kind: 'regular' as const, note: '' });
  await saveDebtPayment(r, half('p1', '2027-02-21'), 'add', '2027-02-21', undefined, '2027-02-28');
  await saveDebtPayment(r, half('p2', '2027-02-28'), 'add', '2027-02-28');
  expect(await at('2027-03-01')).toEqual({ main: 891_000, owed: 0 });
});
