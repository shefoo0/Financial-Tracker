import {
  budgetAlerts,
  goalAskInPeriod,
  goalSetAside,
  budgetAmount,
  budgetPeriodFor,
  carriedInto,
  categoryHistory,
  emergencyTarget,
  goalProgress,
  goalsThisPeriod,
  groupOf,
  paceStatus,
  periodBudget,
  periodMonth,
  periodProgress,
  periodStartDay,
  roundUpTo50,
  shiftPeriod,
  suggestBudget,
} from '@/engine/budget';
import { input, settings, card, loan, plan } from '@/engine/test-fixtures';
import type { Budget, Category, Goal, GoalMove, PlanInput, RecurringItem, Transaction } from '@/types';

const cat = (id: string, o: Partial<Category> = {}): Category => ({ id, name: id, kind: 'cost', sort: 0, archived: false, monthlyLimit: null, ...o });
const tx = (o: Partial<Transaction> = {}): Transaction => ({
  id: `t${Math.random()}`, kind: 'cost', date: '2026-11-28', description: 'x', categoryId: 'groceries', amount: 10000, note: '', source: 'manual',
  importId: null, planned: false, ...o,
});
const rec = (o: Partial<RecurringItem> = {}): RecurringItem => ({
  id: 'r1', kind: 'cost', name: 'Rent', categoryId: 'housing', amount: 750000, schedule: { type: 'monthly', day: 1 }, startDate: '2026-01-01',
  endDate: null, count: null, note: '', ...o,
});
const salary = (day: number | 'last' = 25, amount = 1800000): RecurringItem =>
  rec({ id: 'sal', kind: 'income', name: 'Salary', categoryId: 'salary', amount, schedule: { type: 'monthly', day } });

const CATS = [cat('salary', { kind: 'income' }), cat('housing', { sort: 1 }), cat('groceries', { sort: 2, monthlyLimit: 120000 }), cat('dining', { sort: 3 }), cat('shopping', { sort: 4 })];
const paydayInput = (o: Partial<PlanInput> = {}) => input({ settings: settings({ payday: 25 }), categories: CATS, ...o });

describe('budget periods', () => {
  it('runs from payday to the day before the next payday', () => {
    const i = paydayInput();
    expect(budgetPeriodFor('2026-12-20', i)).toEqual({ start: '2026-11-25', end: '2026-12-24', days: 30 });
    expect(budgetPeriodFor('2026-11-25', i)).toEqual({ start: '2026-11-25', end: '2026-12-24', days: 30 });
    expect(budgetPeriodFor('2026-11-24', i).start).toBe('2026-10-25');
  });

  it('clamps a payday on the 31st (or 30th) to short months', () => {
    const i = input({ settings: settings({ payday: 31 }) });
    expect(budgetPeriodFor('2026-02-28', i)).toEqual({ start: '2026-02-28', end: '2026-03-30', days: 31 });
    expect(budgetPeriodFor('2026-02-27', i)).toEqual({ start: '2026-01-31', end: '2026-02-27', days: 28 });
    expect(budgetPeriodFor('2026-04-30', i).start).toBe('2026-04-30');
    // A leap year February ends on the 29th.
    expect(budgetPeriodFor('2028-02-29', i).start).toBe('2028-02-29');
    const i30 = input({ settings: settings({ payday: 30 }) });
    expect(budgetPeriodFor('2026-03-01', i30)).toEqual({ start: '2026-02-28', end: '2026-03-29', days: 30 });
  });

  it('uses calendar months when asked, or when there is no payday and no monthly salary', () => {
    expect(budgetPeriodFor('2026-12-20', input({ settings: settings({ payday: 25, budgetPeriod: 'month' }) }))).toEqual({ start: '2026-12-01', end: '2026-12-31', days: 31 });
    expect(budgetPeriodFor('2026-02-10', input())).toEqual({ start: '2026-02-01', end: '2026-02-28', days: 28 });
  });

  it('takes the day of the biggest monthly salary when the payday setting is empty', () => {
    expect(periodStartDay(input({ recurring: [salary(27), rec({ id: 'side', kind: 'income', amount: 100, schedule: { type: 'monthly', day: 3 } })] }))).toBe(27);
    expect(periodStartDay(input({ recurring: [salary('last')] }))).toBe(31);
    // A weekly income doesn't set a monthly period.
    expect(periodStartDay(input({ recurring: [rec({ kind: 'income', schedule: { type: 'weekly', everyWeeks: 1 } })] }))).toBeNull();
  });

  it('moves forward and back by whole periods across the year end', () => {
    const i = paydayInput();
    const p = budgetPeriodFor('2026-12-20', i);
    expect(shiftPeriod(p, 1, i)).toEqual({ start: '2026-12-25', end: '2027-01-24', days: 31 });
    expect(shiftPeriod(p, -11, i).start).toBe('2025-12-25');
    expect(shiftPeriod(budgetPeriodFor('2026-03-01', input()), -3, input()).start).toBe('2025-12-01');
  });

  it('labels a period by the month it mostly falls in', () => {
    expect(periodMonth({ start: '2026-11-25', end: '2026-12-24', days: 30 })).toBe('2026-12');
    expect(periodMonth({ start: '2026-12-01', end: '2026-12-31', days: 31 })).toBe('2026-12');
  });

  it('measures how far into the period today is', () => {
    const p = { start: '2026-11-25', end: '2026-12-24', days: 30 };
    expect(periodProgress(p, '2026-11-24')).toBe(0);
    expect(periodProgress(p, '2026-11-25')).toBeCloseTo(1 / 30);
    expect(periodProgress(p, '2026-12-15')).toBeCloseTo(21 / 30);
    expect(periodProgress(p, '2026-12-25')).toBe(1);
  });
});

