// The Android side of consent, with Google's library mocked.
import { AdsConsent } from 'react-native-google-mobile-ads';

import { adSdk } from '../sdk.android';

const mockInit = jest.fn(async () => []);
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({ initialize: mockInit, setRequestConfiguration: async () => {} }),
  AdsConsent: { gatherConsent: jest.fn(), getConsentInfo: jest.fn(), showPrivacyOptionsForm: jest.fn(async () => ({})) },
  AdsConsentDebugGeography: { EEA: 1 },
  MaxAdContentRating: { PG: 'PG' },
  AdEventType: {},
  BannerAdSize: {},
}));
const gather = AdsConsent.gatherConsent as jest.Mock;
const info = AdsConsent.getConsentInfo as jest.Mock;

const early = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  gather.mockResolvedValue({});
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_CONSENT_TEST;
  delete process.env.EXPO_PUBLIC_REAL_ADS;
});

it('starts ads only when they may be requested, after asking', async () => {
  info.mockResolvedValue({ canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' });
  expect(await adSdk.start(early)).toEqual({ ok: false, privacyOptions: true });
  expect(mockInit).not.toHaveBeenCalled();
  info.mockResolvedValue({ canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' });
  expect(await adSdk.start(early)).toEqual({ ok: true, privacyOptions: false });
  expect(gather.mock.invocationCallOrder[1]).toBeLessThan(mockInit.mock.invocationCallOrder[0]);
});

it('when asking fails, what was agreed before still counts', async () => {
  gather.mockRejectedValue(new Error('offline'));
  info.mockResolvedValue({ canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' });
  expect(await adSdk.start(early)).toEqual({ ok: true, privacyOptions: true });
  info.mockResolvedValue({ canRequestAds: false, privacyOptionsRequirementStatus: 'UNKNOWN' });
  expect(await adSdk.start(early)).toEqual({ ok: false, privacyOptions: false });
});

it('acts as if in Europe only in a consent test build, never with real ads', async () => {
  info.mockResolvedValue({ canRequestAds: false });
  await adSdk.start(early);
  expect(gather).toHaveBeenLastCalledWith({});
  process.env.EXPO_PUBLIC_CONSENT_TEST = '1';
  await adSdk.start(early);
  expect(gather).toHaveBeenLastCalledWith({ debugGeography: 1 });
  process.env.EXPO_PUBLIC_REAL_ADS = '1';
  await adSdk.start(early);
  expect(gather).toHaveBeenLastCalledWith({});
});

it('when an earlier start settled the consent, ads do not wait for the new check', async () => {
  let answer = () => {};
  gather.mockReturnValue(new Promise<void>((r) => (answer = r)));
  info.mockResolvedValue({ canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' });
  const done = adSdk.start(early);
  for (let i = 0; i < 10; i++) await Promise.resolve();
  expect(early).toHaveBeenCalledWith({ ok: true, privacyOptions: false });
  // The new check can still turn ads off.
  info.mockResolvedValue({ canRequestAds: false });
  answer();
  expect((await done).ok).toBe(false);
});
