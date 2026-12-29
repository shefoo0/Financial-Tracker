// "Paid from which account?" for every kind of payment: only the chosen account moves, and undo puts it back.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import Dashboard from '@/app/(tabs)/index';
import ChequesScreen from '@/app/cheques/index';
import { defaultSettings } from '@/data/defaults';
import type { Placed } from '@/engine/accounts';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { balanceHistory } from '@/engine/history';
import { totalBalanceAt } from '@/engine';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { card, loan } from '@/features/debts/testing/fixtures';
import { addDays, today } from '@/lib/dates';
import { newId } from '@/lib/id';
import { usePro } from '@/lib/pro';
import type { BackupData } from '@/data/repository';
import type { Cheque, ISODate } from '@/types';

import { resetRouterMock } from '../../../../test-support/expo-router-mock';
import { recurring, renderWithRepo, transaction } from '../../../../test-support/render';
import { setOccurrencePaid } from '../early';
import { markPaid } from '../markPaid';
import { incomeArrived, waitForAnswers } from '../waiting';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: jest.fn() }));

const T = today();
const due = addDays(T, 5);
const day = (d: ISODate) => Number(d.slice(8));
const cheque: Cheque = { id: 'q', payee: 'Landlord', amount: 1000, date: due, purpose: '', status: 'upcoming', seriesId: null, note: '' };
const seed = (since: ISODate): Partial<BackupData> => ({
  settings: { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: since },
  accounts: [{ id: 'sav', name: 'ADCB', type: 'bank', startingBalance: 300000, startingBalanceDate: since, archived: false, sort: 1, createdAt: since }],
  recurring: [
    recurring({ id: 'rent', name: 'Rent', kind: 'cost', amount: 1000, startDate: due, schedule: { type: 'monthly', day: day(due) } }),
    recurring({ id: 'pay', name: 'Salary', kind: 'income', amount: 1000, startDate: due, schedule: { type: 'monthly', day: day(due) } }),
  ],
  transactions: [transaction({ id: 'trip', description: 'Trip', kind: 'cost', amount: 1000, date: due, planned: true })],
  debts: [loan({ id: 'car', name: 'Car', balance: 100000, balanceDate: since, monthlyPayment: 1000, paymentDay: day(due) }), card({ id: 'v', name: 'Visa', balance: 0, balanceDate: since })],
  cheques: [cheque],
});
const KEYS = { bill: 'r-rent', income: 'r-pay', planned: 't-trip', loan: 'd-car', cheque: 'c-q' } as const;

beforeEach(() => {
  resetRouterMock();
  (usePro as jest.Mock).mockReturnValue({ isPro: true, loading: false });
});

describe.each([['typed in today', T], ['from ten days ago', addDays(T, -10)]])('with balances %s', (_, since) => {
  describe.each(Object.entries(KEYS))('%s', (kind, key) => {
    const places: [string, Placed, number[]][] = [
      ['the main account', { accountId: 'main' }, [1, 0, 0]],
      ['another bank account', { accountId: 'sav' }, [0, 1, 0]],
      ...(kind === 'bill' || kind === 'planned' ? [['a card', { cardId: 'v' }, [0, 0, 1]] as [string, Placed, number[]]] : []),
    ];
    it.each(places)('moves only %s, and undo puts it back', async (_name, place, moves) => {
      const { repo } = await renderWithRepo(<Text>x</Text>, seed(since));
      const see = async () => waitForAnswers(await repo.exportAll(), T);
      const now = async () => {
        const all = await see();
        return [...accountBalances(all, T).map((a) => a.balance), 0 - cardsOwed(all, T)[0].owed];
      };
      const before = await now();
      const row = listUpcoming(await see(), T, 20).find((u) => u.key.startsWith(key))!;
      const undo = await markPaid(repo, await see(), row.markPaid, T, newId, false, place);
      const sign = kind === 'income' ? 1000 : -1000;
      const expected = before.map((b, i) => b + (moves[i] ? sign : 0));
      expect(await now()).toEqual(expected);
      const all = await see();
      expect(totalBalanceAt(all, T)).toBe(expected.reduce((s, x) => s + x, 0));
      expect(balanceHistory(all, T, 1).at(-1)!.balance).toBe(totalBalanceAt(all, T));
      expect(listUpcoming(all, T, 20).some((u) => u.key === row.key)).toBe(false);
      await undo!();
      expect(await now()).toEqual(before);
    });
  });
});

