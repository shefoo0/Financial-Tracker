// Ads are on Android only for now: without an AdMob app for iPhone, Google's library would stop the iPhone app at
// start, so it is left out of that build (src/features/ads/sdk.tsx takes its place).
module.exports = { dependencies: { 'react-native-google-mobile-ads': { platforms: { ios: null } } } };
