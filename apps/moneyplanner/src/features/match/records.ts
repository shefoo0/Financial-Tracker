// Matching statement rows with the records the user already has (developer, 2026-12-29): a row that is a record already
// known is linked to it instead of being added a second time, and the bank has the last word on its date, amount and
// account. Every link can be seen and changed later. Pure functions: what to save comes back as one WriteSet.
import type { WriteSet } from '@/data/repository';
import { allDebtPayments, chequeDay, occurrencesInRange } from '@/engine';
import { payDue } from '@/features/debts/cardDue';
import { addDays, compareDates, diffDays, monthKey } from '@/lib/dates';
import { descriptionSimilarity } from '@/import/parse';
import { MAIN_ACCOUNT_ID, type DebtPayment, type Fils, type ISODate, type Kind, type MatchRef, type PlanInput, type StatementMatch, type Transaction } from '@/types';

/** A record a row can be, or a debt payment that is due and gets logged by the match. */
export type RecordRef = MatchRef | { kind: 'due'; id: string; date: ISODate };

export interface MatchRecord {
  ref: RecordRef;
  title: string;
  date: ISODate;
  amount: Fils;
  kind: Kind;
  /** Still expected (not paid, cleared or logged yet). */
  expected: boolean;
  accountId?: string | null;
  cardId?: string | null;
}

/** The part of a statement row that matching needs. */
export interface BankRow {
  date: ISODate;
  description: string;
  amount: Fils;
  kind: Kind;
  accountId?: string | null;
  cardId?: string | null;
}

export const refKey = (r: RecordRef) => `${r.kind}:${r.id}${r.date ? `:${r.date}` : ''}`;

/** Every record between two dates that a statement row could be. Money moved between accounts is paired on its own. */
export function recordsBetween(input: PlanInput, from: ISODate, to: ISODate): MatchRecord[] {
  const inside = (d: ISODate) => compareDates(d, from) >= 0 && compareDates(d, to) <= 0;
  const names = new Map(input.debts.map((d) => [d.id, d.name]));
  const out: MatchRecord[] = [];
  for (const t of input.transactions) {
    // An imported item is a statement row itself.
    if (t.transferId || t.source === 'import' || !inside(t.date)) continue;
    out.push({ ref: { kind: 'transaction', id: t.id }, title: t.description || (t.kind === 'income' ? 'Income' : 'Spending'), date: t.date, amount: t.amount, kind: t.kind, expected: t.planned, accountId: t.accountId, cardId: t.cardId });
  }
  for (const p of input.debtPayments) {
    if (inside(p.date) && names.has(p.debtId)) out.push({ ref: { kind: 'payment', id: p.id }, title: `Payment on ${names.get(p.debtId)}`, date: p.date, amount: p.amount, kind: 'cost', expected: false, accountId: p.accountId });
  }
  for (const p of allDebtPayments(input, from, to)) {
    if (names.has(p.debtId)) out.push({ ref: { kind: 'due', id: p.debtId, date: p.originalDate }, title: `Payment on ${names.get(p.debtId)}`, date: p.date, amount: p.amount, kind: 'cost', expected: true });
  }
  for (const c of input.cheques) {
    const day = c.status === 'cleared' ? chequeDay(c) : c.date;
    if (c.status !== 'cancelled' && inside(day)) out.push({ ref: { kind: 'cheque', id: c.id }, title: `Cheque to ${c.payee}`, date: day, amount: c.amount, kind: 'cost', expected: c.status === 'upcoming', accountId: c.accountId });
  }
  for (const o of occurrencesInRange(input.recurring, input.overrides, from, to)) {
    out.push({ ref: { kind: 'occurrence', id: o.recurringId, date: o.originalDate }, title: o.name, date: o.date, amount: o.amount, kind: o.kind, expected: !o.paid, accountId: o.accountId, cardId: o.cardId });
  }
  return out;
}

/** A payment to a card is money in on the card's statement and money out on the bank's: the same payment. */
const couldBe = (row: BankRow, r: MatchRecord) => r.kind === row.kind || (!!row.cardId && row.kind === 'income' && (r.ref.kind === 'payment' || r.ref.kind === 'due'));

