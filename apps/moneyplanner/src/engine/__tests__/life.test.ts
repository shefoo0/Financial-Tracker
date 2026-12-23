// Everyday money situations at the engine level (2026-12): each amount must count once, on the day it moved.
import { forecast } from '../forecast';
import { totalBalanceAt } from '../balances';
import { card, cheque, income, input, loan, pay, settings } from '../test-fixtures';
import type { Transaction } from '@/types';
const tx = (o: Partial<Transaction>): Transaction => ({ id: 't', kind: 'cost', date: '2026-02-10', description: 'x', categoryId: null, amount: 1000, note: '', source: 'manual', importId: null, planned: false, ...o });
const S = settings({ startingBalance: 1000000 });
const T = '2026-02-20';
const bal = (o: object, d = T) => totalBalanceAt(input({ settings: S, ...o }), d);
const ov = (o: object) => ({ id: 'o', recurringId: 'inc', originalDate: '2026-02-25', skip: false, newDate: null, newAmount: null, paid: false, ...o });
const rec = [income(500000)]; // 25 Jan already in
it('late salary moved later', () => { const o = { recurring: rec, overrides: [ov({ newDate: '2026-03-02' })] }; expect([bal(o, '2026-02-26'), bal(o, '2026-03-02')]).toEqual([1500000, 2000000]); });
it('short salary', () => expect(bal({ recurring: rec, overrides: [ov({ newAmount: 300000, paid: true })] }, '2026-02-26')).toBe(1800000));
it('salary in two parts', () => expect(bal({ recurring: rec, overrides: [ov({ newAmount: 300000, paid: true })], transactions: [tx({ kind: 'income', amount: 200000, date: '2026-02-27' })] }, '2026-02-28')).toBe(2000000));
it('unpaid leave month skipped', () => expect(bal({ recurring: rec, overrides: [ov({ skip: true })] }, '2026-02-28')).toBe(1500000));
it('refund', () => expect(bal({ transactions: [tx({}), tx({ id: 'r', kind: 'income' })] })).toBe(1000000));
it('refund on card', () => expect(bal({ debts: [card({ balance: 0 })], transactions: [tx({ cardId: 'C1' }), tx({ id: 'r', kind: 'income', cardId: 'C1' })] })).toBe(1000000));
it('card purchase and payment count once', () => { const o = { debts: [card({ balance: 0 })], transactions: [tx({ cardId: 'C1', amount: 7000, date: '2026-01-20' })] }; expect(bal(o)).toBe(993000); expect(bal({ ...o, debtPayments: [pay({ debtId: 'C1', amount: 7000, date: '2026-02-05' })] })).toBe(993000); });
it('card part payment counts once', () => expect(bal({ debts: [card({ balance: 7000 })], debtPayments: [pay({ debtId: 'C1', amount: 3000, kind: 'partial', date: '2026-02-05' })] })).toBe(993000));
it('bounced cheque and replacement', () => expect(bal({ cheques: [cheque({ id: 'a', date: '2026-02-01', amount: 5000, status: 'cancelled' }), cheque({ id: 'b', date: '2026-02-15', amount: 5000 })] })).toBe(995000));
it('loan part paid in its month then the rest', () => expect(bal({ debts: [loan({ balance: 5000000, balanceDate: '2026-02-01' })], debtPayments: [pay({ amount: 10000, kind: 'partial', date: '2026-02-10' })] })).toBe(970000));
it('extra loan payment is on top', () => expect(bal({ debts: [loan({ balance: 5000000, balanceDate: '2026-02-01' })], debtPayments: [pay({ amount: 10000, kind: 'extra', date: '2026-02-10' })] })).toBe(960000));
it('forecast and balance agree', () => { const i = input({ settings: S, recurring: rec, debts: [loan(), card()], cheques: [cheque({ date: '2026-02-03', status: 'cleared' })] }); expect(forecast(i, { today: T }).balanceAsOf).toBe(totalBalanceAt(i, T)); });
