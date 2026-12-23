// "Did your salary arrive?" (developer, 2026-12: ask on payday before counting it).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import Dashboard from '@/app/(tabs)/index';
import { defaultSettings } from '@/data/defaults';
import type { BackupData, Repository } from '@/data/repository';
import { totalBalanceAt } from '@/engine/balances';
import { buildIncome, planNotifications } from '@/features/alerts/plan';
import { listUpcoming } from '@/features/dashboard/upcoming';
import { incomeArrived, incomeNotYet, incomeToAsk, keepWaiting, waitForIncome } from '@/features/payday/waiting';
import { addDays, today } from '@/lib/dates';
import type { ISODate } from '@/types';

import { recurring, renderWithRepo } from '../../../../test-support/render';

jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));

let n = 0;
const id = () => `w-${++n}`;
const salary = recurring({ id: 'salary', name: 'Salary', kind: 'income', amount: 1000000, startDate: '2026-09-27', schedule: { type: 'monthly', day: 27 } });
const PAY = '2026-12-27';

async function setup(since = '2026-12-01', seed: Partial<BackupData> = {}): Promise<Repository> {
  const settings = { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: since };
  return (await renderWithRepo(<Text>x</Text>, { settings, recurring: [salary], ...seed })).repo;
}
const plan = async (repo: Repository, day: ISODate) => waitForIncome(await repo.exportAll(), day);
const shown = async (repo: Repository, day: ISODate) => totalBalanceAt(await plan(repo, day), day);

it('asks from payday on, and keeps the salary out of the balance until yes', async () => {
  const repo = await setup();
  expect((await plan(repo, '2026-12-26')).waiting).toBeUndefined();
  for (const day of [PAY, '2026-12-28', '2027-01-10']) {
    const p = await plan(repo, day);
    expect(p.waiting).toHaveLength(1);
    expect(totalBalanceAt(p, day)).toBe(500000);
    // Expected tomorrow in the forecast, and asked about once: not in Coming up as well.
    expect(totalBalanceAt(p, addDays(day, 1))).toBe(1500000);
    expect(listUpcoming(p, day, 5)).toEqual([]);
  }
  const undo = await incomeArrived(repo, await plan(repo, PAY), (await plan(repo, PAY)).waiting![0], PAY, id);
  expect(await shown(repo, PAY)).toBe(1500000);
  expect((await plan(repo, PAY)).waiting).toBeUndefined();
  await undo();
  expect(await repo.listOverrides()).toEqual([]);
});

it('not yet: asks again the next day, and a late yes counts on the day it came', async () => {
  const repo = await setup();
  await incomeNotYet(repo, (await plan(repo, PAY)).waiting![0], PAY, id);
  expect((await plan(repo, PAY)).waiting).toBeUndefined();
  expect(await shown(repo, PAY)).toBe(500000);
  const p = await plan(repo, '2026-12-30');
  expect(p.waiting).toMatchObject([{ postponed: true, originalDate: PAY }]);
  const undo = await incomeArrived(repo, p, p.waiting![0], '2026-12-30', id);
  expect(await repo.listOverrides()).toMatchObject([{ newDate: '2026-12-30', paid: true }]);
  expect(await shown(repo, '2026-12-30')).toBe(1500000);
  await undo();
  expect(await shown(repo, '2026-12-30')).toBe(500000);
});

it('two months late: both salaries are asked about, the oldest first', async () => {
  const repo = await setup('2026-11-01');
  await incomeNotYet(repo, (await plan(repo, '2026-11-27')).waiting![0], '2026-11-27', id);
  expect((await plan(repo, PAY)).waiting!.map((w) => w.originalDate)).toEqual(['2026-11-27', PAY]);
  expect(await shown(repo, PAY)).toBe(500000);
});

it('a new balance while waiting: the salary is still asked about, added or already in it', async () => {
  for (const inBalance of [false, true]) {
    const repo = await setup();
    const day = '2026-12-29';
    await keepWaiting(repo, await plan(repo, day), 'main', day, id);
    await repo.updateSettings({ startingBalance: 700000, startingBalanceDate: day });
    expect(await shown(repo, day)).toBe(700000);
    const p = await plan(repo, '2026-12-30');
    expect(p.waiting).toMatchObject([{ balanceDate: day }]);
    const undo = await incomeArrived(repo, p, p.waiting![0], '2026-12-30', id, inBalance);
    expect(await shown(repo, '2026-12-30')).toBe(inBalance ? 700000 : 1700000);
    await undo();
    expect(await shown(repo, '2026-12-30')).toBe(700000);
  }
});

