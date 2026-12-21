// Pro one-time purchase (milestone 4): the product, what counts as owning it, and the shape of the store the app uses.
// The store itself is `store.ts` (Google Play Billing / StoreKit through the free, open-source expo-iap; no server, no
// account, no API key) and `store.web.ts` (no store on the web build).

/**
 * Pro is sold three ways (developer, 2026-12-21): monthly and yearly auto-renewing subscriptions (yearly with a 3-day
 * free trial, set in the store consoles) and a lifetime one-time purchase. Lifetime keeps the first product id: a
 * non-consumable "managed product" in Play Console and a non-consumable in App Store Connect. The two subscriptions are
 * subscription products in Play Console (one base plan each) and auto-renewable subscriptions in one App Store group.
 */
export const PRO_PRODUCT_ID = 'com.shefoo.moneyplanner.pro';
export const PRO_MONTHLY_ID = 'com.shefoo.moneyplanner.pro.monthly';
export const PRO_YEARLY_ID = 'com.shefoo.moneyplanner.pro.yearly';
export const PRO_SUBSCRIPTION_IDS = [PRO_MONTHLY_ID, PRO_YEARLY_ID] as const;
export const PRO_PRODUCT_IDS = [PRO_PRODUCT_ID, PRO_MONTHLY_ID, PRO_YEARLY_ID] as const;

export type ProPlan = 'monthly' | 'yearly' | 'lifetime';
export const PRO_PLAN_IDS: Record<ProPlan, string> = { monthly: PRO_MONTHLY_ID, yearly: PRO_YEARLY_ID, lifetime: PRO_PRODUCT_ID };

export const isProProduct = (id: string | null | undefined): boolean => !!id && (PRO_PRODUCT_IDS as readonly string[]).includes(id);
export const isProSubscription = (id: string | null | undefined): boolean => !!id && (PRO_SUBSCRIPTION_IDS as readonly string[]).includes(id);

/** A plan as the store sells it in this country, for the Pro screen. */
export interface PlanOffer {
  plan: ProPlan;
  /** "AED 109.99", as the store shows it. */
  price: string;
  /** The price as a number (109.99), when the store gives one; used to work out "Save 37%". */
  amount: number | null;
  /** "AED 9.17 a month" for yearly, when the store gives a number to work it out from. */
  perMonth: string | null;
  /** Free days before the first charge (yearly: 3), or null. */
  trialDays: number | null;
}

/** How much yearly saves against 12 months of monthly, in whole percent ("Save 37%"), or null when it can't be told. */
export function yearlySaving(plans: readonly PlanOffer[]): number | null {
  const m = plans.find((p) => p.plan === 'monthly')?.amount;
  const y = plans.find((p) => p.plan === 'yearly')?.amount;
  if (!m || !y || m <= 0) return null;
  const pct = Math.round((1 - y / (m * 12)) * 100);
  return pct > 0 ? pct : null;
}

/** A purchase as the store reports it (only what the app reads). */
export interface StorePurchase {
  productId: string;
  purchaseState: 'pending' | 'purchased' | 'unknown';
}

/** Whether these purchases include Pro, paid for (a pending payment, e.g. cash at a shop, does not unlock yet). */
export const ownsPro = (purchases: readonly StorePurchase[]): boolean =>
  purchases.some((p) => isProProduct(p.productId) && p.purchaseState === 'purchased');

/** What a purchase attempt ended with, for the Pro screen. */
export type BuyOutcome = 'purchased' | 'pending' | 'cancelled' | 'error';

/** The store's own signed purchase, kept on the phone as proof of Pro (see verify.ts). */
export type { ProProof } from './verify';
import type { ProProof } from './verify';

export interface ProStore {
  /** False when there is no store (web, a simulator without one, a build not from the store). */
  connect(): Promise<boolean>;
  /** The plans on sale with their prices, in the order monthly, yearly, lifetime; empty when none can be found. */
  products(): Promise<PlanOffer[]>;
  /**
   * The signed Pro purchase of this store account, or null when it owns none (also finishes a paid purchase that
   * wasn't finished yet). Throws when the store can't be asked.
   */
  owned(): Promise<ProProof | null>;
  /** Starts the store's purchase sheet for a plan (yearly with its free trial when offered); the result comes to `listen`. */
  buy(plan: ProPlan): Promise<void>;
  /** Asks the store again (after reinstalling or on a new phone); the signed Pro purchase, or null. */
  restore(): Promise<ProProof | null>;
  /** Purchase results (a paid one carries its signed proof); returns a function that stops listening. */
  listen(onResult: (outcome: BuyOutcome, message?: string, proof?: ProProof | null) => void): () => void;
  disconnect(): Promise<void>;
}

/** Friendly words for a store error code. */
export function storeErrorMessage(code: string | undefined): string {
  switch (code) {
    case 'network-error':
      return 'Could not reach the store. Check the connection and try again.';
    case 'billing-unavailable':
    case 'iap-not-available':
      return 'The store is not available on this phone right now.';
    case 'item-unavailable':
    case 'sku-not-found':
      return 'Pro is not on sale in this store yet.';
    case 'already-owned':
      return 'This store account already owns Pro. Tap "Restore purchase".';
    default:
      return 'The purchase did not go through. Nothing was charged. Please try again.';
  }
}
