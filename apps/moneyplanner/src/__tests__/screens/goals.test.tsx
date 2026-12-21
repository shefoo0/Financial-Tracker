import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import GoalsScreen from '@/app/goals';
import BudgetScreen from '@/app/(tabs)/budget';
import { defaultSettings } from '@/data/defaults';
import { goalProgress } from '@/engine';
import { suggestedDue } from '@/features/goals/goals';
import { addMonthKey, monthKey, today } from '@/lib/dates';
import { formatMoneyTrim } from '@/lib/money';
import type { Goal } from '@/types';

import { resetRouterMock, router } from '../../../test-support/expo-router-mock';
import { renderWithRepo } from '../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));

const settings = { ...defaultSettings(), onboarded: true, payday: null, budgetPeriod: 'month' as const };
const due = `${addMonthKey(monthKey(today()), 6)}-01`;
const goal = (o: Partial<Goal> = {}): Goal => ({ id: 'g1', name: 'School fees', kind: 'school', target: 600000, dueDate: due, archived: false, sort: 0, createdAt: today(), ...o });

beforeEach(() => {
  resetRouterMock();
  mockPro = false;
});

describe('Goals', () => {
  it('starts a ready-made goal with its name, and shows how much a month', async () => {
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings });
    await fireEvent.press(await screen.findByTestId('goals-start-school'));
    expect(screen.getByTestId('goal-name').props.value).toBe('School fees');
    await fireEvent.press(screen.getByTestId('goal-save'));
    expect(screen.getByTestId('goal-error').props.children).toBe('Set how much you need.');
    await fireEvent.changeText(screen.getByTestId('goal-target'), '6000');
    await fireEvent.press(screen.getByTestId('goal-save'));
    // School fees start with the next 1 September.
    const sept = suggestedDue('school', today());
    await waitFor(async () => expect(await repo.listGoals()).toEqual([expect.objectContaining({ name: 'School fees', kind: 'school', target: 600000, dueDate: sept })]));
    const [g] = await repo.listGoals();
    const monthly = goalProgress(g, [], today()).monthly!;
    expect(screen.getByTestId(`goal-monthly-${g.id}`).props.children).toBe(`${formatMoneyTrim(monthly, 'AED')} a month`);
  });

  it('adds money with Undo, and refuses to use more than the goal holds', async () => {
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal()] });
    await fireEvent.press(await screen.findByTestId('goal-add-g1'));
    await fireEvent.changeText(screen.getByTestId('goal-move-amount'), '3000');
    await fireEvent.press(screen.getByTestId('goal-move-save'));
    await waitFor(async () => expect(await repo.listGoalMoves('g1')).toEqual([expect.objectContaining({ amount: 300000, date: today() })]));
    expect(await screen.findByText('AED 3,000.00 added to School fees · halfway there')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('goal-use-g1'));
    await fireEvent.changeText(screen.getByTestId('goal-move-amount'), '4000');
    await fireEvent.press(screen.getByTestId('goal-move-save'));
    expect(screen.getByTestId('goal-move-error').props.children).toBe('That is more than this goal holds.');
  });

  it('takes an added amount back with Undo', async () => {
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal()] });
    await fireEvent.press(await screen.findByTestId('goal-add-g1'));
    await fireEvent.changeText(screen.getByTestId('goal-move-amount'), '100');
    await fireEvent.press(screen.getByTestId('goal-move-save'));
    await fireEvent.press(await screen.findByTestId('undo-button'));
    await waitFor(async () => expect(await repo.listGoalMoves('g1')).toEqual([]));
  });

  it('keeps free users to 2 goals; linking a goal to an account is free', async () => {
    await renderWithRepo(<GoalsScreen />, { settings, goals: [goal(), goal({ id: 'g2', name: 'Rent', kind: 'rent' })] });
    expect(await screen.findByTestId('goals-limit')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('goals-start-car'));
    expect(router.push).toHaveBeenCalledWith('/pro');
    await fireEvent.press(screen.getByTestId('goal-open-g1'));
    expect(screen.getByTestId('goal-account')).toBeTruthy();
    expect(screen.queryByTestId('goal-account-pro')).toBeNull();
  });

  it('lets Pro unlink a goal from its account', async () => {
    mockPro = true;
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal({ accountId: 'main' })] });
    await fireEvent.press(await screen.findByTestId('goal-open-g1'));
    await fireEvent.press(screen.getByTestId('goal-account'));
    await fireEvent.press(await screen.findByTestId('goal-account-option-none'));
    await fireEvent.press(screen.getByTestId('goal-save'));
    await waitFor(async () => expect((await repo.listGoals())[0].accountId ?? null).toBeNull());
  });

  it('lets Pro start more goals and deletes a goal after asking', async () => {
    mockPro = true;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal(), goal({ id: 'g2', name: 'Rent', kind: 'rent' })] });
    expect(screen.queryByTestId('goals-limit')).toBeNull();
    await fireEvent.press(await screen.findByTestId('goals-start-car'));
    expect(screen.getByTestId('goal-account')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('goal-name'), 'Car renewal');
    await fireEvent.changeText(screen.getByTestId('goal-target'), '2500');
    await fireEvent.press(screen.getByTestId('goal-save'));
    await waitFor(async () => expect(await repo.listGoals()).toHaveLength(3));
    await fireEvent.press(screen.getByTestId('goal-open-g2'));
    await fireEvent.press(screen.getByTestId('goal-delete'));
    await waitFor(async () => expect((await repo.listGoals()).map((g) => g.id)).not.toContain('g2'));
    alert.mockRestore();
  });

  it('a free user archives a goal to make room, and brings it back only when there is room', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.text === 'Archive')?.onPress?.());
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal(), goal({ id: 'g2', name: 'Rent', kind: 'rent' })] });
    await fireEvent.press(await screen.findByTestId('goal-open-g1'));
    await fireEvent.press(screen.getByTestId('goal-archive'));
    await waitFor(async () => expect((await repo.listGoals()).find((g) => g.id === 'g1')?.archived).toBe(true));
    expect(await screen.findByTestId('goals-archived')).toBeTruthy();
    expect(screen.queryByTestId('goal-open-g1')).toBeNull();
    // Room for one more: a new goal can start without Pro.
    await fireEvent.press(screen.getByTestId('goals-start-car'));
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('goal-target'), '2500');
    await fireEvent.press(screen.getByTestId('goal-save'));
    await waitFor(async () => expect((await repo.listGoals()).filter((g) => !g.archived)).toHaveLength(2));
    // Two active again: bringing the archived one back asks for Pro.
    await fireEvent.press(await screen.findByTestId('goal-restore-g1'));
    expect(router.push).toHaveBeenCalledWith('/pro');
    alert.mockRestore();
  });

  it('brings an archived goal back when there is room', async () => {
    const { repo } = await renderWithRepo(<GoalsScreen />, { settings, goals: [goal({ archived: true })] });
    await fireEvent.press(await screen.findByTestId('goal-restore-g1'));
    await waitFor(async () => expect((await repo.listGoals())[0].archived).toBe(false));
    expect(await screen.findByTestId('goal-open-g1')).toBeTruthy();
  });

  it('shows the goals on the Budget tab with what they ask this period', async () => {
    await renderWithRepo(<BudgetScreen />, { settings, goals: [goal()] });
    expect(await screen.findByTestId('budget-goals')).toBeTruthy();
    expect(screen.getByTestId('budget-goals-total').props.children.join('')).toBe('AED 1,000 set aside');
    await fireEvent.press(screen.getByTestId('budget-goals-open'));
    expect(router.push).toHaveBeenCalledWith('/goals');
  });
});
