// Linking statement rows with records: what each link saves, and that undoing it puts everything back.
import { defaultSettings } from '@/data/defaults';
import { chq, dpay, ovr, rec, txn } from '@/data/memory/repository-contract';
import { accountBalances } from '@/engine/balances';
import { loan } from '@/features/debts/testing/fixtures';
import type { PlanInput } from '@/types';

import { choicesFor, isLive, likeness, linkRow, matchImported, matchesOf, rankRecords, recordsBetween, refKey, relink, unlink, withWrites, type BankRow, type RecordRef } from '../records';

const plan = (over: Partial<PlanInput> = {}): PlanInput => ({
  settings: { ...defaultSettings(), startingBalance: 1_000_000, startingBalanceDate: '2026-01-01' },
  categories: [], overrides: [], debtOverrides: [], categoryGroups: [], budgets: [], goals: [], goalMoves: [], balanceSnapshots: [], matches: [],
  accounts: [{ id: 'adcb', name: 'ADCB', type: 'bank', startingBalance: 1_000_000, startingBalanceDate: '2026-01-01', archived: false, sort: 1, createdAt: '2026-01-01' }],
  recurring: [rec({ schedule: { type: 'monthly', day: 5 } })],
  transactions: [txn(), txn({ id: 'soon', description: 'New tyres', date: '2026-03-20', amount: 90000, planned: true })],
  debts: [loan({ id: 'd-loan', balanceDate: '2026-01-01' })],
  debtPayments: [dpay()],
  cheques: [chq()],
  ...over,
});
let n = 0;
const ids = () => ({ matchId: `m${++n}`, importId: 'i1', makeId: () => `new${++n}` });
const row = (over: Partial<BankRow> = {}): BankRow => ({ date: '2026-03-06', description: 'POS LUNCH DUBAI', amount: 4550, kind: 'cost', accountId: 'adcb', ...over });
const lists = ({ transactions, debtPayments, cheques, overrides, debtOverrides, matches }: PlanInput) => ({ transactions, debtPayments, cheques, overrides, debtOverrides, matches });

const CASES: [string, BankRow, RecordRef][] = [
  ['a saved item', row(), { kind: 'transaction', id: 't1' }],
  ['a planned item', row({ date: '2026-03-22', description: 'TYRE SHOP', amount: 95000 }), { kind: 'transaction', id: 'soon' }],
  ['a logged payment', row({ date: '2026-03-02', amount: 150100 }), { kind: 'payment', id: 'p1' }],
  ['a loan payment that is due', row({ date: '2026-04-16', amount: 300000 }), { kind: 'due', id: 'd-loan', date: '2026-04-15' }],
  ['a loan payment that came a month late', row({ date: '2026-05-02', amount: 300000 }), { kind: 'due', id: 'd-loan', date: '2026-04-15' }],
  ['a cheque', row({ date: '2026-04-03', description: 'CHQ 000123', amount: 500000 }), { kind: 'cheque', id: 'c1' }],
  ['a recurring payment', row({ date: '2026-03-07', description: 'LANDLORD', amount: 510000 }), { kind: 'occurrence', id: 'r1', date: '2026-03-05' }],
];

describe('linkRow', () => {
  it.each(CASES)('links %s once, on the statement\'s account, and undoing it puts everything back', (_name, bank, ref) => {
    const before = plan();
    const after = withWrites(before, linkRow(before, bank, ref, ids())!);
    expect(after.matches).toHaveLength(1);
    expect(isLive(after, after.matches![0])).toBe(true);
    // The bank's amount left the statement's account, once.
    const adcb = (p: PlanInput) => accountBalances(p, '2026-05-10').find((a) => a.id === 'adcb')!.balance;
    expect(adcb(before) - adcb(after)).toBe(bank.amount);
    expect(lists(withWrites(after, unlink(after, after.matches![0])))).toEqual(lists(before));
  });

  it('keeps changes made to the record since when the match is undone', () => {
    const before = plan();
    let after = withWrites(before, linkRow(before, row({ amount: 5000 }), { kind: 'transaction', id: 't1' }, ids())!);
    after = { ...after, transactions: after.transactions.map((t) => (t.id === 't1' ? { ...t, note: 'with Sara', categoryId: 'fun' } : t)) };
    const back = withWrites(after, unlink(after, after.matches![0]));
    expect(back.transactions.find((t) => t.id === 't1')).toEqual({ ...txn(), note: 'with Sara', categoryId: 'fun' });
  });

  it('does not bring a deleted record back, and its link no longer counts', () => {
    const linked = withWrites(plan(), linkRow(plan(), row(), { kind: 'transaction', id: 't1' }, ids())!);
    const gone = { ...linked, transactions: linked.transactions.filter((t) => t.id !== 't1') };
    expect(isLive(gone, gone.matches![0])).toBe(false);
    expect(withWrites(gone, unlink(gone, gone.matches![0])).transactions.some((t) => t.id === 't1')).toBe(false);
  });

  it('a payment marked paid before keeps its own override, and the card statement never changes which bank paid', () => {
    const before = plan({ overrides: [ovr({ originalDate: '2026-03-05', newDate: null, newAmount: null })], debtPayments: [dpay({ accountId: 'adcb' })] });
    const paid = withWrites(before, linkRow(before, row({ date: '2026-03-05', amount: 500000 }), { kind: 'occurrence', id: 'r1', date: '2026-03-05' }, ids())!);
    expect(paid.overrides).toEqual([{ id: 'o1', recurringId: 'r1', originalDate: '2026-03-05', skip: false, paid: true, newDate: null, newAmount: null, accountId: 'adcb' }]);
    const card = withWrites(before, linkRow(before, row({ kind: 'income', cardId: 'visa', accountId: null, amount: 150000 }), { kind: 'payment', id: 'p1' }, ids())!);
    expect(card.debtPayments[0].accountId).toBe('adcb');
  });

  it('is null for a record that is gone', () => {
    for (const kind of ['transaction', 'payment', 'cheque', 'occurrence', 'due'] as const) expect(linkRow(plan(), row(), { kind, id: 'x', date: '2026-01-01' }, ids())).toBeNull();
  });
});

