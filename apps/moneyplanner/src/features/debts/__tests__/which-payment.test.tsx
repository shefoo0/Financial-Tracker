import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { defaultSettings } from '@/data/defaults';
import { accountBalances } from '@/engine/balances';
import { addDays, today } from '@/lib/dates';
import type { PlanInput } from '@/types';

import { renderWithRepo } from '../../../../test-support/render';
import { PaymentLog } from '../PaymentLog';
import { loan } from '../testing/fixtures';

jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: true, loading: false }) }));

// Paid today: 5 days after one due day, about 25 before the next. The app cannot know which one it is for.
const DUE = addDays(today(), -5);
const day = Number(DUE.slice(8));
const visit = async () => {
  const l = loan({ id: 'l', balance: 1_000_000, balanceDate: addDays(today(), -20), monthlyPayment: 50_000, paymentDay: day });
  const { repo } = await renderWithRepo(<></>, { settings: { ...defaultSettings(), onboarded: true, startingBalance: 1_000_000, startingBalanceDate: addDays(today(), -20) }, debts: [l] });
  const input = (await repo.exportAll()) as unknown as PlanInput;
  return { repo, l, input };
};

it('asks which payment it is for when it can be two, and saves the answer', async () => {
  const { l, input } = await visit();
  const { repo } = await renderWithRepo(<PaymentLog debt={l} payments={[]} input={input} />, { settings: input.settings, debts: [l] });
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  await fireEvent.changeText(screen.getByTestId('debt-payment-amount'), '500');
  const choices = screen.getAllByText(/^Due \d/);
  expect(choices).toHaveLength(2);
  await fireEvent.press(choices[0]);
  expect(screen.getByText(/is still to pay/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect(await repo.listDebtPayments()).toHaveLength(1));
  const after = (await repo.exportAll()) as unknown as PlanInput;
  expect(accountBalances(after, today())[0].balance).toBe(950_000);
});

it('does not ask about an extra payment', async () => {
  const { l, input } = await visit();
  await renderWithRepo(<PaymentLog debt={l} payments={[]} input={input} />, { settings: input.settings, debts: [l] });
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  await fireEvent.press(screen.getByText('Extra'));
  expect(screen.queryByText('Which payment is it for?')).toBeNull();
});
