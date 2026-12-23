// How "Safe to spend" adds up: the balance after the bills that fall before the next salary.
// Facts only: it shows the numbers and how they add up, never advice.
import { useMemo } from 'react';
import { View } from 'react-native';

import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { paydayView } from '@/engine';
import { shortDate } from '@/features/dashboard/helpers';
import { useBigText } from '@/hooks/use-big-text';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import type { ISODate, PlanInput } from '@/types';

export function PaydayDetails({ input, today }: { input: PlanInput; today: ISODate }) {
  const c = useTheme();
  const v = useMemo(() => paydayView(input, today), [input, today]);
  const money = (n: number) => formatMoney(n, input.settings.currency);
  const big = useBigText();
  const negative = v.safeToSpend < 0;
  return (
    <View style={{ gap: Spacing.one }} testID="payday-details">
      <Line label="Balance now" value={money(v.balanceNow)} />
      <Line label={`Bills before payday (${v.items.length})`} value={`- ${money(v.billsBeforePayday)}`} />
      {v.plannedBeforePayday > 0 ? <Line label="of which planned one-time costs" value={money(v.plannedBeforePayday)} muted /> : null}
      <Line label="Buffer" value={`- ${money(v.buffer)}`} />
      {v.goalsSaved > 0 ? <Line label="Saved in goals" value={`- ${money(v.goalsSaved)}`} /> : null}
      {v.goalsToAdd > 0 ? <Line label="Still to add to goals this period" value={`- ${money(v.goalsToAdd)}`} /> : null}
      {v.budgetsLeft > 0 ? <Line label="Left in your budgets" value={`- ${money(v.budgetsLeft)}`} /> : null}
      <View style={{ height: 1, backgroundColor: c.border }} />
      <Line label="Safe to spend" value={money(v.safeToSpend)} bold negative={negative} />
      {v.items.length === 0 ? (
        <T variant="caption" tone="secondary">
          No bills fall before then.
        </T>
      ) : (
        <View style={{ gap: Spacing.one, marginTop: Spacing.one }} testID="payday-bills">
          {v.items.map((b, i) => (
            <View
              key={`${b.date}-${b.label}-${i}`}
              accessible
              accessibilityLabel={`${b.label}, ${shortDate(b.date)}, ${money(b.amount)}`}
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, minHeight: 28 }}>
              <T variant="caption" numberOfLines={big ? 3 : 1} style={{ flex: 1 }}>
                {shortDate(b.date)} · {b.label}
              </T>
              <T variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
                {money(b.amount)}
              </T>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function Line({ label, value, bold, muted, negative }: { label: string; value: string; bold?: boolean; muted?: boolean; negative?: boolean }) {
  const big = useBigText();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', flexWrap: big ? 'wrap' : 'nowrap', justifyContent: 'space-between', columnGap: Spacing.two }}>
      <T variant={bold ? 'label' : 'caption'} tone={negative ? 'negative' : muted ? 'secondary' : 'default'} style={big ? { flexGrow: 1 } : { flex: 1 }}>
        {label}
      </T>
      <T variant={bold ? 'label' : 'caption'} tone={negative ? 'negative' : muted ? 'secondary' : 'default'} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
    </View>
  );
}
