// Create or edit a one-time income or spend.
import { defaultWhere } from '@/features/accounts/where';
import { WhereField } from '@/features/accounts/WhereField';
import { usePro } from '@/lib/pro';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import { Button, Card, DateField, EmptyState, headerSave, Screen, SelectField, Segmented, T, TextField, ToggleRow } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import {
  categoryOptions,
  defaultPlanned,
  emptyTransactionForm,
  formFromTransaction,
  validateTransaction,
  type FormErrors,
  type TransactionField,
  type TransactionForm,
} from '@/features/items/form';
import { AmountField } from '@/features/items/AmountField';
import { RecentChips } from '@/features/items/RecentChips';
import { lastTransactionCategory, recentTransactionSuggestions, usableCategory, type Suggestion } from '@/features/items/suggestions';
import { MatchedLine, MatchImported } from '@/features/match/MatchedLine';
import { useDiscardGuard } from '@/features/items/useDiscardGuard';
import { saveOneTime } from '@/features/payday/early';
import { isValidISODate, parseISODate, today } from '@/lib/dates';
import { newId } from '@/lib/id';
import type { Kind, PlanInput, Transaction } from '@/types';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function TransactionScreen() {
  const params = useLocalSearchParams<{
    id: string;
    kind?: string;
    date?: string;
  }>();
  const id = first(params.id) ?? 'new';
  const isNew = id === 'new';
  const { data, error, reload } = usePlanInput();
  const [cached, setCached] = useState<Transaction | null>(null);
  const existing = data?.transactions.find((t) => t.id === id) ?? null;
  // Keep showing the item while it is being deleted (the list refreshes before we leave).
  if (existing && existing !== cached) setCached(existing);
  const item = existing ?? cached;

  if (!data) {
    return (
      <Screen>
        {error ? (
          <EmptyState
            title="Couldn't load this item"
            message="Nothing has been lost. Try again."
            action={<Button label="Try again" onPress={reload} testID="transaction-retry" />}
          />
        ) : (
          <T tone="secondary">Loading…</T>
        )}
      </Screen>
    );
  }
  if (!isNew && !item) {
    return (
      <Screen>
        <EmptyState title="Item not found" message="It may have been deleted." action={<Button label="Go back" onPress={() => router.back()} testID="transaction-back" />} />
      </Screen>
    );
  }
  const kind: Kind = first(params.kind) === 'income' ? 'income' : 'cost';
  const dateParam = first(params.date);
  return <TransactionEditor key={id} input={data} item={isNew ? null : item} initialKind={kind} initialDate={dateParam && isValidISODate(dateParam) ? dateParam : undefined} />;
}

