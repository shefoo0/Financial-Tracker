// Savings goals (sinking funds, research/budgeting-plan.md 5.7 and 6.6): the ready-made UAE goals, the free limit,
// and building goals and moves. No React here.
import { emergencyTarget, goalProgress } from '@/engine';
import { addMonthKey, monthKey, parseISODate, toISODate } from '@/lib/dates';
import type { Fils, Goal, GoalKind, GoalMove, ISODate, PlanInput } from '@/types';

import type { IconName } from '@/features/budget/visuals';

/** Free users keep up to 2 goals; Pro has no limit. */
export const FREE_GOALS = 2;

export interface ReadyGoal {
  kind: GoalKind;
  /** The tile's words and the goal's starting name. */
  label: string;
  icon: IconName;
  /** Palette index for the tile colour. */
  color: number;
}

/** The "Start a goal" tiles, in order. "Your own" is last. */
export const READY_GOALS: ReadyGoal[] = [
  { kind: 'rent', label: 'Rent cheque', icon: 'key', color: 1 },
  { kind: 'car', label: 'Car renewal', icon: 'car', color: 6 },
  { kind: 'travel', label: 'Summer travel', icon: 'plane', color: 4 },
  { kind: 'eid', label: 'Eid & Ramadan', icon: 'moon', color: 3 },
  { kind: 'school', label: 'School fees', icon: 'school', color: 2 },
  { kind: 'emergency', label: 'Emergency fund', icon: 'shield', color: 0 },
  { kind: 'custom', label: 'Your own', icon: 'plus', color: 0 },
];

export const goalIcon = (kind: GoalKind): IconName => READY_GOALS.find((r) => r.kind === kind)?.icon ?? 'piggy';
export const goalColor = (kind: GoalKind): number => READY_GOALS.find((r) => r.kind === kind)?.color ?? 0;

export const activeGoals = (goals: Goal[] = []): Goal[] => goals.filter((g) => !g.archived).sort((a, b) => a.sort - b.sort || (a.createdAt < b.createdAt ? -1 : 1));

export const canAddGoal = (goals: Goal[] = [], isPro: boolean): boolean => isPro || activeGoals(goals).length < FREE_GOALS;

/** The next 1st of `month` after this month (1 July for summer travel, 1 September for school fees). */
function nextFirstOf(month: number, today: ISODate): ISODate {
  const now = parseISODate(today);
  return toISODate(now.month >= month ? now.year + 1 : now.year, month, 1);
}

/** A starting date for a ready-made goal, or null to ask the user. */
export function suggestedDue(kind: GoalKind, today: ISODate): ISODate | null {
  const in12 = `${addMonthKey(monthKey(today), 12)}-01`;
  switch (kind) {
    case 'travel':
      return nextFirstOf(7, today);
    case 'school':
      return nextFirstOf(9, today);
    case 'emergency':
    case 'rent':
    case 'car':
      return in12;
    default:
      return null;
  }
}

/** The starting target: 3 months of bills for the emergency fund, else none (the user types it). */
export function suggestedTarget(kind: GoalKind, input: PlanInput): Fils | null {
  if (kind !== 'emergency') return null;
  const t = emergencyTarget(input);
  return t > 0 ? t : null;
}

export function validateGoal(name: string, target: Fils | null): string | null {
  if (name.trim() === '') return 'Give the goal a name.';
  if (target == null || target <= 0) return 'Set how much you need.';
  return null;
}

export function buildGoal(args: {
  id: string;
  kind: GoalKind;
  name: string;
  target: Fils;
  dueDate: ISODate | null;
  accountId: string | null;
  sort: number;
  today: ISODate;
  existing?: Goal;
}): Goal {
  return {
    ...(args.existing ?? { archived: false, createdAt: args.today }),
    id: args.id,
    kind: args.kind,
    name: args.name.trim(),
    target: args.target,
    dueDate: args.dueDate,
    accountId: args.accountId,
    sort: args.existing?.sort ?? args.sort,
  } as Goal;
}

/** Money added (`use` false) or taken out (`use` true) of a goal. */
export function buildMove(args: { id: string; goalId: string; amount: Fils; use: boolean; date: ISODate }): GoalMove {
  return { id: args.id, goalId: args.goalId, date: args.date, amount: args.use ? -args.amount : args.amount, note: '' };
}

/** "Use from goal" can take out only what is in it. */
export function validateMove(amount: Fils | null, use: boolean, saved: Fils): string | null {
  if (amount == null || amount <= 0) return 'Type an amount.';
  if (use && amount > Math.max(0, saved)) return saved > 0 ? 'That is more than this goal holds.' : 'This goal is empty.';
  return null;
}

const MILESTONES = [25, 50, 75, 100];

/** The milestone reached by a move (25/50/75/100 %), or null. */
export function milestoneReached(goal: Goal, moves: GoalMove[], move: GoalMove, today: ISODate): number | null {
  if (move.amount <= 0) return null;
  const before = goalProgress(goal, moves, today).pct;
  const after = goalProgress(goal, [...moves, move], today).pct;
  const hit = MILESTONES.filter((m) => before < m && after >= m);
  return hit.length ? hit[hit.length - 1] : null;
}

export const MILESTONE_WORDS: Record<number, string> = { 25: 'a quarter of the way', 50: 'halfway there', 75: 'three quarters there', 100: 'goal reached!' };
