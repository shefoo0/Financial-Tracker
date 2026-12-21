import { screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { SkeletonScreen } from '../Skeleton';
import { renderWithRepo } from '../../../../test-support/render';

jest.mock('@/global.css', () => ({}));

describe('loading placeholders', () => {
  it.each(['home', 'budget', 'list'] as const)('%s: one "Loading" progress element for screen readers, not a pile of empty boxes', async (layout) => {
    await renderWithRepo(<SkeletonScreen layout={layout} />);
    expect(screen.getByLabelText('Loading').props.accessibilityRole).toBe('progressbar');
  });

  it('asks whether the phone wants reduced motion (the pulse then stays still)', async () => {
    const spy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await renderWithRepo(<SkeletonScreen layout="home" />);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(screen.getByTestId('skeleton')).toBeTruthy();
    spy.mockRestore();
  });
});
