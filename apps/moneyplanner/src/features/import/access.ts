// Who may import (research: import must be "free to try"): Pro, or a free user who has not used the one free
// import yet. The free import is remembered per phone in secure storage (not per profile), so a new profile does not
// give another one. It is used up when an import is saved, not when a file is only read.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { usePro } from '@/lib/pro';

export const FREE_IMPORT_KEY = 'moneyplanner.freeimport.v1';

// Shared by every screen of the import flow; null until read.
let used: boolean | null = null;
const listeners = new Set<(v: boolean) => void>();

async function read(): Promise<boolean> {
  if (used != null) return used;
  if (Platform.OS === 'web') used = false;
  else used = (await SecureStore.getItemAsync(FREE_IMPORT_KEY).catch(() => null)) === '1';
  return used;
}

/**
 * Marks the free import as used (after a free user saved an import): stored at once, so a fresh screen (or the app
 * after a restart) is locked. Screens already open keep their state until `announceFreeImportSpent`, so the review
 * screen can still show its summary.
 */
export async function spendFreeImport(): Promise<void> {
  used = true;
  if (Platform.OS !== 'web') await SecureStore.setItemAsync(FREE_IMPORT_KEY, '1').catch(() => {});
}

/** Tells the open import screens that the free import is gone (when the summary is left). */
export function announceFreeImportSpent(): void {
  if (used) listeners.forEach((l) => l(true));
}

/** For tests: set whether the free import is used (null = read it again). */
export function primeFreeImport(value: boolean | null): void {
  used = value;
}

export interface ImportAccess {
  /** Pro, or the free import is still there. */
  allowed: boolean;
  /** A free user on their one free import. */
  trial: boolean;
  /** Still reading Pro or the free import. */
  loading: boolean;
}

export function useImportAccess(): ImportAccess {
  const { isPro, loading: proLoading } = usePro();
  const [freeUsed, setFreeUsed] = useState<boolean | null>(used);
  useEffect(() => {
    let alive = true;
    read().then((v) => alive && setFreeUsed(v));
    const l = (v: boolean) => alive && setFreeUsed(v);
    listeners.add(l);
    return () => {
      alive = false;
      listeners.delete(l);
    };
  }, []);
  const loading = proLoading || (!isPro && freeUsed == null);
  return { allowed: isPro || freeUsed === false, trial: !isPro && freeUsed === false, loading };
}