it('a yes on the day the balance was set moves that balance', async () => {
  const repo = await setup();
  await incomeNotYet(repo, (await plan(repo, PAY)).waiting![0], PAY, id);
  await repo.updateSettings({ startingBalance: 700000, startingBalanceDate: '2026-12-28' });
  const p = await plan(repo, '2026-12-28');
  const undo = await incomeArrived(repo, p, p.waiting![0], '2026-12-28', id);
  expect(await shown(repo, '2026-12-28')).toBe(1700000);
  await undo();
  expect(await shown(repo, '2026-12-28')).toBe(700000);
});

it('does not ask about what is settled: in the balance, received early, skipped, old, or a bill', async () => {
  const ask = async (repo: Repository, day: ISODate = PAY) => incomeToAsk(await repo.exportAll(), day);
  expect(await ask(await setup(PAY))).toEqual([]);
  const o = { id: 'o', recurringId: 'salary', originalDate: PAY, skip: false, newDate: null, newAmount: null, paid: false };
  expect(await ask(await setup('2026-12-01', { overrides: [{ ...o, newDate: '2026-12-23', paid: true }] }))).toEqual([]);
  expect(await ask(await setup('2026-12-01', { overrides: [{ ...o, skip: true }] }))).toEqual([]);
  expect(await ask(await setup('2026-12-01', { recurring: [{ ...salary, kind: 'cost' }] }))).toEqual([]);
  // Nobody opened the app for months: only the latest is asked, and not once it is a month old.
  expect((await ask(await setup('2026-09-01'))).map((w) => w.originalDate)).toEqual([PAY]);
  expect(await ask(await setup('2026-12-01', { recurring: [{ ...salary, endDate: PAY }] }), '2027-02-10')).toEqual([]);
});

it('sends the question at 9 on payday, without details when the app is locked', async () => {
  const repo = await setup();
  const early = await plan(repo, '2026-12-20');
  const all = (locked: boolean) => planNotifications([], locked, new Date(2026, 11, 20, 12), [], null, buildIncome(early, '2026-12-20'));
  expect(all(false)[0]).toMatchObject({ title: 'Did Salary arrive?', body: 'AED 10,000 is due today. Open Money Planner to add it to your balance.', at: new Date(2026, 11, 27, 9) });
  expect(JSON.stringify(all(true))).not.toMatch(/Salary|10,000/);
  // Opened at 7 on the day itself, it still comes at 9; after 9 the card on Home is enough.
  const onDay = buildIncome(await plan(repo, PAY), PAY);
  expect(planNotifications([], false, new Date(2026, 11, 27, 7), [], null, onDay)[0].at).toEqual(new Date(2026, 11, 27, 9));
  expect(planNotifications([], false, new Date(2026, 11, 27, 10), [], null, onDay).filter((x) => x.at < new Date(2026, 11, 28))).toEqual([]);
});

it('shows the question on Home; yes adds it, undo brings it back', async () => {
  const due = addDays(today(), -2);
  const { repo } = await renderWithRepo(<Dashboard />, {
    settings: { ...defaultSettings(), onboarded: true, startingBalance: 500000, startingBalanceDate: addDays(due, -5) },
    recurring: [{ ...salary, startDate: due, schedule: { type: 'weekly', everyWeeks: 4, weekday: new Date(`${due}T12:00:00`).getDay() } as never }],
  });
  expect(await screen.findByText('Did Salary arrive?')).toBeTruthy();
  expect(screen.getByTestId('dashboard-balance-value')).toHaveTextContent(/5,000/);
  await fireEvent.press(screen.getByTestId('arrived-yes'));
  await waitFor(() => expect(screen.queryByTestId('arrived-card')).toBeNull());
  expect(await repo.listOverrides()).toMatchObject([{ paid: true }]);
  await fireEvent.press(screen.getByTestId('undo-button'));
  expect(await screen.findByTestId('arrived-card')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('arrived-not-yet'));
  await waitFor(() => expect(screen.queryByTestId('arrived-card')).toBeNull());
  await fireEvent.press(screen.getByTestId('undo-button'));
  expect(await screen.findByTestId('arrived-card')).toBeTruthy();
  expect(await repo.listOverrides()).toEqual([]);
});