describe('groups and budget amounts', () => {
  it('places the starting categories in their default groups, and others in Everyday', () => {
    expect(groupOf(cat('housing'))).toBe('bills');
    expect(groupOf(cat('loans-cards'))).toBe('debt');
    expect(groupOf(cat('savings'))).toBe('savings');
    expect(groupOf(cat('pets'))).toBe('everyday');
    expect(groupOf(cat('pets', { groupId: 'bills' }))).toBe('bills');
    // A group that was deleted falls back.
    expect(groupOf(cat('housing', { groupId: 'gone' }))).toBe('bills');
    expect(groupOf(cat('pets', { groupId: 'mine' }), [{ id: 'mine', name: 'Mine', sort: 0 }])).toBe('mine');
  });

  it('repeats the latest budget row until changed, else the old monthly limit; 0 means none', () => {
    const g = cat('groceries', { monthlyLimit: 120000 });
    const rows: Budget[] = [
      { categoryId: 'groceries', periodStart: '2026-10-25', amount: 150000 },
      { categoryId: 'groceries', periodStart: '2027-01-25', amount: 0 },
      { categoryId: 'dining', periodStart: '2026-01-01', amount: 9 },
    ];
    expect(budgetAmount(g, '2026-09-25', rows)).toBe(120000);
    expect(budgetAmount(g, '2026-10-25', rows)).toBe(150000);
    expect(budgetAmount(g, '2026-12-25', rows)).toBe(150000);
    expect(budgetAmount(g, '2027-01-25', rows)).toBeNull();
    expect(budgetAmount(cat('shopping'), '2026-12-25', rows)).toBeNull();
  });
});

