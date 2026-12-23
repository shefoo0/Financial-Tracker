// Changing or stopping a recurring item without rewriting what already happened.
import type { Repository } from '@/data/repository';
import { expandRecurring } from '@/engine';
import { scheduleChanged } from '@/features/items/overrides';
import { compareDates, diffDays } from '@/lib/dates';
import type { ISODate, Occurrence, OccurrenceOverride, RecurringItem } from '@/types';

/** The payments of an item that have happened by today (its own changes applied, skipped ones left out). */
export function happened(item: RecurringItem, overrides: OccurrenceOverride[], today: ISODate): Occurrence[] {
  return expandRecurring(item, overrides, '1900-01-01', today);
}

/** What an edit does to payments that already happened: nothing, their amount, or which payments there were. */
export function editTouchesPast(before: RecurringItem, after: RecurringItem, overrides: OccurrenceOverride[], today: ISODate): 'no' | 'amount' | 'payments' {
  if (happened(before, overrides, today).length === 0) return 'no';
  // A new start date is about the past itself, so it is taken as it is.
  if (before.startDate !== after.startDate) return 'no';
  const place = (r: RecurringItem) => `${r.kind}|${r.accountId ?? ''}|${r.cardId ?? ''}`;
  if (scheduleChanged(before, after) || place(before) !== place(after)) return 'payments';
  return before.amount !== after.amount ? 'amount' : 'no';
}

/** Keeps the amounts of the payments that already happened, then saves the new amount for the rest. */
export async function changeAmountFromNow(repo: Repository, before: RecurringItem, after: RecurringItem, overrides: OccurrenceOverride[], today: ISODate, makeId: () => string): Promise<void> {
  for (const o of happened(before, overrides, today)) {
    const own = overrides.find((x) => x.originalDate === o.originalDate);
    if (own?.newAmount != null) continue;
    await repo.upsertOverride({ ...(own ?? { id: makeId(), recurringId: before.id, originalDate: o.originalDate, skip: false, newDate: null, paid: false }), newAmount: before.amount });
  }
  await repo.upsertRecurring(after);
}

const periodDays = (r: RecurringItem) => (r.schedule.type === 'weekly' ? 7 * r.schedule.everyWeeks : r.schedule.type === 'monthly' ? 30 * (r.schedule.everyMonths ?? 1) : 365);

/** Ends the item with its last payment that happened. Later changes to single payments go. Returns that payment. */
export async function stopFromNow(repo: Repository, item: RecurringItem, overrides: OccurrenceOverride[], today: ISODate): Promise<Occurrence> {
  const last = happened(item, overrides, today).reduce((a, b) => (compareDates(b.originalDate, a.originalDate) > 0 ? b : a));
  await repo.upsertRecurring({ ...item, endDate: last.originalDate });
  for (const o of overrides) if (compareDates(o.originalDate, last.originalDate) > 0) await repo.deleteOverride(o.id);
  return last;
}

/**
 * Keeps the past under the old item (which ends) and starts a new one with the changes. Its first payment is at least
 * half a period after the last one, so a salary moved by a few days is not expected twice in the same month.
 */
export async function changeScheduleFromNow(repo: Repository, before: RecurringItem, after: RecurringItem, overrides: OccurrenceOverride[], today: ISODate, makeId: () => string): Promise<void> {
  const last = await stopFromNow(repo, before, overrides, today);
  const { count: _count, ...open } = after;
  const horizon = `${Number(last.originalDate.slice(0, 4)) + 13}-12-31`;
  const next = expandRecurring({ ...open, count: null }, [], last.originalDate, horizon).find((o) => diffDays(last.originalDate, o.date) >= periodDays(after) / 2);
  if (!next) return;
  const made = expandRecurring(before, [], before.startDate, last.originalDate).length;
  const count = after.count == null ? null : after.count - made;
  if (count != null && count <= 0) return;
  await repo.upsertRecurring({ ...after, id: makeId(), startDate: next.date, count });
}
