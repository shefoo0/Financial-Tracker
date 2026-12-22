import { fireEvent, render, screen } from '@testing-library/react-native';

import { lookOf, LOOK_NAMES, isProLook } from '@/constants/theme';
import { defaultSettings } from '@/data/defaults';
import { LookSetting } from '@/features/settings/LookSetting';

import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));

beforeEach(() => {
  resetRouterMock();
  mockPro = false;
});

describe('App colour', () => {
  it('is green for everyone and comes with eight Pro colours', () => {
    expect(LOOK_NAMES.filter((n) => !isProLook(n))).toEqual(['green']);
    expect(LOOK_NAMES.filter(isProLook)).toEqual(['calm', 'ocean', 'sunset', 'graphite', 'midnight', 'rose', 'desert', 'lagoon']);
    expect(defaultSettings().look).toBe('green');
  });

  it('shows a Pro colour as green without Pro, keeping the setting for a restored purchase', () => {
    expect(lookOf('midnight', false)).toBe('green');
    expect(lookOf('midnight', true)).toBe('midnight');
  });

  it('opens Pro when a free user taps a Pro colour, and saves nothing', async () => {
    const onChange = jest.fn();
    const onLocked = jest.fn();
    await render(<LookSetting value="green" onChange={onChange} onLocked={onLocked} />);
    expect(screen.getByTestId('look-rose').props.accessibilityLabel).toBe('Rose, a Pro colour. Opens Pro.');
    await fireEvent.press(screen.getByTestId('look-rose'));
    expect(onLocked).toHaveBeenCalled(); // closes the sheet, which would cover the Pro screen
    expect(router.push).toHaveBeenCalledWith('/pro');
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('look-green'));
    expect(onChange).toHaveBeenCalledWith('green');
  });

  it('lets Pro users pick a Pro colour', async () => {
    mockPro = true;
    const onChange = jest.fn();
    await render(<LookSetting value="green" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId('look-lagoon'));
    expect(onChange).toHaveBeenCalledWith('lagoon');
  });
});
