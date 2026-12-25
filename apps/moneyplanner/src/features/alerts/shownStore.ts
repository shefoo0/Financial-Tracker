// Remembers which notifications were shown, in a small file on the phone. Best effort: without it a reminder may repeat.
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { Shown } from './plan';

let memory: Shown | null = null;
const file = () => new File(Paths.document, 'notifications-shown.json');

export function readShown(): Shown {
  if (memory) return memory;
  memory = {};
  if (Platform.OS === 'web') return memory;
  try {
    const f = file();
    const raw: unknown = f.exists ? JSON.parse(f.textSync()) : null;
    if (raw && typeof raw === 'object') memory = Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number'));
  } catch {
    // keep what this session knows
  }
  return memory;
}

export function writeShown(shown: Shown): void {
  memory = shown;
  if (Platform.OS === 'web') return;
  try {
    const f = file();
    if (!f.exists) f.create();
    Promise.resolve(f.write(JSON.stringify(shown))).catch(() => undefined);
  } catch {
    // the session still knows
  }
}

/** Tests only. */
export const forgetShown = () => writeShown({});
