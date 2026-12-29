// A year of someone's money, lived day by day through the app's own code, against a separate ledger (2026-12-25).
// The person buys, refunds, pays early or late, gets a short or late salary, clears cheques, undoes things. Every
// evening the app's balance must be what the ledger says; the forecast must come true when nothing unexpected happens;
// and a backup must always restore. Seeds are fixed, so a failure can be repeated.
import { buildAlerts, forecast, paydayView, periodBudget, remainingOf, totalBalanceAt } from '@/engine';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { cardCharges, cardOwedAt, cardOwedUpTo } from '@/engine/debts/schedule';
import { balanceHistory } from '@/engine/history';
import { buildReport, periodForKey } from '@/engine/reports';
import { parseBackup, serializeBackup } from '@/data/backup';
import { createMemoryRepository } from '@/data/memory/memory-repository';
import type { Repository } from '@/data/repository';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { addDays, addMonths, compareDates } from '@/lib/dates';
import type { Account, Cheque, CreditCard, InstalmentPlan, Loan, PlanInput, Transaction } from '@/types';
import { changeAmountFromNow } from '@/features/items/change';
import { clearCheque, saveDebtPayment, saveOneTime } from '../early';
import { markPaid } from '../markPaid';
import { incomeArrived, incomeNotYet, waitForAnswers } from '../waiting';

/** The app estimates a card's interest and corrects it when more is paid: the ledger leaves it out, so it is put back. */
const interestSoFar = (p: PlanInput, day: string) => cardCharges(p.debts.find((d) => d.id === 'card') as CreditCard, p, day).reduce((n, c) => n + (c.kind === 'interest' ? c.amount : 0), 0);
const total = (p: PlanInput, day: string) => totalBalanceAt(p, day) + interestSoFar(p, day);

const DAYS = 400;
const START = '2026-01-07';

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

interface Ledger {
  /** Everything the person owns in the bank minus what the card is owed. */
  net: number;
}

