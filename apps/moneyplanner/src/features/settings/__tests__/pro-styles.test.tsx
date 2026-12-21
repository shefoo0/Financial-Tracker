import { fireEvent, render, screen } from '@testing-library/react-native';

import { chartStyleOf, CHART_STYLE_NAMES, isProChartStyle } from '@/constants/theme';
import { ChartStyleSetting } from '@/features/settings/ChartStyleSetting';

import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));

beforeEach(() => {
  resetRouterMock();
  mockPro = false;
});

describe('Pro card styles', () => {
  it('has five free styles and four Pro ones', () => {
    expect(CHART_STYLE_NAMES.filter((n) => !isProChartStyle(n))).toEqual(['plain', 'ocean', 'emerald', 'sunset', 'graphite']);
    expect(CHART_STYLE_NAMES.filter(isProChartStyle)).toEqual(['midnight', 'rose', 'desert', 'lagoon']);
  });

  it('shows a Pro style as plain without Pro, keeping the setting for a restored purchase', () => {
    expect(chartStyleOf('midnight', false)).toBe('plain');
    expect(chartStyleOf('midnight', true)).toBe('midnight');
    expect(chartStyleOf('ocean', false)).toBe('ocean');
  });

  it('opens Pro when a free user taps a Pro style, and saves nothing', async () => {
    const onChange = jest.fn();
    await render(<ChartStyleSetting value="plain" onChange={onChange} />);
    expect(screen.getByTestId('chart-style-rose').props.accessibilityLabel).toBe('Rose, a Pro style. Opens Pro.');
    await fireEvent.press(screen.getByTestId('chart-style-rose'));
    expect(router.push).toHaveBeenCalledWith('/pro');
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('chart-style-ocean'));
    expect(onChange).toHaveBeenCalledWith('ocean');
  });

  it('lets Pro users pick a Pro style', async () => {
    mockPro = true;
    const onChange = jest.fn();
    await render(<ChartStyleSetting value="plain" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId('chart-style-lagoon'));
    expect(onChange).toHaveBeenCalledWith('lagoon');
  });
});
