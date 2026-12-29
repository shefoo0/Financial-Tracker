// Re-audit 2026-12-29: removing the matches of a card payment, and deleting what a match of today marked paid.
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { txn } from '@/data/memory/repository-contract';
import { withTodaysBalance } from '@/features/import/link';
import { card } from '@/features/debts/testing/fixtures';
import { setOccurrencePaid } from '@/features/payday/early';
import type { WriteSet } from '@/data/repository';
import type { PlanInput } from '@/types';

import { linkRow, unlink, type BankRow } from '../records';

const DAY = '2027-04-06';
let n = 0;
const makeId = () => `n${++n}`;

async function person() {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: '2027-01-01', onboarded: true });
  await r.upsertDebt(card({ id: 'v', balance: 0, balanceDate: '2027-01-01', statementDay: 14, dueDay: 28 }));
  await r.upsertTransaction(txn({ id: 'a', date: '2027-03-12', amount: 300_000, cardId: 'v' }));
  const load = async () => (await r.exportAll()) as unknown as PlanInput;
  const save = async (w: WriteSet | null, day = DAY) => r.applyWrites(withTodaysBalance(await load(), w!, day));
  return { r, load, save };
}
const bank: BankRow = { date: '2027-04-01', description: 'CREDIT CARD PAYMENT', amount: 300_000, kind: 'cost' };
const visa: BankRow = { date: '2027-04-01', description: 'PAYMENT RECEIVED THANK YOU', amount: 300_000, kind: 'income', cardId: 'v' };

it('a payment two statements share goes with the last match, whichever is removed first', async () => {
  const { r, load, save } = await person();
  await save(linkRow(await load(), bank, { kind: 'due', id: 'v', date: '2027-03-28' }, { matchId: 'm1', importId: 'i', makeId }));
  const [p] = await r.listDebtPayments();
  await save(linkRow(await load(), visa, { kind: 'payment', id: p.id }, { matchId: 'm2', importId: 'i2', makeId }));
  await save(unlink(await load(), (await load()).matches!.find((m) => m.id === 'm1')!));
  expect(await r.listDebtPayments()).toHaveLength(1);
  await save(unlink(await load(), (await load()).matches!.find((m) => m.id === 'm2')!));
  expect(await r.listDebtPayments()).toEqual([]);
  expect(await r.listDebtOverrides()).toEqual([]);
});

// The balance typed today was read from the bank, after the bill had gone out. Matching it moved nothing; neither may taking it back.
it('a bill matched with a row of today, then marked unpaid: a balance typed today stays as typed', async () => {
  const { r, load, save } = await person();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: DAY });
  const dewa = { id: 'dewa', kind: 'cost' as const, name: 'DEWA', categoryId: null, amount: 30_000, schedule: { type: 'monthly' as const, day: 6 }, startDate: '2027-03-06', endDate: null, count: null, note: '' };
  await r.upsertRecurring(dewa);
  await save(linkRow(await load(), { date: DAY, description: 'DEWA', amount: 30_000, kind: 'cost' }, { kind: 'occurrence', id: 'dewa', date: DAY }, { matchId: 'm1', importId: 'i', makeId }));
  expect((await r.getSettings()).startingBalance).toBe(1_000_000);
  await setOccurrencePaid(r, { item: dewa, originalDate: DAY, existing: (await r.listOverrides())[0], paid: false, today: DAY, makeId });
  expect((await r.getSettings()).startingBalance).toBe(1_000_000);
});
