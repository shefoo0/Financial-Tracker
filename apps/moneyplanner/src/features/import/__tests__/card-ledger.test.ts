// A person's card over 15 months against a ledger kept apart from the engine: every bill is paid once, on, before or
// after its day, by hand or with "Paid", with purchases recorded before or after the payment.
import { createMemoryRepository } from '@/data/memory/memory-repository';
import { txn } from '@/data/memory/repository-contract';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { dayIn, statementDateFor } from '@/engine/debts/schedule';
import { card } from '@/features/debts/testing/fixtures';
import { saveDebtPayment } from '@/features/payday/early';
import { addDays, addMonthKey } from '@/lib/dates';
import type { PlanInput } from '@/types';

const START = '2027-01-01';
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe.each([[14, 28], [10, 5], [25, 15], [1, 25], [28, 22], [31, 20], [5, 30], [2, 31]])('statement day %i, due day %i', (statementDay, dueDay) => {
  it.each([1, 2, 3, 4, 5, 6])('person %i: the bank and the card are right after every bill', async (seed) => {
    const rnd = random(seed * 1000 + statementDay);
    const visa = card({ id: 'v', balance: 0, balanceDate: START, statementDay, dueDay });
    const purchases: { date: string; amount: number }[] = [];
    for (let d = 3; d < 430; d += 2 + Math.floor(rnd() * 12)) purchases.push({ date: addDays(START, d), amount: 1_000 + Math.floor(rnd() * 90_000) });
    const r = createMemoryRepository();
    await r.updateSettings({ startingBalance: 9_000_000, startingBalanceDate: START, onboarded: true });
    await r.upsertDebt(visa);
    const record = () => r.upsertTransactions(purchases.map((p, i) => txn({ id: `t${i}`, date: p.date, amount: p.amount, cardId: 'v' })));
    const first = seed % 2 === 0;
    if (first) await record();
    const paid: { date: string; amount: number }[] = [];
    let billed = '2026-12-31';
    for (let m = 0; m <= 12; m++) {
      const due = dayIn(addMonthKey('2027-01', m), dueDay);
      const closes = statementDateFor(visa, due);
      const amount = purchases.filter((p) => p.date > billed && p.date <= closes).reduce((s, p) => s + p.amount, 0);
      billed = closes;
      if (!amount) continue;
      // From the day after the statement to 9 days late.
      const span = Math.round((Date.parse(due) - Date.parse(closes)) / 864e5) - 1;
      const date = addDays(due, rnd() < 0.5 ? Math.ceil(rnd() * 9) : -Math.floor(rnd() * Math.min(span, 9)));
      paid.push({ date, amount });
      await saveDebtPayment(r, { id: `p${m}`, debtId: 'v', date, amount, kind: 'regular', note: '' }, 'add', '2028-06-01');
    }
    if (!first) await record();
    const plan = (await r.exportAll()) as unknown as PlanInput;
    for (const p of paid) {
      const main = 9_000_000 - paid.filter((x) => x.date <= p.date).reduce((s, x) => s + x.amount, 0);
      const owed = purchases.filter((x) => x.date <= p.date).reduce((s, x) => s + x.amount, 0) - (9_000_000 - main);
      expect({ day: p.date, main: accountBalances(plan, p.date)[0].balance, owed: cardsOwed(plan, p.date)[0].owed }).toEqual({ day: p.date, main, owed });
    }
  });
});
