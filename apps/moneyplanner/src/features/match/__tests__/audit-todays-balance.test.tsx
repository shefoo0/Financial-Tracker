// Audit 2026-12-29: each of these was a bug a user would see on a day they typed their balance.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import ChequeScreen from '@/app/cheques/[id]';
import TransactionScreen from '@/app/transaction/[id]';
import { defaultSettings } from '@/data/defaults';
import { addDays, today } from '@/lib/dates';

import { params, resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { renderWithRepo, transaction } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: true, loading: false }) }));

beforeEach(resetRouterMock);
afterEach(() => jest.restoreAllMocks());

// AED 10,000 typed today, then Groceries 120 recorded by hand: 9,880. The ADCB statement had the same purchase as an item.
it('"Match with a record" on an imported item gives the main account its money back when ADCB paid', async () => {
  params.current = { id: 'imp' };
  const { repo } = await renderWithRepo(<TransactionScreen />, {
    settings: { ...defaultSettings(), onboarded: true, startingBalance: 988_000, startingBalanceDate: today() },
    accounts: [{ id: 'adcb', name: 'ADCB', type: 'bank', startingBalance: 500_000, startingBalanceDate: addDays(today(), -20), archived: false, sort: 1, createdAt: today() }],
    transactions: [
      transaction({ id: 'hand', description: 'Groceries', kind: 'cost', amount: 12_000, date: today() }),
      transaction({ id: 'imp', description: 'CARREFOUR DUBAI', kind: 'cost', amount: 12_000, date: today(), source: 'import', importId: 'i', accountId: 'adcb' }),
    ],
  });
  await fireEvent.press(await screen.findByTestId('match-imported'));
  await fireEvent.press(await screen.findByLabelText(/^Groceries/));
  await fireEvent.press(screen.getByTestId('match-save'));
  await waitFor(async () => expect((await repo.listTransactions()).map((t) => [t.id, t.accountId])).toEqual([['hand', 'adcb']]));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect((await repo.getSettings()).startingBalance).toBe(1_000_000);
});

// AED 10,000 typed today, then a cheque of 2,000 cleared today: 8,000. Deleting a one-time item gives its money back too.
it('deleting a cheque cleared today puts its money back into the balance', async () => {
  params.current = { id: 'c' };
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Delete')?.onPress?.());
  const { repo } = await renderWithRepo(<ChequeScreen />, {
    settings: { ...defaultSettings(), onboarded: true, startingBalance: 800_000, startingBalanceDate: today() },
    cheques: [{ id: 'c', payee: 'School', amount: 200_000, date: today(), purpose: '', status: 'cleared', seriesId: null, note: '' }],
  });
  await fireEvent.press(await screen.findByTestId('cheque-delete'));
  await waitFor(async () => expect(await repo.listCheques()).toEqual([]));
  expect((await repo.getSettings()).startingBalance).toBe(1_000_000);
});

// AED 8,000 typed today from the bank's app, after the cheque had gone out; its statement row was then matched with the cheque.
it('deleting a cheque matched with a statement row of today does not add money to the balance', async () => {
  params.current = { id: 'c' };
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Delete')?.onPress?.());
  const cheque = { id: 'c', payee: 'School', amount: 200_000, date: today(), purpose: '', status: 'cleared' as const, seriesId: null, note: '' };
  const { repo } = await renderWithRepo(<ChequeScreen />, {
    settings: { ...defaultSettings(), onboarded: true, startingBalance: 800_000, startingBalanceDate: today() },
    cheques: [cheque],
    matches: [{ id: 'm', importId: 'i', date: today(), description: 'CHEQUE 000123', amount: 200_000, kind: 'cost', ref: { kind: 'cheque', id: 'c' }, undo: JSON.stringify({ cheques: [{ ...cheque, status: 'upcoming' }] }) }],
  });
  await fireEvent.press(await screen.findByTestId('cheque-delete'));
  await waitFor(async () => expect(await repo.listCheques()).toEqual([]));
  expect((await repo.getSettings()).startingBalance).toBe(800_000);
});
