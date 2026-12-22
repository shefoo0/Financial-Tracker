import { useState } from 'react';
import { Pressable } from 'react-native';

import { T } from '@/components/ui';
import type { HistoryDay } from '@/engine/history';
import { balanceLabel, shortDate } from '@/features/dashboard/helpers';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { Fils, Forecast, ISODate } from '@/types';
import { type Range, type SeriesPoint } from './chartMath';
import { ForecastChart } from './ForecastChart';

/**
 * Contents of the dashboard hero card: the balance, a "lowest" pill, and the scrubbable chart. The big number shows
 * the balance under the finger while scrubbing and goes back to today on release. The scrub state lives here, so only
 * this card re-renders while dragging.
 */
export function ForecastHero({
  fc,
  todayStr,
  currency,
  buffer,
  history,
  range: rangeProp,
  onRangeChange,
  onBalancePress,
  breakdownLabel,
}: {
  fc: Forecast;
  todayStr: ISODate;
  currency: string;
  buffer: Fils;
  history?: HistoryDay[];
  /** The chart's range (Home passes the saved setting); without it the card keeps its own. */
  range?: Range;
  /** Called when a range chip is tapped (Home saves it as the setting). */
  onRangeChange?: (r: Range) => void;
  /** Tapping the big number (Home opens the balance sheet). */
  onBalancePress?: () => void;
  /** A visible "By account ›" link under the balance (it opens the same sheet as tapping the balance). */
  breakdownLabel?: string | null;
}) {
  const [ownRange, setOwnRange] = useState<Range>('2M');
  const range = rangeProp ?? ownRange;
  const [scrub, setScrub] = useState<SeriesPoint | null>(null);
  const label = scrub ? scrub.title : balanceLabel(fc.asOf, todayStr);
  const balance = scrub ? scrub.balance : fc.balanceAsOf;
  return (
    <>
      <T variant="label" tone="secondary" style={{ fontWeight: '400' }} testID="dashboard-balance-caption">
        {label}
      </T>
      <Pressable
        onPress={onBalancePress}
        disabled={!onBalancePress}
        accessibilityRole={onBalancePress ? 'button' : 'text'}
        accessibilityLabel={`${label}: ${formatMoney(balance, currency)}`}
        accessibilityHint={onBalancePress ? 'Opens the balance settings' : undefined}
        testID="dashboard-balance-value"
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <T variant="title" maxFontSizeMultiplier={1.4} style={{ fontSize: 32, lineHeight: 40, fontVariant: ['tabular-nums'] }}>
          {formatMoneyTrim(balance, currency)}
        </T>
      </Pressable>
      {breakdownLabel && onBalancePress && !scrub ? (
        <Pressable onPress={onBalancePress} accessibilityRole="button" accessibilityHint="Shows the balance of each account and what you owe on each card" hitSlop={8} testID="dashboard-balance-breakdown" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
          <T variant="label" tone="accent">
            {breakdownLabel}
          </T>
        </Pressable>
      ) : null}
      <ForecastChart
        days={fc.days}
        months={fc.months}
        history={history}
        buffer={buffer}
        currency={currency}
        range={range}
        onRangeChange={(r) => {
          setOwnRange(r);
          onRangeChange?.(r);
        }}
        onScrub={setScrub}
        testID="dashboard-balance-chart"
      />
    </>
  );
}
