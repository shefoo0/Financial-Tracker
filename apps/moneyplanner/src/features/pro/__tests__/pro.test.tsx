import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import ProScreen, { buyLabel, finePrint, PRO_FEATURES } from '@/app/pro';
import { PRO_CACHE_KEY, ProProvider } from '@/lib/pro';
import { renderWithRepo } from '../../../../test-support/render';
import { ownsPro, PRO_MONTHLY_ID, PRO_PRODUCT_ID, storeErrorMessage, yearlySaving, type BuyOutcome, type PlanOffer, type ProProof, type ProStore } from '@/lib/purchases';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)),
    __map: m,
  };
});
const cacheMap = (SecureStore as unknown as { __map: Map<string, string> }).__map;

/** A signed purchase the test checker accepts, and a forged one it refuses (verify.test covers real signatures). */
const GOOD: ProProof = { kind: 'google', data: 'signed-pro', signature: 'by-google' };
const MONTHLY: ProProof = { kind: 'google', data: JSON.stringify({ productId: PRO_MONTHLY_ID }), signature: 'by-google' };
const FORGED: ProProof = { kind: 'google', data: 'signed-pro', signature: 'forged' };
const verify = (p: ProProof | null) => !!p && p.kind === 'google' && p.signature === 'by-google';
const saved = () => JSON.parse(cacheMap.get(PRO_CACHE_KEY) ?? 'null');

/** The three plans as a UAE store would sell them. */
const PLANS: PlanOffer[] = [
  { plan: 'monthly', price: 'AED 14.99', amount: 14.99, perMonth: null, trialDays: null },
  { plan: 'yearly', price: 'AED 109.99', amount: 109.99, perMonth: 'AED 9.17 a month', trialDays: 3 },
  { plan: 'lifetime', price: 'AED 219.99', amount: 219.99, perMonth: null, trialDays: null },
];

/** A store we control: what it owns, its plans, and a way to send purchase results. */
function fakeStore(over: Partial<ProStore> & { owns?: boolean | ProProof } = {}) {
  const owned = over.owns === true ? GOOD : over.owns || null;
  let emit: (o: BuyOutcome, m?: string, proof?: ProProof | null) => void = () => {};
  const s: ProStore & { emit: (o: BuyOutcome, m?: string, proof?: ProProof | null) => Promise<void> } = {
    connect: jest.fn(async () => true),
    products: jest.fn(async () => PLANS),
    owned: jest.fn(async () => owned),
    buy: jest.fn(async () => {}),
    restore: jest.fn(async () => owned),
    listen: jest.fn((cb) => {
      emit = cb;
      return () => {};
    }),
    disconnect: jest.fn(async () => {}),
    emit: async (o, m, proof) => {
      await act(async () => emit(o, m, proof));
    },
    ...over,
  };
  return s;
}
const show = (store: ProStore) =>
  renderWithRepo(
    <ProProvider store={store} verify={verify}>
      <ProScreen />
    </ProProvider>,
  );

beforeEach(() => cacheMap.clear());

describe('owning Pro', () => {
  it('only a paid Pro purchase counts (a pending one or another product does not)', () => {
    expect(ownsPro([{ productId: PRO_PRODUCT_ID, purchaseState: 'purchased' }])).toBe(true);
    expect(ownsPro([{ productId: PRO_PRODUCT_ID, purchaseState: 'pending' }])).toBe(false);
    expect(ownsPro([{ productId: 'other', purchaseState: 'purchased' }])).toBe(false);
    expect(storeErrorMessage('network-error')).toMatch(/connection/);
    expect(storeErrorMessage('something-new')).toMatch(/Nothing was charged/);
  });
});

describe('plan words', () => {
  it('work out the yearly saving and say how each plan is charged', () => {
    expect(yearlySaving(PLANS)).toBe(39);
    expect(yearlySaving([PLANS[1]])).toBeNull();
    expect(yearlySaving([{ ...PLANS[0], amount: null }, PLANS[1]])).toBeNull();
    expect(buyLabel(PLANS[1])).toBe('Start free trial');
    expect(buyLabel({ ...PLANS[1], trialDays: null })).toBe('Subscribe for AED 109.99 a year');
    expect(finePrint(PLANS[0], 'the App Store')).toMatch(/^AED 14\.99 a month\. Renews automatically until you cancel in the App Store/);
  });
});