describe('periodBudget', () => {
  const today = '2026-12-15'; // day 21 of 30 in the 25 Nov - 24 Dec period

  it('counts spending, upcoming known costs and refunds per category', () => {
    const b = periodBudget(
      paydayInput({
        transactions: [
          tx({ date: '2026-11-26', amount: 30000 }),
          tx({ date: '2026-12-10', amount: 50000 }),
          // A refund (income in a cost category) lowers the spending.
          tx({ kind: 'income', date: '2026-12-11', amount: 5000 }),
          // Planned, or later in the period: upcoming.
          tx({ date: '2026-12-20', amount: 20000 }),
          tx({ date: '2026-12-01', amount: 7000, planned: true }),
          // Outside the period.
          tx({ date: '2026-11-24', amount: 99999 }),
          tx({ date: '2026-12-25', amount: 99999 }),
        ],
      }),
      today,
    );
    expect(b.period.start).toBe('2026-11-25');
    expect(b.categories).toHaveLength(1);
    expect(b.categories[0]).toMatchObject({ categoryId: 'groceries', groupId: 'everyday', budget: 120000, carried: 0, available: 120000, spent: 75000, upcoming: 27000, left: 18000, pct: 85 });
    expect(b.daysLeft).toBe(10);
    expect(b.perDay).toBe(1800);
  });

  it('never counts money moved between accounts, and counts card purchases on the day bought', () => {
    const b = periodBudget(
      paydayInput({
        debts: [card({ id: 'C1', dueDay: 5, plan: 'full', balance: 0 })],
        transactions: [
          tx({ id: 'out', amount: 100000, transferId: 'm1', categoryId: null }),
          tx({ id: 'in', kind: 'income', amount: 100000, transferId: 'm1', categoryId: null }),
          tx({ id: 'buy', cardId: 'C1', date: '2026-12-02', amount: 40000 }),
        ],
      }),
      today,
    );
    expect(b.categories[0].spent).toBe(40000);
    expect(b.income).toBe(0);
    // The card's payment settles the purchases (already counted), so it is not a bill either.
    expect(b.bills).toBe(0);
  });

  it('works out Left to plan: income - bills - budgets - goals', () => {
    const b = periodBudget(
      paydayInput({
        recurring: [
          salary(25),
          rec({ id: 'rent', categoryId: 'housing', amount: 750000, schedule: { type: 'monthly', day: 1 } }),
          rec({ id: 'gym', categoryId: null, amount: 30000, schedule: { type: 'monthly', day: 5 } }),
        ],
        debts: [loan({ paymentDay: 15, monthlyPayment: 200000, balance: 5000000 })],
        cheques: [
          { id: 'c1', payee: 'Landlord', amount: 100000, date: '2026-12-01', purpose: '', status: 'cleared', seriesId: null, note: '' },
          { id: 'c2', payee: 'X', amount: 55555, date: '2026-12-02', purpose: '', status: 'cancelled', seriesId: null, note: '' },
        ],
        goals: [goal({ target: 1200000, dueDate: '2027-12-15' })],
        transactions: [tx({ categoryId: 'dining', amount: 4500, date: '2026-12-01' })],
      }),
      today,
    );
    expect(b.income).toBe(1800000);
    // Rent (no budget) + the gym (no category) + the loan payment + the cleared cheque; the cancelled one is left out.
    expect(b.bills).toBe(750000 + 30000 + 200000 + 100000);
    expect(b.unbudgetedSpent).toBe(4500);
    // The goal's amount as it stood when the period began (25 Nov): 12,000 over 13 months, rounded up to AED 924.
    expect(b.goals).toBe(92400);
    expect(b.leftToPlan).toBe(1800000 - 1080000 - 120000 - 92400);
  });

  it('counts a known cost in a budgeted category against the budget, not as a bill', () => {
    const b = periodBudget(
      paydayInput({
        categories: [...CATS.filter((c) => c.id !== 'housing'), cat('housing', { monthlyLimit: 800000 })],
        recurring: [rec({ id: 'rent', categoryId: 'housing', amount: 750000, schedule: { type: 'monthly', day: 20 } })],
      }),
      today,
    );
    const housing = b.categories.find((c) => c.categoryId === 'housing')!;
    expect(housing).toMatchObject({ groupId: 'bills', spent: 0, upcoming: 750000, left: 50000 });
    expect(b.bills).toBe(0);
    expect(b.groups.map((g) => [g.groupId, g.available])).toEqual([['bills', 800000], ['everyday', 120000]]);
  });

  it('shows pace: on track, spending fast, over', () => {
    const at = (spent: number) =>
      periodBudget(paydayInput({ transactions: [tx({ amount: spent, date: '2026-11-30' })] }), today).categories[0].status;
    // 21 of 30 days passed: 70% of 1,200 = 840, with 5% room = 900.
    expect(at(80000)).toBe('ok');
    expect(at(90000)).toBe('ok');
    expect(at(95000)).toBe('fast');
    expect(at(130000)).toBe('over');
    expect(paceStatus(0, 0, 0, 0.5)).toBe('ok');
    expect(paceStatus(100, 0, 101, 0.1)).toBe('over');
  });

  it('has no rows, and Left to plan from income alone, when nothing has a budget', () => {
    const b = periodBudget(input({ settings: settings({ payday: 25 }), categories: [cat('dining')], recurring: [salary(25)] }), today);
    expect(b.categories).toEqual([]);
    expect(b.groups).toEqual([]);
    expect(b.status).toBe('ok');
    expect(b.leftToPlan).toBe(1800000);
  });

  it('counts the plan\'s monthly income in a period that has not ended, even before the first payday', () => {
    // A salary added today (first payday 25 Dec) still funds this period's plan; an ended salary does not.
    const fresh = paydayInput({ recurring: [rec({ ...salary(25), startDate: '2026-12-20' }), rec({ id: 'old', kind: 'income', categoryId: 'salary', amount: 50000, endDate: '2026-10-31' })] });
    expect(periodBudget(fresh, today).income).toBe(1800000);
    // A period that has ended keeps what really came in.
    const i = paydayInput();
    expect(periodBudget({ ...fresh }, today, shiftPeriod(budgetPeriodFor(today, i), -1, i)).income).toBe(0);
    // More income than the plan (a bonus) counts in full.
    const bonus = paydayInput({ recurring: [salary(25)], transactions: [tx({ kind: 'income', categoryId: 'salary', amount: 500000, date: '2026-12-10' })] });
    expect(periodBudget(bonus, today).income).toBe(2300000);
  });

  it('leaves out archived categories but still counts what they hold', () => {
    const b = periodBudget(
      paydayInput({ categories: [...CATS, cat('old', { archived: true, monthlyLimit: 5000 })], transactions: [tx({ categoryId: 'old', amount: 3000, date: '2026-12-01' })] }),
      today,
    );
    expect(b.categories.map((c) => c.categoryId)).toEqual(['groceries']);
    expect(b.unbudgetedSpent).toBe(3000);
  });

  it('shows a whole future period as not started and a past one as finished', () => {
    const i = paydayInput();
    const next = periodBudget(i, today, shiftPeriod(budgetPeriodFor(today, i), 1, i));
    expect(next).toMatchObject({ progress: 0, daysLeft: 31 });
    const last = periodBudget(i, today, shiftPeriod(budgetPeriodFor(today, i), -1, i));
    expect(last).toMatchObject({ progress: 1, daysLeft: 0, perDay: 0 });
  });
});

