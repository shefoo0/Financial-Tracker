// Which review rows are records the user already has. They are linked on saving instead of being added again.
import { PLAN_PREFIX, sameName } from '@/import/parse';
import type { WriteSet } from '@/data/repository';
import { chequeDay } from '@/engine';
import { accountOf, placeOfOccurrence } from '@/engine/accounts';
import { signed, todaysBalanceWrites, type BalanceMove } from '@/features/payday/early';
import { addDays, compareDates, diffDays } from '@/lib/dates';
import { joinWrites, linkRow, liveMatches, recordsBetween, refKey, withWrites, type MatchRecord } from '@/features/match/records';
import { MAIN_ACCOUNT_ID, type Cheque, type DebtPayment, type ISODate, type OccurrenceOverride, type PlanInput, type StatementMatch, type Transaction } from '@/types';

import { toTransactions, type ReviewRow } from './review';
import { pairedUpdates } from './target';

/** The records around a statement's dates. */
export function recordsAround(plan: PlanInput, rows: { date: ISODate }[]): MatchRecord[] {
  const dates = rows.map((r) => r.date).sort(compareDates);
  return dates.length ? recordsBetween(plan, addDays(dates[0], -45), addDays(dates[dates.length - 1], 45)) : [];
}

const placeKey = (x: { accountId?: string | null; cardId?: string | null }) => x.cardId ?? x.accountId ?? MAIN_ACCOUNT_ID;

/**
 * Gives each row its match. A choice the user made stays. A row the last import of this statement already linked is
 * `seen` and left out. Every record matches one row at most.
 */
export function linkRows(rows: ReviewRow[], records: MatchRecord[], plan: PlanInput): ReviewRow[] {
  const byKey = new Map(records.map((r) => [refKey(r.ref), r]));
  const old = liveMatches(plan);
  const taken = new Set([...old.map((m) => refKey(m.ref)), ...rows.filter((r) => r.match?.mine).map((r) => refKey(r.match!.record.ref))]);
  // Exactly the same row first; then the same purchase as another source words it (a bank SMS, then the statement).
  const known = new Map<number, StatementMatch>();
  const find = (same: (r: ReviewRow, m: StatementMatch) => boolean) => {
    for (const r of rows) {
      if (r.match?.mine || r.noMatch || known.has(r.index)) continue;
      const at = old.findIndex((m) => m.amount === r.amount && m.kind === r.kind && (placeKey(m) === placeKey(r) || !!r.cardPayment) && same(r, m));
      if (at >= 0) known.set(r.index, old.splice(at, 1)[0]);
    }
  };
  find((r, m) => m.date === r.date && m.description === r.description);
  // The same day before the day next to it; a row that is an imported item already does not use up another's match.
  const saved = (r: ReviewRow) => !!r.duplicateOf && !r.duplicateOf.startsWith(PLAN_PREFIX) && !r.duplicateOf.startsWith('payment:');
  for (const days of [0, 1]) find((r, m) => !saved(r) && Math.abs(diffDays(m.date, r.date)) === days && sameName(m.description, r.description));
  return rows.map((r) => {
    if (r.match?.mine) return { ...r, selected: false };
    const row: ReviewRow = { ...r, match: undefined, seen: undefined };
    if (r.noMatch) return row;
    const before = known.get(r.index);
    if (before) return { ...row, seen: byKey.get(refKey(before.ref))?.title ?? 'a record', selected: r.ticked ?? false };
    const dup = r.duplicateOf;
    if (!dup) return row;
    const key = dup.startsWith(PLAN_PREFIX) ? (r.planned ? refKey(r.planned.ref) : null) : dup.startsWith('payment:') ? dup : `transaction:${dup}`;
    const record = key ? byKey.get(key) : undefined;
    // The card's statement can show a payment the bank's statement was already linked to: the same money, so both link.
    if (!record || (taken.has(key!) && !(r.cardPayment && record.ref.kind === 'payment'))) return row;
    taken.add(key!);
    return { ...row, match: { record, sure: !dup.startsWith(PLAN_PREFIX) || r.planned!.sure }, selected: false };
  });
}

/** The user's own choice: a record, or null for "not matched" (then the row is added). */
export function chooseMatch(rows: ReviewRow[], index: number, record: MatchRecord | null): ReviewRow[] {
  return rows.map((r) => {
    if (r.index !== index) return r;
    if (record) return { ...r, match: { record, sure: true, mine: true }, noMatch: false, selected: false };
    return { ...r, match: undefined, duplicateOf: undefined, noMatch: true, selected: !r.cardPayment || !!r.cardId };
  });
}

/** "Yes" to a suggested match. */
export const confirmMatch = (rows: ReviewRow[], index: number): ReviewRow[] => rows.map((r) => (r.index === index && r.match ? { ...r, match: { ...r.match, sure: true, mine: true } } : r));

/** Records already linked to another row of this review. */
export const takenBy = (rows: ReviewRow[], except: number): Set<string> => new Set(rows.filter((r) => r.match && r.index !== except).map((r) => refKey(r.match!.record.ref)));

/** The id both sides of a transfer found by an import share. */
export const transferIdOf = (recordId: string) => `tr-${recordId}`;

