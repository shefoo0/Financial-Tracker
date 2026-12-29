// The log of payments that really happened: add regular, extra or partial payments from any account, change or delete them.
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, DateField, MoneyField, SectionHeader, Segmented, SelectField, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useRepoMutation } from '@/data/DataProvider';
import { skipIdOf, standsForDue } from '@/engine';
import { defaultWhere, placeOf, whereOf, whereOptions, type Where } from '@/features/accounts/where';
import { MatchedLine } from '@/features/match/MatchedLine';
import { saveDebtPayment } from '@/features/payday/early';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, today } from '@/lib/dates';
import { newId } from '@/lib/id';
import { formatMoney } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { Debt, DebtPayment, Fils, ISODate, PlanInput } from '@/types';
import { dueChoice, pays, withoutPayment } from './cardDue';
import { PAYMENT_KIND_LABEL } from './helpers';

/** "28 Mar" */
const shortDay = (d: ISODate) => formatDate(d).replace(/ \d{4}$/, '');

/** `due`: what the next payment comes to, filled in for a card. */
export function PaymentLog({ debt, payments, input, due = null }: { debt: Debt; payments: DebtPayment[]; input: PlanInput; due?: Fils | null }) {
  const c = useTheme();
  const { isPro } = usePro();
  const debtId = debt.id;
  const isCard = debt.type === 'card';
  const { currency } = input.settings;
  const add = useRepoMutation((r, p: DebtPayment, before?: DebtPayment, forDue?: ISODate | null) => saveDebtPayment(r, p, 'add', today(), before, forDue));
  const remove = useRepoMutation((r, p: DebtPayment) => saveDebtPayment(r, p, 'delete', today()));
  const [open, setOpen] = useState(false);
  /** The payment being changed; null = a new one. */
  const [editing, setEditing] = useState<DebtPayment | null>(null);
  const [where, setWhere] = useState<Where>('main');
  const [kind, setKind] = useState<DebtPayment['kind']>('regular');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(() => today());
  /** The due payment the user said it is for; null = as the app works it out. */
  const [forDue, setForDue] = useState<ISODate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // MoneyField keeps its own text, so a new key clears it after saving.
  const [fieldKey, setFieldKey] = useState(0);
  const list = [...payments].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const optionsFor = (current: Where) => whereOptions({ mainName: input.settings.mainAccountName ?? 'Main account', accounts: input.accounts ?? [], debts: [], isPro, current });
  const accounts = optionsFor(where);
  const nameOf = (p: DebtPayment) => {
    const at = whereOf({ accountId: p.accountId });
    const all = optionsFor(at);
    return all.length > 1 ? all.find((o) => o.value === at)?.label : null;
  };

  const kindOf = (p: DebtPayment) => (standsForDue(p, input) ? 'regular' : p.kind);
  // Paid between two due days, it can be late for one or early for the other: the user can say which.
  const base = useMemo(() => (open ? (editing ? withoutPayment(input, editing.id) : input) : null), [open, editing, input]);
  const plain: DebtPayment = { id: '', debtId, date, amount: amount ?? 0, kind: 'regular', note: '' };
  const choice = base && kind === 'regular' ? dueChoice(base, plain) : null;
  const dues = choice?.ask ?? [];
  const picked = base && dues.length > 1 ? (forDue ?? pays(base, plain)) : null;

  const start = (p: DebtPayment | null) => {
    setEditing(p);
    // An extra payment that a due one was skipped for is a regular one to the user.
    const skip = p ? input.debtOverrides.find((o) => o.id === skipIdOf(p.id)) : undefined;
    setForDue(skip?.originalDate ?? null);
    setKind(p ? kindOf(p) : 'regular');
    setAmount(p?.amount ?? (isCard ? due : null));
    setDate(p?.date ?? today());
    // A new payment starts on the account the last one came from.
    const last = p ?? list[0];
    const at = last ? whereOf({ accountId: last.accountId }) : defaultWhere(input.settings, input.accounts ?? [], isPro);
    setWhere(!p && !optionsFor('main').some((o) => o.value === at) ? 'main' : at);
    setError(null);
    setFieldKey((k) => k + 1);
    setOpen(true);
  };

  const save = async () => {
    if (saving) return;
    if (amount == null || amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await add({ id: editing?.id ?? newId(), debtId, date, amount, kind, note: editing?.note ?? '', ...placeOf(where) }, editing ?? undefined, kind === 'regular' ? (forDue ?? choice?.due) : null);
      setOpen(false);
      setEditing(null);
    } catch {
      Alert.alert("Couldn't save", 'The payment was not saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (p: DebtPayment) => {
    Alert.alert('Delete this payment?', `The ${formatMoney(p.amount, currency)} payment on ${formatDate(p.date)} will be removed from the log.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove(p);
          } catch {
            Alert.alert("Couldn't delete", 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.wrap}>
      <SectionHeader title={isCard ? 'Payments' : 'Payment log'} />
      <Card testID="debt-log">
        <T variant="caption" tone="secondary">
          {isCard
            ? 'Paying lowers what you owe and comes off the account you paid from. Tap a payment to change it.'
            : 'Record payments that really happened. Tap one to change it. A regular payment stands for a scheduled one; extra and partial payments reduce what is left.'}
        </T>
        {list.length === 0 ? (
          <T tone="secondary" testID="debt-log-empty">
            No payments logged yet.
          </T>
        ) : (
          list.map((p, i) => (
            <View key={p.id} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
            <View style={styles.row} testID={`debt-log-item-${i}`}>
              <Pressable
                onPress={() => start(p)}
                accessibilityRole="button"
                accessibilityLabel={`${PAYMENT_KIND_LABEL[kindOf(p)]} payment, ${formatMoney(p.amount, currency)}, ${formatDate(p.date)}${nameOf(p) ? `, from ${nameOf(p)}` : ''}. Change`}
                testID={`debt-log-edit-${i}`}
                style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                <T variant="number">{formatMoney(p.amount, currency)}</T>
                <T variant="caption" tone="secondary">
                  {PAYMENT_KIND_LABEL[kindOf(p)]} · {formatDate(p.date)}
                  {nameOf(p) ? ` · from ${nameOf(p)}` : ''}
                </T>
              </Pressable>
              <Pressable onPress={() => confirmDelete(p)} accessibilityRole="button" accessibilityLabel={`Delete payment of ${formatMoney(p.amount, currency)} on ${formatDate(p.date)}`} testID={`debt-log-delete-${i}`} style={styles.del}>
                <T variant="label" tone="negative">
                  Delete
                </T>
              </Pressable>
            </View>
            {/* A card shows its matches on the statement each payment paid. */}
            {isCard ? null : <MatchedLine to={{ kind: 'payment', id: p.id }} />}
            </View>
          ))
        )}
        {open ? (
          <View style={styles.form}>
            <MoneyField key={fieldKey} label="Amount paid" value={amount} onChange={setAmount} currency={currency} error={error} testID="debt-payment-amount" />
            {accounts.length > 1 ? <SelectField label="Paid from" value={where} options={accounts} onChange={setWhere} testID="debt-payment-from" /> : null}
            <DateField label="Date paid" value={date} onChange={(d) => { setDate(d); setForDue(null); }} testID="debt-payment-date" />
            <Segmented
              label="Payment type"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'regular', label: 'Regular' },
                { value: 'extra', label: 'Extra' },
                { value: 'partial', label: 'Partial' },
              ]}
              testID="debt-payment-kind"
            />
            {dues.length > 1 ? (
              <View style={{ gap: Spacing.one }}>
                <T variant="label">Which payment is it for?</T>
                <Segmented
                  label="Which payment is it for?"
                  value={picked ?? ''}
                  onChange={setForDue}
                  options={dues.map((p) => ({ value: p.originalDate, label: `Due ${shortDay(p.originalDate)}` }))}
                  testID="debt-payment-for"
                />
                <T variant="caption" tone="secondary">
                  {picked === dues[0].originalDate ? `The one due ${shortDay(dues[1].originalDate)} is still to pay.` : `Nothing was logged for ${shortDay(dues[0].originalDate)}, so it counts as paid on that day.`}
                </T>
              </View>
            ) : null}
            <Button label={editing ? 'Save changes' : 'Save payment'} onPress={save} disabled={saving} testID="debt-payment-save" />
            <Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} testID="debt-payment-cancel" />
          </View>
        ) : (
          <Button label={isCard ? 'Pay this card' : 'Log a payment'} variant={isCard && (due ?? 0) > 0 ? 'primary' : 'secondary'} onPress={() => start(null)} testID="debt-log-payment" />
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two, minHeight: 52 },
  del: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  form: { gap: Spacing.three },
});
