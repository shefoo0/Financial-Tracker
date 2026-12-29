// Audit 2026-12-29: each of these was a bug a user would see. Money that moved once must be counted once.
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { addToTodaysBalance, clearCheque, saveOneTime, setOccurrencePaid } from '@/features/payday/early';
import type { ParsedRow } from '@/import/parse';
import { addDays } from '@/lib/dates';
import type { Repository } from '@/data/repository';
import type { CreditCard, PlanInput, Transaction } from '@/types';

import { chooseMatch, linkRows, matchWrites, recordsAround, todaysMoves } from '../link';
import { plannedFlows } from '../planned';
import { buildReviewRows, flipAll, setSelected, toCardPayments, toTransactions, type ReviewRow } from '../review';
import { applyTarget, MAIN_TARGET, pairTransfers, type ImportTarget } from '../target';

const ADCB: ImportTarget = { kind: 'account', id: 'adcb' };
const TODAY = '2026-12-29';
let n = 0;
const id = () => `x${++n}`;
const load = async (r: Repository) => (await r.exportAll()) as unknown as PlanInput;
const bankRow = (date: string, description: string, amount: number): ParsedRow => ({ date, description, amount, kind: 'cost', confidence: 1, warnings: [], raw: '' }) as unknown as ParsedRow;
const cost = (o: Partial<Transaction>): Transaction => ({ id: id(), kind: 'cost', date: TODAY, description: 'Groceries', categoryId: null, amount: 12_000, note: '', source: 'manual', importId: null, planned: false, ...o });

/** AED 10,000 in the main account and AED 5,000 at ADCB (known since 1 December). */
async function person(mainDate: string) {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: mainDate, onboarded: true });
  await r.upsertAccount({ id: 'adcb', name: 'ADCB', type: 'bank', startingBalance: 500_000, startingBalanceDate: '2026-12-01', archived: false, sort: 1, createdAt: '2026-12-01' });
  const balances = async (day: string) => Object.fromEntries(accountBalances(await load(r), day).map((a) => [a.id, a.balance]));
  return { r, balances };
}

/** The same steps as the review screen's Import button. `change`: what the user changes on the screen first. */
async function importRows(r: Repository, parsed: ParsedRow[], target: ImportTarget, today: string, change: (rows: ReviewRow[], plan: PlanInput) => ReviewRow[] = (rows) => rows) {
  const plan = await load(r);
  const planned = plannedFlows(plan, addDays(parsed.map((x) => x.date).sort()[0], -5), today);
  const aimed = applyTarget(buildReviewRows(parsed, plan.transactions, [], plan.categories, planned), target, plan.debts, plan.debtPayments);
  const rows = change(linkRows(pairTransfers(aimed, target, plan.transactions, plan.accounts ?? []), recordsAround(plan, parsed), plan), plan);
  const importId = id();
  const idFor = (i: number) => `${importId}-${i}`;
  const writes = matchWrites(rows, plan, { importId, matchId: (i) => `match-${idFor(i)}`, recordId: idFor });
  await r.saveImportBatch({ transactions: toTransactions(rows, importId, idFor), debtPayments: toCardPayments(rows, idFor, plan.debtPayments), importRecord: { id: importId, sourceName: 's', fileKind: 'text', importedAt: '2026-12-29T08:00:00.000Z', rowCount: rows.length }, template: null, writes });
  for (const m of todaysMoves(plan, writes, today)) await addToTodaysBalance(r, m, today, m.net);
}

describe('a card paid in full, read from the bank statement', () => {
  const visa = (o: Partial<CreditCard>): CreditCard => ({ id: 'visa', type: 'card', name: 'Visa', note: '', archived: false, createdAt: '2027-01-01', limit: 2_000_000, balance: 0, balanceDate: '2027-01-01', statementDay: 14, dueDay: 28, minPct: 5, minFloor: 0, monthlyRatePct: 0, plan: 'full', fixedAmount: null, ...o });

  // Ikea 3,000 on 12 Mar is on the statement of 14 Mar, due 28 Mar. The bank took it 4 days later, on 1 Apr.
  it('paid 4 days late, on the 1st of the next month: the payment is not taken off twice', async () => {
    const { r, balances } = await person('2027-01-01');
    await r.upsertDebt(visa({}));
    await r.upsertTransactions([cost({ description: 'Ikea', date: '2027-03-12', amount: 300_000, cardId: 'visa' }), cost({ description: 'Noon', date: '2027-03-20', amount: 7_000, cardId: 'visa' })]);
    await importRows(r, [bankRow('2027-04-01', 'CREDIT CARD PAYMENT', 300_000)], MAIN_TARGET, '2027-04-06');
    expect({ main: (await balances('2027-04-06')).main, owed: cardsOwed(await load(r), '2027-04-06')[0].owed }).toEqual({ main: 700_000, owed: 7_000 });
  });

  // Statement day 10, due on the 5th. 1,000 was due 5 Feb (the app counts it as paid); 400, due 5 Mar, was paid on 27 Feb.
  it('paid early, in the month before it is due: the payment of the month before stays paid', async () => {
    const { r, balances } = await person('2027-01-01');
    await r.upsertDebt(visa({ statementDay: 10, dueDay: 5 }));
    await r.upsertTransactions([cost({ description: 'Ikea', date: '2027-01-08', amount: 100_000, cardId: 'visa' }), cost({ description: 'Noon', date: '2027-02-08', amount: 40_000, cardId: 'visa' })]);
    expect((await balances('2027-02-27')).main).toBe(900_000);
    await importRows(r, [bankRow('2027-02-27', 'CREDIT CARD PAYMENT', 40_000)], MAIN_TARGET, '2027-02-27');
    expect({ main: (await balances('2027-02-27')).main, owed: cardsOwed(await load(r), '2027-02-27')[0].owed }).toEqual({ main: 860_000, owed: 0 });
  });
});

