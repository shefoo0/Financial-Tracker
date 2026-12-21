// The goal sheets (design/budget/goals.png): start or edit a goal, and add money to it or use money from it.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, DateField, MoneyField, SelectField, Sheet, T, TextField, ToggleRow } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { emergencyTarget, goalProgress } from '@/engine';
import { newId } from '@/lib/id';
import { formatMoney } from '@/lib/money';
import { MAIN_ACCOUNT_ID, type Fils, type Goal, type GoalKind, type GoalMove, type ISODate, type PlanInput } from '@/types';

import { buildGoal, buildMove, READY_GOALS, suggestedDue, suggestedTarget, validateGoal, validateMove } from './goals';

export type GoalEditing = { mode: 'add'; kind: GoalKind } | { mode: 'edit'; goal: Goal };

export function GoalSheet({
  editing,
  input,
  today,
  onSave,
  onDelete,
  onArchive,
  onClose,
}: {
  editing: GoalEditing | null;
  input: PlanInput;
  today: ISODate;
  onSave: (goal: Goal) => Promise<void>;
  onDelete: (goal: Goal) => Promise<void>;
  /** Takes a goal off the list without losing its history (frees a place under the free limit). */
  onArchive?: (goal: Goal) => Promise<void>;
  onClose: () => void;
}) {
  const title = editing?.mode === 'edit' ? editing.goal.name : 'New goal';
  return (
    <Sheet visible={editing != null} onClose={onClose} title={title} testID="goal-sheet">
      {editing && (
        <GoalForm
          key={editing.mode === 'edit' ? editing.goal.id : editing.kind}
          editing={editing}
          input={input}
          today={today}
          onSave={onSave}
          onDelete={onDelete}
          onArchive={onArchive}
        />
      )}
    </Sheet>
  );
}

function GoalForm({
  editing,
  input,
  today,
  onSave,
  onDelete,
  onArchive,
}: {
  editing: GoalEditing;
  input: PlanInput;
  today: ISODate;
  onSave: (goal: Goal) => Promise<void>;
  onDelete: (goal: Goal) => Promise<void>;
  onArchive?: (goal: Goal) => Promise<void>;
}) {
  const { currency } = input.settings;
  const existing = editing.mode === 'edit' ? editing.goal : undefined;
  const kind = existing?.kind ?? (editing.mode === 'add' ? editing.kind : 'custom');
  const ready = READY_GOALS.find((r) => r.kind === kind);
  const [name, setName] = useState(existing?.name ?? (kind === 'custom' ? '' : (ready?.label ?? '')));
  const [target, setTarget] = useState<Fils | null>(existing?.target ?? suggestedTarget(kind, input));
  const [hasDate, setHasDate] = useState(existing ? existing.dueDate != null : true);
  const [due, setDue] = useState<ISODate | null>(existing?.dueDate ?? suggestedDue(kind, today));
  const [accountId, setAccountId] = useState<string>(existing?.accountId ?? 'none');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [targetKey, setTargetKey] = useState(0);

  const bills3 = kind === 'emergency' ? emergencyTarget(input) : 0;
  const accounts = (input.accounts ?? []).filter((a) => !a.archived);
  const accountOptions = [
    { value: 'none', label: 'Not linked' },
    { value: MAIN_ACCOUNT_ID, label: input.settings.mainAccountName ?? 'Main account' },
    ...accounts.map((a) => ({ value: a.id, label: a.name })),
  ];

  const save = async () => {
    const problem = validateGoal(name, target) ?? (hasDate && !due ? 'Choose when you need the money, or turn the date off.' : null);
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    try {
      const sort = Math.max(-1, ...(input.goals ?? []).map((g) => g.sort)) + 1;
      await onSave(
        buildGoal({
          id: existing?.id ?? newId(),
          kind,
          name,
          target: target!,
          dueDate: hasDate ? due : null,
          accountId: accountId === 'none' ? null : accountId,
          sort,
          today,
          existing,
        }),
      );
    } catch {
      setError('Could not save the goal. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete this goal?', 'Its saved amounts are removed too. Your balance does not change.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void onDelete(existing).catch(() => Alert.alert('Could not delete the goal', 'Please try again.')) },
    ]);
  };

  const archive = () => {
    if (!existing || !onArchive) return;
    Alert.alert('Archive this goal?', 'It leaves your list and stops counting in your budget. Its history is kept, and you can bring it back from Archived goals.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', onPress: () => void onArchive(existing).catch(() => Alert.alert('Could not archive the goal', 'Please try again.')) },
    ]);
  };

  return (
    <View style={styles.body}>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="New car, wedding, laptop…" testID="goal-name" />
      <MoneyField key={targetKey} label="Amount needed" value={target} onChange={setTarget} currency={currency} testID="goal-target" />
      {bills3 > 0 && target !== bills3 && (
        <Pressable
          onPress={() => {
            setTarget(bills3);
            setTargetKey((k) => k + 1);
          }}
          accessibilityRole="button"
          testID="goal-use-bills"
          style={styles.link}>
          <T variant="label" tone="accent">
            Use 3 months of your bills: {formatMoney(bills3, currency)}
          </T>
        </Pressable>
      )}
      <ToggleRow label="Needed by a date" description="Works out how much to put aside each month." value={hasDate} onChange={setHasDate} testID="goal-has-date" />
      {hasDate && <DateField label="Needed by" value={due} onChange={setDue} testID="goal-due" />}
      {/* Free (it only notes where the money sits); free users have the main account, Pro users all their accounts. */}
      <SelectField label="Where the money sits" value={accountId} options={accountOptions} onChange={setAccountId} testID="goal-account" />
      {error && (
        <T variant="caption" tone="negative" accessibilityRole="alert" testID="goal-error">
          {error}
        </T>
      )}
      <Button label={saving ? 'Saving…' : 'Save goal'} onPress={save} disabled={saving} testID="goal-save" />
      {existing && onArchive && <Button label="Archive goal" variant="secondary" onPress={archive} accessibilityHint="Takes it off the list and keeps its history" testID="goal-archive" />}
      {existing && <Button label="Delete goal" variant="plain" onPress={remove} testID="goal-delete" />}
    </View>
  );
}

