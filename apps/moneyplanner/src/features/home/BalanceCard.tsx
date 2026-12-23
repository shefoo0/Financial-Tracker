// The Balance card: today's balance, the lowest point ahead, the balance by account and the way to "Your balance
// ahead". The payday line at the top of Home is the one chart there; this card has none.
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { aheadOf, dayMonth } from '@/features/ahead/ahead';
import { balanceLabel } from '@/features/dashboard/helpers';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { HomeCtx } from './ctx';

export function BalanceCard({ ctx }: { ctx: HomeCtx }) {
  const { input } = ctx;
  const { todayStr } = ctx.model;
  const { currency, buffer } = input.settings;
  // The range last looked at, so the card and the screen behind it name the same day.
  const { fc, lowest: low } = aheadOf(input, todayStr, input.settings.chartRange);
  const label = balanceLabel(fc.asOf, todayStr);
  const byAccount = (input.accounts ?? []).some((a) => !a.archived) || input.debts.some((d) => d.type === 'card' && !d.archived);
  return (
    <Card testID="dashboard-forecast">
      <View>
        <T variant="label" tone="secondary" style={{ fontWeight: '400' }} testID="dashboard-balance-caption">
          {label}
        </T>
        <Pressable
          onPress={() => ctx.openSheet('balance')}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${formatMoney(fc.balanceAsOf, currency)}`}
          accessibilityHint="Opens the balance settings"
          testID="dashboard-balance-value"
          style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <T variant="title" maxFontSizeMultiplier={1.4} style={{ fontSize: 32, lineHeight: 40, fontVariant: ['tabular-nums'] }}>
            {formatMoneyTrim(fc.balanceAsOf, currency)}
          </T>
        </Pressable>
        {low ? (
          <T variant="caption" tone={low.balance < 0 ? 'negative' : low.balance < buffer ? 'warning' : 'secondary'} testID="dashboard-balance-lowest">
            {`${low.afterPayday ? 'Lowest after payday' : 'Lowest ahead'}: ${formatMoneyTrim(low.balance, '').trim()} on ${dayMonth(low.date)}`}
          </T>
        ) : null}
      </View>
      <View style={styles.links}>
        <Pressable onPress={() => router.push('/ahead' as never)} accessibilityRole="link" accessibilityLabel="See your balance ahead" hitSlop={4} testID="dashboard-see-ahead" style={styles.link}>
          <T variant="label" tone="accent">
            See ahead ›
          </T>
        </Pressable>
        {byAccount ? (
          <Pressable onPress={() => ctx.openSheet('balance')} accessibilityRole="button" accessibilityHint="Shows the balance of each account and what you owe on each card" hitSlop={4} testID="dashboard-balance-breakdown" style={styles.link}>
            <T variant="label" tone="accent">
              By account ›
            </T>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.five, marginBottom: -Spacing.two },
  link: { minHeight: 44, justifyContent: 'center' },
});
