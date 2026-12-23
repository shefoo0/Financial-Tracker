import type { Cheque, ISODate, PlanInput } from '@/types';
import { compareDates } from '@/lib/dates';

/** The day a cheque's money leaves the bank: the date on it, unless it clears later. */
export const chequeDay = (c: Cheque): ISODate => c.movesOn ?? c.date;

/** Its date has come and it is not marked cleared (see waitForCheques). */
export const isHeld = (c: Cheque, today: ISODate): boolean => c.status === 'upcoming' && !!c.movesOn && compareDates(c.date, today) <= 0;

const inRange = (input: PlanInput, from: ISODate, to: ISODate, keep: (c: Cheque) => boolean): Cheque[] =>
  (input.cheques ?? [])
    .filter((c) => keep(c) && compareDates(chequeDay(c), from) >= 0 && compareDates(chequeDay(c), to) <= 0)
    .sort((a, b) => compareDates(chequeDay(a), chequeDay(b)) || a.payee.localeCompare(b.payee));

/** Upcoming cheques (cleared and cancelled are ignored) whose money leaves between from and to, inclusive, by date. */
export const chequesInRange = (input: PlanInput, from: ISODate, to: ISODate): Cheque[] => inRange(input, from, to, (c) => c.status === 'upcoming');

/** Cheques that leave the bank between from and to, inclusive, by date: upcoming ones and those that have cleared. */
export const chequeOutflows = (input: PlanInput, from: ISODate, to: ISODate): Cheque[] => inRange(input, from, to, (c) => c.status !== 'cancelled');
