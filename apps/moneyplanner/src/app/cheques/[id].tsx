// Create or edit one cheque, or (new?series=1) create a series.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import { Button, Card, DateField, EmptyState, MoneyField, headerSave, Screen, Segmented, SelectField, T, TextField, ToggleRow } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useRepoMutation, usePlanInput } from '@/data/DataProvider';
import { SeriesEditor } from '@/features/cheques/SeriesEditor';
import { chequeDay } from '@/engine';
import { accountOf, startOf } from '@/engine/accounts';
import { whereOptions } from '@/features/accounts/where';
import {
  emptyChequeForm,
  formFromCheque,
  laterInSeries,
  STATUS_LABEL,
  validateCheque,
  type ChequeField,
  type ChequeForm,
} from '@/features/cheques/logic';
import { useToday } from '@/features/dashboard/useToday';
import { useDiscardGuard } from '@/features/items/useDiscardGuard';
import { MatchedLine } from '@/features/match/MatchedLine';
import { askCleared } from '@/features/payday/delayed';
import { saidByStatement } from '@/features/match/records';
import { addToTodaysBalance, clearCheque } from '@/features/payday/early';
import { newId } from '@/lib/id';
import { usePro } from '@/lib/pro';
import type { Cheque, ChequeStatus, PlanInput } from '@/types';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function ChequeScreen() {
  const params = useLocalSearchParams<{ id: string; series?: string }>();
  const id = first(params.id) ?? 'new';
  const isNew = id === 'new';
  const today = useToday();
  const plan = usePlanInput();
  const [cached, setCached] = useState<Cheque | null>(null);
  const existing = plan.raw?.cheques.find((c) => c.id === id) ?? null;
  // Keep showing the cheque while it is being deleted (the list refreshes before we leave).
  if (existing && existing !== cached) setCached(existing);
  const item = existing ?? cached;
  const currency = plan.data?.settings.currency;

  if (!plan.data || !plan.raw || !currency) {
    const error = plan.error;
    return (
      <Screen>
        {error ? (
          <EmptyState
            title="Couldn't load this cheque"
            message="Nothing has been lost. Try again."
            action={
              <Button
                label="Try again"
                onPress={plan.reload}
                testID="cheque-retry"
              />
            }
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
        <EmptyState title="Cheque not found" message="It may have been deleted." action={<Button label="Go back" onPress={() => router.back()} testID="cheque-back" />} />
      </Screen>
    );
  }
  if (isNew && first(params.series) === '1') {
    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Stack.Screen options={{ title: 'New cheque series' }} />
        <Screen testID="cheque-series-screen">
          <SeriesEditor currency={currency} today={today} />
        </Screen>
      </KeyboardAvoidingView>
    );
  }
  return <ChequeEditor key={id} item={isNew ? null : item} all={plan.raw.cheques} input={plan.data} currency={currency} today={today} />;
}

function ChequeEditor({ item, all, input, currency, today }: { item: Cheque | null; all: Cheque[]; input: PlanInput; currency: string; today: string }) {
  const [initial] = useState(() => JSON.stringify(item ? formFromCheque(item) : emptyChequeForm(today)));
  const [form, setForm] = useState<ChequeForm>(() => JSON.parse(initial));
  const [applyLater, setApplyLater] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ChequeField, string>>>({});
  const [saving, setSaving] = useState(false);
  const { isPro } = usePro();
  const accounts = whereOptions({ mainName: input.settings.mainAccountName ?? 'Main account', accounts: input.accounts ?? [], debts: [], isPro, current: form.where });
  const guard = useDiscardGuard(JSON.stringify(form) !== initial);
  // Cleared by the user: it took its money from the balance. One a statement cleared was in a balance typed that day.
  const moved = item?.status === 'cleared' && !saidByStatement(input, { kind: 'cheque', id: item.id });
  const save = useRepoMutation(async (r, list: Cheque[], inBalance: boolean) => {
    const [edited] = list;
    await r.upsertCheques(list);
    // Cleared now: it leaves the account today. A new one added as cleared before today is history.
    if (edited.status === 'cleared' && item?.status !== 'cleared' && (item || edited.date >= today)) await clearCheque(r, edited, today, inBalance);
    // Cleared today by mistake: back into a balance typed today.
    if (item && moved && edited.status !== 'cleared' && chequeDay(item) === today) await addToTodaysBalance(r, { accountId: item.accountId }, today, item.amount);
    // Cleared today, but from another account or for another amount.
    if (item && moved && edited.status === 'cleared' && chequeDay(item) === today && chequeDay(edited) === today && (accountOf(item, input) !== accountOf(edited, input) || item.amount !== edited.amount)) {
      await addToTodaysBalance(r, { accountId: item.accountId }, today, item.amount);
      await addToTodaysBalance(r, { accountId: edited.accountId }, today, -edited.amount);
    }
  });
  const remove = useRepoMutation(async (r, id: string) => {
    await r.deleteCheque(id);
    // As with one-time items: what it took from a balance typed today goes back.
    if (item && moved && chequeDay(item) === today) await addToTodaysBalance(r, { accountId: item.accountId }, today, item.amount);
  });
  const set = <K extends keyof ChequeForm>(k: K, v: ChequeForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const later = item ? laterInSeries(all, item) : [];

  const onSave = async () => {
    if (saving) return;
    const result = validateCheque(form, item ?? { id: newId() });
    setErrors(result.errors);
    const cheque = result.cheque;
    if (!cheque) return;
    const toSave = [cheque];
    if (applyLater) for (const c of later) toSave.push({ ...c, payee: cheque.payee, amount: cheque.amount });
    let inBalance = false;
    if (item && item.status !== 'cleared' && cheque.status === 'cleared') {
      const said = await new Promise<boolean | null>((resolve) => askCleared(cheque, startOf(accountOf(cheque, input), input).date, today, resolve, () => resolve(null)));
      if (said === null) return;
      inBalance = said;
    }
    setSaving(true);
    guard.begin();
    try {
      await save(toSave, inBalance);
      await guard.leave();
    } catch {
      setSaving(false);
      guard.cancel();
      Alert.alert("Couldn't save", 'Your changes were not saved. Please try again.');
    }
  };

  const onDelete = () => {
    if (!item) return;
    Alert.alert('Delete this cheque?', `The cheque to "${item.payee}" will be removed. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          guard.begin();
          try {
            await remove(item.id);
            await guard.leave();
          } catch {
            guard.cancel();
            Alert.alert("Couldn't delete", 'Please try again.');
          }
        },
      },
    ]);
  };

  const statuses = (Object.keys(STATUS_LABEL) as ChequeStatus[]).map((value) => ({ value, label: STATUS_LABEL[value] }));

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: item ? 'Edit cheque' : 'New cheque',
          ...headerSave(onSave, 'cheque-save'),
        }}
      />
      <Screen testID="cheque-screen">
        <Card style={styles.group}>
          <TextField label="Payee" value={form.payee} onChangeText={(t) => set('payee', t)} placeholder="e.g. Landlord" error={errors.payee} testID="cheque-payee" />
          <MoneyField label="Amount" value={form.amount} onChange={(v) => set('amount', v)} currency={currency} error={errors.amount} testID="cheque-amount" />
          <DateField label="Date on the cheque" value={form.date} onChange={(d) => set('date', d)} error={errors.date} testID="cheque-date" />
          {accounts.length > 1 ? <SelectField label="Paid from" value={form.where} options={accounts} onChange={(w) => set('where', w)} testID="cheque-from" /> : null}
          <TextField label="Purpose (optional)" value={form.purpose} onChangeText={(t) => set('purpose', t)} placeholder="e.g. Rent" testID="cheque-purpose" />
        </Card>
        <Card style={styles.group}>
          <Segmented label="Status" value={form.status} onChange={(s) => set('status', s)} options={statuses} testID="cheque-status" />
          <TextField label="Note (optional)" value={form.note} onChangeText={(t) => set('note', t)} multiline testID="cheque-note" />
        </Card>
        {later.length > 0 && (
          <Card>
            <ToggleRow
              label="Apply amount and payee to the later cheques in this series"
              description={`${later.length} later upcoming cheque${later.length === 1 ? '' : 's'} will get this payee and amount. Their dates stay the same.`}
              value={applyLater}
              onChange={setApplyLater}
              testID="cheque-apply-later"
            />
          </Card>
        )}
        {item ? <MatchedLine to={{ kind: 'cheque', id: item.id }} onChanged={() => router.back()} /> : null}
        <Button label={item ? 'Save changes' : 'Add cheque'} onPress={onSave} disabled={saving} testID="cheque-save-bottom" />
        {item && <Button label="Delete" variant="destructive" onPress={onDelete} testID="cheque-delete" />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: Spacing.three },
});
