// Which review rows are records the user already has. They are linked on saving instead of being added again.
import { PLAN_PREFIX } from '@/import/parse';
import type { WriteSet } from '@/data/repository';
import { accountOf } from '@/engine/accounts';
import { addDays, compareDates } from '@/lib/dates';
import { joinWrites, linkRow, liveMatches, recordsBetween, refKey, withWrites, type MatchRecord } from '@/features/match/records';
import { MAIN_ACCOUNT_ID, type DebtPayment, type Fils, type ISODate, type PlanInput, type Transaction } from '@/types';

import type { ReviewRow } from './review';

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
  return rows.map((r) => {
    if (r.match?.mine) return { ...r, selected: false };
    const row: ReviewRow = { ...r, match: undefined, seen: undefined };
    if (r.noMatch) return row;
    const at = old.findIndex((m) => m.date === r.date && m.amount === r.amount && m.kind === r.kind && m.description === r.description && (placeKey(m) === placeKey(r) || !!r.cardPayment));
    if (at >= 0) {
      const record = byKey.get(refKey(old.splice(at, 1)[0].ref));
      return { ...row, seen: record?.title ?? 'a record', selected: false };
    }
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

/** Everything the matched rows save, each on top of the ones before. */
export function matchWrites(rows: ReviewRow[], plan: PlanInput, ids: { importId: string; matchId: (index: number) => string; recordId: (index: number) => string }): WriteSet {
  let state = plan;
  const sets: WriteSet[] = [];
  for (const r of rows) {
    if (!r.match) continue;
    // A row that pays a card has the paid card as its cardId; on a bank statement it is the account's row.
    const row = r.cardPayment && r.kind === 'cost' ? { ...r, cardId: null } : r;
    let n = 0;
    const set = linkRow(state, row, r.match.record.ref, { importId: ids.importId, matchId: ids.matchId(r.index), makeId: () => `${ids.recordId(r.index)}${n++ ? `-${n}` : ''}` });
    if (!set) continue;
    sets.push(set);
    state = withWrites(state, set);
  }
  return joinWrites(sets);
}

/**
 * Items dated today are inside a balance typed today, so moving one to another account (or giving it the bank's
 * amount) moves those balances directly: what each account gains.
 */
export function todaysMoves(plan: PlanInput, writes: WriteSet, today: ISODate): { accountId?: string | null; cardId?: string | null; net: Fils }[] {
  const out: { accountId?: string | null; cardId?: string | null; net: Fils }[] = [];
  const move = (was: Transaction | DebtPayment, is: Transaction | DebtPayment) => {
    if (was.date !== today || is.date !== today || ('planned' in was && (was.planned || was.transferId))) return;
    const net = (x: Transaction | DebtPayment) => ('kind' in x && x.kind === 'income' ? x.amount : -x.amount);
    const card = (x: Transaction | DebtPayment) => ('cardId' in x ? x.cardId : null);
    if (net(was) === net(is) && accountOf(was, plan) === accountOf(is, plan) && (card(was) ?? null) === (card(is) ?? null)) return;
    out.push({ accountId: was.accountId, cardId: card(was), net: -net(was) }, { accountId: is.accountId, cardId: card(is), net: net(is) });
  };
  for (const t of writes.transactions ?? []) {
    const was = plan.transactions.find((x) => x.id === t.id);
    if (was) move(was, t);
  }
  for (const p of writes.debtPayments ?? []) {
    const was = plan.debtPayments.find((x) => x.id === p.id);
    if (was) move(was, p);
  }
  return out;
}
