import { moveCategory, moveGroup, newGroup, sortGroups, validateGroupName } from '@/features/budget/groups';
import type { Category } from '@/types';
import { DEFAULT_GROUPS } from '@/data/defaults';

describe('own groups', () => {
  it('checks names: not empty, short, and not a duplicate (ignoring case)', () => {
    expect(validateGroupName('  ', DEFAULT_GROUPS)).toBe('Give the group a name.');
    expect(validateGroupName('x'.repeat(41), DEFAULT_GROUPS)).toBe('Keep it under 40 characters.');
    expect(validateGroupName('everyday', DEFAULT_GROUPS)).toBe('There is already a group with that name.');
    expect(validateGroupName('Everyday', DEFAULT_GROUPS, 'everyday')).toBeNull();
    expect(validateGroupName('Kids', DEFAULT_GROUPS)).toBeNull();
  });

  it('adds a group at the end', () => {
    expect(newGroup('kids', ' Kids ', DEFAULT_GROUPS)).toEqual({ id: 'kids', name: 'Kids', sort: 4 });
  });

  it('moves a group one place, returning only the groups whose order changed', () => {
    expect(moveGroup(DEFAULT_GROUPS, 'savings', -1)).toEqual([
      { id: 'savings', name: 'Savings & goals', sort: 1 },
      { id: 'everyday', name: 'Everyday', sort: 2 },
    ]);
    expect(moveGroup(DEFAULT_GROUPS, 'bills', -1)).toEqual([]);
    expect(moveGroup(DEFAULT_GROUPS, 'debt', 1)).toEqual([]);
    expect(sortGroups([{ id: 'b', name: 'B', sort: 1 }, { id: 'a', name: 'A', sort: 0 }]).map((g) => g.id)).toEqual(['a', 'b']);
  });

  it('moves a category one place within its group, reusing the group\'s sort slots', () => {
    const cat = (id: string, sort: number): Category => ({ id, name: id, kind: 'cost', sort, archived: false });
    const cats = [cat('a', 2), cat('b', 5), cat('c', 9), cat('other', 3)];
    expect(moveCategory(cats, ['a', 'b', 'c'], 'c', -1)).toEqual([cat('c', 5), cat('b', 9)]);
    expect(moveCategory(cats, ['a', 'b', 'c'], 'a', -1)).toEqual([]);
    expect(moveCategory(cats, ['a', 'b', 'c'], 'c', 1)).toEqual([]);
    // Equal sorts (old data) become distinct so the new order sticks.
    const tied = [cat('x', 0), cat('y', 0)];
    expect(moveCategory(tied, ['x', 'y'], 'y', -1)).toEqual([cat('x', 1)]);
  });
});
