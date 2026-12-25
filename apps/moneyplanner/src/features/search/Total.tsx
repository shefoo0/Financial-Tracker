// The panel above the results: how many, and what they come to.
import { StyleSheet, View } from 'react-native';

import { Card, T } from '@/components/ui';
import { formatMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

import type { SearchTotal } from './search';

export function Total({ total, currency }: { total: SearchTotal; currency: string }) {
  const { count, spent, received, since } = total;
  if (count === 0 || since == null) return null;
  const onlyIn = spent === 0 && received > 0;
  const main = formatMoney(onlyIn ? received : spent, currency);
  const head = `${count} ${count === 1 ? 'item' : 'items'}, ${onlyIn ? 'received' : 'spent'} in total`;
  const also = !onlyIn && received > 0 ? `and ${formatMoney(received, currency)} received` : null;
  return (
    <Card testID="search-total" style={styles.card}>
      <View accessible accessibilityLabel={`${head}: ${main}${also ? `, ${also}` : ''}, since ${formatMonth(since)}`} style={styles.row}>
        <View style={styles.main}>
          <T variant="caption" tone="secondary">
            {head}
          </T>
          <T variant="title" style={styles.amount} numberOfLines={2} testID="search-total-amount">
            {main}
          </T>
          {also ? (
            <T variant="caption" tone="positive">
              {also}
            </T>
          ) : null}
        </View>
        <T variant="caption" tone="secondary">
          since {formatMonth(since)}
        </T>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  main: { flexGrow: 1, flexShrink: 1 },
  amount: { fontSize: 26, lineHeight: 34, fontVariant: ['tabular-nums'] },
});