describe('categoryHistory', () => {
  const today = '2026-12-15';
  it('gives the last 6 periods, oldest first, with what was used and the budget of each', () => {
    const i = paydayInput({
      budgets: [{ categoryId: 'groceries', periodStart: '2026-10-25', amount: 150000 }],
      transactions: [tx({ amount: 90000, date: '2026-11-01' }), tx({ amount: 20000, date: '2026-12-02' }), tx({ kind: 'income', amount: 5000, date: '2026-12-03' })],
    });
    const h = categoryHistory('groceries', budgetPeriodFor(today, i), i, today);
    expect(h.map((p) => p.period.start)).toEqual(['2026-06-25', '2026-07-25', '2026-08-25', '2026-09-25', '2026-10-25', '2026-11-25']);
    expect(h.map((p) => p.used)).toEqual([0, 0, 0, 0, 90000, 15000]);
    // The old monthly limit before the first budget row, the row after it.
    expect(h.map((p) => p.budget)).toEqual([120000, 120000, 120000, 120000, 150000, 150000]);
    expect(categoryHistory('dining', budgetPeriodFor(today, i), i, today, 2).map((p) => p.budget)).toEqual([null, null]);
  });
});

describe('rollover', () => {
  const today = '2026-12-15';
  const withRollover = (mode: Category['rollover'], txs: Partial<Transaction>[]) =>
    paydayInput({
      categories: [cat('groceries', { monthlyLimit: 100000, rollover: mode, rolloverSince: '2026-09-25' })],
      budgets: [{ categoryId: 'groceries', periodStart: '2026-09-25', amount: 100000 }],
      transactions: txs.map((t) => tx(t)),
    });
  const current = (i: PlanInput) => budgetPeriodFor(today, i);

  it('carries nothing when off', () => {
    const i = withRollover('off', [{ date: '2026-11-01', amount: 20000 }]);
    expect(carriedInto(i.categories[0], current(i), i, today)).toBe(0);
  });

  it('carries what was left, period after period, never below 0 with "leftover"', () => {
    // Budget rows start 25 Sep: Sep-Oct period spent 70 (30 left), Oct-Nov spent 120 (over by 20 + 30 carried = 10 left).
    const i = withRollover('leftover', [{ date: '2026-10-01', amount: 70000 }, { date: '2026-11-01', amount: 120000 }]);
    expect(carriedInto(i.categories[0], current(i), i, today)).toBe(10000);
    // Sep-Oct leaves 100, so Oct-Nov has 200 and overspending to 150 still leaves 50...
    const over = withRollover('leftover', [{ date: '2026-11-01', amount: 150000 }]);
    expect(carriedInto(over.categories[0], current(over), over, today)).toBe(50000);
    // ...but an overspend with nothing before it carries 0, not a negative amount.
    over.categories[0].rolloverSince = '2026-10-25';
    expect(carriedInto(over.categories[0], current(over), over, today)).toBe(0);
  });

  it('keeps carried money out of Left to plan (it is not new income)', () => {
    const i = withRollover('leftover', [{ date: '2026-10-01', amount: 70000 }, { date: '2026-11-01', amount: 120000 }]);
    const pb = periodBudget({ ...i, recurring: [salary(25)] }, today);
    expect(pb.available).toBe(110000);
    expect(pb.budgeted).toBe(100000);
    expect(pb.leftToPlan).toBe(pb.income - pb.bills - 100000 - pb.goals);
  });

  it('carries the overspend too with "all"', () => {
    const i = withRollover('all', [{ date: '2026-11-01', amount: 150000 }]);
    // Sep-Oct: 100 left; Oct-Nov: 100 + 100 - 150 = 50.
    expect(carriedInto(i.categories[0], current(i), i, today)).toBe(50000);
    const b = periodBudget(withRollover('all', [{ date: '2026-10-01', amount: 100000 }, { date: '2026-11-01', amount: 140000 }]), today);
    expect(b.categories[0]).toMatchObject({ budget: 100000, carried: -40000, available: 60000 });
  });

  it('starts the chain in the period rollover was turned on, never before it', () => {
    const on = (rolloverSince: string | null) => paydayInput({ categories: [cat('groceries', { monthlyLimit: 100000, rollover: 'leftover', rolloverSince })] });
    // Turned on in Oct-Nov: only that period passes money on (nothing was spent, so all 1,000).
    expect(carriedInto(on('2026-10-25').categories[0], current(on('2026-10-25')), on('2026-10-25'), today)).toBe(100000);
    // Turned on this period: nothing carried yet.
    expect(carriedInto(on('2026-11-25').categories[0], current(on('2026-11-25')), on('2026-11-25'), today)).toBe(0);
    expect(carriedInto(on(null).categories[0], current(on(null)), on(null), today)).toBe(0);
  });

  it('ends the chain at a period without a budget', () => {
    const i = paydayInput({
      categories: [cat('groceries', { rollover: 'leftover', rolloverSince: '2026-01-25' })],
      budgets: [{ categoryId: 'groceries', periodStart: '2026-10-25', amount: 100000 }],
      transactions: [tx({ date: '2026-10-01', amount: 1 })],
    });
    expect(carriedInto(i.categories[0], current(i), i, today)).toBe(100000);
  });
});

