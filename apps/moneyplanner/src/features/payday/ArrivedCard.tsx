// Home's question on payday: did the money arrive? It joins the balance on "Yes".
import { Alert, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatDate } from '@/lib/dates';
import { formatMoneyTrim } from '@/lib/money';
import type { WaitingIncome } from '@/types';

import { mayBeInBalance } from './waiting';

export function ArrivedCard({ waiting, currency, onYes, onNotYet }: { waiting: WaitingIncome[]; currency: string; onYes: (w: WaitingIncome, inBalance: boolean) => void; onNotYet: (w: WaitingIncome) => void }) {
  const w = waiting[0];
  if (!w) return null;
  const yes = () => {
    if (!mayBeInBalance(w)) return onYes(w, false);
    Alert.alert(`Is ${w.name} already in your balance?`, `You set your balance on ${formatDate(w.balanceDate)}. If the money was already part of it, it should not be added again.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Yes, already in it', onPress: () => onYes(w, true) },
      { text: 'No, add it', onPress: () => onYes(w, false) },
    ]);
  };
  return (
    <Card testID="arrived-card">
      <T variant="heading" accessibilityRole="header">{`Did ${w.name} arrive?`}</T>
      <T tone="secondary">{`${formatMoneyTrim(w.amount, currency)}, due ${formatDate(w.originalDate)}. It joins your balance when you say yes.`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two }}>
        <View style={{ flexGrow: 1 }}>
          <Button label="Yes" onPress={yes} testID="arrived-yes" />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button label="Not yet" variant="secondary" onPress={() => onNotYet(w)} testID="arrived-not-yet" />
        </View>
      </View>
    </Card>
  );
}