/** The records most like a row first: the amount counts most, then the name, then the day. */
export function rankRecords(row: BankRow, records: MatchRecord[], taken: ReadonlySet<string> = new Set()): MatchRecord[] {
  const score = (r: MatchRecord) => {
    const off = row.amount > 0 ? Math.abs(r.amount - row.amount) / row.amount : 1;
    return (off === 0 ? 100 : off <= 0.25 ? 30 * (1 - off) : 0) + 40 * descriptionSimilarity(r.title, row.description) - Math.min(60, 2 * Math.abs(diffDays(r.date, row.date)));
  };
  return records
    .filter((r) => couldBe(row, r) && !taken.has(refKey(r.ref)))
    .map((r) => ({ r, s: score(r) }))
    .sort((a, b) => b.s - a.s || compareDates(b.r.date, a.r.date))
    .map((x) => x.r);
}

/** Why a record was suggested, in plain words. */
export function likeness(row: BankRow, r: MatchRecord): string {
  const gap = Math.abs(diffDays(r.date, row.date));
  return `${r.amount === row.amount ? 'same amount' : 'different amount'}, ${gap === 0 ? 'same day' : gap === 1 ? '1 day apart' : `${gap} days apart`}`;
}

const place = (row: BankRow): { accountId?: string; cardId?: string } =>
  row.cardId ? { cardId: row.cardId } : row.accountId && row.accountId !== MAIN_ACCOUNT_ID ? { accountId: row.accountId } : {};

function without<T extends object>(item: T): T {
  const { accountId: _a, cardId: _c, ...rest } = item as T & { accountId?: unknown; cardId?: unknown };
  return rest as T;
}

/**
 * What linking a row to a record saves: the record as the bank has it (its account, its amount, the day it happened),
 * and the link with what undoes it. Null when the record is not there any more.
 */
export function linkRow(input: PlanInput, row: BankRow, ref: RecordRef, ids: { matchId: string; importId: string; makeId: () => string }): WriteSet | null {
  const link = (to: MatchRef, undo: WriteSet): StatementMatch => ({
    id: ids.matchId, importId: ids.importId, date: row.date, description: row.description, amount: row.amount, kind: row.kind,
    ...(row.accountId ? { accountId: row.accountId } : {}), ...(row.cardId ? { cardId: row.cardId } : {}),
    ref: to, undo: JSON.stringify(undo),
  });
  // The card's own statement does not say which bank paid it.
  const paidFrom = (p: DebtPayment | null) => (row.cardId ? (p?.accountId ? { accountId: p.accountId } : {}) : place(row));
  switch (ref.kind) {
    case 'transaction': {
      const t = input.transactions.find((x) => x.id === ref.id);
      if (!t) return null;
      return { transactions: [{ ...without(t), amount: row.amount, planned: false, date: t.planned ? row.date : t.date, ...place(row) }], matches: [link(ref, { transactions: [t] })] };
    }
    case 'payment': {
      const p = input.debtPayments.find((x) => x.id === ref.id);
      if (!p) return null;
      return { debtPayments: [{ ...without(p), amount: row.amount, ...paidFrom(p) }], matches: [link(ref, { debtPayments: [p] })] };
    }
    case 'due': {
      const debt = input.debts.find((x) => x.id === ref.id);
      if (!debt) return null;
      const id = ids.makeId();
      const { writes, undo } = payDue(input, { id, debtId: debt.id, date: row.date, amount: row.amount, note: '', ...paidFrom(null) }, ref.date);
      return { ...writes, matches: [link({ kind: 'payment', id }, undo)] };
    }
    case 'cheque': {
      const c = input.cheques.find((x) => x.id === ref.id);
      if (!c) return null;
      const { movesOn: _, ...rest } = without(c);
      return { cheques: [{ ...rest, amount: row.amount, status: 'cleared', ...(row.date !== c.date ? { movesOn: row.date } : {}), ...(row.cardId ? {} : place(row)) }], matches: [link(ref, { cheques: [c] })] };
    }
    case 'occurrence': {
      const item = input.recurring.find((x) => x.id === ref.id);
      if (!item || !ref.date) return null;
      const before = input.overrides.find((o) => o.recurringId === ref.id && o.originalDate === ref.date);
      const at = place(row);
      const next = {
        id: before?.id ?? ids.makeId(), recurringId: ref.id, originalDate: ref.date, skip: false, paid: true,
        newDate: row.date === ref.date ? null : row.date,
        newAmount: row.amount === item.amount ? null : row.amount,
        ...(at.accountId || at.cardId ? at : { accountId: MAIN_ACCOUNT_ID }),
      };
      return { overrides: [next], matches: [link(ref, before ? { overrides: [before] } : { remove: { overrides: [next.id] } })] };
    }
  }
}

