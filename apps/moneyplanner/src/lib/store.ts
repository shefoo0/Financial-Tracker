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

import { PRO_PRODUCT_ID, storeErrorMessage, type ProProof, type ProStore } from './purchases';

const isPro = (p: Purchase) => p.productId === PRO_PRODUCT_ID;

/** Finishes (acknowledges) a paid Pro purchase; Google refunds one that is not acknowledged within 3 days. */
async function finish(p: Purchase) {
  if (!isPro(p) || p.purchaseState !== 'purchased') return;
  if ((p as { isAcknowledgedAndroid?: boolean | null }).isAcknowledgedAndroid) return;
  await finishTransaction({ purchase: p, isConsumable: false });
}

/** The store's signed purchase data: Google's purchase JSON and signature, or Apple's signed transaction (JWS). */
export function proofOf(p: Purchase): ProProof | null {
  if (!isPro(p) || p.purchaseState !== 'purchased') return null;
  const a = p as { dataAndroid?: string | null; signatureAndroid?: string | null; purchaseToken?: string | null; platform?: string };
  if (a.dataAndroid && a.signatureAndroid) return { kind: 'google', data: a.dataAndroid, signature: a.signatureAndroid };
  if (a.purchaseToken && a.purchaseToken.split('.').length === 3) return { kind: 'apple', jws: a.purchaseToken };
  return null;
}

async function ownedNow(): Promise<ProProof | null> {
  const purchases = await getAvailablePurchases();
  for (const p of purchases) await finish(p).catch(() => {});
  for (const p of purchases) {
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
  async price() {
    const products = await fetchProducts({ skus: [PRO_PRODUCT_ID], type: 'in-app' });
    const pro = (products ?? []).find((p) => p.id === PRO_PRODUCT_ID);
    return pro?.displayPrice ?? null;
  },
  owned: ownedNow,
  async buy() {
    await requestPurchase({ request: { apple: { sku: PRO_PRODUCT_ID }, google: { skus: [PRO_PRODUCT_ID] } }, type: 'in-app' });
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
