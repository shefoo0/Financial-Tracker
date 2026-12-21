// Keeps the home-screen widgets in step with the open profile: whenever the plan, the day or Pro changes, the
// numbers are worked out (data.ts) and sent to every widget. Renders nothing; mount it once inside <DataProvider>.
// Free users' widgets get the locked version (no figures). Best effort: a widget error never reaches the app.
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { usePlanInput } from '@/data/DataProvider';
import { useDay } from '@/features/alerts/useDay';
import { usePro } from '@/lib/pro';
import { MONEY_WIDGETS } from '@/widgets/MoneyWidgets';

import { buildWidgetData } from './data';

const DEBOUNCE_MS = 800;

export function WidgetSync() {
  const { data } = usePlanInput();
  const { isPro, loading } = usePro();
  const day = useDay();

  useEffect(() => {
    if (Platform.OS === 'web' || !data || loading || MONEY_WIDGETS.length === 0) return;
    const timer = setTimeout(() => {
      try {
        const snapshot = buildWidgetData(data, day, isPro);
        for (const w of MONEY_WIDGETS) w.updateSnapshot(snapshot);
      } catch {
        // Widgets are extras: never break the app over one.
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [data, day, isPro, loading]);

  return null;
}
