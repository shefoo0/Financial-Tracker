// Third audit 2026-12-29: a user whose monthly amount is always the same pays at the end of the month before it is due.
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { txn } from '@/data/memory/repository-contract';
import type { Repository } from '@/data/repository';
import { debtStats } from '@/engine';
import { accountBalances } from '@/engine/balances';
import { card, loan, plan } from '@/features/debts/testing/fixtures';
import { saveDebtPayment } from '@/features/payday/early';
import type { ParsedRow } from '@/import/parse';
import { addDays } from '@/lib/dates';
import type { CreditCard, PlanInput } from '@/types';

import { linkRows, matchWrites, recordsAround, withTodaysBalance } from '../link';
import { plannedFlows } from '../planned';
import { buildReviewRows, toCardPayments, toTransactions } from '../review';
import { applyTarget, MAIN_TARGET, pairTransfers } from '../target';

const load = async (r: Repository) => (await r.exportAll()) as unknown as PlanInput;

/** AED 10,000 in the bank on 20 January; statement day 10, due day 5. The bill of 5 February was not logged: it counts as paid that day. */
async function person(o: Partial<CreditCard>) {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: '2027-01-20', onboarded: true });
  await r.upsertDebt(card({ id: 'v', statementDay: 10, dueDay: 5, balanceDate: '2027-01-20', monthlyRatePct: 0, ...o }));
  const at = async (day: string) => ({ main: accountBalances(await load(r), day)[0].balance, next: debtStats(await load(r), day).perDebt[0].nextPayment?.date });
  return { r, at };
}
const byHand = (r: Repository, date: string, amount: number) => saveDebtPayment(r, { id: `p${date}`, debtId: 'v', date, amount, kind: 'regular', note: '' }, 'add', date);
async function byImport(r: Repository, date: string, amount: number) {
  const input = await load(r);
  const parsed = [{ date, description: 'CREDIT CARD PAYMENT', amount, kind: 'cost', confidence: 1, warnings: [], raw: '' }] as unknown as ParsedRow[];
  const aimed = applyTarget(buildReviewRows(parsed, input.transactions, [], input.categories, plannedFlows(input, addDays(date, -5), date)), MAIN_TARGET, input.debts, input.debtPayments);
  const rows = linkRows(pairTransfers(aimed, MAIN_TARGET, input.transactions, []), recordsAround(input, parsed), input);
  const idFor = (i: number) => `r${date}-${i}`;
  const writes = withTodaysBalance(input, matchWrites(rows, input, { importId: 'i', matchId: (i) => `m${idFor(i)}`, recordId: idFor }), date);
  await r.saveImportBatch({ transactions: toTransactions(rows, 'i', idFor), debtPayments: toCardPayments(rows, idFor, input.debtPayments), importRecord: { id: 'i', sourceName: 's', fileKind: 'text', importedAt: '2027-01-01T08:00:00.000Z', rowCount: 1 }, template: null, writes });
}

describe.each([['by hand', byHand], ['read from the bank statement', byImport]])('the payment of 5 March made on 27 February, %s', (_how, pay) => {
  it('a card with a fixed AED 500 a month', async () => {
    const { r, at } = await person({ plan: 'fixed', fixedAmount: 50_000, balance: 600_000 });
    expect(await at('2027-02-26')).toEqual({ main: 950_000, next: '2027-03-05' });
    await pay(r, '2027-02-27', 50_000);
    expect(await at('2027-02-27')).toEqual({ main: 900_000, next: '2027-04-05' });
  });

  it('a card paid in full with the same AED 200 on it every month', async () => {
    const { r, at } = await person({ plan: 'full', balance: 20_000 });
    await r.upsertTransactions([txn({ id: 'a', date: '2027-02-08', amount: 20_000, cardId: 'v' }), txn({ id: 'b', date: '2027-03-08', amount: 20_000, cardId: 'v' })]);
    expect((await at('2027-02-26')).main).toBe(980_000);
    await pay(r, '2027-02-27', 20_000);
    expect((await at('2027-02-27')).main).toBe(960_000);
  });
});

// Due the 28th, always paid on the 1st of that month (salary day), logged with "Log a payment". January's was not logged.
it.each(['loan', 'instalments'])('a %s payment of 28 March logged by hand on 1 March is not due again', async (type) => {
  const r = createMemoryRepository();
  await r.updateSettings({ startingBalance: 1_000_000, startingBalanceDate: '2027-01-20', onboarded: true });
  const what = type === 'loan' ? loan({ id: 'd', balance: 2_000_000, balanceDate: '2027-01-20', monthlyPayment: 50_000, paymentDay: 28, annualRatePct: null }) : plan({ id: 'd', total: 1_000_000, monthlyAmount: 50_000, payments: 20, firstPaymentDate: '2027-01-28' });
  await r.upsertDebt(what);
  for (const date of ['2027-02-01', '2027-03-01']) await saveDebtPayment(r, { id: date, debtId: 'd', date, amount: 50_000, kind: 'regular', note: '' }, 'add', date);
  const p = await load(r);
  // 28 January, 1 February and 1 March.
  expect({ main: accountBalances(p, '2027-03-01')[0].balance, next: debtStats(p, '2027-03-01').perDebt[0].nextPayment?.date }).toEqual({ main: 850_000, next: '2027-04-28' });
});

// Two bank charges of AED 1.05 on one day; two taxis for the same fare. The first was imported before.
it.each([['TRANSFER FEE', 'ATM FEE'], ['ABU DHABI TAXI', 'SHARJAH TAXI']])('%s already saved does not mark %s as a duplicate', (saved, row) => {
  const rows = [{ date: '2027-02-10', description: row, amount: 1_500, kind: 'cost', confidence: 1, warnings: [], raw: '' }] as unknown as ParsedRow[];
  expect(buildReviewRows(rows, [txn({ id: 'x', date: '2027-02-10', amount: 1_500, description: saved })], [], [])[0].selected).toBe(true);
});

// The other way round: the same amount every month, never logged before, paid 8 days late, after the next statement closed.
it('a fixed AED 500 paid eight days late is for the bill that was due, not the next', async () => {
  const { r, at } = await person({ plan: 'fixed', fixedAmount: 50_000, balance: 600_000 });
  await byHand(r, '2027-02-13', 50_000);
  expect(await at('2027-02-13')).toEqual({ main: 950_000, next: '2027-03-05' });
});

// The minimum (5%) falls a little each month: AED 300.00 was due on 25 February (not logged), then AED 285.00 on 25 March.
it('a minimum payment read from the bank on 5 March goes to the bill it matches to the fil, not to the one before', async () => {
  const { r, at } = await person({ plan: 'minimum', balance: 600_000, statementDay: 1, dueDay: 25, minPct: 5, minFloor: 0, balanceDate: '2027-01-26' });
  expect(await at('2027-03-04')).toEqual({ main: 970_000, next: '2027-03-25' });
  await byImport(r, '2027-03-05', 28_500);
  expect(await at('2027-03-05')).toEqual({ main: 941_500, next: '2027-04-25' });
});