describe('the main balance was typed today, then something was paid, then the ADCB statement shows ADCB paid it', () => {
  it('a purchase: only ADCB pays (this one works)', async () => {
    const { r, balances } = await person(TODAY);
    await saveOneTime(r, cost({ description: 'Carrefour' }), null, TODAY);
    await importRows(r, [bankRow(TODAY, 'CARREFOUR DUBAI', 12_000)], ADCB, TODAY);
    expect(await balances(TODAY)).toEqual({ main: 1_000_000, adcb: 488_000 });
  });

  it('a bill marked paid: only ADCB pays', async () => {
    const { r, balances } = await person(TODAY);
    const dewa = { id: 'dewa', kind: 'cost' as const, name: 'DEWA', categoryId: null, amount: 30_000, schedule: { type: 'monthly' as const, day: 29 }, startDate: '2026-11-29', endDate: null, count: null, note: '' };
    await r.upsertRecurring(dewa);
    await setOccurrencePaid(r, { item: dewa, originalDate: TODAY, existing: undefined, paid: true, today: TODAY, makeId: id, place: { accountId: 'main' } });
    expect((await balances(TODAY)).main).toBe(970_000);
    await importRows(r, [bankRow(TODAY, 'DEWA BILL', 30_000)], ADCB, TODAY);
    expect(await balances(TODAY)).toEqual({ main: 1_000_000, adcb: 470_000 });
  });

  it('a cheque marked cleared: only ADCB pays', async () => {
    const { r, balances } = await person(TODAY);
    const cheque = { id: 'c', payee: 'Landlord', amount: 200_000, date: TODAY, purpose: '', status: 'upcoming' as const, seriesId: null, note: '' };
    await r.upsertCheques([cheque]);
    await clearCheque(r, cheque, TODAY);
    expect((await balances(TODAY)).main).toBe(800_000);
    await importRows(r, [bankRow(TODAY, 'CHEQUE LANDLORD', 200_000)], ADCB, TODAY);
    expect(await balances(TODAY)).toEqual({ main: 1_000_000, adcb: 300_000 });
  });
});

// The bank's SMS was matched by hand with "Groceries"; the monthly statement writes the same purchase another way.
it('a purchase already matched from an SMS is not added again by the monthly statement', async () => {
  const { r, balances } = await person('2026-12-01');
  await r.upsertTransaction(cost({ date: '2026-12-20' }));
  await importRows(r, [bankRow('2026-12-20', 'Purchase at CARREFOUR', 12_000)], MAIN_TARGET, TODAY, (rows, plan) => chooseMatch(rows, 0, recordsAround(plan, rows)[0]));
  expect((await balances(TODAY)).main).toBe(988_000);
  await importRows(r, [bankRow('2026-12-20', 'POS CARREFOUR HYPERMARKET DUBAI', 12_000)], MAIN_TARGET, TODAY);
  expect((await balances(TODAY)).main).toBe(988_000);
});

// Balance typed today: an imported row of today is taken as already in it, so the import does not change the balance.
it('deleting an imported item dated today does not add money to a balance typed today', async () => {
  const { r, balances } = await person(TODAY);
  await importRows(r, [bankRow(TODAY, 'CARREFOUR DUBAI', 12_000)], MAIN_TARGET, TODAY);
  expect((await balances(TODAY)).main).toBe(1_000_000);
  await saveOneTime(r, null, (await load(r)).transactions[0], TODAY);
  expect((await balances(TODAY)).main).toBe(1_000_000);
});

it('a row the user unticked stays unticked after "Flip all signs" or a new target', async () => {
  const start = applyTarget(buildReviewRows([bankRow(TODAY, 'PRIVATE', 5_000), bankRow(TODAY, 'LULU', 6_000)], [], [], []), MAIN_TARGET, [], []);
  const unticked = setSelected(start, 0, false);
  expect(applyTarget(unticked, ADCB, [], []).map((x) => x.selected)).toEqual([false, true]);
  expect(applyTarget(flipAll(unticked, [], []), MAIN_TARGET, [], []).map((x) => x.selected)).toEqual([false, true]);
});
