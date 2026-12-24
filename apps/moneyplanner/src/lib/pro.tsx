// Pro unlock (milestone 4; plans in P5): a monthly or yearly subscription, or a one-time lifetime purchase, from the phone's store (src/lib/store.ts). Hardened against casual
// cracking without a server: the phone keeps the store's own SIGNED purchase (not a yes/no flag) and checks the
// signature at every launch (verify.ts), so a copied or edited setting doesn't unlock Pro. Whenever the store answers
// (at start and each time the app comes back to the front) its answer wins: a refund or a shared purchase from another
// store account locks Pro again. Offline, the last signed proof keeps Pro working.
// Test builds made with EXPO_PUBLIC_PRO_PREVIEW=1 are always Pro, so Pro screens can be tried before a purchase exists
// (android.yml refuses pro_preview for release builds).
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { PRO_PLAN_IDS, type BuyOutcome, type PlanOffer, type ProPlan, type ProProof, type ProStore } from './purchases';
import { store as phoneStore } from './store';
import { haptic } from './haptics';
import { isReviewCode } from './reviewCode';
import { proofProduct, verifyProof } from './verify';

export function isProPreviewBuild(): boolean {
  return process.env.EXPO_PUBLIC_PRO_PREVIEW === '1';
}

/**
 * The app's Google Play licensing public key (Play Console > Monetize > Licensing), set in app.json under
 * expo.extra.playLicenseKey. It is public, not a secret. Without it no Android purchase verifies (Pro stays locked).
 */
export const playLicenseKey = (): string | null => {
  const k = (Constants.expoConfig?.extra as { playLicenseKey?: unknown } | undefined)?.playLicenseKey;
  return typeof k === 'string' && k.length > 100 ? k : null;
};

/** Where the signed proof is kept (per phone, for every profile). v1 was a plain flag and is no longer trusted. */
export const PRO_CACHE_KEY = 'moneyplanner.pro.v2';
const cache = {
  get: async (): Promise<ProProof | null> => {
    if (Platform.OS === 'web') return null;
    const raw = await SecureStore.getItemAsync(PRO_CACHE_KEY).catch(() => null);
    try {
      return raw ? (JSON.parse(raw) as ProProof) : null;
    } catch {
      return null;
    }
  },
  set: async (proof: ProProof | null) => {
    if (Platform.OS === 'web') return;
    await (proof ? SecureStore.setItemAsync(PRO_CACHE_KEY, JSON.stringify(proof)) : SecureStore.deleteItemAsync(PRO_CACHE_KEY)).catch(() => {});
  },
};

/** The reviewer's code, kept as typed and checked again at each launch. */
export const REVIEW_CODE_KEY = 'moneyplanner.pro.review.v1';

export interface ProState {
  /** Whether Pro features are unlocked for this phone. */
  isPro: boolean;
  /** True until the remembered unlock has been read. */
  loading: boolean;
  /** Whether the store can be reached for a purchase (false on the web build or without a store). */
  available: boolean;
  /** Which plan unlocked Pro (null when locked, or in a preview build). */
  plan: ProPlan | null;
  /** The plans the store sells (monthly, yearly, lifetime, in that order), with prices as the store shows them. */
  plans: PlanOffer[];
  /** A purchase or restore is under way. */
  busy: boolean;
  /** The last purchase or restore result in words, for the Pro screen; null when there's nothing to say. */
  message: string | null;
  buy(plan: ProPlan): Promise<void>;
  restore(): Promise<boolean>;
  /** Unlocks Pro with the reviewers' code (Android only); null where codes are not used. */
  redeem: ((code: string) => Promise<boolean>) | null;
}

const noStore: ProState = {
  isPro: false,
  loading: false,
  available: false,
  plan: null,
  plans: [],
  busy: false,
  message: null,
  buy: async () => {},
  restore: async () => false,
  redeem: null,
};

/** The plan a proof is for. */
export const planOf = (proof: ProProof | null): ProPlan | null => {
  const id = proofProduct(proof);
  return (Object.keys(PRO_PLAN_IDS) as ProPlan[]).find((k) => PRO_PLAN_IDS[k] === id) ?? null;
};

const ProContext = createContext<ProState | null>(null);

/** One function for every render: a new one each time would make the provider reconnect to the store without end. */
const verifyWithPlayKey = (proof: ProProof | null) => verifyProof(proof, playLicenseKey());

