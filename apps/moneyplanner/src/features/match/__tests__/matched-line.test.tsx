// The card's statement and the match on each record: seen, changed, and undone from the screen.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import DebtScreen from '@/app/debts/[id]';
import TransactionScreen from '@/app/transaction/[id]';
import { defaultSettings } from '@/data/defaults';
import { statementDateFor } from '@/engine';
import { card } from '@/features/debts/testing/fixtures';
import { addDays, today } from '@/lib/dates';

import { params, resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { renderWithRepo, transaction } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: true, loading: false }) }));

const settings = { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: addDays(today(), -90) };
beforeEach(resetRouterMock);

it('a card statement says it is paid, by which account, and what it was for', async () => {
  const dueDay = Number(addDays(today(), 15).slice(8));
  const closeDay = Number(addDays(today(), -5).slice(8));
  const visa = card({ id: 'v', name: 'Visa', balance: 0, balanceDate: addDays(today(), -80), statementDay: closeDay, dueDay });
  expect(statementDateFor(visa, addDays(today(), 15))).toBe(addDays(today(), -5));
  params.current = { id: 'v' };
  const paid = { id: 'p', debtId: 'v', date: addDays(today(), -2), amount: 30000, kind: 'regular' as const, note: '', accountId: 'sav' };
  await renderWithRepo(<DebtScreen />, {
    settings, debts: [visa], debtPayments: [paid],
    accounts: [{ id: 'sav', name: 'ADCB', type: 'bank', startingBalance: 0, startingBalanceDate: addDays(today(), -90), archived: false, sort: 1, createdAt: today() }],
    transactions: [
      transaction({ id: 'a', description: 'Ikea', kind: 'cost', amount: 30000, date: addDays(today(), -8), cardId: 'v' }),
      transaction({ id: 'b', description: 'Noon', kind: 'cost', amount: 4500, date: addDays(today(), -1), cardId: 'v' }),
    ],
    matches: [{ id: 'm', importId: 'i', date: paid.date, description: 'VISA PAYMENT', amount: 30000, kind: 'cost', accountId: 'sav', ref: { kind: 'payment', id: 'p' }, undo: JSON.stringify({ debtPayments: [paid] }) }],
  });
  expect((await screen.findByTestId('card-statement-total')).props.children).toBe('AED 300.00');
  expect(screen.getByLabelText(/^Matched with VISA PAYMENT.*the ADCB statement$/)).toBeTruthy();
  expect(screen.getByTestId('card-statement-state')).toHaveTextContent('✓ Paid and closed');
  expect(screen.getByText('What it was for (1)')).toBeTruthy();
  expect(screen.getByTestId('card-statement-next').props.children).toBe('AED 45.00');
  await fireEvent.press(screen.getByTestId('card-statement-later'));
  expect(screen.getByLabelText(/^Noon/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('card-statement-item-0'));
  expect(router.push).toHaveBeenCalledWith('/transaction/b');
});

it('a matched item shows its statement row; "Not matched" puts it back and adds the row', async () => {
  params.current = { id: 'a' };
  const day = addDays(today(), -8);
  const before = transaction({ id: 'a', description: 'Ikea', kind: 'cost', amount: 30000, date: day });
  const { repo } = await renderWithRepo(<TransactionScreen />, {
    settings, transactions: [{ ...before, amount: 31000 }],
    matches: [{ id: 'm', importId: 'i', date: day, description: 'IKEA DFC', amount: 31000, kind: 'cost', ref: { kind: 'transaction', id: 'a' }, undo: JSON.stringify({ transactions: [before] }) }],
  });
  await fireEvent.press(await screen.findByTestId('matched-change-0'));
  await fireEvent.press(await screen.findByTestId('match-none'));
  await fireEvent.press(screen.getByTestId('match-save'));
  await waitFor(async () => expect(await repo.listMatches()).toEqual([]));
  expect(await repo.listTransactions()).toEqual(expect.arrayContaining([before, expect.objectContaining({ description: 'IKEA DFC', amount: 31000, source: 'import' })]));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
});

it('an imported item can be matched with a record later', async () => {
  params.current = { id: 'imp' };
  const day = addDays(today(), -3);
  const { repo } = await renderWithRepo(<TransactionScreen />, {
    settings,
    transactions: [transaction({ id: 'imp', description: 'CHQ 12', kind: 'cost', amount: 90000, date: day, source: 'import', importId: 'i' })],
    cheques: [{ id: 'c', payee: 'School', amount: 90000, date: day, purpose: '', status: 'upcoming', seriesId: null, note: '' }],
  });
  await fireEvent.press(await screen.findByTestId('match-imported'));
  await fireEvent.press(await screen.findByLabelText(/^Cheque to School/));
  await fireEvent.press(screen.getByTestId('match-save'));
  await waitFor(async () => expect((await repo.listCheques())[0].status).toBe('cleared'));
  expect(await repo.listTransactions()).toEqual([]);
  expect((await repo.listMatches())[0]).toMatchObject({ importId: 'i', ref: { kind: 'cheque', id: 'c' } });
});