/** Everything the matched rows save, each on top of the ones before. */
export function matchWrites(rows: ReviewRow[], plan: PlanInput, ids: { importId: string; matchId: (index: number) => string; recordId: (index: number) => string }): WriteSet {
  let state = plan;
  const sets: WriteSet[] = [];
  const add = (set: WriteSet) => {
    sets.push(set);
    state = withWrites(state, set);
  };
  for (const r of rows) {
    if (r.match) {
      // A row that pays a card has the paid card as its cardId; on a bank statement it is the account's row.
      const row = r.cardPayment && r.kind === 'cost' ? { ...r, cardId: null } : r;
      let n = 0;
      const set = linkRow(state, row, r.match.record.ref, { importId: ids.importId, matchId: ids.matchId(r.index), makeId: () => `${ids.recordId(r.index)}${n++ ? `-${n}` : ''}` });
      if (set) add(set);
    }
  }
  // Items that turn out to be the other side of a row: they become a transfer.
  const transferId = (index: number) => transferIdOf(ids.recordId(index));
  add({ transactions: [...pairedUpdates(rows, plan.transactions, transferId), ...toTransactions(rows.filter((r) => r.pairWith), ids.importId, ids.recordId, transferId)] });
  return joinWrites(sets);
}

/**
 * Items dated today are inside a balance typed today, so moving one to another account (or giving it the bank's
 * amount) moves those balances directly: what each account gains.
 */
export function todaysMoves(plan: PlanInput, writes: WriteSet, today: ISODate): BalanceMove[] {
  const out: BalanceMove[] = [];
  const move = (was: Transaction | DebtPayment, is: Transaction | DebtPayment) => {
    if (was.date !== today || is.date !== today || ('planned' in was && (was.planned || was.transferId))) return;
    const net = (x: Transaction | DebtPayment) => ('kind' in x && x.kind === 'income' ? x.amount : -x.amount);
    const card = (x: Transaction | DebtPayment) => ('cardId' in x ? x.cardId : null);
    const paired = 'transferId' in is && !!is.transferId;
    if (!paired && ('source' in was ? was.source === 'import' : false)) return;
    if (!paired && net(was) === net(is) && accountOf(was, plan) === accountOf(is, plan) && (card(was) ?? null) === (card(is) ?? null)) return;
    // Paired as a transfer: those count on a balance's own day, so what was added to the balance comes out.
    if (paired) return void out.push({ accountId: was.accountId, cardId: card(was), net: -net(was) });
    out.push({ accountId: was.accountId, cardId: card(was), net: -net(was) }, { accountId: is.accountId, cardId: card(is), net: net(is) });
  };
  // Bills and cheques marked paid today took their money from the balance then; the statement says where it left.
  const settle = (was: BalanceMove | null, is: BalanceMove | null) => {
    if (!was) return;
    if (is && was.net === is.net && accountOf(was, plan) === accountOf(is, plan) && (was.cardId ?? null) === (is.cardId ?? null)) return;
    out.push({ ...was, net: -was.net }, ...(is ? [is] : []));
  };
  for (const o of writes.overrides ?? []) {
    const item = plan.recurring.find((x) => x.id === o.recurringId);
    const was = plan.overrides.find((x) => x.id === o.id);
    if (!item || !was || !o.paid) continue;
    const at = (x: OccurrenceOverride): BalanceMove | null => {
      const { accountId, cardId } = placeOfOccurrence(item, x);
      return x.paid && !x.skip && (x.newDate ?? x.originalDate) === today ? { accountId, cardId, net: signed({ kind: item.kind, amount: x.newAmount ?? item.amount }) } : null;
    };
    settle(at(was), at(o));
  }
  for (const c of writes.cheques ?? []) {
    const was = plan.cheques.find((x) => x.id === c.id);
    if (!was || c.status !== 'cleared') continue;
    const at = (x: Cheque): BalanceMove | null => (x.status === 'cleared' && chequeDay(x) === today ? { accountId: x.accountId, net: -x.amount } : null);
    settle(at(was), at(c));
  }
  for (const t of writes.transactions ?? []) {
    const was = plan.transactions.find((x) => x.id === t.id);
    if (was) move(was, t);
    // A new row that is one side of a transfer counts on a balance's own day, but a balance read from the bank had it.
    else if (t.transferId && t.source === 'import' && t.date === today) out.push({ accountId: t.accountId, cardId: t.cardId, net: -signed(t) });
  }
  for (const p of writes.debtPayments ?? []) {
    const was = plan.debtPayments.find((x) => x.id === p.id);
    if (was) move(was, p);
  }
  return out;
}

/** The changes with the balances typed today that move with them, to save in one go. */
export function withTodaysBalance(plan: PlanInput, writes: WriteSet, today: ISODate): WriteSet {
  const moved = todaysBalanceWrites(withWrites(plan, writes), todaysMoves(plan, writes, today), today);
  const ids = new Set(moved.debts?.map((d) => d.id));
  return { ...writes, ...moved, debts: [...(writes.debts ?? []).filter((d) => !ids.has(d.id)), ...(moved.debts ?? [])] };
}
