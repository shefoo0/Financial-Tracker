// Google's ad library (react-native-google-mobile-ads) on Android. Nothing from the user's plan is ever passed to it:
// no keywords, amounts or names.
import mobileAds, { AdEventType, AdsConsent, AdsConsentDebugGeography, AppOpenAd, BannerAd, BannerAdSize, InterstitialAd, MaxAdContentRating } from 'react-native-google-mobile-ads';

import type { AdSdk, FullAd } from './types';
import { consentTest, unitFor } from './units';

function Banner({ onLoaded, onFailed }: { onLoaded: () => void; onFailed: () => void }) {
  const unit = unitFor('banner');
  return unit ? <BannerAd unitId={unit} size={BannerAdSize.BANNER} onAdLoaded={onLoaded} onAdFailedToLoad={onFailed} /> : null;
}

function loadFull(kind: 'start' | 'break'): FullAd | null {
  const unit = unitFor(kind);
  if (!unit) return null;
  const ad = kind === 'start' ? AppOpenAd.createForAdRequest(unit) : InterstitialAd.createForAdRequest(unit);
  const loaded = new Promise<boolean>((done) => {
    ad.addAdEventListener(AdEventType.LOADED, () => done(true));
    ad.addAdEventListener(AdEventType.ERROR, () => done(false));
  });
  ad.load();
  return {
    loaded,
    show: () =>
      new Promise<boolean>((done) => {
        ad.addAdEventListener(AdEventType.CLOSED, () => done(true));
        ad.addAdEventListener(AdEventType.ERROR, () => done(false));
        ad.show().catch(() => done(false));
      }),
  };
}

export const adSdk: AdSdk = {
  supported: true,
  start: async () => {
    // Without a connection or a form this throws; what was agreed before still counts.
    await AdsConsent.gatherConsent(consentTest() ? { debugGeography: AdsConsentDebugGeography.EEA } : {}).catch(() => null);
    const info = await AdsConsent.getConsentInfo();
    const privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
    if (!info.canRequestAds) return { ok: false, privacyOptions };
    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
    await mobileAds().initialize();
    return { ok: true, privacyOptions };
  },
  showPrivacyOptions: async () => {
    await AdsConsent.showPrivacyOptionsForm();
  },
  loadFull,
  Banner,
};