describe('suggestions', () => {
  it('gives last period and the 3-period average rounded up to AED 50', () => {
    const i = paydayInput({
      transactions: [tx({ date: '2026-11-01', amount: 118000 }), tx({ date: '2026-10-01', amount: 101000 }), tx({ date: '2026-09-01', amount: 126000 })],
    });
    const s = suggestBudget('groceries', budgetPeriodFor('2026-12-15', i), i, '2026-12-15');
    expect(s).toEqual({ lastPeriod: 118000, average3: 115000 });
    expect(suggestBudget('dining', budgetPeriodFor('2026-12-15', i), i, '2026-12-15')).toEqual({ lastPeriod: 0, average3: null });
    expect(roundUpTo50(1)).toBe(5000);
    expect(roundUpTo50(5000)).toBe(5000);
  });
});

const goal = (o: Partial<Goal> = {}): Goal => ({ id: 'g1', name: 'School fees', kind: 'school', target: 900000, dueDate: '2027-04-01', archived: false, sort: 0, createdAt: '2026-12-01', ...o });
const move = (amount: number, o: Partial<GoalMove> = {}): GoalMove => ({ id: `m${amount}`, goalId: 'g1', date: '2026-12-01', amount, note: '', ...o });

describe('goals', () => {
  it('works out saved, percent and the monthly amount to be ready on time', () => {
    const p = goalProgress(goal(), [move(600000), move(-20000), move(1, { goalId: 'other' })], '2026-12-15');
    expect(p).toEqual({ goalId: 'g1', saved: 580000, remaining: 320000, pct: 64, done: false, monthsLeft: 4, monthly: 80000 });
  });

  it('rounds the monthly amount up to whole dirhams and needs at least one month', () => {
    expect(goalProgress(goal({ target: 100001 }), [], '2027-03-31').monthly).toBe(100100);
    expect(goalProgress(goal({ dueDate: '2026-12-31' }), [], '2026-12-15').monthsLeft).toBe(1);
    expect(goalProgress(goal({ dueDate: '2026-01-01' }), [], '2026-12-15').monthsLeft).toBe(1);
  });

  it('is done at the target, has no monthly amount without a date, and caps percent at 100', () => {
    expect(goalProgress(goal(), [move(1000000)], '2026-12-15')).toMatchObject({ done: true, pct: 100, remaining: 0, monthly: 0 });
    expect(goalProgress(goal({ dueDate: null }), [], '2026-12-15')).toMatchObject({ monthsLeft: null, monthly: null });
    expect(goalProgress(goal(), [move(-5000)], '2026-12-15').pct).toBe(0);
  });

  it('sums the monthly amounts of active goals', () => {
    const i = input({ goals: [goal(), goal({ id: 'g2', archived: true }), goal({ id: 'g3', dueDate: null })], goalMoves: [] });
    expect(goalsThisPeriod(i, '2026-12-15')).toBe(225000);
  });

  it('asks a period for the amount as it stood when the period began', () => {
    const p = { start: '2026-11-25', end: '2026-12-24', days: 30 };
    // 9,000 by 1 Apr from 25 Nov: 5 months, AED 1,800. Adding during the period doesn't change it.
    expect(goalAskInPeriod(goal(), [move(100000, { date: '2026-12-01' })], p)).toBe(180000);
    expect(goalAskInPeriod(goal(), [move(400000, { date: '2026-11-01' })], p)).toBe(100000);
  });

  it('sets aside what is saved and what the period still asks for', () => {
    const i = paydayInput({
      goals: [goal(), goal({ id: 'g2', dueDate: null, target: 500000 }), goal({ id: 'g3', archived: true })],
      goalMoves: [move(100000, { date: '2026-12-01' }), move(50000, { id: 'b', goalId: 'g2', date: '2026-10-01' }), move(90000, { id: 'c', goalId: 'g3' })],
    });
    // School fees: 1,000 saved, asks 1,800 this period, 1,000 added in it: 800 to add. g2: 500 saved, no date.
    expect(goalSetAside(i, '2026-12-20')).toEqual({ saved: 150000, toAdd: 80000 });
    // A new period asks again.
    expect(goalSetAside(i, '2026-12-26').toAdd).toBe(200000);
    // Money dated later is not saved yet.
    const later = paydayInput({ goals: [goal()], goalMoves: [move(100000, { date: '2027-01-05' })] });
    expect(goalSetAside(later, '2026-12-20').saved).toBe(0);
  });

  it('suggests an emergency fund of 3 months of bills', () => {
    const i = input({
      recurring: [rec({ amount: 750000 }), rec({ id: 'w', amount: 10000, schedule: { type: 'weekly', everyWeeks: 1 } }), salary()],
      debts: [loan({ monthlyPayment: 200000 }), plan({ monthlyAmount: 30000 })],
    });
    // 7,500 + 433.33 (weekly) + 2,000 + 300 = 10,233.33 a month; x3 rounded up to AED 100.
    expect(emergencyTarget(i)).toBe(3070000);
  });
});

