// Cheques: upcoming (with a covered/short fact), cleared and cancelled.
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, EmptyState, Screen, ScreenHeader, SectionHeader, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import { isHeld } from '@/engine';
import { accountOf, startOf, type Placed } from '@/engine/accounts';
import { useAskAccount } from '@/features/accounts/useAskAccount';
import { ChequeRow } from '@/features/cheques/ChequeRow';
import { chequeCoverage, groupCheques, inDaysLabel } from '@/features/cheques/logic';
import { useToday } from '@/features/dashboard/useToday';
import { clearCheque } from '@/features/payday/early';
import { askCleared } from '@/features/payday/delayed';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Cheque } from '@/types';

const open = (id: string) => router.push({ pathname: '/cheques/[id]', params: { id } });
const openNew = (series: boolean) => router.push({ pathname: '/cheques/[id]', params: series ? { id: 'new', series: '1' } : { id: 'new' } });

export default function ChequesScreen() {
  const theme = useTheme();
  const { data, raw, error, reload } = usePlanInput();
  const today = useToday();
  const [showCancelled, setShowCancelled] = useState(false);
  const save = useRepoMutation((r, c: Cheque, inBalance: boolean, place?: Placed) => clearCheque(r, c, today, inBalance, place));
  const account = useAskAccount(data ?? null);

  if (!data || !raw) {
    return (
      <Screen testID="cheques-screen">
        <Stack.Screen options={{ title: 'Cheques' }} />
        <ScreenHeader title="Cheques" />
        {error ? (
          <EmptyState title="Couldn't load your cheques" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="cheques-retry" />} />
        ) : (
          <T tone="secondary">Loading…</T>
        )}
      </Screen>
    );
  }

  const currency = data.settings.currency;
  const { upcoming, cleared, cancelled } = groupCheques([...raw.cheques]);
  // Those still to clear count from tomorrow.
  const expected = data.cheques.filter((c) => c.status === 'upcoming');
  const held = new Set(expected.filter((c) => isHeld(c, today)).map((c) => c.id));
  const coverage = chequeCoverage(data, expected, today);
  const total = upcoming.reduce((s, c) => s + c.amount, 0);
  const next = upcoming[0];

  const clear = async (c: Cheque, inBalance: boolean, place?: Placed) => {
    try {
      await save(c, inBalance, place);
    } catch {
      Alert.alert("Couldn't update", 'The cheque was not changed. Please try again.');
    }
  };

  const onClear = (c: Cheque) =>
    account.ask({ kind: 'cost', place: { accountId: c.accountId } }, (chosen) =>
      askCleared(c, startOf(accountOf(chosen ?? c, raw), raw).date, today, (inBalance) => void clear(c, inBalance, chosen)),
    );

  const rows = (list: Cheque[], offset: number) =>
    list.map((c, i) => (
      <ChequeRow
        key={c.id}
        cheque={c}
        index={offset + i}
        today={today}
        currency={currency}
        coverage={coverage.get(c.id)}
        onOpen={() => open(c.id)}
        onClear={c.status === 'upcoming' ? () => onClear(c) : undefined}
        held={held.has(c.id)}
      />
    ));

  const hero = (
    <View style={{ gap: Spacing.one }}>
      <ScreenHeader onField title="Cheques" />
      {data.cheques.length === 0 ? null : (
          <View
            accessible
            testID="cheques-hero"
            accessibilityLabel={`Upcoming cheques: ${formatMoney(total, currency)} in ${upcoming.length} cheques${next ? `. Next: ${next.payee}, ${formatMoney(next.amount, currency)}, ${formatDate(next.date)}` : ''}`}>
            <T variant="caption" style={{ color: theme.fieldSub }}>
              Upcoming cheques
            </T>
            <T variant="title" style={{ color: theme.fieldInk }}>
              {formatMoney(total, currency)}
            </T>
            <T style={{ color: theme.fieldInk }}>
              {next ? `Next: ${next.payee}, ${formatMoney(next.amount, currency)}, ${inDaysLabel(next.date, today)}` : 'No upcoming cheques'}
            </T>
          </View>
      )}
    </View>
  );

  return (
    <Screen testID="cheques-screen" hero={hero}>
      <Stack.Screen options={{ title: '' }} />
      {data.cheques.length === 0 ? (
        <EmptyState
          title="No cheques yet"
          message="Add post-dated cheques, such as rent, to see each one against your projected balance on its date."
          action={
            <View style={styles.buttons}>
              <Button label="Add cheque" onPress={() => openNew(false)} testID="cheques-add" />
              <Button label="Add a series" variant="secondary" onPress={() => openNew(true)} testID="cheques-add-series" />
            </View>
          }
        />
      ) : (
        <>
          <View style={styles.buttons}>
            <Button label="Add cheque" onPress={() => openNew(false)} testID="cheques-add" />
            <Button label="Add a series" variant="secondary" onPress={() => openNew(true)} testID="cheques-add-series" />
          </View>

          <SectionHeader title="Upcoming" />
          {upcoming.length === 0 ? <T tone="secondary">Nothing upcoming.</T> : rows(upcoming, 0)}

          {cleared.length > 0 && (
            <>
              <SectionHeader title="Cleared" />
              {rows(cleared, upcoming.length)}
            </>
          )}

          {cancelled.length > 0 && (
            <>
              <SectionHeader title="Cancelled" />
              <Pressable
                onPress={() => setShowCancelled((s) => !s)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showCancelled }}
                accessibilityLabel={`${showCancelled ? 'Hide' : 'Show'} ${cancelled.length} cancelled cheques`}
                testID="cheques-cancelled-toggle"
                style={styles.toggle}>
                <T tone="accent" variant="label">
                  {showCancelled ? 'Hide' : 'Show'} {cancelled.length} cancelled
                </T>
              </Pressable>
              {showCancelled && rows(cancelled, upcoming.length + cleared.length)}
            </>
          )}
        </>
      )}
      {account.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: Spacing.two, alignSelf: 'stretch' },
  toggle: { minHeight: 44, justifyContent: 'center' },
});
