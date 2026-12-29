// Money that comes or goes before its due date: it is dated the day it happened, so today's balance moves at once.
import type { Repository, WriteSet } from '@/data/repository';
import { accountBalances } from '@/engine/balances';
import { accountOf, cardOf, placeOfOccurrence, startOf } from '@/engine/accounts';
import { applyOverridePatch, type OverrideAction } from '@/features/items/overrides';
import { dueAgain, payDue, withoutPayment } from '@/features/debts/cardDue';
import { saidByStatement } from '@/features/match/records';
import { compareDates } from '@/lib/dates';
import { MAIN_ACCOUNT_ID, type Cheque, type DebtPayment, type Fils, type ISODate, type OccurrenceOverride, type PlanInput, type RecurringItem, type Transaction } from '@/types';

interface Place {
  accountId?: string | null;
  cardId?: string | null;
}

/**
 * A known balance holds everything up to the end of its day, so money that moves later on that same day is added to the
 * balance itself. Does nothing when the balance is from an earlier day (the item's date then does the work).
 * `net` is what the bank account gains; on a card it is what the card owes less.
 */
export async function addToTodaysBalance(repo: Repository, place: Place, date: ISODate, net: Fils): Promise<void> {
  if (place.cardId) {
    const card = (await repo.listDebts()).find((d) => d.id === place.cardId && d.type === 'card' && !d.archived);
    if (card && card.type === 'card') {
      if (compareDates(date, card.balanceDate) <= 0) await repo.upsertDebt({ ...card, balance: card.balance - net });
      return;
    }
  }
  const account = place.accountId && place.accountId !== MAIN_ACCOUNT_ID ? (await repo.listAccounts()).find((a) => a.id === place.accountId) : undefined;
  if (account) {
    if (compareDates(date, account.startingBalanceDate) <= 0) await repo.upsertAccount({ ...account, startingBalance: account.startingBalance + net });
    return;
  }
  const s = await repo.getSettings();
  if (compareDates(date, s.startingBalanceDate) > 0) return;
  const balance = s.startingBalance + net;
  await repo.updateSettings({ startingBalance: balance });
  // The balance chart starts from this day's snapshot when there is one.
  const snapshot = (await repo.listBalanceSnapshots()).find((x) => x.date === s.startingBalanceDate);
  if (snapshot) await repo.upsertBalanceSnapshot({ ...snapshot, balance: snapshot.balance + net });
}

export interface BalanceMove extends Place {
  net: Fils;
}

/** `addToTodaysBalance` for several moves, as changes to save together with the records that cause them. */
export function todaysBalanceWrites(input: PlanInput, moves: BalanceMove[], date: ISODate): WriteSet {
  const debts = new Map(input.debts.map((d) => [d.id, d]));
  const accounts = new Map((input.accounts ?? []).map((a) => [a.id, a]));
  const changed = { debts: new Set<string>(), accounts: new Set<string>() };
  let main = 0;
  for (const m of moves) {
    const card = m.cardId ? debts.get(m.cardId) : undefined;
    if (card?.type === 'card' && !card.archived) {
      if (compareDates(date, card.balanceDate) > 0) continue;
      debts.set(card.id, { ...card, balance: card.balance - m.net });
      changed.debts.add(card.id);
      continue;
    }
    const account = m.accountId && m.accountId !== MAIN_ACCOUNT_ID ? accounts.get(m.accountId) : undefined;
    if (account) {
      if (compareDates(date, account.startingBalanceDate) > 0) continue;
      accounts.set(account.id, { ...account, startingBalance: account.startingBalance + m.net });
      changed.accounts.add(account.id);
    } else if (compareDates(date, input.settings.startingBalanceDate) <= 0) main += m.net;
  }
  const snapshot = (input.balanceSnapshots ?? []).find((x) => x.date === input.settings.startingBalanceDate);
  return {
    ...(changed.debts.size ? { debts: [...changed.debts].map((id) => debts.get(id)!) } : {}),
    ...(changed.accounts.size ? { accounts: [...changed.accounts].map((id) => accounts.get(id)!) } : {}),
    ...(main !== 0 ? { settings: { startingBalance: input.settings.startingBalance + main }, ...(snapshot ? { balanceSnapshots: [{ ...snapshot, balance: snapshot.balance + main }] } : {}) } : {}),
  };
}

