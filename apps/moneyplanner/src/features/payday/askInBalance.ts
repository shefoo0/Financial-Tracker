import { Alert } from 'react-native';

import type { ISODate, Kind, PlanInput } from '@/types';

import { balanceIsFromToday } from './early';

/**
 * Something is marked paid on the day the balance was typed in: only the user knows whether that balance already holds
 * it. Calls `run` with the answer (at once, with false, when there is nothing to ask).
 */
export function askInBalance(input: PlanInput, what: { title: string; kind: Kind; date: ISODate; accountId?: string | null; cardId?: string | null }, today: ISODate, run: (inBalance: boolean) => void): void {
  if (what.date < today || !balanceIsFromToday(input, what, today)) return run(false);
  const income = what.kind === 'income';
  Alert.alert(`Is ${what.title} already in your balance?`, `You typed your balance in today. ${income ? 'If this money was already part of it, it should not be added again.' : 'If this was already paid by then, it should not be taken off again.'}`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Yes, already in it', onPress: () => run(true) },
    { text: income ? 'No, add it' : 'No, take it off', onPress: () => run(false) },
  ]);
}
