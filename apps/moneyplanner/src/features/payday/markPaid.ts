// "Mark paid" without a form: writes the change and returns a function that reverses it.
import type { Repository } from '@/data/repository';
import type { MarkPaid } from '@/features/dashboard/upcoming';
import { payDue } from '@/features/debts/cardDue';
import { placeOfOccurrence, type Placed } from '@/engine/accounts';
import { compareDates } from '@/lib/dates';
import { newId } from '@/lib/id';
import type { PlanInput } from '@/types';

import { addToTodaysBalance, clearCheque, setOccurrencePaid, signed } from './early';

export type Undo = () => Promise<void>;

/**
 * Records the payment (dated today when it is paid early) and returns an undo, or null when the item is not there any
 * more. `place`: the account or card the user said it was paid from; left out, the item's own.
 */
export async function markPaid(repo: Repository, input: PlanInput, what: MarkPaid, todayStr: string, makeId: () => string = newId, inBalance = false, place?: Placed): Promise<Undo | null> {
  const early = (date: string) => compareDates(date, todayStr) > 0;
  /** Not in a balance typed today yet (the user can say it is: `inBalance`). */
  const isNew = (date: string) => !inBalance && compareDates(date, todayStr) >= 0;
  switch (what.kind) {
    case 'recurring': {
      const item = input.recurring.find((r) => r.id === what.recurringId);
      if (!item) return null;
      const existing = input.overrides.find((o) => o.recurringId === what.recurringId && o.originalDate === what.originalDate);
      const wasNew = isNew(existing?.newDate ?? what.originalDate);
      const action = await setOccurrencePaid(repo, { item, originalDate: what.originalDate, existing, paid: true, today: todayStr, makeId, inBalance, place });
      if (action.type !== 'upsert') return null;
      return async () => {
        if (existing) await repo.upsertOverride(existing);
        else await repo.deleteOverride(action.override.id);
        if (wasNew) await addToTodaysBalance(repo, place ?? placeOfOccurrence(item, existing), todayStr, -signed({ kind: item.kind, amount: existing?.newAmount ?? item.amount }));
      };
    }
    case 'debt': {
      const debt = input.debts.find((d) => d.id === what.debtId);
      if (!debt) return null;
      const id = makeId();
      const from = place?.accountId ? { accountId: place.accountId } : {};
      const { writes, undo } = payDue(input, { id, debtId: what.debtId, date: todayStr, amount: what.amount, note: '', ...from }, what.originalDate);
      await repo.applyWrites(writes);
      if (isNew(what.date)) await addToTodaysBalance(repo, from, todayStr, -what.amount);
      return async () => {
        await repo.applyWrites(undo);
        if (isNew(what.date)) await addToTodaysBalance(repo, from, todayStr, what.amount);
      };
    }
    case 'cheque': {
      const cheque = input.cheques.find((c) => c.id === what.chequeId);
      if (!cheque) return null;
      return clearCheque(repo, cheque, todayStr, inBalance, place);
    }
    case 'planned': {
      const t = input.transactions.find((x) => x.id === what.transactionId);
      if (!t) return null;
      // Both sides of a move between accounts happen together (they count on a balance's own day already).
      const items = t.transferId ? input.transactions.filter((x) => x.transferId === t.transferId) : [t];
      const now = early(t.date);
      const at = place && !t.transferId ? { accountId: place.accountId ?? null, cardId: place.cardId ?? null } : {};
      const paidAt = { ...t, ...at };
      await repo.upsertTransactions(items.map((x) => ({ ...x, ...at, planned: false, date: now ? todayStr : x.date })));
      if (isNew(t.date) && !t.transferId) await addToTodaysBalance(repo, paidAt, todayStr, signed(t));
      return async () => {
        await repo.upsertTransactions(items);
        if (isNew(t.date) && !t.transferId) await addToTodaysBalance(repo, paidAt, todayStr, -signed(t));
      };
    }
  }
}
