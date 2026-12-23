// Cheques the bank has not cleared: from its date on a cheque stays in the balance, but not in what is safe to spend,
// until the user marks it cleared (developer, 2026-12). Coming up shows it as delayed from the next day.
import { Alert } from 'react-native';

import { addDays, compareDates, formatDate } from '@/lib/dates';
import type { Cheque, ISODate, PlanInput } from '@/types';

/** A cheque can be cashed for about six months; one nobody marked by then is taken as paid. */
const VALID_DAYS = 180;

/** The plan with every cheque that is due and not marked cleared expected to leave tomorrow. */
export function waitForCheques(input: PlanInput, today: ISODate): PlanInput {
  const waits = (c: Cheque) => c.status === 'upcoming' && compareDates(c.date, today) <= 0 && compareDates(c.date, addDays(today, -VALID_DAYS)) >= 0;
  if (!input.cheques?.some(waits)) return input;
  return { ...input, cheques: input.cheques.map((c) => (waits(c) ? { ...c, movesOn: addDays(today, 1) } : c)) };
}

/**
 * Before a cheque is marked cleared: when the balance was set on or after its date, only the user knows whether the
 * money had left by then. Calls `run` with the answer (at once, with false, when there is nothing to ask).
 */
export function askCleared(cheque: Cheque, balanceDate: ISODate, today: ISODate, run: (inBalance: boolean) => void, onCancel?: () => void): void {
  const could = compareDates(cheque.date, today) > 0 ? balanceDate === today : compareDates(balanceDate, cheque.date) >= 0;
  if (!could) return run(false);
  Alert.alert(
    `Is the cheque to ${cheque.payee} already taken off your balance?`,
    `You set your balance on ${formatDate(balanceDate)}. If the bank had already taken this cheque by then, it should not be taken off again.`,
    [
      { text: 'Cancel', style: 'cancel', onPress: onCancel },
      { text: 'Yes, already taken off', onPress: () => run(true) },
      { text: 'No, take it off', onPress: () => run(false) },
    ],
    { cancelable: true, onDismiss: onCancel },
  );
}
