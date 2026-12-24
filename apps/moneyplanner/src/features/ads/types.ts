import type { ComponentType } from 'react';

/** A full-screen ad being loaded, or ready. */
export interface FullAd {
  /** Resolves to true when it can be shown, false when there is none. */
  loaded: Promise<boolean>;
  /** Shows it; resolves when it is closed (false: it could not be shown). */
  show(): Promise<boolean>;
}

export interface AdState {
  ok: boolean;
  privacyOptions: boolean;
}

/** What the app needs from Google's ad library, so tests and the other platforms can do without it. */
export interface AdSdk {
  supported: boolean;
  /**
   * Asks for consent where the law needs it, then starts the library. `ok`: ads may be requested. `early` is called
   * first when an earlier start already settled the consent, so ads don't wait for this start's check.
   */
  start(early: (state: AdState) => void): Promise<AdState>;
  /** Google's form to change the consent given before. */
  showPrivacyOptions(): Promise<void>;
  loadFull(kind: 'start' | 'break'): FullAd | null;
  Banner: ComponentType<{ onLoaded: () => void; onFailed: () => void }>;
}
