// Home's question on payday: did the money arrive? It joins the balance on "Yes".
import { Alert, View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Placed } from '@/engine/accounts';
import { formatDate } from '@/lib/dates';
import { formatMoneyTrim } from '@/lib/money';
import type { WaitingIncome } from '@/types';

import { mayBeInBalance } from './waiting';

/** `choose` asks which account it went into, when there are several, and hands back `w` as that account sees it. */
export function ArrivedCard({ waiting, currency, choose, onYes, onNotYet }: { waiting: WaitingIncome[]; currency: string; choose: (w: WaitingIncome, run: (w: WaitingIncome, place?: Placed) => void) => void; onYes: (w: WaitingIncome, inBalance: boolean, place?: Placed) => void; onNotYet: (w: WaitingIncome) => void }) {
  const first = waiting[0];
  if (!first) return null;
  const answer = (w: WaitingIncome, place?: Placed) => {
    if (!mayBeInBalance(w)) return onYes(w, false, place);
    Alert.alert(`Is ${w.name} already in your balance?`, `You set your balance on ${formatDate(w.balanceDate)}. If the money was already part of it, it should not be added again.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Yes, already in it', onPress: () => onYes(w, true, place) },
      { text: 'No, add it', onPress: () => onYes(w, false, place) },
    ]);
  };
  return (
    <Card testID="arrived-card">
      <T variant="heading" accessibilityRole="header">{`Did ${first.name} arrive?`}</T>
      <T tone="secondary">{`${formatMoneyTrim(first.amount, currency)}, due ${formatDate(first.originalDate)}. It joins your balance when you say yes.`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two }}>
        <View style={{ flexGrow: 1 }}>
          <Button label="Yes" onPress={() => choose(first, answer)} testID="arrived-yes" />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button label="Not yet" variant="secondary" onPress={() => onNotYet(first)} testID="arrived-not-yet" />
        </View>
      </View>
    </Card>
  );
}
