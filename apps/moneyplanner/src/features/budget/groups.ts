// Own budget groups (Pro, research/budgeting-plan.md section 7): add, rename, reorder and delete. No React here.
import type { Category, CategoryGroup } from '@/types';

export const sortGroups = (groups: CategoryGroup[]): CategoryGroup[] => [...groups].sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1));

/** Null when the name can be used; else what is wrong. `exceptId` is the group being renamed. */
export function validateGroupName(name: string, groups: CategoryGroup[], exceptId?: string): string | null {
  const n = name.trim();
  if (n === '') return 'Give the group a name.';
  if (n.length > 40) return 'Keep it under 40 characters.';
  if (groups.some((g) => g.id !== exceptId && g.name.trim().toLowerCase() === n.toLowerCase())) return 'There is already a group with that name.';
  return null;
}

/** A new group at the end. */
export function newGroup(id: string, name: string, groups: CategoryGroup[]): CategoryGroup {
  return { id, name: name.trim(), sort: Math.max(-1, ...groups.map((g) => g.sort)) + 1 };
}

/** The groups whose `sort` changes when `id` moves one place up (-1) or down (+1); empty at either end. */
export function moveGroup(groups: CategoryGroup[], id: string, dir: -1 | 1): CategoryGroup[] {
  const list = sortGroups(groups);
  const i = list.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  [list[i], list[j]] = [list[j], list[i]];
  return list.map((g, sort) => ({ ...g, sort })).filter((g) => groups.find((x) => x.id === g.id)?.sort !== g.sort);
}

/**
 * The categories whose `sort` changes when `id` moves one place up (-1) or down (+1) among `order` (the category ids
 * of one group, as shown). The group's own sort slots are reused, so other groups keep their places; empty at either end.
 */
export function moveCategory(categories: Category[], order: string[], id: string, dir: -1 | 1): Category[] {
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return [];
  const ids = [...order];
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const slots = order.map((x) => byId.get(x)?.sort ?? 0).sort((a, b) => a - b);
  for (let k = 1; k < slots.length; k++) if (slots[k] <= slots[k - 1]) slots[k] = slots[k - 1] + 1;
  return ids
    .map((x, k) => {
      const c = byId.get(x);
      return c && c.sort !== slots[k] ? { ...c, sort: slots[k] } : null;
    })
    .filter((c): c is Category => c != null);
}
