// Links shown in Settings > About. The privacy policy page is generated into docs/ (scripts/publish-pages.mjs)
// and served by GitHub Pages from the public repository (Settings -> Pages -> main, /docs).
/** Case matters here: GitHub Pages uses the repository's exact name. */
const PAGES = 'https://shefoo0.github.io/Financial-Tracker';
export const PRIVACY_POLICY_URL: string | null = `${PAGES}/privacy/moneyplanner/`;
/** The app's own terms of use (store/terms.md). */
export const TERMS_URL = `${PAGES}/terms/moneyplanner/`;
/** Support address shown in About; null until one is published (About then points to the store page). */
export const SUPPORT_EMAIL: string | null = 'jokester-fidgety97@bravealias.com';

/**
 * Terms for buying Pro (subscriptions need a Terms of Use link on the paywall): Apple's standard licence agreement on
 * iPhone, and the app's own terms on Android.
 */
export const termsUrl = (os: string | undefined = process.env.EXPO_OS): string =>
  os === 'ios' ? 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' : TERMS_URL;

/** Where a subscriber manages or cancels Pro: the store's own subscriptions page. */
export const manageSubscriptionUrl = (productId: string, os: string | undefined = process.env.EXPO_OS): string =>
  os === 'ios'
    ? 'https://apps.apple.com/account/subscriptions'
    : `https://play.google.com/store/account/subscriptions?sku=${encodeURIComponent(productId)}&package=com.shefoo.moneyplanner`;
