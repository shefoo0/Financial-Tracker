// The AdMob ad units (public IDs, not secrets). Real ads show only in a build made with EXPO_PUBLIC_REAL_ADS=1
// (android.yml, real_ads): every other build shows Google's sample ads, because taps on your own real ads can get an
// AdMob account closed. The app ID is in app.json.
export type AdUnit = 'banner' | 'start' | 'break';

export const REAL_UNITS: Record<AdUnit, string | null> = {
  banner: 'ca-app-pub-6436972338326734/1216230233',
  /** The "App open" unit, shown when the app starts. */
  start: 'ca-app-pub-6436972338326734/6700491200',
  /** The interstitial, shown at most once a day. */
  break: 'ca-app-pub-6436972338326734/5347046937',
};

/** Google's sample units for Android. */
export const SAMPLE_UNITS: Record<AdUnit, string> = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  start: 'ca-app-pub-3940256099942544/9257395921',
  break: 'ca-app-pub-3940256099942544/1033173712',
};

/**
 * android.yml's consent_test: Google treats the test emulator as if it were in Europe, so the consent form shows. Never
 * together with real ads. Emulators are test devices by themselves, and clearing the app's data asks again.
 */
export const consentTest = () => process.env.EXPO_PUBLIC_CONSENT_TEST === '1' && !realAds();
export const realAds = () => process.env.EXPO_PUBLIC_REAL_ADS === '1';
export const unitFor = (unit: AdUnit, real = realAds()): string | null => (real ? REAL_UNITS[unit] : SAMPLE_UNITS[unit]);