async function live(seed: number) {
  const r = rng(seed);
  const chance = (p: number) => r() < p;
  const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  let n = 0;
  const id = () => `${seed}-${++n}`;
  const repo: Repository = createMemoryRepository();
  const load = async (): Promise<PlanInput> => (await repo.exportAll()) as unknown as PlanInput;

  // Set-up on the first day.
  const start = 2_000_000;
  await repo.updateSettings({ startingBalance: start, startingBalanceDate: START, onboarded: true, buffer: 100_000, payday: null });
  const salaryDay = between(1, 28);
  const subDay = between(1, 28);
  const rentDay = between(1, 31);
  await repo.upsertRecurring({ id: 'salary', kind: 'income', name: 'Salary', categoryId: null, amount: 1_500_000, schedule: { type: 'monthly', day: salaryDay }, startDate: START, endDate: null, count: null, note: '' });
  await repo.upsertRecurring({ id: 'net', kind: 'cost', name: 'Internet', categoryId: null, amount: 38_900, schedule: { type: 'monthly', day: rentDay }, startDate: START, endDate: null, count: null, note: '' });
  await repo.upsertRecurring({ id: 'sub', kind: 'cost', name: 'Streaming', categoryId: null, amount: 5_500, schedule: { type: 'monthly', day: subDay }, startDate: START, endDate: null, count: null, note: '', cardId: 'card' });
  const card: CreditCard = { id: 'card', type: 'card', name: 'Visa', note: '', archived: false, createdAt: START, limit: 3_000_000, balance: chance(0.5) ? 0 : 120_000, balanceDate: START, statementDay: between(1, 28), dueDay: between(1, 28), minPct: 5, minFloor: 10_000, monthlyRatePct: 0, plan: 'full', fixedAmount: null };
  const style = r();
  if (style > 0.75) Object.assign(card, { plan: 'minimum', monthlyRatePct: 3.25 });
  else if (style > 0.6) Object.assign(card, { plan: 'fixed', fixedAmount: 100_000, monthlyRatePct: 2.99 });
  const loan: Loan = { id: 'loan', type: 'loan', name: 'Car', note: '', archived: false, createdAt: START, balance: 3_000_000, balanceDate: START, monthlyPayment: 150_000, paymentDay: between(1, 31), annualRatePct: null, endDate: null };
  // A plan that began before the app was installed.
  const plan: InstalmentPlan = { id: 'plan', type: 'plan', name: 'Sofa', note: '', archived: false, createdAt: START, total: 480_000, monthlyAmount: 40_000, firstPaymentDate: addMonths(START, -between(0, 4)), payments: 12, cardId: chance(0.35) ? 'card' : null };
  const savings: Account = { id: 'savings', name: 'Savings', type: 'bank', startingBalance: 500_000, startingBalanceDate: START, archived: false, sort: 1, createdAt: START };
  await repo.upsertAccount(savings);
  for (const d of [card, loan, plan]) await repo.upsertDebt(d);
  await repo.upsertCheques([0, 3, 6, 9].map((m): Cheque => ({ id: `chq${m}`, payee: 'Landlord', amount: 900_000, date: addMonths('2026-02-01', m), purpose: 'Rent', status: 'upcoming', seriesId: 's', note: '' })));

  /** The account (or card) the user says something was paid from: nothing said, the main one, savings or the card. */
  const anywhere = (cards: boolean) => (chance(0.3) ? undefined : chance(0.4) ? { accountId: 'main' } : cards && chance(0.5) ? { cardId: 'card' } : { accountId: 'savings' });
  const ledger: Ledger = { net: start + savings.startingBalance - card.balance };
  const lateSalary = new Map<string, string>();
  const problems: string[] = [];
  let expectTomorrow: { date: string; balance: number } | null = null;
  const settled = new Set<string>();

  for (let i = 0; i <= DAYS && problems.length === 0; i++) {
    const day = addDays(START, i);
    const did: string[] = [];
    const see = async () => waitForAnswers(await load(), day);
    let plan0 = await see();

    // What happens by itself today: regular costs, loan and instalments on their dates (the app takes them as paid).
    if (i > 0) {
      const morning = total(plan0, day);
      const yesterday = total(plan0, addDays(day, -1));
      ledger.net += morning - yesterday;
      const auto = yesterday - morning;
      const due = listDue(plan0, day, settled);
      if (auto !== due.total) problems.push(`${day}: by itself ${auto}, expected ${due.total} (${due.names.join(', ')})`);
      if (expectTomorrow && expectTomorrow.date === day && expectTomorrow.balance !== totalBalanceAt(plan0, day)) problems.push(`${day}: forecast yesterday ${expectTomorrow.balance}, now ${totalBalanceAt(plan0, day)}`);
    }

    // Did the salary arrive?
    for (const w of plan0.waiting ?? []) {
      const late = lateSalary.get(w.originalDate) ?? (chance(0.3) ? addDays(w.originalDate, between(1, 6)) : w.originalDate);
      lateSalary.set(w.originalDate, late);
      if (compareDates(late, day) <= 0) {
        const undo = await incomeArrived(repo, plan0, w, day, id, false, anywhere(false));
        if (chance(0.2)) {
          await undo();
          const again = await see();
          if (total(again, day) !== ledger.net) problems.push(`${day}: undo of salary`);
          await incomeArrived(repo, again, again.waiting!.find((x) => x.originalDate === w.originalDate)!, day, id, false, anywhere(false));
        }
        ledger.net += w.amount;
        did.push('salary arrived');
      } else await incomeNotYet(repo, w, day, id);
    }

    // Spending, refunds, on the bank or the card, today or remembered from yesterday.
    for (let k = between(0, 2); k > 0; k--) {
      const amount = between(500, 60_000);
      const refund = chance(0.12);
      const date = i > 1 && chance(0.2) ? addDays(day, -1) : day;
      const item: Transaction = { id: id(), kind: refund ? 'income' : 'cost', date, description: 'Shop', categoryId: 'groceries', amount, note: '', source: 'manual', importId: null, planned: false, ...(chance(0.5) ? { cardId: 'card' } : {}) };
      await saveOneTime(repo, item, null, day);
      ledger.net += refund ? amount : -amount;
      did.push(`${refund ? 'refund' : 'cost'} ${amount}${item.cardId ? ' card' : ''} ${date}`);
      if (chance(0.1)) {
        await saveOneTime(repo, null, item, day);
        ledger.net -= refund ? amount : -amount;
        did.push('deleted it');
      }
    }

    // Tick something in Coming up: early, or today.
    if (chance(0.25)) {
      plan0 = await see();
      const rows = listUpcoming(plan0, day, 20).filter((u) => u.refId !== 'card' || u.date === day);
      const row = rows[Math.floor(r() * rows.length)];
      if (row) {
        const debt = row.markPaid.kind === 'debt' || row.markPaid.kind === 'cheque' || row.kind === 'income';
        const undo = await markPaid(repo, plan0, row.markPaid, day, id, false, anywhere(!debt));
        if (undo && chance(0.2)) {
          await undo();
          did.push(`ticked and undid ${row.key}`);
        } else if (undo) {
          // Dated today (already taken off this morning) or ahead of its date (taken off now).
          const passed = compareDates(row.date, day) <= 0 && row.markPaid.kind !== 'cheque' && i > 0;
          if (!passed && row.refId !== 'card' && !(row.refId === 'plan' && plan.cardId)) ledger.net += row.kind === 'income' ? row.amount : -row.amount;
          settled.add(row.key);
          did.push(`ticked ${row.key} ${row.amount}`);
        }
      }
    }
    // Cheques clear some days after their date.
    for (const c of (await load()).cheques) {
      if (c.status !== 'upcoming' || compareDates(c.date, day) > 0 || !chance(0.4)) continue;
      const undo = await clearCheque(repo, c, day, false, anywhere(false));
      if (chance(0.3)) {
        await undo();
        continue;
      }
      ledger.net -= c.amount;
      did.push(`cheque ${c.id}`);
    }
    // Moves money to savings and back: the total stays the same.
    if (chance(0.06)) {
      const amount = between(1000, 200_000);
      const transferId = id();
      const side = (kind: 'income' | 'cost', accountId: string | null): Transaction => ({ id: id(), kind, date: day, description: 'Transfer', categoryId: null, amount, note: '', source: 'manual', importId: null, planned: false, accountId, transferId });
      await repo.upsertTransactions(chance(0.5) ? [side('cost', null), side('income', 'savings')] : [side('cost', 'savings'), side('income', null)]);
      did.push(`moved ${amount}`);
    }
    // A raise, or a dearer bill: the past stays as it was.
    if (chance(0.01)) {
      const all = await load();
      const which = chance(0.5) ? 'salary' : 'net';
      const item = all.recurring.find((x) => x.id === which)!;
      await changeAmountFromNow(repo, item, { ...item, amount: item.amount + between(100, 90_000) }, all.overrides.filter((o) => o.recurringId === item.id), day, id);
      did.push(`changed ${item.id}`);
    }
    // Pays the card by hand, in full or a part of it, or a bit too much.
    if (chance(0.08)) {
      const owed = cardsOwed(await see(), day)[0].owed;
      const amount = Math.max(1000, chance(0.5) ? owed : chance(0.5) ? Math.floor(owed / 2) : owed + 5000);
      await saveDebtPayment(repo, { id: id(), debtId: 'card', date: day, amount, kind: chance(0.6) ? 'regular' : chance(0.5) ? 'extra' : 'partial', note: '', ...(chance(0.4) ? { accountId: 'savings' } : {}) }, 'add', day);
      did.push(`paid card ${amount}`);
    }

    // Evening: the books must agree.
    const now = await see();
    const books = total(now, day);
    if (books !== ledger.net) problems.push(`${day}: app ${books}, ledger ${ledger.net}, off by ${books - ledger.net} after: ${did.join('; ')}`);
    const shown = totalBalanceAt(now, day);
    const fc = forecast(now, { today: day, days: 60, months: 0 });
    if (fc.balanceAsOf !== shown) problems.push(`${day}: forecast starts at ${fc.balanceAsOf}, balance ${shown}`);
    const waitingTomorrow: boolean = (now.waiting?.length ?? 0) > 0 || now.cheques.some((c) => c.status === 'upcoming' && compareDates(c.date, addDays(day, 1)) <= 0);
    const next: boolean = !!now.recurring.find((x) => x.id === 'salary') && listUpcoming(now, addDays(day, 1), 0).some((u) => u.kind === 'income');
    expectTomorrow = waitingTomorrow || next ? null : { date: addDays(day, 1), balance: fc.days[0].balance };
    const parts = accountBalances(now, day).reduce((s, a) => s + a.balance, 0) - cardsOwed(now, day).reduce((s, c) => s + c.owed, 0);
    if (parts !== shown) problems.push(`${day}: accounts add up to ${parts}, not ${shown}`);
    // The next 60 days, if everything comes on its day: the forecast has to come true.
    if (i % 41 === 5 && !now.waiting?.length && !now.cheques.some((c) => c.status === 'upcoming' && compareDates(c.date, day) <= 0)) {
      const copy = createMemoryRepository();
      await copy.importAll(parseBackup(serializeBackup(await repo.exportAll())));
      for (const f of fc.days.slice(0, 60)) {
        const at = async () => waitForAnswers((await copy.exportAll()) as unknown as PlanInput, f.date);
        let then = await at();
        for (const w of then.waiting ?? []) await incomeArrived(copy, then, w, f.date, id);
        for (const c of then.cheques) if (c.status === 'upcoming' && compareDates(c.date, f.date) <= 0) await clearCheque(copy, c, f.date);
        then = await at();
        if (totalBalanceAt(then, f.date) !== f.balance) {
          problems.push(`${day}: said ${f.balance} for ${f.date}, it was ${totalBalanceAt(then, f.date)}`);
          break;
        }
      }
    }
    if (i % 57 === 20) {
      const theCard = now.debts.find((d) => d.id === 'card') as CreditCard;
      const quick = cardOwedUpTo(theCard, now, day);
      for (let k = 0; k <= i; k++) {
        const d = addDays(day, -k);
        if (quick(d) !== cardOwedAt(theCard, now, d)) problems.push(`${day}: card owed on ${d}: ${quick(d)} in the chart, ${cardOwedAt(theCard, now, d)} alone`);
      }
    }
    if (i % 13 === 0) {
      const text = serializeBackup(await repo.exportAll());
      const copy = createMemoryRepository();
      await copy.importAll(parseBackup(text));
      const back = waitForAnswers((await copy.exportAll()) as unknown as PlanInput, day);
      if (totalBalanceAt(back, day) !== shown) problems.push(`${day}: the backup restores ${totalBalanceAt(back, day)}, not ${shown}`);
      const numbers = JSON.stringify([paydayView(now, day), periodBudget(now, day), buildAlerts(now, day), buildReport(now, periodForKey(day.slice(0, 4), day)!, day), balanceHistory(now, day, 30), now.debts.map((d) => remainingOf(d, now, day))], (_, v) => {
        if (typeof v === 'number' && !Number.isFinite(v)) problems.push(`${day}: a figure is ${v}`);
        return v;
      });
      if (!numbers) problems.push('empty');
      for (const a of buildAlerts(now, day)) if (a.kind === 'card-near-limit') problems.push(`${day}: ${a.title}, owed ${cardsOwed(now, day)[0].owed}`);
    }
  }
  return problems;
}

/** What should leave by itself on `day`, by the plan's own dates: worked out here, not by the engine's totals. */
function listDue(p: PlanInput, day: string, _settled: Set<string>): { total: number; names: string[] } {
  const names: string[] = [];
  let total = 0;
  for (const u of listUpcoming(p, day, 0)) {
    if (u.date !== day || u.refId === 'card' || u.markPaid.kind === 'cheque') continue;
    total += u.kind === 'cost' ? u.amount : -u.amount;
    names.push(u.key);
  }
  for (const c of cardCharges(p.debts.find((d) => d.id === 'card') as CreditCard, p, day)) {
    if (c.date !== day || c.kind === 'interest' || c.refId === 'sub') continue;
    total += c.amount;
    names.push(c.label);
  }
  return { total, names };
}

// LIVES=100 FROM=50 npx jest … tries other people.
const lives = Number(process.env.LIVES ?? 6);
const from = Number(process.env.FROM ?? 1);
it.each(Array.from({ length: lives }, (_, i) => from + i))('person %i: 400 days of ordinary money', async (seed) => {
  expect(await live(seed)).toEqual([]);
}, 60_000);
