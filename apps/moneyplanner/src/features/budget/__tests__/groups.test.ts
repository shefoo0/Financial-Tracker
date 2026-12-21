import { moveGroup, newGroup, sortGroups, validateGroupName } from '@/features/budget/groups';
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
});
