// "Paid from which account?": asked when something is marked paid (or received) and only the user knows which of
// their accounts it moved (developer, 2026-12-29). An item with its own account or card is not asked about.
import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { accountOf, cardOf, type Placed } from '@/engine/accounts';
import { usePro } from '@/lib/pro';
import { MAIN_ACCOUNT_ID, type Kind, type PlanInput } from '@/types';

import { MAIN_WHERE, placeOf, whereOf, whereOptions, type Where } from './where';

/** The account the user chose; undefined = nothing to ask, so the item's own place stands. */
type Run = (chosen: Placed | undefined) => void;

export interface AskAccount {
  /** `cards`: a card can pay it too (bills and purchases, not a debt, a cheque or income). */
  ask: (what: { kind: Kind; place: Placed; cards?: boolean }, run: Run) => void;
  /** " from ADCB" or " into ADCB" when the user has several accounts, else "". */
  named: (kind: Kind, place: Placed) => string;
  /** Put this once on the screen. */
  sheet: ReactNode;
}

/** `input` may still be loading (null): nothing is asked then. */
export function useAskAccount(input: PlanInput | null): AskAccount {
  const { isPro } = usePro();
  const [asking, setAsking] = useState<{ kind: Kind; cards: boolean; run: Run } | null>(null);
  const options = (current: Where, cards: boolean) =>
    whereOptions({ mainName: input?.settings.mainAccountName ?? 'Main account', accounts: input?.accounts ?? [], debts: cards ? (input?.debts ?? []) : [], isPro, current });
  const several = options(MAIN_WHERE, false).length > 1;

  const choose = (where: Where) => {
    const run = asking?.run;
    setAsking(null);
    const place = placeOf(where);
    // The main account is written down too: the item's own account may change later.
    const chosen = place.accountId || place.cardId ? place : { accountId: MAIN_ACCOUNT_ID };
    // iPhone drops a question that opens while the sheet is still closing.
    if (Platform.OS === 'ios') setTimeout(() => run?.(chosen), 450);
    else run?.(chosen);
  };

  return {
    ask: ({ kind, place, cards = false }, run) => {
      if (!input) return;
      const known = cardOf(place, input) !== null || accountOf(place, input) !== MAIN_ACCOUNT_ID;
      if (!several || known) return run(undefined);
      setAsking({ kind, cards: cards && kind === 'cost', run });
    },
    named: (kind, place) => {
      if (!several) return '';
      const at = whereOf(place);
      const label = options(at, false).find((o) => o.value === at)?.label;
      return label ? ` ${kind === 'income' ? 'into' : 'from'} ${label}` : '';
    },
    sheet: (
      <Sheet visible={asking != null} onClose={() => setAsking(null)} title={asking?.kind === 'income' ? 'Received into which account?' : 'Paid from which account?'} testID="paid-from-sheet">
        <View style={{ gap: Spacing.two }}>
          {options(MAIN_WHERE, asking?.cards ?? false).map((o, i) => (
            <Button key={o.value} label={o.label} variant="secondary" onPress={() => choose(o.value)} testID={`paid-from-${i}`} />
          ))}
        </View>
      </Sheet>
    ),
  };
}
