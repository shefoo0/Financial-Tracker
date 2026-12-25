import { totalBalanceAt } from '@/engine';
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { buildTransfer } from '@/features/accounts/transfer';
import type { PlanInput } from '@/types';
import { saveOneTime } from '../early';

const today = '2026-12-20';
async function setUp() {
  const repo = createMemoryRepository();
  await repo.updateSettings({ startingBalance: 100_000, startingBalanceDate: '2026-12-01' });
  await repo.upsertAccount({ id: 'sav', name: 'Savings', type: 'bank', startingBalance: 50_000, startingBalanceDate: '2026-12-01', archived: false, sort: 1, createdAt: '2026-12-01' });
  const { items } = buildTransfer({ from: 'main', to: 'sav', amount: 20_000, date: '2026-12-10', note: '' }, { from: 'Main', to: 'Savings' }, { out: 'o', in: 'i', transfer: 't' });
  await repo.upsertTransactions(items!);
  const total = async () => totalBalanceAt((await repo.exportAll()) as unknown as PlanInput, today);
  return { repo, items: items!, total };
}

describe('changing one side of a move between accounts', () => {
  it('a new amount or date changes both sides, so the total stays the same', async () => {
    const { repo, items, total } = await setUp();
    await saveOneTime(repo, { ...items[0], amount: 35_000, date: '2026-12-12' }, items[0], today);
    expect(await total()).toBe(150_000);
    expect((await repo.listTransactions()).map((t) => [t.amount, t.date])).toEqual([[35_000, '2026-12-12'], [35_000, '2026-12-12']]);
  });
  it('deleting one side removes the other', async () => {
    const { repo, items, total } = await setUp();
    await saveOneTime(repo, null, items[1], today);
    expect(await repo.listTransactions()).toEqual([]);
    expect(await total()).toBe(150_000);
  });
  it('a side read from a statement stays, as an ordinary item', async () => {
    const { repo, items } = await setUp();
    await repo.upsertTransaction({ ...items[1], source: 'import' });
    await saveOneTime(repo, null, items[0], today);
    expect(await repo.listTransactions()).toMatchObject([{ id: 'i', transferId: null }]);
  });
});
