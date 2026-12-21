import { activeGoals, buildGoal, buildMove, canAddGoal, milestoneReached, suggestedDue, suggestedTarget, validateGoal, validateMove } from '@/features/goals/goals';
import { input } from '@/engine/test-fixtures';
import type { Goal, GoalMove, RecurringItem } from '@/types';

const goal = (o: Partial<Goal> = {}): Goal => ({ id: 'g1', name: 'School fees', kind: 'school', target: 100000, dueDate: '2027-04-01', archived: false, sort: 0, createdAt: '2026-12-01', ...o });
const move = (amount: number): GoalMove => ({ id: `m${amount}`, goalId: 'g1', date: '2026-12-01', amount, note: '' });

describe('goals', () => {
  it('lets free users keep 2 active goals; Pro has no limit', () => {
    const two = [goal(), goal({ id: 'g2' }), goal({ id: 'g3', archived: true })];
    expect(activeGoals(two).map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(canAddGoal(two, false)).toBe(false);
    expect(canAddGoal(two, true)).toBe(true);
    expect(canAddGoal([goal()], false)).toBe(true);
  });

  it('suggests dates and the emergency fund target', () => {
    expect(suggestedDue('travel', '2026-12-21')).toBe('2027-07-01');
    expect(suggestedDue('travel', '2027-08-02')).toBe('2028-07-01');
    expect(suggestedDue('rent', '2026-12-21')).toBe('2027-12-01');
    expect(suggestedDue('school', '2026-12-21')).toBe('2027-09-01');
    expect(suggestedDue('eid', '2026-12-21')).toBeNull();
    const rent: RecurringItem = { id: 'r', kind: 'cost', name: 'Rent', categoryId: 'housing', amount: 750000, schedule: { type: 'monthly', day: 1 }, startDate: '2026-01-01', endDate: null, count: null, note: '' };
    expect(suggestedTarget('emergency', input({ recurring: [rent] }))).toBe(2250000);
    expect(suggestedTarget('emergency', input())).toBeNull();
    expect(suggestedTarget('car', input({ recurring: [rent] }))).toBeNull();
  });

  it('checks the name and amount, and keeps an edited goal its place and start date', () => {
    expect(validateGoal(' ', 100)).toBe('Give the goal a name.');
    expect(validateGoal('Car', null)).toBe('Set how much you need.');
    expect(validateGoal('Car', 100)).toBeNull();
    const g = buildGoal({ id: 'g1', kind: 'school', name: ' Term 3 ', target: 5, dueDate: null, accountId: null, sort: 9, today: '2026-12-21', existing: goal() });
    expect(g).toEqual({ ...goal(), name: 'Term 3', target: 5, dueDate: null, accountId: null });
    expect(buildGoal({ id: 'n', kind: 'car', name: 'Car', target: 5, dueDate: null, accountId: null, sort: 3, today: '2026-12-21' })).toMatchObject({ archived: false, createdAt: '2026-12-21', sort: 3 });
  });

  it('adds and uses money; using more than the goal holds is refused', () => {
    expect(buildMove({ id: 'm', goalId: 'g1', amount: 500, use: true, date: '2026-12-21' }).amount).toBe(-500);
    expect(validateMove(null, false, 0)).toBe('Type an amount.');
    expect(validateMove(500, true, 400)).toBe('That is more than this goal holds.');
    expect(validateMove(500, true, 0)).toBe('This goal is empty.');
    expect(validateMove(400, true, 400)).toBeNull();
  });

  it('notices the 25/50/75/100% milestones', () => {
    expect(milestoneReached(goal(), [move(20000)], move(40000), '2026-12-21')).toBe(50);
    expect(milestoneReached(goal(), [move(20000)], move(1000), '2026-12-21')).toBeNull();
    expect(milestoneReached(goal(), [], move(100000), '2026-12-21')).toBe(100);
    expect(milestoneReached(goal(), [move(60000)], { ...move(-1), amount: -1000 }, '2026-12-21')).toBeNull();
  });
});