describe('relink', () => {
  it('moves a link to another record: the first is as before, the second is linked', () => {
    const before = plan();
    const linked = withWrites(before, linkRow(before, row({ date: '2026-04-03', amount: 500000 }), { kind: 'occurrence', id: 'r1', date: '2026-04-05' }, ids())!);
    const m = linked.matches![0];
    const moved = withWrites(linked, relink(linked, m, { kind: 'cheque', id: 'c1' }, () => `new${++n}`)!);
    expect(moved.overrides).toEqual([]);
    expect(moved.cheques[0]).toMatchObject({ status: 'cleared', movesOn: '2026-04-03', accountId: 'adcb' });
    expect(moved.matches).toHaveLength(1);
    expect(matchesOf(moved, { kind: 'cheque', id: 'c1' })).toHaveLength(1);
  });

  it('to nothing: the row becomes an item of its own, which can be matched again', () => {
    const before = plan();
    const linked = withWrites(before, linkRow(before, row(), { kind: 'transaction', id: 't1' }, ids())!);
    const alone = withWrites(linked, relink(linked, linked.matches![0], null, () => 'own')!);
    expect(alone.matches).toEqual([]);
    const own = alone.transactions.find((t) => t.id === 'own')!;
    expect(own).toMatchObject({ date: '2026-03-06', amount: 4550, source: 'import', accountId: 'adcb', planned: false });
    const again = withWrites(alone, matchImported(alone, own, { kind: 'transaction', id: 't1' }, () => `new${++n}`)!);
    expect(again.transactions.map((t) => t.id).sort()).toEqual(['soon', 't1']);
    expect(again.matches).toHaveLength(1);
  });

  it('a card payment that is not the matched one is logged as another payment', () => {
    const before = plan();
    const linked = withWrites(before, linkRow(before, row({ kind: 'income', accountId: null, cardId: 'visa', amount: 150000 }), { kind: 'payment', id: 'p1' }, ids())!);
    const alone = withWrites(linked, relink(linked, linked.matches![0], null, () => 'other')!);
    expect(alone.debtPayments).toEqual([dpay(), expect.objectContaining({ id: 'other', debtId: 'd-loan', amount: 150000 })]);
    expect(alone.transactions).toHaveLength(2);
  });
});

describe('suggestions', () => {
  it('puts the same amount first, never money in for money out, and leaves out what is already linked', () => {
    const p = plan();
    const bank = row({ date: '2026-04-02', description: 'CHQ 000123', amount: 500000 });
    expect(refKey(choicesFor(p, bank)[0].ref)).toBe('cheque:c1');
    expect(likeness(bank, choicesFor(p, bank)[0])).toBe('same amount, 1 day apart');
    const linked = withWrites(p, linkRow(p, bank, { kind: 'cheque', id: 'c1' }, ids())!);
    expect(choicesFor(linked, bank).some((r) => refKey(r.ref) === 'cheque:c1')).toBe(false);
    expect(choicesFor(linked, bank, linked.matches![0]).some((r) => refKey(r.ref) === 'cheque:c1')).toBe(true);
    expect(rankRecords({ ...bank, kind: 'income' }, recordsBetween(p, '2026-01-01', '2026-12-31'))).toEqual([]);
  });

  it('knows every kind of record, not imported items or cancelled cheques', () => {
    const p = plan({ transactions: [txn(), txn({ id: 'imp', source: 'import' })], cheques: [chq(), chq({ id: 'c2', status: 'cancelled' })] });
    const found = recordsBetween(p, '2026-03-01', '2026-04-30').map((r) => refKey(r.ref));
    expect(found).toEqual(expect.arrayContaining(['transaction:t1', 'payment:p1', 'due:d-loan:2026-04-15', 'cheque:c1', 'occurrence:r1:2026-03-05']));
    expect(found).not.toContain('transaction:imp');
    expect(found).not.toContain('cheque:c2');
  });
});
