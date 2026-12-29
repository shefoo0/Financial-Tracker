// On a record: the statement rows it is matched with, each with "Change".
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useRepoMutation, usePlanInput } from '@/data/DataProvider';
import type { WriteSet } from '@/data/repository';
import { cashAccounts } from '@/engine/accounts';
import { todaysMoves } from '@/features/import/link';
import { addToTodaysBalance } from '@/features/payday/early';
import { formatDate, today } from '@/lib/dates';
import { newId } from '@/lib/id';
import { formatMoney } from '@/lib/money';
import { MAIN_ACCOUNT_ID, type MatchRef, type PlanInput, type StatementMatch, type Transaction } from '@/types';

import { MatchSheet } from './MatchSheet';
import { choicesFor, matchesOf, matchImported, recordsBetween, refKey, relink } from './records';

/** "the ADCB statement" or "the Visa statement". */
export function statementName(m: StatementMatch, plan: PlanInput): string {
  const name = m.cardId ? plan.debts.find((d) => d.id === m.cardId)?.name : cashAccounts(plan).find((a) => a.id === (m.accountId ?? MAIN_ACCOUNT_ID))?.name;
  return name ? `the ${name} statement` : 'a statement';
}

/** `onChanged`: after the match moved (a form showing the record as it was should close). */
export function MatchedLine({ to, onChanged }: { to: MatchRef; onChanged?: () => void }) {
  // As saved, not with what waits for an answer moved to tomorrow.
  const { raw } = usePlanInput();
  const [open, setOpen] = useState<StatementMatch | null>(null);
  const save = useRepoMutation(async (r, writes: WriteSet, plan: PlanInput) => {
    await r.applyWrites(writes);
    for (const m of todaysMoves(plan, writes, today())) await addToTodaysBalance(r, m, today(), m.net);
  });
  if (!raw) return null;
  const list = matchesOf(raw, to);
  if (list.length === 0) return null;
  const { currency } = raw.settings;
  const current = open ? (recordsBetween(raw, '0000-01-01', '9999-12-31').find((x) => refKey(x.ref) === refKey(to)) ?? null) : null;
  return (
    <View style={styles.list}>
      {list.map((m, i) => (
        <View key={m.id} style={styles.row}>
          <View style={{ flex: 1 }} accessible accessibilityLabel={`Matched with ${m.description}, ${formatMoney(m.amount, currency)}, ${formatDate(m.date)}, on ${statementName(m, raw)}`}>
            <T variant="caption" tone="accent">
              ✓ Matched with {statementName(m, raw)}
            </T>
            <T variant="caption" tone="secondary" numberOfLines={2} testID={`matched-line-${i}`}>
              {`${m.description} · ${formatDate(m.date)}`}
            </T>
          </View>
          <Button label="Change" variant="plain" onPress={() => setOpen(m)} testID={`matched-change-${i}`} accessibilityHint="Matches this statement row with another record, or with none" />
        </View>
      ))}
      <MatchSheet
        key={open?.id ?? 'none'}
        row={open}
        choices={open ? choicesFor(raw, open, open) : []}
        current={current}
        noneText={open?.cardId && to.kind === 'payment' ? 'Log it as another payment on the card' : open?.kind === 'income' ? 'Add it as new income' : 'Add it as a new cost'}
        currency={currency}
        onClose={() => setOpen(null)}
        onSave={(record) => {
          const m = open;
          setOpen(null);
          if (!m || (record && current && refKey(record.ref) === refKey(current.ref))) return;
          const writes = relink(raw, m, record?.ref ?? null, newId);
          if (!writes) return;
          save(writes, raw).then(onChanged, () => Alert.alert("Couldn't save", 'The match was not changed. Please try again.'));
        }}
      />
    </View>
  );
}

/** On an item that came from a statement: for when it is a record the user already had, after all. */
export function MatchImported({ item, onChanged }: { item: Transaction; onChanged: () => void }) {
  const { raw } = usePlanInput();
  const [open, setOpen] = useState(false);
  const save = useRepoMutation((r, writes: WriteSet) => r.applyWrites(writes));
  if (!raw || item.source !== 'import' || item.transferId) return null;
  return (
    <>
      <Button label="Match with a record" variant="secondary" onPress={() => setOpen(true)} testID="match-imported" accessibilityHint="Links this statement row to something you already added, so it is not counted twice" />
      <MatchSheet
        key={String(open)}
        row={open ? item : null}
        choices={open ? choicesFor(raw, item) : []}
        current={null}
        noneText="Keep it as an item of its own"
        currency={raw.settings.currency}
        onClose={() => setOpen(false)}
        onSave={(record) => {
          setOpen(false);
          const writes = record && matchImported(raw, item, record.ref, newId);
          if (writes) save(writes).then(onChanged, () => Alert.alert("Couldn't save", 'The match was not saved. Please try again.'));
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