/** Joins several sets into one. */
export function joinWrites(sets: (WriteSet | null | undefined)[]): WriteSet {
  const out: WriteSet = {};
  const lists = ['transactions', 'debtPayments', 'cheques', 'overrides', 'debtOverrides', 'debts', 'matches'] as const;
  const gone = ['transactions', 'debtPayments', 'overrides', 'debtOverrides', 'matches'] as const;
  for (const s of sets) {
    if (!s) continue;
    for (const k of lists) if (s[k]?.length) (out as Record<string, unknown[]>)[k] = [...(out[k] ?? []), ...s[k]!];
    for (const k of gone) if (s.remove?.[k]?.length) out.remove = { ...out.remove, [k]: [...(out.remove?.[k] ?? []), ...s.remove[k]!] };
  }
  return out;
}

/**
 * What undoing a link saves: the record without the link, with what the match changed put back. Anything the user
 * changed since (its name, category or note) stays.
 */
export function unlink(input: PlanInput, m: StatementMatch): WriteSet {
  let undo = JSON.parse(m.undo) as WriteSet;
  // The card's statement and the bank's can both be linked to one payment: it goes with the last of them.
  const shared = m.ref.kind === 'payment' && undo.remove?.debtPayments?.includes(m.ref.id) ? matchesOf(input, m.ref).find((x) => x.id !== m.id) : undefined;
  if (shared) undo = { matches: [{ ...shared, undo: m.undo }] };
  const back = <T extends { id: string }>(was: T[] | undefined, now: T[], keys: string[]) =>
    was?.flatMap((old) => {
      const current = now.find((x) => x.id === old.id);
      if (!current) return []; // deleted since: it stays deleted
      const next: Record<string, unknown> = { ...current };
      for (const k of keys) {
        const value = (old as Record<string, unknown>)[k];
        if (value === undefined) delete next[k];
        else next[k] = value;
      }
      return [next as unknown as T];
    });
  return joinWrites([
    {
      ...undo,
      transactions: back(undo.transactions, input.transactions, ['amount', 'date', 'planned', 'accountId', 'cardId']),
      debtPayments: back(undo.debtPayments, input.debtPayments, ['amount', 'accountId']),
      cheques: back(undo.cheques, input.cheques, ['amount', 'status', 'movesOn', 'accountId']),
    },
    { remove: { matches: [m.id] } },
  ]);
}

/** A link counts while its record is still there and still as the bank says: happened, cleared, paid. */
export function isLive(input: PlanInput, { ref }: StatementMatch): boolean {
  switch (ref.kind) {
    case 'transaction':
      return input.transactions.some((t) => t.id === ref.id && !t.planned);
    case 'payment':
      return input.debtPayments.some((p) => p.id === ref.id);
    case 'cheque':
      return input.cheques.some((c) => c.id === ref.id && c.status === 'cleared');
    case 'occurrence':
      return input.recurring.some((r) => r.id === ref.id) && input.overrides.some((o) => o.recurringId === ref.id && o.originalDate === ref.date && o.paid && !o.skip);
  }
}

export const liveMatches = (input: PlanInput): StatementMatch[] => (input.matches ?? []).filter((m) => isLive(input, m));

/** The plan with a set of changes made (for working out what a second change does on top of the first). */
export function withWrites(input: PlanInput, s: WriteSet): PlanInput {
  const apply = <T extends { id: string }>(list: T[], put: T[] | undefined, gone: string[] | undefined): T[] => {
    const next = new Map(list.filter((x) => !gone?.includes(x.id)).map((x) => [x.id, x]));
    for (const x of put ?? []) next.set(x.id, x);
    return [...next.values()];
  };
  return {
    ...input,
    transactions: apply(input.transactions, s.transactions, s.remove?.transactions),
    debtPayments: apply(input.debtPayments, s.debtPayments, s.remove?.debtPayments),
    cheques: apply(input.cheques, s.cheques, undefined),
    overrides: apply(input.overrides, s.overrides, s.remove?.overrides),
    debtOverrides: apply(input.debtOverrides, s.debtOverrides, s.remove?.debtOverrides),
    debts: apply(input.debts, s.debts, undefined),
    matches: apply(input.matches ?? [], s.matches, s.remove?.matches),
  };
}