it('salary that arrived goes into the chosen account; marking one payment unpaid takes it out of there again', async () => {
  const s = seed(addDays(T, -10));
  const salary = recurring({ id: 'pay', name: 'Salary', kind: 'income', amount: 1000, startDate: T, schedule: { type: 'monthly', day: day(T) } });
  const { repo } = await renderWithRepo(<Text>x</Text>, { ...s, recurring: [salary] });
  const see = async () => waitForAnswers(await repo.exportAll(), T);
  const now = async () => accountBalances(await see(), T).map((a) => a.balance);
  const plan = await see();
  await incomeArrived(repo, plan, plan.waiting![0], T, newId, false, { accountId: 'sav' });
  expect(await now()).toEqual([500000, 301000]);
  const existing = (await repo.listOverrides())[0];
  await setOccurrencePaid(repo, { item: salary, originalDate: T, existing, paid: false, today: T, makeId: newId });
  expect(await now()).toEqual([500000, 300000]);
  expect(await repo.listOverrides()).toEqual([]);
});

describe('on Home', () => {
  const only = (over: Partial<BackupData> = {}) => ({ ...seed(addDays(T, -10)), recurring: [], transactions: [], debts: [], ...over });

  it('a bill asks which account, says which one in the undo bar, and is taken from it', async () => {
    const s = seed(addDays(T, -10));
    const { repo } = await renderWithRepo(<Dashboard />, only({ cheques: [], recurring: [s.recurring![0]], debts: [s.debts![1]] }));
    await fireEvent.press(await screen.findByTestId('upcoming-paid-0'));
    expect(await screen.findByText('Paid from which account?')).toBeTruthy();
    expect(screen.getByText('Visa (card)')).toBeTruthy();
    expect(await repo.listOverrides()).toEqual([]);
    await fireEvent.press(screen.getByText('ADCB'));
    expect(await screen.findByText('Rent marked as paid from ADCB')).toBeTruthy();
    expect(await repo.listOverrides()).toMatchObject([{ paid: true, accountId: 'sav' }]);
  });

  it('one that already has its account is taken from there without asking', async () => {
    const { repo } = await renderWithRepo(<Dashboard />, only({ cheques: [{ ...cheque, accountId: 'sav' }] }));
    await fireEvent.press(await screen.findByTestId('upcoming-paid-0'));
    expect(await screen.findByText('Cheque to Landlord marked as cleared from ADCB')).toBeTruthy();
    expect(accountBalances(await repo.exportAll(), T).map((a) => a.balance)).toEqual([500000, 299000]);
  });

  it('with one account there is nothing to ask', async () => {
    const { repo } = await renderWithRepo(<Dashboard />, only({ accounts: [] }));
    await fireEvent.press(await screen.findByTestId('upcoming-paid-0'));
    expect(await screen.findByText('Cheque to Landlord marked as cleared')).toBeTruthy();
    expect((await repo.listCheques())[0].accountId).toBeUndefined();
  });
});

it('the cheque list asks too', async () => {
  const { repo } = await renderWithRepo(<ChequesScreen />, seed(addDays(T, -10)));
  await fireEvent.press(await screen.findByTestId('cheque-clear-0'));
  await fireEvent.press(await screen.findByText('ADCB'));
  await waitFor(async () => expect((await repo.listCheques())[0]).toMatchObject({ status: 'cleared', accountId: 'sav' }));
});
