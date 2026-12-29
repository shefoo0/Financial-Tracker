import { diffDays } from '@/lib/dates';
import type { MatchRef, Transaction } from '@/types';
import { normaliseForRules } from './rules';
import type { DedupedRow, ParsedRow } from './types';

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ&]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !/^\d+$/.test(t));

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '').replace(/^nodescription$/, '');

/** 0-1 similarity of two descriptions: word overlap, or 1 when one contains the other. */
export function descriptionSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return 0;
  const ja = ta.join(' ');
  const jb = tb.join(' ');
  if (ja.includes(jb) || jb.includes(ja)) return 1;
  const sa = new Set(ta);
  const sb = new Set(tb);
  let both = 0;
  for (const t of sa) {
    if (sb.has(t) || [...sb].some((u) => u.length >= 4 && t.length >= 4 && (u.startsWith(t) || t.startsWith(u)))) both++;
  }
  return both / (sa.size + sb.size - both);
}

/** Words that say how money moved or what kind of place it is, not whose. */
const HOW = new Set('TRANSFER TRF TFR PAYMENT PAID PURCHASE POS CARD CREDIT DEBIT CASH WITHDRAWAL DEPOSIT BANK BANKING MOBILE MOB ONLINE BILL CHEQUE FROM YOUR WITH ACCOUNT ACC THE AND FOR VIA AED DUBAI ABU DHABI SHARJAH AJMAN UAE ARE COFFEE CAFE RESTAURANT STORE SHOP MARKET SUPERMARKET TRADING GENERAL LLC FZE FZCO BRANCH COM WWW FEE FEES CHARGE CHARGES ATM TAXI PARKING VAT TAX FUEL PETROL PHARMACY HOTEL MALL INTERNATIONAL'.split(' '));
const names = (s: string) => normaliseForRules(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !/\d/.test(w) && !HOW.has(w));
/** The same shop or person: every name in the shorter text is in the other ("Purchase at CARREFOUR", "POS CARREFOUR HYPERMARKET"). */
export function sameName(a: string, b: string): boolean {
  const [short, long] = [names(a), names(b)].sort((x, y) => x.length - y.length);
  return short.length > 0 && short.every((w) => long.some((x) => x === w || (Math.min(w.length, x.length) >= 6 && (x.startsWith(w) || w.startsWith(x)))));
}

/**
 * Marks rows that are probably already saved: same kind and amount, date within a day, similar
 * description. Each saved item can match only one row, so two real identical purchases are not both flagged.
 * Returns the rows in the same order, with `duplicateOf` set to the saved transaction's id.
 */
export function dedupe(rows: ParsedRow[], existing: Transaction[]): DedupedRow[] {
  const taken = new Set<string>();
  return rows.map((row) => {
    let best: { id: string; score: number } | null = null;
    for (const t of existing) {
      if (taken.has(t.id) || t.kind !== row.kind || t.amount !== row.amount) continue;
      const gap = Math.abs(diffDays(t.date, row.date));
      if (gap > 1) continue;
      let sim = descriptionSimilarity(t.description, row.description);
      if (!tokens(t.description).length || !tokens(row.description).length) {
        // Nothing comparable (numbers only, one letter, empty): same day and the same text, or nothing.
        sim = gap === 0 && plain(t.description) === plain(row.description) ? 1 : 0;
      }
      // One source writes more than another (a bank SMS, then the statement).
      if (sim < 0.5 && sameName(t.description, row.description)) sim = 0.5;
      if (sim < 0.5) continue;
      const score = sim * 10 - gap;
      if (!best || score > best.score) best = { id: t.id, score };
    }
    if (!best) return { ...row };
    taken.add(best.id);
    return { ...row, duplicateOf: best.id };
  });
}

/** A record, or a debt payment that is due but not logged. */
export type FlowRef = MatchRef | { kind: 'due'; id: string; date: string };

/** Something the plan already counts: a recurring payment, a debt payment or a cheque. */
export interface PlannedFlow {
  name: string;
  date: string;
  kind: Transaction['kind'];
  amount: number;
  /** The record behind it: a link can be made to it. */
  ref?: FlowRef;
}

/** `duplicateOf` of a row the plan already counts. */
export const PLAN_PREFIX = 'plan:';

/**
 * Marks rows that are a payment the plan already counts, so a statement does not add the salary or the rent a second
 * time: same kind, within 5 days, and the same amount (or a description that names it). Each payment matches one row.
 */
export function matchPlan(rows: DedupedRow[], plan: PlannedFlow[]): DedupedRow[] {
  const taken = new Set<PlannedFlow>();
  return rows.map((row) => {
    if (row.duplicateOf) return row;
    let best: { flow: PlannedFlow; score: number; sure: boolean } | null = null;
    for (const flow of plan) {
      if (taken.has(flow) || flow.kind !== row.kind) continue;
      const gap = Math.abs(diffDays(flow.date, row.date));
      if (gap > 5) continue;
      const named = descriptionSimilarity(flow.name, row.description) >= 0.5;
      // A small round amount says little on its own (AED 50 at any shop).
      const same = flow.amount === row.amount && (named || flow.amount >= 20000);
      // A name alone is enough for a bill that varies a little, not for any purchase at the same place.
      if (!same && !(named && Math.abs(flow.amount - row.amount) <= flow.amount * 0.25)) continue;
      const score = (same ? 20 : 0) + (named ? 10 : 0) - gap;
      if (!best || score > best.score) best = { flow, score, sure: same && named };
    }
    if (!best) return row;
    taken.add(best.flow);
    return { ...row, duplicateOf: `${PLAN_PREFIX}${best.flow.name}`, ...(best.flow.ref ? { planned: { ref: best.flow.ref, sure: best.sure } } : {}) };
  });
}
