// Home card "Coming up": the next payments and income, each with a round tick (paid) and a reminder bell.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, SectionHeader, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { LineIcon } from '@/features/budget/visuals';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { formatMoneyTrim } from '@/lib/money';
import type { HomeCtx } from './ctx';

export function UpcomingCard({ ctx }: { ctx: HomeCtx }) {
  const router = useRouter();
  const c = useTheme();
  const big = useBigText();
  const { upcoming } = ctx.model;
  const { input, money } = ctx;
  const reminders = input.settings.billReminders;
  const { currency } = input.settings;
  return (
    <Card flat testID="dashboard-upcoming" style={{ gap: 0 }}>
      {/* The pencil sits at the card's top right, so "See all" keeps clear of it. */}
      <View style={{ paddingRight: 52 }}>
        <SectionHeader
          title="Coming up"
          action={
            <Pressable
              onPress={() => router.push('/month')}
              accessibilityRole="link"
              accessibilityLabel="See all items this month"
              testID="dashboard-see-all"
              style={{ minHeight: 44, justifyContent: 'center' }}>
              <T variant="label" tone="accent">
                See all
              </T>
            </Pressable>
          }
        />
      </View>
      {upcoming.length === 0 ? (
        <T tone="secondary">Nothing planned in the next 90 days.</T>
      ) : (
        upcoming.map((u, i) => {
          const muted = reminders.muted.includes(u.refId);
          return (
            <View key={u.key} style={styles.row}>
              <Pressable
                onPress={() => ctx.onPaid(u)}
                accessibilityRole="button"
                accessibilityLabel={`Mark ${u.title} as ${u.kind === 'income' ? 'received' : u.markPaid.kind === 'cheque' ? 'cleared' : 'paid'}`}
                testID={`upcoming-paid-${i}`}
                style={styles.tick}>
                {({ pressed }) => (
                  <View style={[styles.ring, { borderColor: pressed ? c.button : c.textSecondary, backgroundColor: pressed ? c.button : 'transparent' }]}>
                    {pressed ? <LineIcon name="check" size={16} color={c.onHero.ink} strokeWidth={3} /> : null}
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={() => router.push(u.href as never)}
                accessibilityRole="button"
                accessibilityLabel={`${u.title}, ${u.delayed ? 'delayed, ' : ''}${u.when}${u.progress ? `, ${u.progress}` : ''}, ${u.kind === 'income' ? 'income' : 'cost'} ${money(u.amount)}`}
                testID={`dashboard-upcoming-${i}`}
                style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '500' }} numberOfLines={big ? 3 : 1}>
                    {u.title}
                  </T>
                  <T variant="caption" tone="secondary">
                    {u.delayed ? (
                      <T variant="caption" tone="warning" style={{ fontWeight: '500' }}>
                        {'Delayed · '}
                      </T>
                    ) : null}
                    {u.when}
                    {u.progress ? ` · ${u.progress}` : ''}
                  </T>
                </View>
                <T variant="number" tone={u.kind === 'income' ? 'positive' : 'default'}>
                  {u.kind === 'income' ? '+' : ''}
                  {formatMoneyTrim(u.amount, currency).slice(currency.length + 1)}
                </T>
              </Pressable>
              {reminders.on && u.kind === 'cost' && !u.delayed ? (
                <Pressable
                  onPress={() => ctx.toggleReminder(u)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: !muted }}
                  accessibilityLabel={`Reminder for ${u.title}`}
                  testID={`upcoming-bell-${i}`}
                  style={styles.bell}>
                  <LineIcon name={muted ? 'bellOff' : 'bell'} size={20} color={muted ? c.border : c.textSecondary} strokeWidth={1.8} />
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 62 },
  tick: { width: 44, height: 44, marginLeft: -9, marginRight: 5, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 56 },
  bell: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});
