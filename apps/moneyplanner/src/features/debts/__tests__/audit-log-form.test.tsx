// Fourth audit 2026-12-29: logging a payment with the form, on a day set here. Each of these is what a user would see.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { defaultSettings } from '@/data/defaults';
import { dpay } from '@/data/memory/repository-contract';
import type { Repository } from '@/data/repository';
import { debtStats } from '@/engine';
import { accountBalances } from '@/engine/balances';
import type { Debt, DebtOverride, DebtPayment, PlanInput } from '@/types';

import { renderWithRepo } from '../../../../test-support/render';
import { saveDebtPayment } from '../../payday/early';
import { PaymentLog } from '../PaymentLog';
import { card, loan, plan } from '../testing/fixtures';

let mockDay = '2027-02-27';
jest.mock('@/lib/dates', () => ({ ...jest.requireActual('@/lib/dates'), today: () => mockDay }));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: true, loading: false }) }));

/** AED 10,000 in the bank since 10 January, and the payment log of one debt as it opens on `day`. */
async function open(day: string, debt: Debt, debtPayments: DebtPayment[] = [], debtOverrides: DebtOverride[] = []) {
  mockDay = day;
  const settings = { ...defaultSettings(), onboarded: true, startingBalance: 1_000_000, startingBalanceDate: '2027-01-10' };
  const input = { settings, categories: [], recurring: [], overrides: [], transactions: [], cheques: [], accounts: [], balanceSnapshots: [], matches: [], debts: [debt], debtPayments, debtOverrides } as PlanInput;
  const { repo } = await renderWithRepo(<PaymentLog debt={debt} payments={debtPayments} input={input} />, { settings, debts: [debt], debtPayments, debtOverrides });
  const at = async (d: string) => {
    const p = (await repo.exportAll()) as unknown as PlanInput;
    return { main: accountBalances(p, d)[0].balance, next: debtStats(p, d).perDebt[0].nextPayment?.date };
  };
  return { repo: repo as Repository, at };
}
const monthly = { balance: 2_000_000, balanceDate: '2027-01-10', monthlyPayment: 50_000, annualRatePct: null };
const feb = dpay({ id: 'feb', debtId: 'd', date: '2027-02-05', amount: 50_000, kind: 'regular' });

// Due the 5th. February's was logged on its day; March's is paid on 27 February. Only one due payment is near, so nothing is asked.
it.each([
  ['loan', loan({ id: 'd', ...monthly, paymentDay: 5 })],
  ['instalment', plan({ id: 'd', total: 1_000_000, monthlyAmount: 50_000, payments: 20, firstPaymentDate: '2027-02-05' })],
])('a %s paid a week early, in the month before it is due, is not counted again on its day', async (_n, debt) => {
  const { repo, at } = await open('2027-02-27', debt, [feb]);
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  await fireEvent.changeText(screen.getByTestId('debt-payment-amount'), '500');
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect(await repo.listDebtPayments()).toHaveLength(2));
  expect(await at('2027-03-06')).toEqual({ main: 900_000, next: '2027-04-05' });
});

// 5 February counted as paid; on 27 February the user answered "Due 5 Mar". On 27 March nothing is asked.
it.each([
  ['loan', loan({ id: 'd', ...monthly, paymentDay: 5 })],
  ['instalment', plan({ id: 'd', total: 1_000_000, monthlyAmount: 50_000, payments: 20, firstPaymentDate: '2027-02-05' })],
])('a %s paid early again, the month after the question was answered, is counted once', async (_n, debt) => {
  const early = dpay({ id: 'p', debtId: 'd', date: '2027-02-27', amount: 50_000, kind: 'extra' });
  const { repo, at } = await open('2027-03-27', debt, [early], [{ id: 'skip-p', debtId: 'd', originalDate: '2027-03-05', newDate: null, newAmount: null, skip: true }]);
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  await fireEvent.changeText(screen.getByTestId('debt-payment-amount'), '500');
  expect(screen.queryByText('Which payment is it for?')).toBeNull();
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect(await repo.listDebtPayments()).toHaveLength(2));
  // 5 February, 27 February and 27 March.
  expect(await at('2027-04-06')).toEqual({ main: 850_000, next: '2027-05-05' });
});

