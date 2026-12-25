import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DEFAULT_CATEGORIES, defaultSettings } from '@/data/defaults';
import { addDays, today } from '@/lib/dates';

import { renderWithRepo } from '../../../../test-support/render';
import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { QuickAddButton } from '../../../../test-support/quick-add';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));

beforeEach(resetRouterMock);

describe('QuickAddButton', () => {
  it('has an accessible Add button and opens the sheet', async () => {
    await renderWithRepo(<QuickAddButton />);
    const fab = screen.getByTestId('quick-add');
    expect(fab.props.accessibilityLabel).toBe('Add');
    expect(screen.queryByTestId('quick-add-sheet')).toBeNull();
    await fireEvent.press(fab);
    expect(await screen.findByTestId('quick-add-sheet')).toBeTruthy();
  });

  it.each([
    ['quick-add-income', '/recurring/new?kind=income'],
    ['quick-add-cost', '/recurring/new?kind=cost'],
    ['quick-add-one-time', '/transaction/new'],
  ])('%s pushes %s and closes the sheet', async (id, href) => {
    await renderWithRepo(<QuickAddButton />);
    await fireEvent.press(screen.getByTestId('quick-add'));
    await fireEvent.press(await screen.findByTestId(id));
    expect(router.push).toHaveBeenCalledWith(href);
    expect(screen.queryByTestId('quick-add-sheet')).toBeNull();
  });

  it('adds the default date to the one-time route', async () => {
    await renderWithRepo(<QuickAddButton defaultDate="2026-03-01" />);
    await fireEvent.press(screen.getByTestId('quick-add'));
    await fireEvent.press(await screen.findByTestId('quick-add-one-time'));
    expect(router.push).toHaveBeenCalledWith('/transaction/new?date=2026-03-01');
  });

  it('lists the one-time item first and highlights the last chosen row', async () => {
    await renderWithRepo(<QuickAddButton />);
    await fireEvent.press(screen.getByTestId('quick-add'));
    const rows = await screen.findAllByTestId(/^quick-add-(income|cost|one-time)$/);
    expect(rows[0].props.testID).toBe('quick-add-one-time');
    expect(screen.getByTestId('quick-add-one-time').props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByTestId('quick-add-cost'));
    await fireEvent.press(screen.getByTestId('quick-add'));
    await waitFor(() => expect(screen.getByTestId('quick-add-cost').props.accessibilityState).toMatchObject({ selected: true }));
  });
});

describe('Add a cost', () => {
  const settings = { ...defaultSettings(), onboarded: true, payday: null, budgetPeriod: 'month' as const };
  const categories = DEFAULT_CATEGORIES.map((c) => (c.id === 'groceries' ? { ...c, monthlyLimit: 120000 } : c));
  const open = async () => {
    const r = await renderWithRepo(<QuickAddButton />, { settings, categories });
    await fireEvent.press(screen.getByTestId('quick-add'));
    await screen.findByTestId('quick-cost');
    return r;
  };
  const keys = async (s: string) => {
    for (const k of s) await fireEvent.press(screen.getByTestId(`quick-key-${k === '.' ? 'dot' : k}`));
  };

  it('asks for an amount, then a category', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    expect(screen.getByTestId('quick-cost-error').props.children).toBe('Type an amount first.');
    await keys('45');
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    expect(screen.getByTestId('quick-cost-error').props.children).toBe('Choose a category.');
  });

  it('shows what is left on budgeted chips, saves the cost and says what is left', async () => {
    const { repo } = await open();
    expect(screen.getByTestId('quick-cost-cat-groceries').props.accessibilityLabel).toMatch(/AED 1,200(\.00)? left/);
    await keys('45.5');
    await fireEvent.press(screen.getByTestId('quick-cost-cat-groceries'));
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    await waitFor(async () =>
      expect(await repo.listTransactions()).toEqual([expect.objectContaining({ kind: 'cost', categoryId: 'groceries', amount: 4550, date: today(), description: 'Groceries' })]),
    );
    expect(screen.queryByTestId('quick-add-sheet')).toBeNull();
    expect(await screen.findByText('AED\u00a045.50 added to Groceries · AED\u00a01,154.50 left this period')).toBeTruthy();
  });

  it('takes the cost back with Undo', async () => {
    const { repo } = await open();
    await keys('20');
    await fireEvent.press(screen.getByTestId('quick-cost-cat-groceries'));
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    await waitFor(async () => expect(await repo.listTransactions()).toHaveLength(1));
    await fireEvent.press(await screen.findByTestId('undo-button'));
    await waitFor(async () => expect(await repo.listTransactions()).toEqual([]));
  });

  it('saves money back as a refund in the category, yesterday', async () => {
    const { repo } = await open();
    await fireEvent.press(screen.getByTestId('quick-cost-refund'));
    await fireEvent.press(screen.getByTestId('quick-cost-date'));
    await keys('30');
    await fireEvent.press(screen.getByTestId('quick-cost-cat-groceries'));
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    await waitFor(async () =>
      expect(await repo.listTransactions()).toEqual([
        expect.objectContaining({ kind: 'income', categoryId: 'groceries', amount: 3000, description: 'Groceries refund', date: addDays(today(), -1) }),
      ]),
    );
  });

  it('Add again fills in a usual cost, which can still be changed, and keeps its name', async () => {
    const careem = (id: string, amount: number, ago: number) => ({ id, kind: 'cost' as const, date: addDays(today(), -ago), description: 'Careem', categoryId: 'transport', amount, note: '', source: 'manual' as const, importId: null, planned: false });
    const { repo } = await renderWithRepo(<QuickAddButton />, { settings, categories, transactions: [careem('a', 2500, 9), careem('b', 2800, 2)] });
    await fireEvent.press(screen.getByTestId('quick-add'));
    const chip = await screen.findByTestId('quick-again-0');
    expect(chip.props.accessibilityLabel).toBe('Add Careem again, AED 28.00');
    await fireEvent.press(chip);
    expect(screen.getByTestId('quick-cost-amount').props.children).toBe('AED 28');
    expect(screen.getByLabelText(/^Add Careem to Transport/)).toBeTruthy();
    // A second tap clears it.
    await fireEvent.press(screen.getByTestId('quick-again-0'));
    expect(screen.getByTestId('quick-cost-amount').props.children).toBe('AED 0');
    await fireEvent.press(screen.getByTestId('quick-again-0'));
    await fireEvent.press(screen.getByTestId('quick-key-back'));
    await fireEvent.press(screen.getByTestId('quick-cost-save'));
    await waitFor(async () => expect((await repo.listTransactions()).find((t) => t.date === today())).toMatchObject({ description: 'Careem', amount: 200, categoryId: 'transport' }));
  });

  it('has no Add again row until something was bought twice', async () => {
    await open();
    expect(screen.queryByTestId('quick-again')).toBeNull();
  });
});
