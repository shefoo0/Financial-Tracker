// iPhone (and unit tests): no ads. Android uses sdk.android.tsx. All three must end in .tsx: Metro tries every .ts name first, so a
// plain sdk.ts would win over sdk.android.tsx.
import type { AdSdk } from './types';

export const adSdk: AdSdk = {
  supported: false,
  start: async () => ({ ok: false, privacyOptions: false }),
  showPrivacyOptions: async () => {},
  loadFull: () => null,
  Banner: () => null,
};
