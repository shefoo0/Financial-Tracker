// The web preview has no ads. Built with EXPO_PUBLIC_ADS_SAMPLE=1 it draws a grey box where they go, to check layouts.
import { useEffect } from 'react';
import { View } from 'react-native';

import type { AdSdk } from './types';

function Box({ onLoaded }: { onLoaded: () => void }) {
  useEffect(onLoaded, [onLoaded]);
  return <View testID="ad-sample" style={{ width: 320, height: 50, backgroundColor: '#c9d6ea' }} />;
}

const on = process.env.EXPO_PUBLIC_ADS_SAMPLE === '1';

export const adSdk: AdSdk = {
  supported: on,
  start: async () => ({ ok: on, privacyOptions: false }),
  showPrivacyOptions: async () => {},
  loadFull: () => null,
  Banner: Box,
};
