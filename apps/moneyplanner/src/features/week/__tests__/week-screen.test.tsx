import { fireEvent, screen } from '@testing-library/react-native';

import WeekScreen from '@/app/week';
import { defaultSettings } from '@/data/defaults';
import { latestWeek } from '@/engine';
import { againstUsual } from '@/features/week/words';
import { addDays, addMonths, formatRange, parseISODate, today } from '@/lib/dates';
import { usePro } from '@/lib/pro';

import { params, resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { recurring, renderWithRepo, transaction } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('@/lib/pro', () => ({ usePro: jest.fn() }));
const pro = (isPro: boolean) => (usePro as jest.Mock).mockReturnValue({ isPro, loading: false });

beforeEach(resetRouterMock);

const week = latestWeek(today());
const seed = {
  settings: { ...defaultSettings(), onboarded: true },
  recurring: [recurring({ id: 'net', name: 'Etisalat', kind: 'cost' as const, amount: 38900, schedule: { type: 'monthly' as const, day: parseISODate(today()).day }, startDate: addMonths(today(), -2) })],
  transactions: [
    transaction({ id: 'a', description: 'Shop', kind: 'cost', amount: 52000, date: week, categoryId: 'groceries' }),
    transaction({ id: 'b', description: 'Lunch', kind: 'cost', amount: 36500, date: week, categoryId: 'dining' }),
    transaction({ id: 'c', description: 'Old', kind: 'cost', amount: 100000, date: addDays(week, -7), categoryId: 'dining' }),
    transaction({ id: 'd', description: 'Older', kind: 'cost', amount: 100000, date: addDays(week, -14), categoryId: 'dining' }),
  ],
};

it('free: the total, the days and the way to Pro, without the comparison', async () => {
  pro(false);
  await renderWithRepo(<WeekScreen />, seed);
  expect((await screen.findByTestId('week-total')).props.accessibilityLabel).toBe('AED 885.00');
  expect(screen.getByText(formatRange(week, addDays(week, 6)))).toBeTruthy();
  expect(screen.getByTestId('week-bars').props.accessibilityLabel).toMatch(/^Mon .*: AED 885\.00\. Tue /);
  expect(screen.queryByTestId('week-usual')).toBeNull();
  expect(screen.queryByTestId('week-where')).toBeNull();
  await fireEvent.press(screen.getByTestId('week-see-pro'));
  expect(router.push).toHaveBeenCalledWith('/pro');
});

it('Pro: compared with the usual week, by category', async () => {
  pro(true);
  await renderWithRepo(<WeekScreen />, seed);
  expect(await screen.findByText('AED 115 less than your usual week')).toBeTruthy();
  expect(screen.getByLabelText(/^Groceries: AED 520\.00$/)).toBeTruthy();
  expect(screen.queryByTestId('week-pro')).toBeNull();
});

it('opens the week the notification is about, and ignores one that has not begun or is not a date', async () => {
  pro(false);
  params.current = { of: addDays(week, -7) };
  await renderWithRepo(<WeekScreen />, seed);
  expect((await screen.findByTestId('week-total')).props.accessibilityLabel).toBe('AED 1,000.00');
});
it.each(['2999-01-04', 'x'])('falls back to the latest week for %s', async (of) => {
  pro(false);
  params.current = { of };
  await renderWithRepo(<WeekScreen />, seed);
  expect((await screen.findByTestId('week-total')).props.accessibilityLabel).toBe('AED 885.00');
});

it('leaves out what is due next once that week is over too', async () => {
  pro(false);
  params.current = { of: addDays(week, -21) };
  await renderWithRepo(<WeekScreen />, seed);
  await screen.findByTestId('week-total');
  expect(screen.queryByText('Next week')).toBeNull();
  expect(screen.queryByText('This week')).toBeNull();
});

it('says so when nothing was spent', async () => {
  pro(true);
  await renderWithRepo(<WeekScreen />, { settings: seed.settings });
  expect(await screen.findByTestId('week-empty')).toBeTruthy();
  expect(screen.getByText('Your usual week shows here after two full weeks.')).toBeTruthy();
});

it('words the comparison', () => {
  expect(againstUsual({ total: 124000, usual: 148000 }, 'AED')).toBe('AED 240 less than your usual week');
  expect(againstUsual({ total: 148000, usual: 124000 }, 'AED')).toBe('AED 240 more than your usual week');
  expect(againstUsual({ total: 101000, usual: 100000 }, 'AED')).toBe('About the same as your usual week');
  expect(againstUsual({ total: 0, usual: 0 }, 'AED')).toBe('About the same as your usual week');
});

it('formats ranges', () => {
  expect(formatRange('2026-12-14', '2026-12-20')).toBe('14 to 20 Dec 2026');
  expect(formatRange('2026-11-30', '2026-12-06')).toBe('30 Nov to 6 Dec 2026');
  expect(formatRange('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 to 3 Jan 2027');
});

it('a week still going on is never called less than usual, only more', () => {
  expect(againstUsual({ total: 5000, usual: 60000 }, 'AED', true)).toBe('So far. Your usual week is AED 600');
  expect(againstUsual({ total: 90000, usual: 60000 }, 'AED', true)).toBe('AED 300 more than your usual week');
});
