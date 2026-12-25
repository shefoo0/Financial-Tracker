import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import MonthScreen from '@/app/(tabs)/month';
import SearchScreen from '@/app/search';
import { defaultSettings } from '@/data/defaults';
import { addDays, today } from '@/lib/dates';

import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { renderWithRepo, transaction } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));

beforeEach(resetRouterMock);
const settings = { ...defaultSettings(), onboarded: true };
const seed = {
  settings,
  transactions: [
    transaction({ id: 'a', description: 'Carrefour', kind: 'cost', amount: 21450, date: today(), categoryId: 'groceries' }),
    transaction({ id: 'b', description: 'Carrefour City', kind: 'cost', amount: 18550, date: addDays(today(), -40), categoryId: 'groceries' }),
    transaction({ id: 'c', description: 'Costa', kind: 'cost', amount: 2200, date: today(), categoryId: 'dining' }),
    transaction({ id: 'd', description: 'Gift', kind: 'income', amount: 5000, date: today() }),
  ],
};

it('opens from the magnifier on Month', async () => {
  await renderWithRepo(<MonthScreen />, { settings });
  await fireEvent.press(await screen.findByTestId('month-search'));
  expect(router.push).toHaveBeenCalledWith('/search');
});

it('lists everything, then finds by name with the total, and opens an item', async () => {
  await renderWithRepo(<SearchScreen />, seed);
  expect(await screen.findByText('Costa')).toBeTruthy();
  expect(screen.queryByTestId('search-total')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('search-input'), 'carre');
  await waitFor(() => expect(screen.queryByText('Costa')).toBeNull());
  expect(screen.getByText('2 items, spent in total')).toBeTruthy();
  expect(screen.getByText('AED 400.00')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('search-item-0'));
  expect(router.push).toHaveBeenCalledWith('/transaction/a');
  await fireEvent.press(screen.getByTestId('search-clear'));
  expect(await screen.findByText('Costa')).toBeTruthy();
});

it('filters by kind and says when nothing is found', async () => {
  await renderWithRepo(<SearchScreen />, seed);
  await fireEvent.press(await screen.findByTestId('search-filter-income'));
  await waitFor(() => expect(screen.queryByText('Costa')).toBeNull());
  expect(screen.getByText('1 item, received in total')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('search-input'), 'zzz');
  expect(await screen.findByText(/Nothing found for “zzz”/)).toBeTruthy();
});

it('shows 40 at first and more on request', async () => {
  await renderWithRepo(<SearchScreen />, { settings, transactions: Array.from({ length: 45 }, (_, i) => transaction({ id: `t${i}`, description: `Item ${i}`, kind: 'cost', amount: 100, date: addDays(today(), -i) })) });
  expect(await screen.findByTestId('search-item-39')).toBeTruthy();
  expect(screen.queryByTestId('search-item-40')).toBeNull();
  await fireEvent.press(screen.getByTestId('search-more'));
  expect(screen.getByTestId('search-item-44')).toBeTruthy();
  expect(screen.queryByTestId('search-more')).toBeNull();
});

it('has a message for a new user', async () => {
  await renderWithRepo(<SearchScreen />, { settings });
  expect(await screen.findByText('Nothing added yet. What you add shows here.')).toBeTruthy();
});
