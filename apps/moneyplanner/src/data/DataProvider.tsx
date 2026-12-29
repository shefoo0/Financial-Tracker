// Gives every screen the repository plus a "version" number that changes after
// each write, so screens re-read their data. Owned by the lead.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Repository } from '@/data/repository';
import { useDay } from '@/features/alerts/useDay';
import { waitForAnswers } from '@/features/payday/waiting';
import type { PlanInput } from '@/types';

interface DataContextValue {
  repo: Repository;
  version: number;
  /** Call after a write so screens refresh. */
  bump: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

/** The everything-the-engine-needs snapshot, loaded once per write for the whole app. */
export interface PlanInputState {
  /** For balances and lists: income that is due and cheques whose date has come are expected tomorrow until the user answers. */
  data: PlanInput | undefined;
  /** Exactly what is saved, for editing an item's payments. */
  raw: PlanInput | undefined;
  error: Error | null;
  loading: boolean;
  reload: () => void;
}
const PlanInputContext = createContext<PlanInputState | null>(null);

export function DataProvider({ repo, children }: { repo: Repository; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ repo, version, bump }), [repo, version, bump]);
  const { data: raw, error, loading, reload } = useLoad(repo, version, loadPlanInput, []);
  const day = useDay();
  const data = useMemo(() => raw && waitForAnswers(raw, day), [raw, day]);
  const plan = { data, raw, error, loading, reload };
  return (
    <DataContext.Provider value={value}>
      <PlanInputContext.Provider value={plan}>{children}</PlanInputContext.Provider>
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside <DataProvider>');
  return ctx;
}

/**
 * Loads data with `load(repo)` and reloads it after every write.
 * Returns { data, loading, error, reload }.
 *
 *   const { data: items } = useRepoQuery((r) => r.listRecurring());
 */
export function useRepoQuery<T>(load: (repo: Repository) => Promise<T>, deps: unknown[] = []) {
  const { repo, version } = useData();
  return useLoad(repo, version, load, deps);
}

function useLoad<T>(repo: Repository, version: number, load: (repo: Repository) => Promise<T>, deps: unknown[]) {
  const [nonce, setNonce] = useState(0);
  // `key` identifies one load; the result is "loading" until a result for the current key arrives.
  const key = [version, nonce, ...deps.map((d) => JSON.stringify(d))].join('|');
  const [state, setState] = useState<{ key: string | null; data: T | undefined; error: Error | null }>({
    key: null,
    data: undefined,
    error: null,
  });
  useEffect(() => {
    let cancelled = false;
    load(repo).then(
      (data) => !cancelled && setState({ key, data, error: null }),
      (error: Error) => !cancelled && setState({ key, data: undefined, error }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, key]);
  // While reloading, keep showing the previous data (no flicker).
  return { data: state.data, error: state.error, loading: state.key !== key, reload: () => setNonce((n) => n + 1) };
}

/**
 * Wraps a write so the screens refresh after it.
 *
 *   const save = useRepoMutation((r, item: RecurringItem) => r.upsertRecurring(item));
 *   await save(item);
 */
export function useRepoMutation<A extends unknown[], R>(write: (repo: Repository, ...args: A) => Promise<R>) {
  const { repo, bump } = useData();
  return useCallback(
    async (...args: A) => {
      try {
        return await write(repo, ...args);
      } finally {
        bump(); // refresh even if the write failed part-way
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repo, bump],
  );
}

async function loadPlanInput(r: Repository): Promise<PlanInput> {
  const [settings, categories, recurring, overrides, transactions, debts, debtPayments, debtOverrides, cheques, balanceSnapshots, accounts, categoryGroups, budgets, goals, goalMoves, matches] = await Promise.all([
    r.getSettings(),
    r.listCategories(),
    r.listRecurring(),
    r.listOverrides(),
    r.listTransactions(),
    r.listDebts(),
    r.listDebtPayments(),
    r.listDebtOverrides(),
    r.listCheques(),
    r.listBalanceSnapshots(),
    r.listAccounts(),
    r.listCategoryGroups(),
    r.listBudgets(),
    r.listGoals(),
    r.listGoalMoves(),
    r.listMatches(),
  ]);
  return {
    settings, categories, recurring, overrides, transactions, debts: debts.filter((d) => !d.archived), debtPayments, debtOverrides, cheques,
    balanceSnapshots, accounts, categoryGroups, budgets, goals, goalMoves, matches,
  };
}

/**
 * Everything the engine needs (debts and cheques are always included), loaded once in <DataProvider> and reloaded
 * after every write. Returns { data, loading, error, reload }.
 */
/** The plan input when inside a <DataProvider>, else null (for widgets that also render on their own). */
export function usePlanInputIfAny(): PlanInputState | null {
  return useContext(PlanInputContext);
}

export function usePlanInput(): PlanInputState {
  const ctx = useContext(PlanInputContext);
  if (!ctx) throw new Error('usePlanInput must be used inside <DataProvider>');
  return ctx;
}
