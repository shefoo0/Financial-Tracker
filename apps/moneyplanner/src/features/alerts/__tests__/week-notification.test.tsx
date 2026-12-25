import { waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

import { defaultSettings } from '@/data/defaults';
import { NotificationOpener, hrefOf } from '@/features/alerts/NotificationOpener';
import { planWeeks } from '@/features/alerts/plan';
import type { PlanInput } from '@/types';

import { renderWithRepo, transaction } from '../../../../test-support/render';
import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require('../../../../test-support/expo-router-mock');
  return { ...m, useRootNavigationState: () => ({ key: 'root' }) };
});
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: jest.fn(), clearLastNotificationResponse: jest.fn() }));

const input = (weeklySummary = true, spent = true): PlanInput => ({
  settings: { ...defaultSettings(), weeklySummary, lockEnabled: true }, categories: [], recurring: [], overrides: [], debts: [], debtPayments: [], debtOverrides: [], cheques: [],
  transactions: spent ? [transaction({ id: 'a', description: 'Shop', kind: 'cost', amount: 100, date: '2026-12-01' })] : [],
});

describe('planWeeks', () => {
  it('plans the next four Sundays at 18:00, each about its own week', () => {
    const w = planWeeks(input(), new Date(2026, 11, 16, 10));
    expect(w.map((n) => n.at)).toEqual([20, 27, 34, 41].map((d) => new Date(2026, 11, d, 18)));
    expect(w[0]).toMatchObject({ href: '/week?of=2026-12-14', body: 'See what you spent from 14 to 20 Dec 2026, and what is due next week.' });
    expect(w[0].body).not.toMatch(/AED/);
  });
  it('skips this Sunday once it has passed', () => {
    expect(planWeeks(input(), new Date(2026, 11, 20, 17, 59))[0].alertId).toBe('week-2026-12-14');
    expect(planWeeks(input(), new Date(2026, 11, 20, 18, 0))[0].alertId).toBe('week-2026-12-21');
  });
  it('plans none when turned off or with nothing spent yet', () => {
    expect(planWeeks(input(false), new Date(2026, 11, 16))).toEqual([]);
    expect(planWeeks(input(true, false), new Date(2026, 11, 16))).toEqual([]);
  });
});

describe('tapping it', () => {
  const tap = (id: string, data: object) =>
    (Notifications.useLastNotificationResponse as jest.Mock).mockReturnValue({ notification: { date: 1, request: { identifier: id, content: { data } } } });
  const seed = { settings: { ...defaultSettings(), onboarded: true } };
  beforeEach(() => {
    resetRouterMock();
    jest.clearAllMocks();
  });

  it('opens the week once, also after a re-lock', async () => {
    tap('one', { alertId: 'week-2026-12-14', href: '/week?of=2026-12-14' });
    await renderWithRepo(<NotificationOpener />, seed);
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith('/week?of=2026-12-14'));
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
    await renderWithRepo(<NotificationOpener />, seed);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });
  it('leaves other notifications alone and only follows its own screens', async () => {
    tap('two', { alertId: 'bill' });
    await renderWithRepo(<NotificationOpener />, seed);
    await new Promise((r) => setTimeout(r, 20));
    expect(router.navigate).not.toHaveBeenCalled();
    expect(hrefOf({ href: '/settings' })).toBeNull();
    expect(hrefOf({ href: 'https://x.com' })).toBeNull();
    expect(hrefOf(null)).toBeNull();
  });
});
