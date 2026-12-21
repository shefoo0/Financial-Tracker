// Budget groups (Pro): rename, reorder, add and delete the groups the Budget tab shows. A category moves between
// groups in its budget sheet. Free users see the groups and an Unlock Pro button.
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, T, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { DEFAULT_GROUPS } from '@/data/defaults';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import { groupOf } from '@/engine';
import { moveGroup, newGroup, sortGroups, validateGroupName } from '@/features/budget/groups';
import { LineIcon } from '@/features/budget/visuals';
import { showPro } from '@/features/pro/showPro';
import { ScreenTitle } from '@/features/settings/ScreenTitle';
import { useTheme } from '@/hooks/use-theme';
import { newId } from '@/lib/id';
import { usePro } from '@/lib/pro';
import type { CategoryGroup, PlanInput } from '@/types';

export default function BudgetGroups() {
  const { data: input, error, reload } = usePlanInput();
  if (error || !input) {
    return (
      <Screen testID="groups-screen">
        <Stack.Screen options={{ title: 'Budget groups' }} />
        {error ? <EmptyState title="Could not load your groups" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="groups-retry" />} /> : <T tone="secondary">Loading…</T>}
      </Screen>
    );
  }
  return <GroupsBody input={input} />;
}

function GroupsBody({ input }: { input: PlanInput }) {
  const c = useTheme();
  const { isPro } = usePro();
  const groups = sortGroups(input.categoryGroups ?? DEFAULT_GROUPS);
  const [adding, setAdding] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const save = useRepoMutation(async (r, list: CategoryGroup[]) => {
    for (const g of list) await r.upsertCategoryGroup(g);
  });
  const remove = useRepoMutation((r, id: string) => r.removeCategoryGroup(id));
  const count = (id: string) => input.categories.filter((x) => x.kind === 'cost' && !x.archived && groupOf(x, groups) === id).length;

  const add = async () => {
    const problem = validateGroupName(adding, groups);
    if (problem) return setAddError(problem);
    setAddError(null);
    try {
      await save([newGroup(newId(), adding, groups)]);
      setAdding('');
    } catch {
      setAddError('Could not add the group. Please try again.');
    }
  };

  const confirmRemove = (g: CategoryGroup) => {
    const n = count(g.id);
    Alert.alert(`Delete "${g.name}"?`, n > 0 ? `Its ${n} ${n === 1 ? 'category goes' : 'categories go'} back to their usual group. Budgets and spending don't change.` : 'Budgets and spending don\'t change.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(g.id).catch(() => Alert.alert('Could not delete the group', 'Please try again.')) },
    ]);
  };

  return (
    <Screen testID="groups-screen">
      <Stack.Screen options={{ title: 'Budget groups' }} />
      <ScreenTitle>Budget groups</ScreenTitle>
      <T tone="secondary">The Budget tab shows your categories in these groups. Move a category to another group in its budget sheet.</T>
      {!isPro && (
        <Card testID="groups-pro" style={styles.card}>
          <T variant="heading">Your own groups are part of Pro</T>
          <T tone="secondary">Rename, reorder and add groups, like &ldquo;Kids&rdquo; or &ldquo;Car&rdquo;. The four groups below stay free.</T>
          <Button label="Unlock Pro" onPress={showPro} testID="groups-unlock" />
        </Card>
      )}
      <Card style={styles.card}>
        {groups.map((g, i) => (
          <GroupRow
            key={g.id}
            group={g}
            groups={groups}
            categories={count(g.id)}
            first={i === 0}
            last={i === groups.length - 1}
            locked={!isPro}
            canDelete={groups.length > 1}
            onRename={(name) => save([{ ...g, name: name.trim() }]).catch(() => Alert.alert('Could not save', 'Please try again.'))}
            onMove={(dir) => save(moveGroup(groups, g.id, dir)).catch(() => Alert.alert('Could not save', 'Please try again.'))}
            onDelete={() => confirmRemove(g)}
            divider={i > 0}
            borderColor={c.border}
          />
        ))}
      </Card>
      {isPro && (
        <Card style={styles.card}>
          <TextField label="New group" value={adding} onChangeText={setAdding} placeholder="Kids, Car, Home…" error={addError} testID="groups-new-name" />
          <Button label="Add group" variant="secondary" onPress={add} testID="groups-add" />
        </Card>
      )}
    </Screen>
  );
}

function GroupRow({
  group,
  groups,
  categories,
  first,
  last,
  locked,
  canDelete,
  onRename,
  onMove,
  onDelete,
  divider,
  borderColor,
}: {
  group: CategoryGroup;
  groups: CategoryGroup[];
  categories: number;
  first: boolean;
  last: boolean;
  locked: boolean;
  canDelete: boolean;
  onRename: (name: string) => Promise<void>;
  onMove: (dir: -1 | 1) => Promise<void>;
  onDelete: () => void;
  divider: boolean;
  borderColor: string;
}) {
  const c = useTheme();
  const [name, setName] = useState(group.name);
  const [error, setError] = useState<string | null>(null);
  const commit = async () => {
    if (name.trim() === group.name) return;
    const problem = validateGroupName(name, groups, group.id);
    if (problem) return setError(problem);
    setError(null);
    await onRename(name);
  };
  const sub = `${categories} ${categories === 1 ? 'category' : 'categories'}`;
  const iconBtn = (icon: 'up' | 'down', label: string, onPress: () => void, disabled: boolean, id: string) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={id}
      hitSlop={4}
      style={[styles.iconBtn, { opacity: disabled ? 0.3 : 1 }]}>
      <LineIcon name={icon} color={c.text} />
    </Pressable>
  );
  return (
    <View style={[styles.row, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: borderColor }]} testID={`group-${group.id}`}>
      {locked ? (
        <View style={styles.flex} accessible accessibilityLabel={`${group.name}, ${sub}`}>
          <T variant="label">{group.name}</T>
          <T variant="caption" tone="secondary">
            {sub}
          </T>
        </View>
      ) : (
        <>
          <View style={styles.flex}>
            <TextField label={`Group ${group.sort + 1}, ${sub}`} value={name} onChangeText={setName} onBlur={commit} error={error} testID={`group-name-${group.id}`} />
          </View>
          <View style={styles.actions}>
            {iconBtn('up', `Move ${group.name} up`, () => void onMove(-1), first, `group-up-${group.id}`)}
            {iconBtn('down', `Move ${group.name} down`, () => void onMove(1), last, `group-down-${group.id}`)}
            {canDelete && (
              <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete ${group.name}`} testID={`group-delete-${group.id}`} hitSlop={4} style={styles.iconBtn}>
                <T variant="label" tone="negative">
                  ✕
                </T>
              </Pressable>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two, minHeight: 56 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