export function ProProvider({
  children,
  store = phoneStore,
  verify = verifyWithPlayKey,
  checkCode = isReviewCode,
}: {
  children: ReactNode;
  store?: ProStore;
  /** Checks a signed proof (tests pass their own; it must be the same function on every render). */
  verify?: (proof: ProProof | null) => boolean;
  /** Checks a reviewer's code (tests pass their own; the same function on every render). */
  checkCode?: (code: string | null) => boolean;
}) {
  const preview = isProPreviewBuild();
  const [bought, setPro] = useState(preview);
  /** Unlocked with the reviewers' code: apart from purchases, so the store's "nothing bought" does not lock it. */
  const [review, setReview] = useState(false);
  const isPro = bought || review;
  const [loading, setLoading] = useState(!preview);
  const [available, setAvailable] = useState(false);
  const [plan, setPlan] = useState<ProPlan | null>(null);
  const [plans, setPlans] = useState<PlanOffer[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);

  /** Pro follows a proof only when its signature checks out; null (the store owns none) locks Pro. */
  const apply = useCallback(
    (proof: ProProof | null): boolean => {
      const ok = !!proof && verify(proof);
      if (!alive.current) return ok;
      setPro(ok);
      setPlan(ok ? planOf(proof) : null);
      void cache.set(ok ? proof : null);
      return ok;
    },
    [verify],
  );
  /** Asks the store; no answer (offline) keeps what the signed proof says. */
  const recheck = useCallback(() => store.owned().then(apply, () => {}), [store, apply]);

  useEffect(() => {
    alive.current = true;
    if (preview) return;
    let stop = () => {};
    (async () => {
      const saved = await cache.get();
      if (Platform.OS === 'android' && checkCode(await SecureStore.getItemAsync(REVIEW_CODE_KEY).catch(() => null)) && alive.current) setReview(true);
      if (saved && verify(saved) && alive.current) {
        setPro(true);
        setPlan(planOf(saved));
      }
      if (alive.current) setLoading(false);
      if (!(await store.connect()) || !alive.current) return;
      setAvailable(true);
      stop = store.listen((outcome: BuyOutcome, text?: string, proof?: ProProof | null) => {
        if (!alive.current) return;
        setBusy(false);
        if (outcome === 'purchased') {
          // A fresh purchase carries its signed proof; "already owned" asks the store for it.
          const done = (ok: boolean) => {
            if (!alive.current) return;
            if (ok) haptic.success();
            setMessage(ok ? 'Pro is unlocked. Thank you!' : 'The store did not confirm the purchase. Tap "Restore purchase" to try again.');
          };
          if (proof) done(apply(proof));
          else store.owned().then((p) => done(apply(p)), () => done(false));
        } else if (outcome === 'pending') setMessage('The payment is pending. Pro unlocks when the store confirms it.');
        else if (outcome === 'error') setMessage(text ?? 'The purchase did not go through. Please try again.');
        else setMessage(null);
      });
      store.products().then((p) => alive.current && setPlans(p), () => {});
      // The store is the truth when it answers: a refunded purchase locks Pro again; no answer keeps the signed proof.
      void recheck();
    })();
    // Ask again each time the app comes back to the front (a refund, or a purchase shared from another account).
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !preview) void recheck();
    });
    return () => {
      alive.current = false;
      sub.remove();
      stop();
      void store.disconnect();
    };
  }, [preview, store, verify, checkCode, apply, recheck]);

  const buy = useCallback(async (plan: ProPlan) => {
    setMessage(null);
    setBusy(true);
    try {
      await store.buy(plan);
    } catch {
      setBusy(false);
      setMessage('The store could not start the purchase. Nothing was charged. Please try again.');
    }
  }, [store]);

  const restore = useCallback(async () => {
    setMessage(null);
    setBusy(true);
    try {
      const owned = apply(await store.restore());
      setMessage(owned ? 'Pro is restored. Thank you!' : 'No Pro purchase was found for this store account.');
      return owned;
    } catch {
      setMessage('Could not reach the store. Check the connection and try again.');
      return false;
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [store, apply]);

  const redeem = useCallback(async (code: string) => {
    const ok = checkCode(code);
    setMessage(ok ? 'Pro is unlocked with your code.' : 'This code is not right. Check it and try again.');
    if (ok) {
      setReview(true);
      await SecureStore.setItemAsync(REVIEW_CODE_KEY, code).catch(() => {});
    }
    return ok;
  }, [checkCode]);

  const value = useMemo<ProState>(
    () => ({ isPro, loading, available: available && !preview, plan, plans, busy, message, buy, restore, redeem: Platform.OS === 'android' ? redeem : null }),
    [isPro, loading, available, preview, plan, plans, busy, message, buy, restore, redeem],
  );
  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
}

/** Pro state; outside a ProProvider (tests, previews) only a preview build is Pro. */
export function usePro(): ProState {
  return useContext(ProContext) ?? { ...noStore, isPro: isProPreviewBuild() };
}