/**
 * Changes a saved link: to another record, or to none (`to` null), when the row is added as an item of its own
 * (a payment on a card or debt stays one: it is added as another payment).
 */
export function relink(input: PlanInput, m: StatementMatch, to: RecordRef | null, makeId: () => string): WriteSet | null {
  const undo = unlink(input, m);
  if (to) {
    const next = linkRow(withWrites(input, undo), m, to, { matchId: makeId(), importId: m.importId, makeId });
    if (!next) return null;
    return settle(undo, next);
  }
  const payment = m.ref.kind === 'payment' && m.cardId ? input.debtPayments.find((p) => p.id === m.ref.id) : undefined;
  if (payment) return joinWrites([undo, { debtPayments: [{ id: makeId(), debtId: payment.debtId, date: m.date, amount: m.amount, kind: 'regular', note: `Imported: ${m.description}`.slice(0, 200) }] }]);
  const item: Transaction = { id: makeId(), kind: m.kind, date: m.date, description: m.description, categoryId: null, amount: m.amount, note: '', source: 'import', importId: m.importId, planned: false, ...place(m) };
  return joinWrites([undo, { transactions: [item] }]);
}

/** Turns an item that was added from a statement into a match with a record the user already had. */
export function matchImported(input: PlanInput, t: Transaction, to: RecordRef, makeId: () => string): WriteSet | null {
  const gone: WriteSet = { remove: { transactions: [t.id] } };
  const link = linkRow(withWrites(input, gone), t, to, { matchId: makeId(), importId: t.importId ?? t.id, makeId });
  return link && joinWrites([gone, link]);
}

/** `then` on top of `first`: a record in both is saved as `then` has it. */
function settle(first: WriteSet, then: WriteSet): WriteSet {
  const keep = <T extends { id: string }>(a: T[] | undefined, b: T[] | undefined) => a?.filter((x) => !b?.some((y) => y.id === x.id));
  return joinWrites([
    { ...first, transactions: keep(first.transactions, then.transactions), debtPayments: keep(first.debtPayments, then.debtPayments), cheques: keep(first.cheques, then.cheques), overrides: keep(first.overrides, then.overrides), debtOverrides: keep(first.debtOverrides, then.debtOverrides) },
    then,
  ]);
}

/**
 * True when the statement is what said this record happened (it was still expected, or not there): a balance typed on
 * that day was read from the bank, so it already held it and the import never moved it.
 */
export function saidByStatement(input: Pick<PlanInput, 'matches'>, ref: MatchRef): boolean {
  return (input.matches ?? []).some((m) => {
    if (refKey(m.ref) !== refKey(ref)) return false;
    const was = JSON.parse(m.undo) as WriteSet;
    if (ref.kind === 'transaction') return !!was.transactions?.[0]?.planned;
    if (ref.kind === 'payment') return !!was.remove?.debtPayments?.includes(ref.id);
    if (ref.kind === 'cheque') return !!was.cheques?.[0] && was.cheques[0].status !== 'cleared';
    return !!was.remove?.overrides?.length || (!!was.overrides?.[0] && !was.overrides[0].paid);
  });
}

/** The links of one record. */
export const matchesOf = (input: PlanInput, ref: MatchRef): StatementMatch[] => liveMatches(input).filter((m) => refKey(m.ref) === refKey(ref));

/** The records a saved link can move to: near its date, not linked to another row. */
export function choicesFor(input: PlanInput, row: BankRow, except?: StatementMatch): MatchRecord[] {
  const taken = new Set(liveMatches(input).filter((m) => m.id !== except?.id).map((m) => refKey(m.ref)));
  return rankRecords(row, recordsBetween(input, addDays(row.date, -45), addDays(row.date, 45)), taken);
}
