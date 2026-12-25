import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import BudgetScreen from '@/app/(tabs)/budget';
import BudgetSetup from '@/app/budget-setup';
import { DEFAULT_CATEGORIES, defaultSettings } from '@/data/defaults';
import { budgetPeriodFor } from '@/engine';
import { addMonthKey, monthKey, today } from '@/lib/dates';

import { params, resetRouterMock, router } from '../../../test-support/expo-router-mock';
import { recurring, renderWithRepo, transaction } from '../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));

// Calendar months keep the tests independent of the payday; amounts are what the tests check.
const settings = { ...defaultSettings(), onboarded: true, payday: null, budgetPeriod: 'month' as const };
const withLimit = DEFAULT_CATEGORIES.map((c) => (c.id === 'groceries' ? { ...c, monthlyLimit: 120000 } : c));
const periodStart = () => budgetPeriodFor(today(), { settings, recurring: [] }).start;
const label = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

beforeEach(() => {
  resetRouterMock();
  mockPro = false;
});

describe('Budget tab', () => {
  it('starts with a setup card when nothing has a budget', async () => {
    await renderWithRepo(<BudgetScreen />, { settings });
    expect(await screen.findByText('Give every dirham a job')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-setup-start'));
    expect(router.push).toHaveBeenCalledWith('/budget-setup');
  });

  it('shows what is left at the top and on every category, with Left to plan from the salary', async () => {
    await renderWithRepo(<BudgetScreen />, {
      settings,
      categories: withLimit,
      recurring: [recurring({ id: 's', name: 'Salary', kind: 'income', categoryId: 'salary', amount: 1800000, schedule: { type: 'monthly', day: 1 } })],
      transactions: [transaction({ id: 't', description: 'Carrefour', kind: 'cost', categoryId: 'groceries', amount: 5000, date: today() })],
    });
    expect(await screen.findByTestId('budget-hero')).toBeTruthy();
    expect(screen.getByTestId('budget-left')).toHaveTextContent(/1,150/);
    expect(label('budget-cat-groceries')).toMatch(/^Groceries: AED 1,150\.00 left of AED 1,200\.00, spent AED 50\.00\./);
    expect(label('budget-group-toggle-everyday')).toBe('Everyday: AED 1,150.00 left of AED 1,200.00');
    expect(screen.getByTestId('budget-left-to-plan')).toBeTruthy();
    // Groups fold away.
    await fireEvent.press(screen.getByTestId('budget-group-toggle-everyday'));
    expect(screen.queryByTestId('budget-cat-groceries')).toBeNull();
  });

  it('a long press moves a category up in its group (screen readers get Move up / Move down actions)', async () => {
    const cats = DEFAULT_CATEGORIES.map((c) => (c.id === 'groceries' || c.id === 'dining' ? { ...c, monthlyLimit: 100000 } : c));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Move up')?.onPress?.());
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: cats });
    const dining = await screen.findByTestId('budget-cat-dining');
    expect(dining.props.accessibilityActions).toEqual([{ name: 'moveUp', label: 'Move up' }]);
    expect(screen.getByTestId('budget-cat-groceries').props.accessibilityActions).toEqual([{ name: 'moveDown', label: 'Move down' }]);
    await fireEvent(dining, 'longPress');
    expect(alert).toHaveBeenCalledWith('Move Dining & Coffee', undefined, expect.any(Array));
    await waitFor(async () => {
      const all = await repo.listCategories();
      const sort = (id: string) => all.find((c) => c.id === id)!.sort;
      expect(sort('dining')).toBeLessThan(sort('groceries'));
    });
    alert.mockRestore();
  });

  it('saves a new amount from the category sheet; carrying over is Pro', async () => {
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    await fireEvent.press(await screen.findByTestId('budget-cat-groceries'));
    expect(screen.getByTestId('budget-sheet-history')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-sheet-rollover-pro'));
    // The sheet closes first: it would cover the Pro screen.
    expect(router.push).toHaveBeenCalledWith('/pro');
    await waitFor(() => expect(screen.queryByTestId('budget-sheet-amount')).toBeNull());
    await fireEvent.press(screen.getByTestId('budget-cat-groceries'));
    await fireEvent.changeText(screen.getByTestId('budget-sheet-amount'), '900');
    await fireEvent.press(screen.getByTestId('budget-sheet-save'));
    await waitFor(async () => expect(await repo.listBudgets()).toEqual([{ categoryId: 'groceries', periodStart: periodStart(), amount: 90000 }]));
    expect(label('budget-cat-groceries')).toMatch(/AED 900\.00 left of AED 900\.00/);
  });

  it('lets free users use last period as the amount; the 3-month average is Pro', async () => {
    // Spending in each of the last 3 months.
    const back = (n: number) => `${addMonthKey(monthKey(today()), -n)}-10`;
    await renderWithRepo(<BudgetScreen />, {
      settings,
      categories: withLimit,
      transactions: [1, 2, 3].map((n) => transaction({ id: `t${n}`, description: 'Carrefour', kind: 'cost', categoryId: 'groceries', amount: 100000 + n * 1000, date: back(n) })),
    });
    await fireEvent.press(await screen.findByTestId('budget-cat-groceries'));
    expect(label('budget-sheet-suggest-last')).toBe('Use last period: AED 1,010.00');
    await fireEvent.press(screen.getByTestId('budget-sheet-suggest-last'));
    expect(screen.getByTestId('budget-sheet-amount').props.value).toBe('1010.00');
    expect(label('budget-sheet-suggest-average')).toMatch(/a Pro feature/);
    await fireEvent.press(screen.getByTestId('budget-sheet-suggest-average'));
    expect(router.push).toHaveBeenCalledWith('/pro');
  });

  it('lets Pro carry over what is left, from this period on', async () => {
    mockPro = true;
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    await fireEvent.press(await screen.findByTestId('budget-cat-groceries'));
    await fireEvent.press(screen.getByTestId('budget-sheet-rollover'));
    expect(screen.getByTestId('budget-sheet-rollover-all')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-sheet-save'));
    await waitFor(async () =>
      expect((await repo.listCategories()).find((c) => c.id === 'groceries')).toMatchObject({ rollover: 'leftover', rolloverSince: periodStart() }),
    );
  });

  it('turns the 80% and over alerts off for one category', async () => {
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    await fireEvent.press(await screen.findByTestId('budget-cat-groceries'));
    expect(screen.getByTestId('budget-sheet-alerts').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('budget-sheet-alerts'));
    await fireEvent.press(screen.getByTestId('budget-sheet-save'));
    await waitFor(async () => expect((await repo.getSettings()).budgetAlertsMuted).toEqual(['groceries']));
    await fireEvent.press(await screen.findByTestId('budget-cat-groceries'));
    expect(screen.getByTestId('budget-sheet-alerts').props.accessibilityState).toMatchObject({ checked: false });
  });

  it('saves a typed note when the period changes before the field loses focus', async () => {
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    await fireEvent.changeText(await screen.findByTestId('budget-note-input'), 'Car service');
    await fireEvent.press(screen.getByTestId('budget-next'));
    await waitFor(async () => expect(await repo.listPeriodNotes()).toEqual([{ periodStart: periodStart(), text: 'Car service' }]));
  });

  it('keeps a note for each period', async () => {
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    const field = await screen.findByTestId('budget-note-input');
    await fireEvent.changeText(field, '  Eid gifts  ');
    await fireEvent(field, 'blur');
    await waitFor(async () => expect(await repo.listPeriodNotes()).toEqual([{ periodStart: periodStart(), text: 'Eid gifts' }]));
    expect(await screen.findByText('Note saved.')).toBeTruthy();
    // The next period has its own (empty) note.
    await fireEvent.press(screen.getByTestId('budget-next'));
    await waitFor(() => expect(screen.getByTestId('budget-note-input').props.value).toBe(''));
    await fireEvent.press(screen.getByTestId('budget-prev'));
    await waitFor(() => expect(screen.getByTestId('budget-note-input').props.value).toBe('Eid gifts'));
  });

  it('gives a category without a budget one, and removes it again', async () => {
    const { repo } = await renderWithRepo(<BudgetScreen />, { settings, categories: withLimit });
    await fireEvent.press(await screen.findByTestId('budget-add-dining'));
    await fireEvent.changeText(screen.getByTestId('budget-sheet-amount'), '600');
    await fireEvent.press(screen.getByTestId('budget-sheet-save'));
    expect(await screen.findByTestId('budget-cat-dining')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-cat-dining'));
    await fireEvent.press(screen.getByTestId('budget-sheet-remove'));
    await waitFor(() => expect(screen.queryByTestId('budget-cat-dining')).toBeNull());
    expect((await repo.listBudgets()).find((b) => b.categoryId === 'dining')?.amount).toBe(0);
  });
});

describe('Budget setup', () => {
  it('saves the period, then the amounts, then says it is ready', async () => {
    const { repo } = await renderWithRepo(<BudgetSetup />, { settings: { ...settings, budgetPeriod: 'payday' }, categories: withLimit });
    expect(await screen.findByText('Step 1 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-setup-period-month'));
    await fireEvent.press(screen.getByTestId('budget-setup-next'));
    expect(await screen.findByText('Step 2 of 3')).toBeTruthy();
    expect((await repo.getSettings()).budgetPeriod).toBe('month');
    // The old monthly limit is filled in.
    expect(screen.getByText('your old limit')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('budget-setup-amount-dining'), '600');
    await fireEvent.press(screen.getByTestId('budget-setup-next'));
    expect(await screen.findByText('Step 3 of 3')).toBeTruthy();
    expect(await repo.listBudgets()).toEqual([{ categoryId: 'dining', periodStart: periodStart(), amount: 60000 }]);
    expect(screen.getByText(/2 categories have a budget: AED 1,800\.00/)).toBeTruthy();
    // The choice: keep the budgets out of Safe to spend. Off until chosen; the number follows at once.
    const now = () => screen.getByTestId('budget-setup-safe-now').props.children as string;
    const off = now();
    expect(screen.getByTestId('budget-setup-safe-toggle').props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByTestId('budget-setup-safe-toggle'));
    await waitFor(async () => expect((await repo.getSettings()).safeAfterBudgets).toBe(true));
    await waitFor(() => expect(now()).not.toBe(off));
    await fireEvent.press(screen.getByTestId('budget-setup-next'));
    expect(router.back).toHaveBeenCalled();
  });

  it('a period picked and then skipped is not used for the amounts', async () => {
    const salary = recurring({ id: 's', name: 'Salary', kind: 'income', categoryId: 'salary', amount: 1800000, schedule: { type: 'monthly', day: 25 } });
    const paydayWay = { ...settings, budgetPeriod: 'payday' as const };
    const { repo } = await renderWithRepo(<BudgetSetup />, { settings: paydayWay, recurring: [salary] });
    await fireEvent.press(await screen.findByTestId('budget-setup-period-month'));
    await fireEvent.press(screen.getByTestId('budget-setup-skip'));
    expect(await screen.findByText('Step 2 of 3')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('budget-setup-amount-dining'), '600');
    await fireEvent.press(screen.getByTestId('budget-setup-next'));
    expect(await screen.findByText('Step 3 of 3')).toBeTruthy();
    expect((await repo.getSettings()).budgetPeriod).toBe('payday');
    expect(await repo.listBudgets()).toEqual([{ categoryId: 'dining', periodStart: budgetPeriodFor(today(), { settings: paydayWay, recurring: [salary] }).start, amount: 60000 }]);
  });

  it('opens on the amounts from "Plan it", and Fill is Pro', async () => {
    params.current = { step: 'amounts' };
    await renderWithRepo(<BudgetSetup />, { settings, categories: withLimit });
    expect(await screen.findByText('Step 2 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('budget-setup-fill'));
    expect(router.push).toHaveBeenCalledWith('/pro');
  });
});