function TransactionEditor({ input, item, initialKind, initialDate }: { input: PlanInput; item: Transaction | null; initialKind: Kind; initialDate?: string }) {
  const { isPro } = usePro();
  const startForm = () => {
    if (item) return formFromTransaction(item);
    // A new item starts with the category of the last item of its kind.
    const f = emptyTransactionForm(initialKind, initialDate, defaultWhere(input.settings, input.accounts ?? [], isPro));
    return { ...f, categoryId: lastTransactionCategory(input.transactions, initialKind, input.categories) };
  };
  const [form, setForm] = useState<TransactionForm>(startForm);
  const [initialForm] = useState(() => JSON.stringify(startForm()));
  const [focusToken, setFocusToken] = useState(0);
  const suggestions = useMemo(() => (item ? [] : recentTransactionSuggestions(input.transactions, form.kind, today())), [item, input.transactions, form.kind]);
  const guard = useDiscardGuard(JSON.stringify(form) !== initialForm);
  // Until the user flips the switch, "planned" follows the date (future = planned).
  const [plannedTouched, setPlannedTouched] = useState(!!item);
  const [errors, setErrors] = useState<FormErrors<TransactionField>>({});
  const [saving, setSaving] = useState(false);
  const save = useRepoMutation((r, t: Transaction) => saveOneTime(r, t, item, today()));
  const remove = useRepoMutation((r, t: Transaction) => saveOneTime(r, null, t, today()));
  const currency = input.settings.currency;
  const set = <K extends keyof TransactionForm>(key: K, value: TransactionForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const categories = useMemo(() => categoryOptions(input.categories, form.kind, form.categoryId), [input.categories, form.kind, form.categoryId]);

  const pickSuggestion = (s: Suggestion) => {
    setForm((f) => ({ ...f, description: s.text, amount: s.amount, categoryId: usableCategory(s.categoryId, f.kind, input.categories) }));
    setFocusToken((n) => n + 1);
  };

  const onRepeat = () => {
    if (!item) return;
    const q = new URLSearchParams({ kind: item.kind, name: item.description, amount: String(item.amount), day: String(parseISODate(item.date).day) });
    if (item.categoryId) q.set('category', item.categoryId);
    router.push(`/recurring/new?${q.toString()}` as never);
  };

  const onSave = async () => {
    if (saving) return;
    const result = validateTransaction(form, item ?? { id: newId() });
    setErrors(result.errors);
    if (!result.item) return;
    setSaving(true);
    guard.begin();
    try {
      await save(result.item);
      await guard.leave();
    } catch {
      setSaving(false);
      guard.cancel();
      Alert.alert("Couldn't save", 'Your changes were not saved. Please try again.');
    }
  };

  const onDelete = () => {
    if (!item) return;
    Alert.alert('Delete this item?', item.transferId ? 'The money goes back: both sides of this move between your accounts are removed.' : `"${item.description}" will be removed. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          guard.begin();
          try {
            await remove(item);
            await guard.leave();
          } catch {
            guard.cancel();
            Alert.alert("Couldn't delete", 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: item ? 'Edit one-time item' : 'New one-time item',
          ...headerSave(onSave, 'transaction-save'),
        }}
      />
      <Screen testID="transaction-screen">
        {!item && <RecentChips suggestions={suggestions} currency={currency} onPick={pickSuggestion} />}
        <Card style={styles.group}>
          {item?.transferId ? (
            <T tone="secondary" testID="transaction-is-transfer">
              Money moved between your own accounts. The other side changes with this one.
            </T>
          ) : (
            <Segmented
              label="Type"
              value={form.kind}
              onChange={(k) => setForm((f) => ({ ...f, kind: k, categoryId: item ? null : lastTransactionCategory(input.transactions, k, input.categories) }))}
              options={[
                { value: 'income', label: 'Income' },
                { value: 'cost', label: 'Spend' },
              ]}
              testID="transaction-kind"
            />
          )}
          <AmountField
            autoFocus={!item}
            focusToken={focusToken}
            label="Amount"
            value={form.amount}
            onChange={(v) => set('amount', v)}
            currency={currency}
            error={errors.amount}
            hint={item?.transferId ? undefined : 'Enter a positive number. The type above says whether it is income or spend.'}
            testID="transaction-amount"
          />
        </Card>

        <Card style={styles.group}>
          <TextField
            label="Description"
            value={form.description}
            onChangeText={(t) => set('description', t)}
            placeholder={form.kind === 'income' ? 'e.g. Bonus' : 'e.g. Groceries'}
            error={errors.description}
            testID="transaction-description"
          />
          <DateField
            label="Date"
            value={form.date}
            onChange={(d) =>
              setForm((f) => ({
                ...f,
                date: d,
                planned: plannedTouched ? f.planned : defaultPlanned(d),
              }))
            }
            error={errors.date}
            testID="transaction-date"
          />
          {item?.transferId ? null : (
            <SelectField
              label="Category"
              value={form.categoryId ?? 'none'}
              options={[{ value: 'none', label: 'No category' }, ...categories]}
              onChange={(v) => set('categoryId', v === 'none' ? null : v)}
              testID="transaction-category"
            />
          )}
          {item?.transferId ? null : <WhereField input={input} kind={form.kind} value={form.where} onChange={(w) => set('where', w)} testID="transaction-where" />}
        </Card>

        <Card style={styles.group}>
          <ToggleRow
            label="Planned (hasn't happened yet)"
            description="Planned items count in the forecast. Turn off once it has happened."
            value={form.planned}
            onChange={(v) => {
              setPlannedTouched(true);
              set('planned', v);
            }}
            testID="transaction-planned"
          />
          <TextField label="Note (optional)" value={form.note} onChangeText={(t) => set('note', t)} multiline testID="transaction-note" />
          {item ? <MatchedLine to={{ kind: 'transaction', id: item.id }} onChanged={() => router.back()} /> : null}
        </Card>
        <Button label={item ? 'Save changes' : form.kind === 'income' ? 'Add income' : 'Add spend'} onPress={onSave} disabled={saving} testID="transaction-save-bottom" />
        {item ? <MatchImported item={item} onChanged={() => router.back()} /> : null}
        {item && !item.transferId && <Button label="Repeat this every month" variant="secondary" onPress={onRepeat} testID="transaction-repeat" />}
        {item && <Button label="Delete" variant="destructive" onPress={onDelete} testID="transaction-delete" />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: Spacing.three },
});