export function MoveSheet({
  target,
  input,
  today,
  onSave,
  onClose,
}: {
  target: { goal: Goal; use: boolean } | null;
  input: PlanInput;
  today: ISODate;
  onSave: (move: GoalMove) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Sheet visible={target != null} onClose={onClose} title={target ? `${target.use ? 'Use from' : 'Add to'} ${target.goal.name}` : undefined} testID="goal-move-sheet">
      {target && <MoveForm key={target.goal.id + target.use} goal={target.goal} use={target.use} input={input} today={today} onSave={onSave} />}
    </Sheet>
  );
}

function MoveForm({ goal, use, input, today, onSave }: { goal: Goal; use: boolean; input: PlanInput; today: ISODate; onSave: (move: GoalMove) => Promise<void> }) {
  const { currency } = input.settings;
  const p = goalProgress(goal, input.goalMoves ?? [], today);
  const [amount, setAmount] = useState<Fils | null>(null);
  const [date, setDate] = useState<ISODate>(today);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hint = use
    ? `${formatMoney(Math.max(0, p.saved), currency)} is in this goal. Using it doesn't change your balance; add the cost itself as usual.`
    : p.monthly
      ? `About ${formatMoney(p.monthly, currency)} a month keeps it on time. The money stays in your account, set aside.`
      : 'The money stays in your account, set aside for this goal.';

  const save = async () => {
    const problem = validateMove(amount, use, p.saved);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await onSave(buildMove({ id: newId(), goalId: goal.id, amount: amount!, use, date }));
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.body}>
      <MoneyField label={use ? 'Amount to use' : 'Amount to add'} value={amount} onChange={setAmount} currency={currency} hint={hint} testID="goal-move-amount" />
      <DateField label="Date" value={date} onChange={setDate} testID="goal-move-date" />
      {error && (
        <T variant="caption" tone="negative" accessibilityRole="alert" testID="goal-move-error">
          {error}
        </T>
      )}
      <Button label={saving ? 'Saving…' : use ? 'Use from goal' : 'Add to goal'} onPress={save} disabled={saving} testID="goal-move-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three },
  link: { minHeight: 44, justifyContent: 'center' },
});
