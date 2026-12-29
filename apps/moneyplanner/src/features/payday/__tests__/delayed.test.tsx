// A cheque the bank has not cleared (developer, 2026-12): in the balance, not in safe to spend, "Delayed" in Coming up.
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, Text } from 'react-native';

import Dashboard from '@/app/(tabs)/index';
import ChequeScreen from '@/app/cheques/[id]';
import ChequesScreen from '@/app/cheques/index';
import { defaultSettings } from '@/data/defaults';
import type { BackupData, Repository } from '@/data/repository';
import { buildAlerts, paydayView } from '@/engine';
import { totalBalanceAt } from '@/engine/balances';
import { buildBills, buildCheques, planNotifications } from '@/features/alerts/plan';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { buildMonthItems } from '@/features/dashboard/month-items';
import { plannedFlows } from '@/features/import/planned';
import { clearCheque } from '@/features/payday/early';
import { waitForAnswers } from '@/features/payday/waiting';
import { addDays, formatDate, today } from '@/lib/dates';
import type { Cheque, ISODate } from '@/types';

import { params, resetRouterMock } from '../../../../test-support/expo-router-mock';
import { recurring, renderWithRepo } from '../../../../test-support/render';

jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));

const DUE = '2026-12-23';
const cheque = (o: Partial<Cheque> = {}): Cheque => ({ id: 'q', payee: 'Landlord', amount: 400000, date: DUE, purpose: 'Rent', status: 'upcoming', seriesId: null, note: '', ...o });
const settings = (since: ISODate) => ({ ...defaultSettings(), onboarded: true, startingBalance: 1000000, startingBalanceDate: since, buffer: 0 });
const salary = recurring({ id: 'salary', name: 'Salary', kind: 'income', amount: 900000, startDate: '2026-12-01', schedule: { type: 'monthly', day: 27 } });

async function setup(since: ISODate, seed: Partial<BackupData> = {}): Promise<Repository> {
  return (await renderWithRepo(<Text>x</Text>, { settings: settings(since), recurring: [salary], cheques: [cheque()], ...seed })).repo;
}
const plan = async (repo: Repository, day: ISODate) => waitForAnswers(await repo.exportAll(), day);
const saved = async (repo: Repository) => (await repo.listCheques())[0];

beforeEach(() => {
  resetRouterMock();
  jest.restoreAllMocks();
});

// The balance set before the cheque's date, on it (the developer's case) and after it.
for (const since of ['2026-12-01', DUE, '2026-12-24']) {
  it(`not cleared: in the balance, off safe to spend and the forecast (balance set ${since})`, async () => {
    const repo = await setup(since);
    for (const day of ['2026-12-24', '2026-12-26']) {
      const p = await plan(repo, day);
      expect(totalBalanceAt(p, day)).toBe(1000000);
      expect(totalBalanceAt(p, addDays(day, 1)) - (day === '2026-12-26' ? 900000 : 0)).toBe(600000);
      // Also on the 26th, when payday is tomorrow.
      expect(paydayView(p, day)).toMatchObject({ nextPayday: '2026-12-27', safeToSpend: 600000, items: [{ label: 'Cheque to Landlord' }] });
      expect(listUpcoming(p, day, 1)[0]).toMatchObject({ title: 'Cheque to Landlord', delayed: true, date: DUE });
    }
  });

  it(`cleared later: leaves the balance that day, and undo brings it back (balance set ${since})`, async () => {
    const repo = await setup(since);
    const day = '2026-12-25';
    const undo = await clearCheque(repo, (await plan(repo, day)).cheques[0], day);
    expect(await saved(repo)).toMatchObject({ status: 'cleared', date: DUE, movesOn: day });
    expect(totalBalanceAt(await plan(repo, day), day)).toBe(600000);
    // Off once: later days do not take it again (the salary still waits for its own answer).
    expect(totalBalanceAt(await plan(repo, '2027-01-01'), '2027-01-01')).toBe(600000);
    expect(paydayView(await plan(repo, day), day).safeToSpend).toBe(600000);
    await undo();
    expect((await saved(repo)).movesOn ?? null).toBeNull();
    expect(totalBalanceAt(await plan(repo, day), day)).toBe(1000000);
  });
}

it('already taken off the balance the user set: marking it cleared moves nothing', async () => {
  for (const since of [DUE, '2026-12-24', '2026-12-25']) {
    const repo = await setup(since);
    const undo = await clearCheque(repo, await saved(repo), '2026-12-25', true);
    expect(totalBalanceAt(await plan(repo, '2026-12-25'), '2026-12-25')).toBe(1000000);
    expect(paydayView(await plan(repo, '2026-12-25'), '2026-12-25').safeToSpend).toBe(1000000);
    await undo();
    expect(paydayView(await plan(repo, '2026-12-25'), '2026-12-25').safeToSpend).toBe(600000);
  }
});

it('cleared on the day the balance was typed moves that balance once', async () => {
  const repo = await setup(DUE);
  const undo = await clearCheque(repo, await saved(repo), DUE);
  for (const day of [DUE, '2026-12-24']) expect(totalBalanceAt(await plan(repo, day), day)).toBe(600000);
  await undo();
  expect(totalBalanceAt(await plan(repo, DUE), DUE)).toBe(1000000);
});

it('today is not late yet; cancelled, future and very old cheques are left alone', async () => {
  const repo = await setup('2026-12-01');
  const row = listUpcoming(await plan(repo, DUE), DUE, 1)[0];
  expect(row).toMatchObject({ when: 'today', delayed: false });
  for (const o of [{ status: 'cancelled' as const }, { date: '2027-01-10' }, { date: '2026-05-01' }]) {
    const p = { ...(await repo.exportAll()), cheques: [cheque(o)] };
    expect(waitForAnswers(p, DUE).cheques[0].movesOn).toBeUndefined();
  }
});

