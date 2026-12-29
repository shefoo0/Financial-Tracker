// Paying a card from a chosen bank account: the amount due is filled in, and paying it closes what is owed.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import DebtScreen from '@/app/debts/[id]';
import { defaultSettings } from '@/data/defaults';
import { accountBalances, cardsOwed } from '@/engine/balances';
import { addDays, today } from '@/lib/dates';
import { usePro } from '@/lib/pro';

import { params, resetRouterMock } from '../../../../test-support/expo-router-mock';
import { renderWithRepo } from '../../../../test-support/render';
import { card } from '../testing/fixtures';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: jest.fn() }));

const from = addDays(today(), -3);
const seed = {
  settings: { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: from },
  accounts: [{ id: 'sav', name: 'ADCB', type: 'bank' as const, startingBalance: 300000, startingBalanceDate: from, archived: false, sort: 1, createdAt: from }],
  debts: [card({ id: 'v', name: 'Visa', balance: 123450, balanceDate: from, plan: 'full' })],
};
beforeEach(() => {
  resetRouterMock();
  params.current = { id: 'v' };
});

it('fills in what is due, pays it from the chosen account, and then nothing is owed; the account can be changed later', async () => {
  (usePro as jest.Mock).mockReturnValue({ isPro: true, loading: false });
  const { repo } = await renderWithRepo(<DebtScreen />, seed);
  await fireEvent.press(await screen.findByText('Pay this card'));
  expect(screen.getByTestId('debt-payment-amount').props.value).toBe('1234.50');
  await fireEvent.press(screen.getByTestId('debt-payment-from'));
  await fireEvent.press(await screen.findByText('ADCB'));
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect(await repo.listDebtPayments()).toMatchObject([{ amount: 123450, accountId: 'sav', date: today() }]));
  let all = await repo.exportAll();
  expect(accountBalances(all, today()).map((a) => a.balance)).toEqual([500000, 300000 - 123450]);
  expect(cardsOwed(all, today())[0].owed).toBe(0);

  await fireEvent.press(await screen.findByLabelText(/Regular payment, AED 1,234\.50, .*from ADCB\. Change/));
  await fireEvent.press(screen.getByTestId('debt-payment-from'));
  await fireEvent.press(await screen.findByText('Main account'));
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect((await repo.listDebtPayments())[0].accountId).toBeUndefined());
  all = await repo.exportAll();
  expect(all.debtPayments).toHaveLength(1);
  expect(accountBalances(all, today()).map((a) => a.balance)).toEqual([500000 - 123450, 300000]);
});

it('with only the main account there is nothing to choose', async () => {
  (usePro as jest.Mock).mockReturnValue({ isPro: false, loading: false });
  await renderWithRepo(<DebtScreen />, { ...seed, accounts: [] });
  await fireEvent.press(await screen.findByText('Pay this card'));
  expect(screen.queryByTestId('debt-payment-from')).toBeNull();
});