export const signed = (x: { kind: 'income' | 'cost'; amount: Fils }): Fils => (x.kind === 'income' ? x.amount : -x.amount);

async function write(repo: Repository, action: OverrideAction) {
  if (action.type === 'upsert') await repo.upsertOverride(action.override);
  else if (action.type === 'delete') await repo.deleteOverride(action.id);
}

/**
 * Marks one payment of a recurring item paid or unpaid. Paid before its date, it moves to today; unpaid, back to its
 * due date. `inBalance`: the user said the balance they typed today already holds it. `place`: the account or card the
 * user said it was paid from (its own when left out); marked unpaid, that is forgotten.
 */
export async function setOccurrencePaid(
  repo: Repository,
  args: { item: RecurringItem; originalDate: ISODate; existing: OccurrenceOverride | undefined; paid: boolean; today: ISODate; makeId: () => string; inBalance?: boolean; place?: Place },
): Promise<OverrideAction> {
  const { item, originalDate, existing, paid, today } = args;
  const date = existing?.newDate ?? originalDate;
  const net = signed({ kind: item.kind, amount: existing?.newAmount ?? item.amount });
  const early = paid && compareDates(date, today) > 0;
  // Received or paid ahead of its due date, and that is now taken back.
  const back = !paid && !!existing?.paid && !!existing.newDate && compareDates(existing.newDate, originalDate) < 0 && compareDates(existing.newDate, today) <= 0;
  const chosen = paid ? args.place : { accountId: null, cardId: null };
  const action = applyOverridePatch(existing, { recurringId: item.id, originalDate }, { paid, ...(chosen ? { accountId: chosen.accountId, cardId: chosen.cardId } : {}), ...(early ? { newDate: today } : back ? { newDate: null } : {}) }, args.makeId);
  await write(repo, action);
  if (paid && !args.inBalance && compareDates(date, today) >= 0) await addToTodaysBalance(repo, args.place ?? placeOfOccurrence(item, existing), today, net);
  const said = !paid && saidByStatement({ matches: await repo.listMatches() }, { kind: 'occurrence', id: item.id, date: originalDate });
  if (!said && (back || (!paid && existing?.paid && date === today))) await addToTodaysBalance(repo, placeOfOccurrence(item, existing), date, -net);
  return action;
}

/**
 * Marks a cheque cleared: its money leaves the balance today, whatever the date on it. `inBalance`: the user said the
 * balance they set already had it taken off. `place`: the account it left, when it is not the cheque's own. Returns an undo.
 */
export async function clearCheque(repo: Repository, cheque: Cheque, today: ISODate, inBalance = false, place?: Place): Promise<() => Promise<void>> {
  const accountId = place ? place.accountId : cheque.accountId;
  const start = startOf(accountId ?? MAIN_ACCOUNT_ID, { settings: await repo.getSettings(), accounts: await repo.listAccounts() }).date;
  // As saved: the loaded plan gives one that is due another day.
  const { movesOn: _, ...saved } = cheque;
  const day = inBalance && compareDates(start, today) < 0 && compareDates(start, cheque.date) >= 0 ? start : today;
  const ahead = compareDates(cheque.date, today) > 0;
  await repo.upsertCheques([{ ...saved, status: 'cleared', ...(place ? { accountId } : {}), ...(ahead ? { date: today } : day !== cheque.date ? { movesOn: day } : {}) }]);
  if (!inBalance) await addToTodaysBalance(repo, { accountId }, today, -cheque.amount);
  return async () => {
    await repo.upsertCheques([saved]);
    if (!inBalance) await addToTodaysBalance(repo, { accountId }, today, cheque.amount);
  };
}

/**
 * The part of an item dated today that a balance typed today does not hold yet: what the user records now is new.
 * A statement row is not: it had happened when the balance was typed, so importing it never moved the balance.
 */
const newToday = (t: Transaction | null, today: ISODate): Fils => (t && t.date === today && !t.planned && !t.transferId && t.source !== 'import' ? signed(t) : 0);