it('says so in the month, the import and the alerts, and asks once the morning after', async () => {
  const day = '2026-12-24';
  const p = await plan(await setup(DUE), day);
  expect(buildMonthItems([], [], '2026-12-01', '2026-12-31', p).find((i) => i.key === 'c-q')?.badges).toContain('Delayed');
  expect(plannedFlows(p, '2026-12-01', day).find((f) => f.name.startsWith('Cheque'))).toMatchObject({ ref: { kind: 'cheque', id: 'q' } }); // its statement row clears it
  const poor = { ...p, settings: { ...p.settings, startingBalance: 100000 } };
  expect(buildAlerts(poor, day).find((a) => a.kind === 'cheque-uncovered')).toMatchObject({ title: 'Cheque to Landlord, not cleared yet', notifyOn: null });
  expect(buildBills(p, day).some((b) => b.refId === 'q')).toBe(false);
  const at = (h: number, locked = false) => planNotifications([], locked, new Date(2026, 11, 24, h), [], null, [], buildCheques(p, day));
  expect(at(7)).toMatchObject([{ title: 'Did the cheque to Landlord clear?', at: new Date(2026, 11, 24, 9) }]);
  expect(JSON.stringify(at(7, true))).not.toMatch(/Landlord|4,000/);
  expect(at(10)).toEqual([]);
  expect(buildCheques(await plan(await setup(DUE), '2026-12-26'), '2026-12-26')).toEqual([]);
});

const late = addDays(today(), -1);
const seed = (balanceDate: ISODate) => ({ settings: settings(balanceDate), recurring: [recurring({ id: 'net', name: 'Internet', kind: 'cost', amount: 10000, startDate: addDays(today(), 40), schedule: { type: 'monthly', day: 1 } })], cheques: [cheque({ date: late })] });
const answer = (label: string) => jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === label)?.onPress?.());

it('Home: delayed in Coming up; ticking it asks, takes it off, and undo brings it back', async () => {
  const { repo } = await renderWithRepo(<Dashboard />, seed(late));
  expect(await screen.findByTestId('dashboard-upcoming-0')).toHaveTextContent(/Cheque to Landlord.*Delayed · due/);
  expect(screen.getByTestId('dashboard-balance-value')).toHaveTextContent(/10,000/);
  const alert = answer('No, take it off');
  await fireEvent.press(screen.getByLabelText('Mark Cheque to Landlord as cleared'));
  expect(alert.mock.calls[0][0]).toBe('Is the cheque to Landlord already taken off your balance?');
  await waitFor(() => expect(screen.getByTestId('dashboard-balance-value')).toHaveTextContent(/6,000/));
  expect(await saved(repo)).toMatchObject({ status: 'cleared' });
  await fireEvent.press(screen.getByTestId('undo-button'));
  await waitFor(() => expect(screen.getByTestId('dashboard-balance-value')).toHaveTextContent(/10,000/));
});

it('Cheques: marked as delayed; Mark cleared asks the same, and does not when the balance is older', async () => {
  const first = await renderWithRepo(<ChequesScreen />, seed(late));
  expect(await screen.findByTestId('cheque-item-0')).toHaveTextContent(/not cleared yet.*Delayed/);
  const alert = answer('Yes, already taken off');
  await fireEvent.press(screen.getByTestId('cheque-clear-0'));
  await waitFor(async () => expect((await saved(first.repo)).status).toBe('cleared'));
  expect(totalBalanceAt(await plan(first.repo, today()), today())).toBe(1000000);
  expect(alert).toHaveBeenCalledTimes(1);
  await first.unmount();
  const second = await renderWithRepo(<ChequesScreen />, seed(addDays(late, -5)));
  await fireEvent.press(await screen.findByTestId('cheque-clear-0'));
  await waitFor(() => expect(screen.getByTestId('cheque-item-0')).toHaveTextContent(new RegExp(`cleared ${formatDate(today())}`)));
  expect(alert).toHaveBeenCalledTimes(1);
  expect(totalBalanceAt(await plan(second.repo, today()), today())).toBe(600000);
});

it('the cheque form: cleared there asks too (Cancel saves nothing), and opening it again brings the money back', async () => {
  params.current = { id: 'q' };
  const { repo } = await renderWithRepo(<ChequeScreen />, seed(today()));
  await fireEvent.press(await screen.findByTestId('cheque-status-cleared'));
  answer('Cancel');
  await fireEvent.press(screen.getByTestId('cheque-save-bottom'));
  expect((await saved(repo)).status).toBe('upcoming');
  answer('No, take it off');
  await fireEvent.press(screen.getByTestId('cheque-save-bottom'));
  await waitFor(async () => expect((await saved(repo)).status).toBe('cleared'));
  await waitFor(async () => expect(totalBalanceAt(await plan(repo, today()), today())).toBe(600000));
});

it('a cheque cleared today by mistake is opened again: the money is back and held', async () => {
  params.current = { id: 'q' };
  const { repo } = await renderWithRepo(<ChequeScreen />, { ...seed(today()), settings: { ...settings(today()), startingBalance: 600000 }, cheques: [cheque({ date: late, status: 'cleared', movesOn: today() })] });
  await fireEvent.press(await screen.findByTestId('cheque-status-upcoming'));
  await fireEvent.press(screen.getByTestId('cheque-save-bottom'));
  await waitFor(async () => expect((await repo.getSettings()).startingBalance).toBe(1000000));
  expect(await saved(repo)).toMatchObject({ status: 'upcoming' });
  expect((await saved(repo)).movesOn ?? null).toBeNull();
});
