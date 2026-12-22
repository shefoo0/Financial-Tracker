// The app colour (Looks in constants/theme.ts). It belongs to the open profile; everything outside a profile's data
// (loading, errors, the lock before settings load) is green.
import { createContext, useContext, type ReactNode } from 'react';

import type { LookName } from '@/constants/theme';
import { lookOf } from '@/constants/theme';
import { useRepoQuery } from '@/data/DataProvider';
import { usePro } from '@/lib/pro';

const LookContext = createContext<LookName>('green');

export const useLook = (): LookName => useContext(LookContext);

/** Shows its children in one app colour (the picker's preview). */
export function LookScope({ look, children }: { look: LookName; children: ReactNode }) {
  return <LookContext.Provider value={look}>{children}</LookContext.Provider>;
}

/** The profile's saved colour, or green where a free user has a Pro one saved. */
export function LookProvider({ children }: { children: ReactNode }) {
  const { isPro } = usePro();
  const { data: settings } = useRepoQuery((r) => r.getSettings());
  return <LookScope look={lookOf(settings?.look, isPro)}>{children}</LookScope>;
}
