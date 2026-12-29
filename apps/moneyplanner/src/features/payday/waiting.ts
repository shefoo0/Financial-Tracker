// "Did your salary arrive?" Regular income that is due counts only once the user says it came (developer, 2026-12).
import type { Repository } from '@/data/repository';
import { expandRecurring } from '@/engine';
import { accountOf, startOf, type Placed } from '@/engine/accounts';
import { addDays, compareDates } from '@/lib/dates';
import type { ISODate, OccurrenceOverride, PlanInput, WaitingIncome } from '@/types';

import { addToTodaysBalance } from './early';
import { waitForCheques } from './delayed';

/** An older payment nobody asked about is taken as received. */
const ASK_DAYS = 31;

/**
 * The income to ask about: the latest payment of each regular income, when it is due after the known balance was set,
 * and any payment the user said had not come yet.
 */
export function incomeToAsk(input: PlanInput, today: ISODate): WaitingIncome[] {
  const out: WaitingIncome[] = [];
  for (const item of input.recurring) {
    if (item.kind !== 'income') continue;
    const mine = input.overrides.filter((o) => o.recurringId === item.id);
    const due = expandRecurring(item, mine, addDays(today, -400), today);
    const latest = due.reduce<ISODate>((max, o) => (o.originalDate > max ? o.originalDate : max), '');
    const start = startOf(accountOf(item, input), input).date;
    for (const o of due) {
      if (o.paid) continue;
      const postponed = compareDates(o.date, o.originalDate) > 0;
      const recent = o.originalDate === latest && compareDates(o.date, addDays(today, -ASK_DAYS)) >= 0 && compareDates(o.date, start) > 0;
      if (!postponed && !recent) continue;
      out.push({
        recurringId: item.id, name: item.name, amount: o.amount, originalDate: o.originalDate, date: o.date, postponed,
        balanceDate: start, override: mine.find((x) => x.originalDate === o.originalDate) ?? null,
      });
    }
  }
  return out.sort((a, b) => compareDates(a.originalDate, b.originalDate));
}

const moved = (w: WaitingIncome, newDate: ISODate, id: string): OccurrenceOverride => ({
  recurringId: w.recurringId, originalDate: w.originalDate, skip: false, newAmount: null, paid: false, ...w.override, id: w.override?.id ?? id, newDate,
});

/** The plan with every unanswered income expected tomorrow, so that no balance holds it yet. */
export function waitForIncome(input: PlanInput, today: ISODate): PlanInput {
  const waiting = incomeToAsk(input, today);
  if (waiting.length === 0) return input;
  const same = (o: OccurrenceOverride) => waiting.some((w) => w.recurringId === o.recurringId && w.originalDate === o.originalDate);
  const overrides = input.overrides.filter((o) => !same(o));
  return { ...input, overrides: [...overrides, ...waiting.map((w) => moved(w, addDays(today, 1), `waiting-${w.recurringId}-${w.originalDate}`))], waiting };
}

/** The plan every screen reads: nothing that is still to be answered has moved yet. */
export const waitForAnswers = (input: PlanInput, today: ISODate): PlanInput => waitForCheques(waitForIncome(input, today), today);

/** True when the balance was set after the money was due, so it may already be in it. */
export const mayBeInBalance = (w: WaitingIncome): boolean => compareDates(w.balanceDate, w.originalDate) >= 0;

/** "Yes": received on its due date, or today when it came late. `inBalance`: the balance the user set already holds it. `chosen`: the account it went into, when it is not the item's own. */
export async function incomeArrived(repo: Repository, input: PlanInput, w: WaitingIncome, today: ISODate, makeId: () => string, inBalance = false, chosen?: Placed): Promise<() => Promise<void>> {
  const date = inBalance ? w.balanceDate : w.postponed ? today : w.date;
  const place = chosen ?? input.recurring.find((r) => r.id === w.recurringId) ?? {};
  const row = moved(w, date, makeId());
  await repo.upsertOverride({ ...row, newDate: date === w.originalDate ? null : date, paid: true, ...(chosen ? { accountId: chosen.accountId } : {}) });
  if (!inBalance) await addToTodaysBalance(repo, place, date, w.amount);
  return async () => {
    if (w.override) await repo.upsertOverride(w.override);
    else await repo.deleteOverride(row.id);
    if (!inBalance) await addToTodaysBalance(repo, place, date, -w.amount);
  };
}

/** "Not yet": expected tomorrow, when the app asks again. */
export async function incomeNotYet(repo: Repository, w: WaitingIncome, today: ISODate, makeId: () => string): Promise<() => Promise<void>> {
  const row = moved(w, addDays(today, 1), makeId());
  await repo.upsertOverride(row);
  return () => (w.override ? repo.upsertOverride(w.override) : repo.deleteOverride(row.id));
}

/** Before a new balance is saved: income still waited for on that account stays waited for, instead of being taken as in it. */
export async function keepWaiting(repo: Repository, input: PlanInput, accountId: string, today: ISODate, makeId: () => string): Promise<void> {
  for (const w of input.waiting ?? []) {
    const item = input.recurring.find((r) => r.id === w.recurringId);
    if (item && accountOf(item, input) === accountId) await incomeNotYet(repo, w, today, makeId);
  }
}
