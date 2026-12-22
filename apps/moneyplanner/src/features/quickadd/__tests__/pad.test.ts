import { amountSize, chipOrder, padDisplay, padFils, pressKey, quickItem, type PadKey } from '@/features/quickadd/pad';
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