/** Saves (`next`) or deletes (`next` null) a one-time item, so that one dated today moves a balance typed today as well. */
export async function saveOneTime(repo: Repository, next: Transaction | null, before: Transaction | null, today: ISODate): Promise<void> {
  if (before?.transferId) return saveTransferSide(repo, next, before);
  const matches = before ? await repo.listMatches() : [];
  if (next) await repo.upsertTransaction(next);
  else if (before) await repo.deleteTransaction(before.id);
  // One the statement said happened never moved the balance.
  const said = before ? saidByStatement({ matches }, { kind: 'transaction', id: before.id }) : false;
  const was = said ? 0 : newToday(before, today);
  const is = said ? 0 : newToday(next, today);
  if (before && was) await addToTodaysBalance(repo, before, today, -was);
  if (next && is) await addToTodaysBalance(repo, next, today, is);
}

/**
 * A move between accounts has two sides and both must agree, or money appears or disappears: the other side gets the
 * new amount (and the new date, note and "planned" when they were the same), and goes with a deleted one. A side read
 * from a bank statement stays as an ordinary item: it is on that statement.
 */
async function saveTransferSide(repo: Repository, next: Transaction | null, before: Transaction): Promise<void> {
  const other = (await repo.listTransactions()).find((t) => t.transferId === before.transferId && t.id !== before.id);
  if (next) {
    const same = other && { ...other, amount: next.amount, planned: next.planned, date: other.date === before.date ? next.date : other.date, note: other.note === before.note ? next.note : other.note };
    await repo.upsertTransactions(same ? [next, same] : [next]);
    return;
  }
  await repo.deleteTransaction(before.id);
  if (other?.source === 'manual') await repo.deleteTransaction(other.id);
  else if (other) await repo.upsertTransaction({ ...other, transferId: null });
}

/**
 * The same for a payment in a debt's log (it leaves the account it was paid from). `before`: the payment as it was, when
 * it is changed. `due`: the due payment the user said a regular one is for; left out, the engine works it out.
 */
export async function saveDebtPayment(repo: Repository, p: DebtPayment, action: 'add' | 'delete', today: ISODate, before?: DebtPayment, due?: ISODate | null): Promise<void> {
  const input = await repo.exportAll();
  // Read from a statement: a balance typed that day already had it.
  const moves = (x: DebtPayment | undefined): x is DebtPayment => !!x && x.date === today && !IMPORTED.test(p.note) && !saidByStatement(input, { kind: 'payment', id: p.id });
  const place = (x: DebtPayment, net: Fils): BalanceMove => ({ accountId: x.accountId, net });
  // What it was said to pay is due again when it goes, or when it is changed and not said to pay it any more.
  const again = dueAgain(input, p.id);
  // The user said which due payment it is for.
  const said = action === 'add' && p.kind === 'regular' && due ? payDue(withoutPayment(input, p.id), p, due).writes : null;
  await repo.applyWrites({
    debtOverrides: [...(again.debtOverrides ?? []).filter((o) => !said?.remove?.debtOverrides?.includes(o.id)), ...(said?.debtOverrides ?? [])],
    remove: { debtOverrides: [...(again.remove?.debtOverrides ?? []), ...(said?.remove?.debtOverrides ?? [])], ...(action === 'delete' ? { debtPayments: [p.id] } : {}) },
    ...(action === 'add' ? { debtPayments: said?.debtPayments ?? [p] } : {}),
    ...todaysBalanceWrites(input, [...(moves(before) ? [place(before, before.amount)] : []), ...(moves(p) ? [place(p, action === 'add' ? -p.amount : p.amount)] : [])], today),
  });
}

/** How the note of a card payment that an import logged starts. */
const IMPORTED = /^Imported: /;

/** True when the balance of the item's account was typed in today: only the user knows whether it holds the item. */
export function balanceIsFromToday(input: PlanInput, place: Place, today: ISODate): boolean {
  if (place.cardId && cardOf(place, input)) return false;
  return startOf(accountOf(place, input), input).date === today;
}

/**
 * Runs a change to a debt (new figures, paid off, opened again) without moving the bank balances: the payments made
 * so far stay paid even when the debt no longer lists them.
 */
export async function keepBankBalances(repo: Repository, today: ISODate, change: () => Promise<void>): Promise<void> {
  const load = async () => repo.exportAll();
  const before = accountBalances(await load(), today);
  await change();
  const after = accountBalances(await load(), today);
  for (const a of before) {
    const diff = a.balance - (after.find((x) => x.id === a.id)?.balance ?? a.balance);
    // Straight into the known balance, whatever its date.
    if (diff !== 0) await addToTodaysBalance(repo, { accountId: a.id }, '0000-01-01', diff);
  }
}