describe('budget alerts', () => {
  // Groceries: AED 1,200 a period (Nov 25 – Dec 24).
  const at = (txs: Transaction[], o: Partial<PlanInput> = {}) => paydayInput({ transactions: txs, ...o });

  it('says nothing under 80%', () => {
    expect(budgetAlerts(at([tx({ amount: 95000, date: '2026-12-01' })]), '2026-12-20')).toEqual([]);
  });

  it('warns at 80% from the day it happened, and notifies only on that day', () => {
    const txs = [tx({ amount: 60000, date: '2026-11-28' }), tx({ amount: 40000, date: '2026-12-10' })];
    const [a] = budgetAlerts(at(txs), '2026-12-20');
    expect(a).toMatchObject({
      id: 'budget-80:groceries:2026-11-25',
      kind: 'budget-80',
      severity: 'info',
      title: 'groceries is at 83% of its budget',
      date: '2026-12-10',
      notifyOn: null,
      refId: 'groceries',
    });
    expect(a.message).toBe('AED 1,000 spent of AED 1,200: AED 200 left this period.');
    expect(budgetAlerts(at(txs), '2026-12-10')[0].notifyOn).toBe('2026-12-10');
  });

  it('turns into one "over budget" alert once spending passes the budget', () => {
    const txs = [tx({ amount: 100000, date: '2026-11-28' }), tx({ amount: 30000, date: '2026-12-15' })];
    const alerts = budgetAlerts(at(txs), '2026-12-20');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ id: 'budget-over:groceries:2026-11-25', kind: 'budget-over', severity: 'caution', date: '2026-12-15' });
    expect(alerts[0].message).toBe('AED 1,300 spent of AED 1,200: AED 100 over this period.');
  });

  it('spending exactly the budget is not over', () => {
    expect(budgetAlerts(at([tx({ amount: 120000, date: '2026-12-01' })]), '2026-12-20')[0].kind).toBe('budget-80');
  });

  it('a refund in the category can take it back under', () => {
    const txs = [tx({ amount: 100000, date: '2026-11-28' }), tx({ kind: 'income', amount: 30000, date: '2026-12-02' })];
    expect(budgetAlerts(at(txs), '2026-12-20')).toEqual([]);
  });

  it('leaves out muted categories', () => {
    const i = at([tx({ amount: 130000, date: '2026-12-01' })], { settings: settings({ payday: 25, budgetAlertsMuted: ['groceries'] }) });
    expect(budgetAlerts(i, '2026-12-20')).toEqual([]);
  });

  it('starts again in a new period', () => {
    const txs = [tx({ amount: 130000, date: '2026-12-01' })];
    expect(budgetAlerts(at(txs), '2026-12-26')).toEqual([]);
  });
});
