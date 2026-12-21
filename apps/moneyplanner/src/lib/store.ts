// The phone's store for the Pro purchase: Google Play Billing on Android, StoreKit on iPhone, through expo-iap
// (free, open source, MIT). Purchases go straight between the phone and the store: no server, no API key.
import {
  endConnection,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Purchase,
} from 'expo-iap';

import {
  isProProduct,
  isProSubscription,
  PRO_PLAN_IDS,
  PRO_PRODUCT_ID,
  PRO_SUBSCRIPTION_IDS,
  storeErrorMessage,
  type PlanOffer,
  type ProPlan,
  type ProProof,
  type ProStore,
} from './purchases';

const isPro = (p: Purchase) => isProProduct(p.productId);

type Offer = { paymentMode?: string | null; period?: { unit: string; value: number } | null; offerTokenAndroid?: string | null };
const DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };
/** Free-trial days of a subscription's offers (yearly: 3, set in the consoles), or null. */
function trialDays(offers: readonly Offer[]): number | null {
  const t = offers.find((o) => o.paymentMode === 'free-trial' && o.period);
  return t?.period ? t.period.value * (DAYS[t.period.unit.toLowerCase()] ?? 1) : null;
}
/** Android: the offer token to buy with (the free-trial offer when there is one, else the base plan). */
const offerTokens = new Map<string, string>();

/** Finishes (acknowledges) a paid Pro purchase; Google refunds one that is not acknowledged within 3 days. */
async function finish(p: Purchase) {
  if (!isPro(p) || p.purchaseState !== 'purchased') return;
  if ((p as { isAcknowledgedAndroid?: boolean | null }).isAcknowledgedAndroid) return;
  await finishTransaction({ purchase: p, isConsumable: false });
}

/**
 * The store's signed purchase data: Google's purchase JSON and signature (with when the store confirmed it, which a
 * subscription needs offline), or Apple's signed transaction (JWS).
 */
export function proofOf(p: Purchase, now = Date.now()): ProProof | null {
  if (!isPro(p) || p.purchaseState !== 'purchased') return null;
  const a = p as { dataAndroid?: string | null; signatureAndroid?: string | null; purchaseToken?: string | null; platform?: string };
  if (a.dataAndroid && a.signatureAndroid) return { kind: 'google', data: a.dataAndroid, signature: a.signatureAndroid, checkedAt: now };
  if (a.purchaseToken && a.purchaseToken.split('.').length === 3) return { kind: 'apple', jws: a.purchaseToken };
  return null;
}

async function ownedNow(): Promise<ProProof | null> {
  const purchases = await getAvailablePurchases();
  for (const p of purchases) await finish(p).catch(() => {});
  // Lifetime first: it never runs out; then a subscription.
  const sorted = [...purchases].sort((a, b) => Number(isProSubscription(a.productId)) - Number(isProSubscription(b.productId)));
  for (const p of sorted) {
    const proof = proofOf(p);
    if (proof) return proof;
  }
  return null;
}

export const store: ProStore = {
  async connect() {
    try {
      return !!(await initConnection());
    } catch {
      return false;
    }
  },
  async products() {
    const [subs, once] = await Promise.all([
      fetchProducts({ skus: [...PRO_SUBSCRIPTION_IDS], type: 'subs' }).catch(() => []),
      fetchProducts({ skus: [PRO_PRODUCT_ID], type: 'in-app' }).catch(() => []),
    ]);
    const all = [...(subs ?? []), ...(once ?? [])] as { id: string; displayPrice: string; price?: number | null; currency: string; subscriptionOffers?: Offer[] | null }[];
    const out: PlanOffer[] = [];
    for (const plan of ['monthly', 'yearly', 'lifetime'] as ProPlan[]) {
      const p = all.find((x) => x.id === PRO_PLAN_IDS[plan]);
      if (!p) continue;
      const offers = p.subscriptionOffers ?? [];
      const token = (offers.find((o) => o.paymentMode === 'free-trial') ?? offers.find((o) => o.offerTokenAndroid))?.offerTokenAndroid;
      if (token) offerTokens.set(p.id, token);
      out.push({
        plan,
        price: p.displayPrice,
        amount: typeof p.price === 'number' ? p.price : null,
        perMonth: plan === 'yearly' && typeof p.price === 'number' ? `${p.currency} ${(p.price / 12).toFixed(2)} a month` : null,
        trialDays: plan === 'lifetime' ? null : trialDays(offers),
      });
    }
    return out;
  },
  owned: ownedNow,
  async buy(plan) {
    const sku = PRO_PLAN_IDS[plan];
    if (plan === 'lifetime') {
      await requestPurchase({ request: { apple: { sku }, google: { skus: [sku] } }, type: 'in-app' });
      return;
    }
    const offerToken = offerTokens.get(sku);
    await requestPurchase({
      request: { apple: { sku }, google: { skus: [sku], ...(offerToken ? { subscriptionOffers: [{ sku, offerToken }] } : {}) } },
      type: 'subs',
    });
  },
  async restore() {
    await restorePurchases().catch(() => {});
    return ownedNow();
  },
  listen(onResult) {
    const ok = purchaseUpdatedListener((p) => {
      if (!isPro(p)) return;
      if (p.purchaseState === 'purchased') {
        const proof = proofOf(p);
        finish(p).then(() => onResult('purchased', undefined, proof), () => onResult('purchased', undefined, proof));
      }
      else if (p.purchaseState === 'pending') onResult('pending');
    });
    const bad = purchaseErrorListener((e) => {
      if (e.code === 'user-cancelled') onResult('cancelled');
      // Already owned: the provider asks the store for the signed purchase (a restore).
      else if (e.code === 'already-owned') onResult('purchased', undefined, null);
      else onResult('error', storeErrorMessage(e.code));
    });
    return () => {
      ok.remove();
      bad.remove();
    };
  },
  async disconnect() {
    await endConnection().catch(() => {});
  },
};
