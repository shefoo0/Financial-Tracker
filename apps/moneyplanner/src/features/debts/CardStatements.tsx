// A card's statements, one at a time: what it came to, what paid it, and what it was for.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, SectionHeader, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { cardStatement, currentDueMonth } from '@/engine';
import { accountOf, cashAccounts } from '@/engine/accounts';
import { MatchedLine } from '@/features/match/MatchedLine';
import { useTheme } from '@/hooks/use-theme';
import { addMonthKey, formatDate, formatMonth, monthKey } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { CreditCard, ISODate, PlanInput } from '@/types';

const FIRST = 4;
/** How far back the arrows go. */
const BACK = 12;

export function CardStatements({ card, input, now }: { card: CreditCard; input: PlanInput; now: ISODate }) {
  const c = useTheme();
  const [all, setAll] = useState(false);
  const current = currentDueMonth(card, now);
  // A card whose last statement was settled before it was added starts on the one to pay next.
  const [step, setStep] = useState(() => (cardStatement(card, input, current, now).settled ? 1 : 0));
  const s = useMemo(() => cardStatement(card, input, addMonthKey(current, step), now), [card, input, current, step, now]);
  const next = useMemo(() => cardStatement(card, input, addMonthKey(current, 1), now), [card, input, current, now]);
  const money = (n: number) => formatMoney(n, input.settings.currency);
  const accounts = cashAccounts(input);
  const from = (accountId?: string | null) => accounts.find((a) => a.id === accountOf({ accountId }, input))?.name ?? 'your account';
  const spent = s.items.reduce((n, x) => n + x.amount, 0);
  const carried = s.settled ? 0 : s.total - spent;
  const go = (by: number) => {
    setStep((x) => x + by);
    setAll(false);
  };
  const state = s.open
    ? { mark: null, text: `${s.paid === 0 ? 'Still open.' : s.left === 0 ? 'Nothing left to pay so far.' : `${money(s.paid)} paid, ${money(s.left)} left so far.`} It closes on ${formatDate(s.closes)}.` }
    : s.settled
      ? { mark: null, text: 'Older than the balance you set on this card, which already has whatever was left.' }
      : s.left === 0
        ? { mark: '✓', text: s.total === 0 ? 'Nothing to pay' : 'Paid and closed' }
        : { mark: null, text: s.paid > 0 ? `${money(s.paid)} paid, ${money(s.left)} left to pay` : `${money(s.left)} left to pay` };
  return (
    <View style={styles.block}>
      <SectionHeader title={`${formatMonth(monthKey(s.closes))} statement`} />
      <Card testID="card-statement" style={styles.card}>
        <View>
          <T variant="caption" tone="secondary">
            Due {formatDate(s.due)}
          </T>
          <T variant="title" testID="card-statement-total">
            {money(s.total)}
          </T>
        </View>
        <T variant="label" tone={state.mark ? 'positive' : s.left > 0 && !s.open ? 'warning' : 'secondary'} testID="card-statement-state">
          {state.mark ? `${state.mark} ` : ''}
          {state.text}
        </T>

        {s.payments.length + s.expected.length > 0 ? (
          <View style={[styles.part, { borderTopColor: c.border }]}>
            <T variant="label">Paid by</T>
            {s.payments.map((p, i) => (
              <View key={p.id} testID={`card-statement-payment-${i}`}>
                <View style={styles.line}>
                  <T style={{ flex: 1 }}>
                    {from(p.accountId)}
                  </T>
                  <T variant="number">{money(p.amount)}</T>
                </View>
                <T variant="caption" tone="secondary">
                  {formatDate(p.date)}
                </T>
                <MatchedLine to={{ kind: 'payment', id: p.id }} />
              </View>
            ))}
            {s.expected.map((p, i) => (
              <View key={p.originalDate} testID={`card-statement-expected-${i}`}>
                <View style={styles.line}>
                  <T style={{ flex: 1 }}>Counted as paid when it was due</T>
                  <T variant="number">{money(p.amount)}</T>
                </View>
                <T variant="caption" tone="secondary">
                  {formatDate(p.date)}. Use Pay this card if you paid it another day or from another account.
                </T>
              </View>
            ))}
          </View>
        ) : null}

        <View style={[styles.part, { borderTopColor: c.border }]}>
          <T variant="label">What it was for ({s.items.length})</T>
          {s.items.length === 0 ? <T tone="secondary">No purchases recorded on it. Import the card&apos;s statement to add them.</T> : null}
          {s.items.slice(0, all ? undefined : FIRST).map((x, i) => (
            <Pressable
              key={`${x.refId}-${x.date}-${i}`}
              onPress={() => router.push((x.id ? `/transaction/${x.id}` : `/recurring/${x.refId}`) as never)}
              accessibilityRole="button"
              accessibilityLabel={`${x.title}, ${money(x.amount)}, ${formatDate(x.date)}`}
              testID={`card-statement-item-${i}`}
              style={styles.item}>
              <View style={{ flex: 1 }}>
                <T numberOfLines={1}>{x.title || 'Spending'}</T>
                <T variant="caption" tone="secondary">
                  {formatDate(x.date)}
                </T>
              </View>
              <T variant="number">{money(x.amount)}</T>
            </Pressable>
          ))}
          {!all && s.items.length > FIRST ? <Button label={`See all ${s.items.length}`} variant="plain" onPress={() => setAll(true)} testID="card-statement-all" /> : null}
          {carried !== 0 ? (
            <View style={styles.line}>
              <T tone="secondary" style={{ flex: 1 }}>
                {carried > 0 ? 'From before, and any instalments or interest' : 'Paid before it closed'}
              </T>
              <T variant="number">{money(carried)}</T>
            </View>
          ) : null}
        </View>

        {step === 0 && next.open ? (
          <View style={[styles.part, styles.line, { borderTopColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <T variant="label">Next statement so far</T>
              <T variant="caption" tone="secondary">
                To pay by {formatDate(next.due)}
              </T>
            </View>
            <T variant="number" testID="card-statement-next">
              {money(next.total)}
            </T>
          </View>
        ) : null}

        <View style={[styles.head, { borderTopColor: c.border }]}>
          <Button label="‹ Earlier" variant="plain" disabled={step <= -BACK} onPress={() => go(-1)} testID="card-statement-earlier" accessibilityHint="Shows the statement before this one" />
          <Button label="Later ›" variant="plain" disabled={step >= 1} onPress={() => go(1)} testID="card-statement-later" accessibilityHint="Shows the statement after this one" />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  card: { gap: Spacing.two },
  head: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.one },
  part: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two + 2, gap: Spacing.two },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
