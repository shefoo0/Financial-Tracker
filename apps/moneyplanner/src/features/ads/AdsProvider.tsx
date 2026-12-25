// Ads for free users (Pro has none): starts Google's library once the user is past setup, and holds the full-screen ads.
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { openingPlayed, OpeningStill, setOpeningHold } from '@/components/ui';
import { useRepoQuery } from '@/data/DataProvider';
import { today } from '@/lib/dates';
import { usePro } from '@/lib/pro';
import { FullAds, START_WAIT_MS } from './fullAds';
import { adSdk } from './sdk';
import type { AdSdk, AdState } from './types';

const BREAK_KEY = 'moneyplanner.ads.lastbreak.v1';

/** One per app start, not per profile: switching profiles builds this tree again, and must not count as a new start. */
const fulls = new WeakMap<AdSdk, FullAds>();
function fullFor(sdk: AdSdk): FullAds {
  const known = fulls.get(sdk);
  if (known) return known;
  const full = new FullAds({
    loadFull: sdk.loadFull,
    now: Date.now,
    today,
    lastBreak: {
      get: () => SecureStore.getItemAsync(BREAK_KEY).catch(() => null),
      set: (day) => SecureStore.setItemAsync(BREAK_KEY, day).catch(() => {}),
    },
  });
  fulls.set(sdk, full);
  return full;
}

interface Ads {
  /** Small ads may show. */
  on: boolean;
  /** The law gives this user a way to change their consent: Settings shows it. */
  privacyOptions: boolean;
  sdk: AdSdk;
  full: FullAds | null;
  /** A start ad is coming: small ads wait, as Google does not allow one on top of other ads. */
  covering: boolean;
  setCovering: (on: boolean) => void;
}
const AdsContext = createContext<Ads>({ on: false, privacyOptions: false, sdk: adSdk, full: null, covering: false, setCovering: () => {} });
export const useAds = () => useContext(AdsContext);

export function AdsProvider({ children, sdk = adSdk }: { children: ReactNode; sdk?: AdSdk }) {
  const { isPro, loading: proLoading } = usePro();
  const { data: settings } = useRepoQuery((r) => r.getSettings());
  const [started, setStarted] = useState<AdState | null>(null);
  const asked = useRef(false);
  const [full] = useState(() => fullFor(sdk));

  const [covering, setCovering] = useState(() => full.expected());

  const known = !proLoading && settings !== undefined;
  const setup = settings?.onboarded === false;
  const wanted = sdk.supported && known && !isPro && !setup;

  useEffect(() => {
    if (setup) full.skipThisStart();
  }, [setup, full]);

  useEffect(() => {
    if (!wanted || asked.current) return;
    asked.current = true;
    sdk.start(setStarted).then(setStarted, () => setStarted({ ok: false, privacyOptions: false }));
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

  const value = useMemo(() => ({ on, privacyOptions: wanted && started?.privacyOptions === true, sdk, full, covering, setCovering }), [on, wanted, started, sdk, full, covering]);
  return <AdsContext.Provider value={value}>{children}</AdsContext.Provider>;
}

/**
 * Shows the start ad before the app. Mounted inside the lock, so it never shows over the lock screen. The opening waits
 * for it; without an opening (after a PIN) the same picture covers the app meanwhile, so an ad never drops onto a button
 * someone is about to tap.
 */
export function StartAd() {
  const { full, setCovering } = useAds();
  const [cover, setCover] = useState(() => openingPlayed() && !!full?.expected());
  useEffect(() => {
    if (!full) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const done = () => {
      if (!alive) return;
      setCover(false);
      setCovering(false);
    };
    // Whatever goes wrong with the opening, the small ads don't wait for ever.
    const late = setTimeout(() => setCovering(false), START_WAIT_MS * 2);
    const start = (wait: number) => full.start(wait).finally(done);
    const opening = setOpeningHold(() => start(START_WAIT_MS));
    if (!opening) void start(START_WAIT_MS);
    // After AdsProvider's own listener has noted the return, and after the lock had its turn to close the app.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      timer = setTimeout(() => {
        if (!full.ready()) return void full.start(0);
        // Back in the app: the picture covers the screen first, so the ad opens before the app does, as at a start.
        setCover(true);
        setCovering(true);
        timer = setTimeout(() => void start(0), 100);
      }, 50);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(late);
      sub.remove();
      setOpeningHold(null);
    };
  }, [full, setCovering]);
  return cover ? <OpeningStill testID="start-wait" /> : null;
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