it('changing a payment from Regular to Extra makes the bill it was for due again', async () => {
  const debt = loan({ id: 'd', ...monthly, paymentDay: 5 });
  const early = dpay({ id: 'p', debtId: 'd', date: '2027-02-27', amount: 50_000, kind: 'extra' });
  const { repo, at } = await open('2027-02-27', debt, [feb, early], [{ id: 'skip-p', debtId: 'd', originalDate: '2027-03-05', newDate: null, newAmount: null, skip: true }]);
  await fireEvent.press(await screen.findByLabelText(/^Regular payment, .*27 Feb 2027/));
  await fireEvent.press(screen.getByText('Extra'));
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(() => expect(screen.queryByTestId('debt-payment-save')).toBeNull());
  expect(await repo.listDebtOverrides()).toEqual([]);
  expect((await at('2027-02-27')).next).toBe('2027-03-05');
});

it('the second half of a card bill: the question offers that bill, or is not asked', async () => {
  const debt = card({ id: 'd', balance: 600_000, balanceDate: '2027-01-10', statementDay: 14, dueDay: 28, plan: 'fixed', fixedAmount: 50_000, monthlyRatePct: 0 });
  await open('2027-03-28', debt, [dpay({ id: 'half', debtId: 'd', date: '2027-03-21', amount: 25_000, kind: 'regular' })]);
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  const offered = screen.queryAllByText(/^Due \d/).map((x) => x.props.children);
  expect(offered.length === 0 || offered.includes('Due 28 Mar')).toBe(true);
});

it('changing the answer twice keeps an amount the user had set for a due payment', async () => {
  const debt = loan({ id: 'd', ...monthly, paymentDay: 28 });
  const { repo } = await open('2027-03-05', debt, [], [{ id: 'mine', debtId: 'd', originalDate: '2027-02-28', newDate: null, newAmount: 60_000, skip: false }]);
  const p = dpay({ id: 'p', debtId: 'd', date: '2027-03-02', amount: 60_000, kind: 'regular' });
  await saveDebtPayment(repo, p, 'add', '2027-03-05', undefined, '2027-02-28');
  // Corrected: paid on 1 February, for January. Then deleted.
  await saveDebtPayment(repo, { ...p, date: '2027-02-01' }, 'add', '2027-03-05', (await repo.listDebtPayments())[0], '2027-01-28');
  await saveDebtPayment(repo, (await repo.listDebtPayments())[0], 'delete', '2027-03-05');
  expect(await repo.listDebtOverrides()).toMatchObject([{ originalDate: '2027-02-28', newAmount: 60_000, skip: false }]);
});

// January's payment (5 Jan) counts as paid, February's was made on 22 January and March's is made on 19 February.
it('a loan paid two weeks early, the second month in a row, is not counted again on its day', async () => {
  const debt = loan({ id: 'd', ...monthly, balanceDate: '2027-01-01', paymentDay: 5 });
  const early = dpay({ id: 'p', debtId: 'd', date: '2027-01-22', amount: 50_000, kind: 'extra' });
  const { repo, at } = await open('2027-02-19', debt, [early], [{ id: 'skip-p', debtId: 'd', originalDate: '2027-02-05', newDate: null, newAmount: null, skip: true }]);
  await fireEvent.press(await screen.findByTestId('debt-log-payment'));
  await fireEvent.changeText(screen.getByTestId('debt-payment-amount'), '500');
  await fireEvent.press(screen.getByTestId('debt-payment-save'));
  await waitFor(async () => expect(await repo.listDebtPayments()).toHaveLength(2));
  // The balance is from 10 January, after January's payment.
  expect(await at('2027-03-06')).toEqual({ main: 900_000, next: '2027-04-05' });
});
