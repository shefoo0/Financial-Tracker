import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import MonthScreen from '@/app/(tabs)/month';
import { defaultSettings } from '@/data/defaults';
import { cheque } from '@/engine/test-fixtures';
import { today } from '@/lib/dates';

import { resetRouterMock, router } from '../../../test-support/expo-router-mock';
import { recurring, renderWithRepo, transaction } from '../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));

beforeEach(() => {
  resetRouterMock();
  jest.restoreAllMocks();
});


const settings = { ...defaultSettings(), onboarded: true };

describe('Month tab', () => {
  it('shows the empty state when nothing falls in the month', async () => {
    await renderWithRepo(<MonthScreen />, { settings });
    expect(await screen.findByText('Nothing in this month yet.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('month-add-item'));
    expect(router.push).toHaveBeenCalledWith(`/transaction/new?date=${today()}`);
  });

  it('lists recurring occurrences and one-time items with correct totals', async () => {
    await renderWithRepo(<MonthScreen />, {
      settings,
      recurring: [
        recurring({ id: 's', name: 'Salary', kind: 'income', amount: 1800000, schedule: { type: 'monthly', day: 25 } }),
        recurring({ id: 'r', name: 'Rent', kind: 'cost', amount: 950000, schedule: { type: 'monthly', day: 5 } }),
      ],
      transactions: [transaction({ id: 't', description: 'Taxi', kind: 'cost', amount: 5000, date: today() })],
    });
    expect(await screen.findByText('Salary')).toBeTruthy();
    expect(screen.getByText('Rent')).toBeTruthy();
    expect(screen.getByText('Taxi')).toBeTruthy();
    expect(screen.queryByText('Nothing in this month yet.')).toBeNull();
    const summary = within(screen.getByTestId('month-summary'));
    // income 18,000; recurring costs 9,500; one-time 50; spend 9,550; free 8,450; 53.1%
    expect(summary.getByLabelText('Total income: AED 18,000.00')).toBeTruthy();
    expect(summary.getByText('AED 9,500.00')).toBeTruthy();
    expect(summary.getByText('AED 50.00')).toBeTruthy();
    expect(summary.getByLabelText('Total spend: AED 9,550.00 (53.1%)')).toBeTruthy();
    expect(summary.getByLabelText('Free money: AED 8,450.00')).toBeTruthy();
    expect(summary.getByText('AED 9,550.00 (53.1%)')).toBeTruthy();
    expect(screen.getByTestId('month-item-0')).toBeTruthy();
    expect(screen.getByTestId('month-item-2')).toBeTruthy();
  });

  it('lists cheques and debt payments, so the lines add up to what was spent', async () => {
    await renderWithRepo(<MonthScreen />, {
      settings,
      transactions: [transaction({ id: 't', description: 'Taxi', kind: 'cost', amount: 5000, date: today() })],
      cheques: [cheque({ id: 'c', payee: 'Landlord', amount: 400000, date: today(), status: 'cleared' }), cheque({ id: 'x', payee: 'Old', amount: 7, date: today(), status: 'cancelled' })],
    });
    expect((await screen.findByTestId('month-cheques')).props.accessibilityLabel).toBe('Cheques: AED 4,000.00');
    expect(screen.getByTestId('month-spent').props.accessibilityLabel).toBe('Total spend: AED 4,050.00');
    expect(screen.queryByTestId('month-debts')).toBeNull();
  });

  it('shows opening and closing balance', async () => {
    await renderWithRepo(<MonthScreen />, { settings: { ...settings, startingBalance: 100000, startingBalanceDate: '2020-01-01' } });
    expect((await screen.findByTestId('month-opening')).props.accessibilityLabel).toBe('Opening balance: AED 1,000.00');
    expect(screen.getByTestId('month-closing').props.accessibilityLabel).toBe('Closing balance, projected: AED 1,000.00');
  });

  it('shows no Limits card when no category has a limit', async () => {
    await renderWithRepo(<MonthScreen />, { settings });
    await screen.findByText('Nothing in this month yet.');
    expect(screen.queryByTestId('month-limits')).toBeNull();
  });

  it('shows spent against each limit, with left and over', async () => {
    await renderWithRepo(<MonthScreen />, {
      settings,
      categories: [
        { id: 'groceries', name: 'Groceries', kind: 'cost', sort: 1, archived: false, monthlyLimit: 100000 },
        { id: 'dining', name: 'Dining', kind: 'cost', sort: 2, archived: false, monthlyLimit: 10000 },
        { id: 'other', name: 'Other', kind: 'cost', sort: 3, archived: false, monthlyLimit: null },
      ],
      recurring: [recurring({ id: 'r', name: 'Box', kind: 'cost', amount: 20000, categoryId: 'groceries' })],
      transactions: [
        transaction({ id: 't1', description: 'Shop', kind: 'cost', amount: 30000, date: today(), categoryId: 'groceries' }),
        transaction({ id: 't2', description: 'Cafe', kind: 'cost', amount: 12500, date: today(), categoryId: 'dining' }),
      ],
    });
    const card = within(await screen.findByTestId('month-limits'));
    expect(card.getByText('AED 500.00 left')).toBeTruthy();
    expect(card.getByText('AED 25.00 over')).toBeTruthy();
    expect(screen.getByTestId('month-limit-0').props.accessibilityLabel).toBe('Groceries: spent AED 500.00 of AED 1,000.00, AED 500.00 left');
    expect(screen.getByTestId('month-limit-1')).toBeTruthy();
    expect(screen.queryByTestId('month-limit-2')).toBeNull();
  });

  it('opens an item when tapped', async () => {
    await renderWithRepo(<MonthScreen />, {
      settings,
      transactions: [transaction({ id: 't1', description: 'Taxi', kind: 'cost', amount: 5000, date: today() })],
    });
    await fireEvent.press(await screen.findByTestId('month-item-0'));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(String((router.push as jest.Mock).mock.calls[0][0])).toContain('t1');
  });

  it('moves between months and back with Today', async () => {
    await renderWithRepo(<MonthScreen />, { settings });
    await screen.findByText('Nothing in this month yet.');
    expect(screen.queryByTestId('month-today')).toBeNull();
    await fireEvent.press(screen.getByTestId('month-next'));
    await waitFor(() => expect(screen.getByTestId('month-today')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('month-today'));
    await waitFor(() => expect(screen.queryByTestId('month-today')).toBeNull());
  });

  it('shows only the day picked in the calendar, and all days again', async () => {
    const other = Number(today().slice(8)) === 5 ? 6 : 5;
    await renderWithRepo(<MonthScreen />, {
      settings,
      recurring: [recurring({ id: 'r', name: 'Rent', kind: 'cost', amount: 950000, schedule: { type: 'monthly', day: other } })],
      transactions: [transaction({ id: 't', description: 'Taxi', kind: 'cost', amount: 5000, date: today() })],
    });
    expect(await screen.findByText('Rent')).toBeTruthy();
    const day = screen.getByTestId(`month-day-${Number(today().slice(8))}`);
    expect(day.props.accessibilityLabel).toMatch(/, today, has items$/);
    await fireEvent.press(day);
    expect(screen.getByText('Taxi')).toBeTruthy();
    expect(screen.queryByText('Rent')).toBeNull();
    await fireEvent.press(screen.getByTestId('month-show-all'));
    expect(screen.getByText('Rent')).toBeTruthy();
  });

  it('marks payday: the day the biggest income arrives', async () => {
    await renderWithRepo(<MonthScreen />, {
      settings,
      recurring: [
        recurring({ id: 's', name: 'Salary', kind: 'income', amount: 1800000, schedule: { type: 'monthly', day: 25 } }),
        recurring({ id: 'x', name: 'Side job', kind: 'income', amount: 100000, schedule: { type: 'monthly', day: 10 } }),
      ],
    });
    expect((await screen.findByTestId('month-day-25')).props.accessibilityLabel).toMatch(/payday/);
    expect(screen.getByTestId('month-day-10').props.accessibilityLabel).not.toMatch(/payday/);
  });
});
