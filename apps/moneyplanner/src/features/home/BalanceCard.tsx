// The Balance card: balance today, lowest point and the scrubbable chart. Its range follows the saved chart range
// (the range chips still work and save it); tapping the big number opens the balance sheet.
import { useState } from 'react';

import { ForecastHero } from '@/components/charts';
import type { Range } from '@/components/charts/chartMath';
import { Card } from '@/components/ui';
import { useSettingSetter } from '@/data/useSettingSetter';
import type { HomeCtx } from './ctx';

const RANGE_KEYS: readonly Range[] = ['1M', '2M', '6M', '1Y'];
const rangeOf = (v: unknown): Range => (RANGE_KEYS.includes(v as Range) ? (v as Range) : '2M');

export function BalanceCard({ ctx }: { ctx: HomeCtx }) {
  const { input, model } = ctx;
  const { currency, buffer } = input.settings;
  const { set } = useSettingSetter();
  const stored = rangeOf(input.settings.chartRange);
  const [range, setRange] = useState<Range>(stored);
  const [seen, setSeen] = useState<Range>(stored);
  if (stored !== seen) {
    // The setting changed elsewhere (the balance sheet): follow it.
    setSeen(stored);
    setRange(stored);
  }
  return (
    <Card testID="dashboard-forecast">
      <ForecastHero
        fc={model.fc}
        todayStr={model.todayStr}
        currency={currency}
        buffer={buffer}
        history={model.history}
        range={range}
        onRangeChange={(r) => {
          setRange(r);
          void set({ chartRange: r });
        }}
        onBalancePress={() => ctx.openSheet('balance')}
        breakdownLabel={(ctx.input.accounts ?? []).some((a) => !a.archived) || ctx.input.debts.some((d) => d.type === 'card' && !d.archived) ? 'By account ›' : null}
      />
    </Card>
  );
}
