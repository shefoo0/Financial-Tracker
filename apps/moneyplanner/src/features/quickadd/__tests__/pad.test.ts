import { DEFAULT_CATEGORIES } from '@/data/defaults';
import { amountSize, chipOrder, padDisplay, padFils, padText, pressKey, quickItem, usualCosts, type PadKey } from '@/features/quickadd/pad';
import type { Category, Transaction } from '@/types';

const type = (keys: PadKey[]) => keys.reduce(pressKey, '');
const cat = (id: string, o: Partial<Category> = {}): Category => ({ id, name: id, kind: 'cost', sort: 0, archived: false, monthlyLimit: null, ...o });
const tx = (categoryId: string, date: string, o: Partial<Transaction> = {}): Transaction => ({
  id: `t${Math.random()}`, kind: 'cost', date, description: 'x', categoryId, amount: 1000, note: '', source: 'manual', importId: null, planned: false, ...o,
});

describe('number pad', () => {
  it('types whole amounts and decimals', () => {
    expect(type(['4', '5', '.', '5'])).toBe('45.5');
    expect(padFils('45.5')).toBe(4550);
    expect(padDisplay('45.5')).toBe('45.5');
    expect(padDisplay('1234567')).toBe('1,234,567');
    expect(padDisplay('')).toBe('0');
  });

  it('allows one point and two decimals', () => {
    expect(type(['1', '.', '.', '2', '5', '9'])).toBe('1.25');
    expect(type(['.', '5'])).toBe('0.5');
    expect(padFils('12.')).toBe(1200);
  });

  it('drops a leading zero and caps whole digits at nine', () => {
    expect(type(['0', '0', '7'])).toBe('7');
    expect(type(Array(12).fill('9') as PadKey[])).toBe('999999999');
  });

  it('deletes the last key, and an empty pad is zero', () => {
    expect(type(['1', '2', 'back'])).toBe('1');
    expect(pressKey('', 'back')).toBe('');
    expect(padFils('')).toBe(0);
  });
});

describe('category chips', () => {
  const cats = [cat('rent', { sort: 0 }), cat('groceries', { sort: 1 }), cat('dining', { sort: 2 }), cat('salary', { kind: 'income' }), cat('old', { archived: true })];

  it('puts the most used in 90 days first, then budgeted ones, then the rest in order', () => {
    const txs = [tx('dining', '2026-12-10'), tx('dining', '2026-12-12'), tx('groceries', '2026-12-11'), tx('rent', '2026-08-01'), tx('rent', '2026-08-02')];
    expect(chipOrder(cats, txs, new Set(['rent']), '2026-12-20').map((c) => c.id)).toEqual(['dining', 'groceries', 'rent']);
    expect(chipOrder(cats, [], new Set(['dining']), '2026-12-20').map((c) => c.id)).toEqual(['dining', 'rent', 'groceries']);
  });
});

describe('the saved item', () => {
  const groceries = cat('groceries', { name: 'Groceries' });

  it('is a cost in the category, from the chosen account', () => {
    expect(quickItem({ id: 'q', amount: 4550, category: groceries, refund: false, date: '2026-12-20', where: 'acc:savings', today: '2026-12-20' })).toEqual({
      id: 'q', kind: 'cost', date: '2026-12-20', description: 'Groceries', categoryId: 'groceries', amount: 4550, note: '',
      source: 'manual', importId: null, planned: false, accountId: 'savings',
    });
  });

  it('is money back in the cost category for a refund, paid to a card', () => {
    expect(quickItem({ id: 'q', amount: 2000, category: groceries, refund: true, date: '2026-12-19', where: 'card:visa', today: '2026-12-20' })).toMatchObject({
      kind: 'income', description: 'Groceries refund', categoryId: 'groceries', cardId: 'visa', planned: false,
    });
  });
});

describe('the size of the typed amount', () => {
  it('is large for a short amount and shrinks for a long one or a narrow phone', () => {
    expect(amountSize('AED 45', 246)).toBe(42);
    expect(amountSize('AED 45.50', 176)).toBeLessThan(42);
    expect(amountSize('AED 1,234.50', 176)).toBeLessThan(amountSize('AED 1,234.50', 246));
    expect(amountSize('+AED 999,999,999.99', 176)).toBeGreaterThanOrEqual(12);
  });
});

describe('usualCosts', () => {
  const T = '2026-12-20';
  let n = 0;
  const t = (description: string, amount: number, date: string, p: Partial<Transaction> = {}): Transaction => ({
    id: `u${n++}`, kind: 'cost', date, description, categoryId: 'transport', amount, note: '', source: 'manual', importId: null, planned: false, ...p,
  });
  const names = (txs: Transaction[]) => usualCosts(DEFAULT_CATEGORIES, txs, T).map((u) => `${u.name} ${u.amount}`);

  it('offers what was bought twice or more, the most often first, at the latest price', () => {
    expect(names([t('Careem', 2500, '2026-12-01'), t('Costa', 2200, '2026-12-19', { categoryId: 'dining' }), t('careem', 2800, '2026-12-18'), t('Careem ', 2600, '2026-12-10'), t('Costa', 2000, '2026-12-02', { categoryId: 'dining' }), t('Ikea', 90000, '2026-12-03')])).toEqual(['careem 2800', 'Costa 2200']);
  });
  it('leaves out old, planned, moved, income and removed-category items', () => {
    const twice = (p: Partial<Transaction>, date = '2026-12-10') => [t('X', 100, date, p), t('X', 100, date, p)];
    expect(names([...twice({}, '2026-08-01'), ...twice({}, '2026-12-21'), ...twice({ planned: true }), ...twice({ transferId: 'm' }), ...twice({ kind: 'income' }), ...twice({ categoryId: null }), ...twice({ categoryId: 'gone' })])).toEqual([]);
  });
  it('tells costs with only a category name apart by amount', () => {
    const dining = DEFAULT_CATEGORIES.find((c) => c.id === 'dining')!.name;
    expect(names([t(dining, 2200, '2026-12-10', { categoryId: 'dining' }), t(dining, 2200, '2026-12-11', { categoryId: 'dining' }), t(dining, 9000, '2026-12-12', { categoryId: 'dining' })])).toEqual([`${dining} 2200`]);
  });
  it('types the amount the way the pad would', () => {
    for (const v of [1, 50, 100, 2200, 21450, 99999999999]) expect(padFils(padText(v))).toBe(v);
    expect(padText(2800)).toBe('28');
    expect(padText(21450)).toBe('214.50');
  });
});
