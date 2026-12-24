import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import SettingsScreen from '@/app/settings';
import { defaultSettings } from '@/data/defaults';
import { renderWithRepo } from '../../../../test-support/render';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
const mockAds = { on: true, privacyOptions: false, full: null, sdk: { showPrivacyOptions: jest.fn(async () => {}) } };
jest.mock('@/features/ads/AdsProvider', () => ({ useAds: () => mockAds }));

const open = async () => {
  await renderWithRepo(<SettingsScreen />, { settings: { ...defaultSettings(), onboarded: true } });
  await waitFor(() => expect(screen.getByTestId('settings-about-row')).toBeTruthy());
};

it('Privacy settings shows only where the law requires it, and opens the form', async () => {
  mockAds.privacyOptions = false;
  await open();
  expect(screen.queryByTestId('settings-privacy-row')).toBeNull();
  await screen.unmount();

  mockAds.privacyOptions = true;
  await open();
  await fireEvent.press(screen.getByTestId('settings-privacy-row'));
  expect(mockAds.sdk.showPrivacyOptions).toHaveBeenCalledTimes(1);
});
