// Ads for free users (Pro has none): starts Google's library once the user is past setup, and holds the full-screen ads.
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { setOpeningHold } from '@/components/ui';
import { useRepoQuery } from '@/data/DataProvider';
import { today } from '@/lib/dates';
import { usePro } from '@/lib/pro';
import { FullAds, START_WAIT_MS } from './fullAds';
import { adSdk } from './sdk';
import type { AdSdk } from './types';

const BREAK_KEY = 'moneyplanner.ads.lastbreak.v1';

interface Ads {
  /** Small ads may show. */
  on: boolean;
  /** The law gives this user a way to change their consent: Settings > About shows it. */
  privacyOptions: boolean;
  sdk: AdSdk;
  full: FullAds | null;
}
const AdsContext = createContext<Ads>({ on: false, privacyOptions: false, sdk: adSdk, full: null });
export const useAds = () => useContext(AdsContext);

export function AdsProvider({ children, sdk = adSdk }: { children: ReactNode; sdk?: AdSdk }) {
  const { isPro, loading: proLoading } = usePro();
  const { data: settings } = useRepoQuery((r) => r.getSettings());
  const [started, setStarted] = useState<{ ok: boolean; privacyOptions: boolean } | null>(null);
  const asked = useRef(false);
  const [full] = useState(
    () =>
      new FullAds({
        loadFull: sdk.loadFull,
        now: Date.now,
        today,
        lastBreak: {
          get: () => SecureStore.getItemAsync(BREAK_KEY).catch(() => null),
          set: (day) => SecureStore.setItemAsync(BREAK_KEY, day).catch(() => {}),
        },
      }),
  );

  const known = !proLoading && settings !== undefined;
  const setup = settings?.onboarded === false;
  const wanted = sdk.supported && known && !isPro && !setup;

  useEffect(() => {
    if (setup) full.skipThisStart();
  }, [setup, full]);

  useEffect(() => {
    if (!wanted || asked.current) return;
    asked.current = true;
    sdk.start().then(setStarted, () => setStarted({ ok: false, privacyOptions: false }));
  }, [wanted, sdk]);

  const on = wanted && started?.ok === true;
  useEffect(() => {
    if (on) full.setState('on');
    else if (!sdk.supported || (known && !wanted) || started) full.setState('off');
  }, [on, sdk, known, wanted, started, full]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') full.left();
      if (s === 'active') full.cameBack();
    });
    return () => sub.remove();
  }, [full]);

  const value = useMemo(() => ({ on, privacyOptions: wanted && started?.privacyOptions === true, sdk, full }), [on, wanted, started, sdk, full]);
  return <AdsContext.Provider value={value}>{children}</AdsContext.Provider>;
}

/** Shows the start ad. Mounted inside the lock, so it never shows over the lock screen. */
export function StartAd() {
  const { full } = useAds();
  useEffect(() => {
    if (!full) return;
    // The opening waits for it. Without an opening (after a PIN) it shows only if it is ready.
    const opening = setOpeningHold(() => full.start(START_WAIT_MS));
    if (!opening) void full.start(0);
    // After AdsProvider's own listener has noted the return, and after the lock had its turn to close the app.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') timer = setTimeout(() => void full.start(0), 50);
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    return () => {
      clearTimeout(timer);
      sub.remove();
      setOpeningHold(null);
    };
  }, [full]);
  return null;
}

/** For a screen people look at and leave: today's break ad may show on the way back. */
export function useBreakAd() {
  const { on, full } = useAds();
  useEffect(() => {
    if (on) void full?.prepareBreak();
  }, [on, full]);
  useEffect(
    () => () => {
      setTimeout(() => void full?.takeBreak(), 400);
    },
    [full],
  );
}