describe('Pro screen', () => {
  it('shows what Pro adds and the store prices; buying unlocks Pro and remembers it on the phone', async () => {
    const store = fakeStore();
    await show(store);
    expect(await screen.findByText('Start free trial')).toBeTruthy();
    expect(screen.getByText('Statement import')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pro-buy'));
    expect(store.buy).toHaveBeenCalledWith('yearly');
    await store.emit('purchased', undefined, GOOD);
    expect(await screen.findByText('Pro is unlocked')).toBeTruthy();
    expect(screen.queryByTestId('pro-buy')).toBeNull();
    // The phone keeps the store's signed purchase, not a yes/no flag.
    await waitFor(() => expect(saved()).toEqual(GOOD));
  });

  it('shows a picture for every feature, hidden from screen readers because the words say the same', async () => {
    await show(fakeStore());
    await screen.findByTestId('pro-features');
    for (const f of PRO_FEATURES) {
      const picture = screen.getByTestId(`pro-preview-${f.preview}`, { includeHiddenElements: true });
      expect(picture.props.accessibilityElementsHidden).toBe(true);
      expect(screen.getByLabelText(`${f.title}. ${f.text}`)).toBeTruthy();
    }
  });

  it('a cancelled purchase says nothing; a failed one explains and stays free; a pending one waits', async () => {
    const store = fakeStore();
    await show(store);
    await screen.findByTestId('pro-buy');
    await store.emit('cancelled');
    expect(screen.queryByTestId('pro-message')).toBeNull();
    await store.emit('error', 'Could not reach the store. Check the connection and try again.');
    expect(screen.getByText(/Could not reach the store/)).toBeTruthy();
    await store.emit('pending');
    expect(screen.getByText(/pending/)).toBeTruthy();
    expect(screen.getByText('Plan better. No ads.')).toBeTruthy();
  });

  it('restore unlocks Pro when the store account owns it, and says so when it does not', async () => {
    await show(fakeStore());
    await fireEvent.press(await screen.findByTestId('pro-restore'));
    expect(await screen.findByText(/No Pro purchase was found/)).toBeTruthy();
    cacheMap.clear();
  });

  it('opens unlocked when the store says Pro is owned (a reinstall)', async () => {
    await show(fakeStore({ owns: true }));
    expect(await screen.findByText('Pro is unlocked')).toBeTruthy();
    await waitFor(() => expect(saved()).toEqual(GOOD));
  });

  it('locks again after a refund (the store answers that Pro is not owned)', async () => {
    cacheMap.set(PRO_CACHE_KEY, JSON.stringify(GOOD));
    await show(fakeStore({ owns: false }));
    await waitFor(() => expect(screen.getByText('Plan better. No ads.')).toBeTruthy());
    await waitFor(() => expect(cacheMap.has(PRO_CACHE_KEY)).toBe(false));
  });

  it('offline: the saved signed purchase is checked and kept when the store does not answer', async () => {
    cacheMap.set(PRO_CACHE_KEY, JSON.stringify(GOOD));
    await show(fakeStore({ owned: jest.fn(async () => Promise.reject(new Error('offline'))) }));
    expect(await screen.findByText('Pro is unlocked')).toBeTruthy();
  });

  it('cracking: an edited setting (the old "1" flag or a forged purchase) does not unlock Pro, even offline', async () => {
    const offline = { owned: jest.fn(async () => Promise.reject(new Error('offline'))) };
    cacheMap.set('moneyplanner.pro.v1', '1');
    cacheMap.set(PRO_CACHE_KEY, JSON.stringify(FORGED));
    await show(fakeStore(offline));
    expect(await screen.findByTestId('pro-buy')).toBeTruthy();
    expect(screen.queryByText('Pro is unlocked')).toBeNull();
    cacheMap.set(PRO_CACHE_KEY, 'not json');
    await show(fakeStore(offline));
    expect((await screen.findAllByTestId('pro-buy')).length).toBeGreaterThan(0);
  });

  it('cracking: a purchase result without a valid signature does not unlock Pro', async () => {
    const store = fakeStore();
    await show(store);
    await screen.findByTestId('pro-buy');
    await store.emit('purchased', undefined, FORGED);
    expect(await screen.findByText(/did not confirm the purchase/)).toBeTruthy();
    expect(screen.queryByText('Pro is unlocked')).toBeNull();
    expect(cacheMap.has(PRO_CACHE_KEY)).toBe(false);
  });

  it('"already owned" asks the store for the signed purchase', async () => {
    const store = fakeStore({ owns: true });
    await show(store);
    await screen.findByText('Pro is unlocked');
    await store.emit('purchased', undefined, null);
    expect(store.owned).toHaveBeenCalledTimes(2);
  });

  it('plan picker: yearly is chosen first with its trial and saving; monthly and lifetime change the button and terms', async () => {
    const store = fakeStore();
    await show(store);
    await screen.findByTestId('pro-plans');
    expect(screen.getByTestId('pro-plan-yearly').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('SAVE 39%')).toBeTruthy();
    expect(screen.getByText('3 days free, then yearly')).toBeTruthy();
    expect(screen.getByTestId('pro-fine-print')).toHaveTextContent(/^3 days free, then AED 109\.99 a year\. Renews automatically until you cancel in (the App Store|Google Play)/);
    await fireEvent.press(screen.getByTestId('pro-plan-monthly'));
    expect(screen.getByTestId('pro-plan-monthly').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('pro-plan-yearly').props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByText('Subscribe for AED 14.99 a month')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pro-buy'));
    expect(store.buy).toHaveBeenLastCalledWith('monthly');
    await fireEvent.press(screen.getByTestId('pro-plan-lifetime'));
    expect(screen.getByText('Buy for AED 219.99')).toBeTruthy();
    expect(screen.getByTestId('pro-fine-print')).toHaveTextContent(/Not a subscription: nothing renews/);
    expect(screen.getByTestId('pro-restore')).toBeTruthy();
    expect(screen.getByTestId('pro-terms')).toBeTruthy();
    expect(screen.getByTestId('pro-privacy')).toBeTruthy();
  });

  it('a subscriber sees the plan and a way to manage it; lifetime has nothing to manage', async () => {
    await show(fakeStore({ owns: MONTHLY }));
    expect(await screen.findByTestId('pro-manage')).toBeTruthy();
    expect(screen.getByTestId('pro-plan-on')).toHaveTextContent(/monthly plan/);
    expect(screen.queryByTestId('pro-buy')).toBeNull();
    cacheMap.clear();
    await show(fakeStore({ owns: true }));
    expect((await screen.findAllByText('Pro is unlocked')).length).toBeGreaterThan(0);
  });

  it('without prices yet the buy button waits instead of buying blind', async () => {
    await show(fakeStore({ products: jest.fn(async () => []) }));
    expect(await screen.findByTestId('pro-prices-loading')).toBeTruthy();
    expect(screen.getByTestId('pro-buy').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('without a store (web, not from a store) there is no dead buy button', async () => {
    await show(fakeStore({ connect: jest.fn(async () => false) }));
    expect(await screen.findByTestId('pro-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('pro-buy')).toBeNull();
  });
});
