import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { skipOpening } from '@/components/ui';
import { defaultSettings } from '@/data/defaults';
import { ProProvider } from '@/lib/pro';
import type { ProStore } from '@/lib/purchases';
import { renderWithRepo } from '../../../../test-support/render';
import { router } from '../../../../test-support/expo-router-mock';
import { AdCard, AdStrip, stripNow } from '../AdCard';
import { AdsProvider, StartAd, useAds } from '../AdsProvider';
import type { AdSdk } from '../types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));

const store: ProStore = { connect: async () => false, products: async () => [], owned: async () => null, buy: async () => {}, restore: async () => null, listen: () => () => {}, disconnect: async () => {} };
const settings = (onboarded = true) => ({ ...defaultSettings(), onboarded });

function fake(over: Partial<AdSdk> = {}, result: 'loads' | 'fails' = 'loads') {
  const start = jest.fn(async () => ({ ok: true, privacyOptions: false }));
  function Banner({ onLoaded, onFailed }: { onLoaded: () => void; onFailed: () => void }) {
    useEffect(() => (result === 'loads' ? onLoaded() : onFailed()), [onLoaded, onFailed]);
    return <Text>the ad</Text>;
  }
  const sdk: AdSdk = { supported: true, start, showPrivacyOptions: async () => {}, loadFull: () => null, Banner, ...over };
  return { sdk, start };
}
const State = () => <Text>{useAds().on ? 'ads on' : 'ads off'}</Text>;
const show = async (sdk: AdSdk, onboarded = true) => {
  await renderWithRepo(
    <ProProvider store={store}>
      <AdsProvider sdk={sdk}>
        <State />
        <AdCard />
        <AdStrip />
      </AdsProvider>
    </ProProvider>,
    { settings: settings(onboarded) },
  );
  await act(async () => {});
};

afterEach(() => {
  delete process.env.EXPO_PUBLIC_PRO_PREVIEW;
});

it('free: shows the marked card, with a way to Pro', async () => {
  const { sdk } = fake();
  await show(sdk);
  await waitFor(() => expect(screen.getByTestId('ad-card')).toBeTruthy());
  expect(screen.getByTestId('ad-strip')).toBeTruthy();
  expect(screen.getByText('Ad')).toBeTruthy();
  expect(stripNow.height).toBeGreaterThan(50);
  await fireEvent.press(screen.getByTestId('ad-remove'));
  expect(router.push).toHaveBeenCalledWith('/pro');
});

it('Pro: Google\'s library is not even started', async () => {
  process.env.EXPO_PUBLIC_PRO_PREVIEW = '1';
  const { sdk, start } = fake();
  await show(sdk);
  expect(start).not.toHaveBeenCalled();
  expect(screen.queryByTestId('ad-card')).toBeNull();
});

it('not during setup, without consent, or where ads are not supported', async () => {
  const setup = fake();
  await show(setup.sdk, false);
  expect(setup.start).not.toHaveBeenCalled();
  await screen.unmount();

  await show(fake({ start: async () => ({ ok: false, privacyOptions: true }) }).sdk);
  expect(screen.getByText('ads off')).toBeTruthy();
  await screen.unmount();

  const none = fake({ supported: false });
  await show(none.sdk);
  expect(none.start).not.toHaveBeenCalled();
});

it('no ad to show: the frame goes away', async () => {
  await show(fake({}, 'fails').sdk);
  expect(screen.getByText('ads on')).toBeTruthy();
  expect(screen.queryByTestId('ad-card')).toBeNull();
  expect(screen.queryByTestId('ad-strip')).toBeNull();
  expect(stripNow.height).toBe(0);
});

it('after a PIN (no opening) the start ad covers the app until it is closed, and does not come back on a profile switch', async () => {
  skipOpening();
  let close = (_: boolean) => {};
  const showAd = jest.fn(() => new Promise<boolean>((r) => (close = r)));
  const { sdk } = fake({ loadFull: (kind) => (kind === 'start' ? { loaded: Promise.resolve(true), show: showAd } : null) });
  const app = () =>
    renderWithRepo(
      <ProProvider store={store}>
        <AdsProvider sdk={sdk}>
          <StartAd />
        </AdsProvider>
      </ProProvider>,
      { settings: settings() },
    );
  await app();
  expect(screen.getByTestId('start-wait', { includeHiddenElements: true })).toBeTruthy();
  await waitFor(() => expect(showAd).toHaveBeenCalledTimes(1));
  await act(async () => close(true));
  expect(screen.queryByTestId('start-wait')).toBeNull();
  await screen.unmount();

  await app();
  await act(async () => {});
  expect(screen.queryByTestId('start-wait')).toBeNull();
  expect(showAd).toHaveBeenCalledTimes(1);
});
