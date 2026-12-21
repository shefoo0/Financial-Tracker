import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import BudgetGroups from '@/app/budget-groups';
import { DEFAULT_CATEGORIES, defaultSettings } from '@/data/defaults';

import { resetRouterMock, router } from '../../../test-support/expo-router-mock';
import { renderWithRepo } from '../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));

const settings = { ...defaultSettings(), onboarded: true };

beforeEach(() => {
  resetRouterMock();
  mockPro = false;
});

describe('Budget groups', () => {
  it('shows the groups to free users with Unlock Pro, and nothing to edit', async () => {
    await renderWithRepo(<BudgetGroups />, { settings, categories: DEFAULT_CATEGORIES });
    expect(await screen.findByTestId('groups-pro')).toBeTruthy();
    expect(screen.queryByTestId('group-name-everyday')).toBeNull();
    expect(screen.queryByTestId('groups-add')).toBeNull();
    await fireEvent.press(screen.getByTestId('groups-unlock'));
    expect(router.push).toHaveBeenCalledWith('/pro');
  });

  it('lets Pro add, rename, reorder and delete groups', async () => {
    mockPro = true;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    const { repo } = await renderWithRepo(<BudgetGroups />, { settings, categories: DEFAULT_CATEGORIES });
    await fireEvent.press(await screen.findByTestId('groups-add'));
    expect(screen.getByText('Give the group a name.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('groups-new-name'), 'Kids');
    await fireEvent.press(screen.getByTestId('groups-add'));
    await waitFor(async () => expect((await repo.listCategoryGroups()).map((g) => g.name)).toEqual(['Bills & essentials', 'Everyday', 'Savings & goals', 'Debt', 'Kids']));

    const field = screen.getByTestId('group-name-everyday');
    await fireEvent.changeText(field, 'Day to day');
    await fireEvent(field, 'blur');
    await waitFor(async () => expect((await repo.listCategoryGroups()).find((g) => g.id === 'everyday')?.name).toBe('Day to day'));

    await fireEvent.press(screen.getByTestId('group-up-savings'));
    await waitFor(async () => expect((await repo.listCategoryGroups()).map((g) => g.id).slice(0, 3)).toEqual(['bills', 'savings', 'everyday']));

    await fireEvent.press(screen.getByTestId('group-delete-debt'));
    await waitFor(async () => expect((await repo.listCategoryGroups()).map((g) => g.id)).not.toContain('debt'));
    alert.mockRestore();
  });

  it('refuses a name another group has', async () => {
    mockPro = true;
    await renderWithRepo(<BudgetGroups />, { settings, categories: DEFAULT_CATEGORIES });
    const field = await screen.findByTestId('group-name-debt');
    await fireEvent.changeText(field, 'everyday');
    await fireEvent(field, 'blur');
    expect(await screen.findByText('There is already a group with that name.')).toBeTruthy();
  });
});
