import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import AheadScreen from '@/app/ahead';
import { defaultSettings } from '@/data/defaults';
import { settingsFromStored } from '@/data/settingsSchema';
import { input as fullInput } from '@/engine/test-fixtures';
import { aheadOf, amountScale, dateTicks, lowestAhead } from '@/features/ahead/ahead';
import { addDays, today } from '@/lib/dates';
import type { ForecastDay } from '@/types';

import { recurring, renderWithRepo } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));

const TODAY = '2026-12-23';
const salary = recurring({ id: 's', name: 'Salary', kind: 'income', amount: 1800000, startDate: '2026-12-25', schedule: { type: 'monthly', day: 25 } });
const rent = recurring({ id: 'r', name: 'Rent', kind: 'cost', amount: 950000, startDate: '2027-01-01', schedule: { type: 'monthly', day: 1 } });
const settings = { ...defaultSettings(), onboarded: true, startingBalance: 650000, startingBalanceDate: TODAY, buffer: 100000 };
const input = fullInput({ settings, recurring: [salary, rent] });

it('joins the past and what is expected at today, with a dot on every payday', () => {
  const a = aheadOf(input, TODAY, '3M');
  expect(a.points[a.today]).toMatchObject({ title: 'Today', balance: 650000 });
  expect(a.points).toHaveLength(a.today + 1 + 91);
  expect(a.paydays.map((i) => a.points[i].date)).toEqual(['2026-12-25', '2027-01-25', '2027-02-25', '2027-03-25'].filter((d) => d <= addDays(TODAY, 91)));
  expect(a.points[a.today + 9]).toMatchObject({ title: '1 Jan', balance: 1500000, lines: [{ label: 'Rent', amount: -950000 }] });
  // Today is lower than anything ahead, which says nothing: the lowest from payday on.
  expect(a.lowest).toEqual({ date: '2027-01-01', balance: 1500000, afterPayday: true });
  expect(aheadOf(input, TODAY, '1Y').points.length).toBeGreaterThan(360);
});

it('a dip before payday is the lowest point', () => {
  const day = (date: string, balance: number): ForecastDay => ({ date, balance, inflow: 0, outflow: 0, events: [] });
  const fc = { ...aheadOf(input, TODAY, '1M').fc, balanceAsOf: 500, days: [day('2026-12-24', 100), day('2026-12-25', 900), day('2026-12-26', 300)] };
  expect(lowestAhead(fc, '2026-12-25')).toEqual({ date: '2026-12-24', balance: 100, afterPayday: false });
  expect(lowestAhead(fc, null)).toMatchObject({ balance: 100, afterPayday: false });
  expect(lowestAhead({ ...fc, days: [] }, null)).toBeNull();
});

it('labels the dates without a crowd, with the year where it starts', () => {
  const labels = (n: number, from = '2026-12-15') => dateTicks(Array.from({ length: n }, (_, i) => ({ date: addDays(from, i) }))).map((t) => t.label);
  expect(labels(9)).toEqual(['15 Dec', '17 Dec', '19 Dec', '21 Dec', '23 Dec']);
  expect(labels(31)).toEqual(['15 Dec', '22 Dec', '1 Jan', '8 Jan']);
  expect(labels(110)).toEqual(['1 Jan', '1 Feb', '1 Mar', '1 Apr']);
  expect(labels(220)).toEqual(['2027', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']);
  expect(labels(440, '2026-10-03')).toEqual(['Nov', '2027', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
});

it('puts round amounts at the side; zero only when it helps', () => {
  expect(amountScale([650000, 2450000, 1500000])).toMatchObject({ min: 0, max: 2450000, ticks: [0, 500000, 1000000, 1500000, 2000000] });
  expect(amountScale([-300000, 900000])).toMatchObject({ min: -300000, ticks: expect.arrayContaining([0]) });
  // 200,000 that moves by 10,000: the moves can be seen.
  const far = amountScale([20000000, 21000000]);
  expect(far.min).toBeGreaterThan(19000000);
  expect(far.ticks.length).toBeGreaterThanOrEqual(3);
  expect(amountScale([0, 0]).max).toBeGreaterThan(0);
  expect(amountScale([500, 500]).min).toBe(0);
});

it('an old saved range becomes 3 months', () => {
  for (const v of ['2M', undefined, 'x']) expect(settingsFromStored({ chartRange: v }).chartRange).toBe('3M');
  for (const v of ['1W', '6M', '1Y']) expect(settingsFromStored({ chartRange: v }).chartRange).toBe(v);
});

describe('the screen', () => {
  const now = today();
  const due = addDays(now, 3);
  const weekly = recurring({ id: 's', name: 'Salary', kind: 'income', amount: 1800000, startDate: due, schedule: { type: 'weekly', everyWeeks: 4, weekday: new Date(`${due}T12:00:00`).getDay() } as never });
  const open = async (over = {}) => {
    const r = await renderWithRepo(<AheadScreen />, { settings: { ...settings, startingBalanceDate: now, ...over }, recurring: [weekly] });
    await fireEvent((await screen.findByTestId('ahead-balance')).parent!, 'layout', { nativeEvent: { layout: { width: 350 } } });
    return r;
  };

  it('reads any day with a finger, and with a screen reader', async () => {
    await open();
    expect(screen.getByTestId('ahead-note')).toHaveTextContent('Payday in 3 days brings it to AED 24,500');
    const line = await screen.findByTestId('ahead-line');
    expect(line.props.accessibilityLabel).toMatch(/^Balance for the next 3 months: AED 6,500 today, lowest/);
    await fireEvent(line, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByTestId('ahead-caption')).toHaveTextContent(/expected$/);
    expect(screen.getByTestId('ahead-day')).toBeTruthy();
    expect(screen.queryByTestId('ahead-lowest')).toBeNull();
  });

  it('says how the lowest point stands against the buffer, and keeps the range', async () => {
    const { repo } = await open({ buffer: 3000000 });
    expect(screen.getByTestId('ahead-lowest')).toHaveTextContent(/Lowest after payday: AED 24,500.*AED 5,500 below your buffer of AED 30,000/);
    await fireEvent.press(screen.getByTestId('ahead-range-1Y'));
    await waitFor(async () => expect((await repo.getSettings()).chartRange).toBe('1Y'));
    expect(screen.getByTestId('ahead-range-1Y').props.accessibilityState.selected).toBe(true);
  });
});
